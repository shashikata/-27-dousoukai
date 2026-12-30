// テスト専用：dev/fake-server.mjs に WebSocket でつなぐ、Firebase風の簡易データベース。
const split = (p) => p.split('/').filter(Boolean);
function getAt(tree, parts) { let t = tree; for (const k of parts) { if (t == null || typeof t !== 'object') return null; t = t[k]; } return t === undefined ? null : t; }
function setAt(tree, parts, v) {
  if (!parts.length) return v ?? {};
  let t = tree;
  for (let i = 0; i < parts.length - 1; i++) { if (typeof t[parts[i]] !== 'object' || t[parts[i]] === null) t[parts[i]] = {}; t = t[parts[i]]; }
  if (v === null || v === undefined) delete t[parts.at(-1)]; else t[parts.at(-1)] = v;
  return tree;
}
// 本番の Firebase SDK と同じ書き込みの検査（簡易DBでは通るのに本番だけ失敗する、をテストで見つけるため）
const BAD = /[.#$\[\]]/;
function checkPath(path, what) {
  if (typeof path !== 'string') throw new Error(`${what}: path must be a string`);
  for (const k of split(path)) if (BAD.test(k)) throw new Error(`${what}: invalid path "${path}"`);
}
function checkValue(v, where) {
  if (v === undefined) throw new Error(`first argument contains undefined in property '${where}'`);
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`first argument contains ${v} in property '${where}'`);
  if (typeof v === 'function') throw new Error(`first argument contains a function in property '${where}'`);
  if (v && typeof v === 'object') {
    if (v['.sv']) return;
    for (const [k, x] of Object.entries(v)) {
      if (!k || BAD.test(k) || k.includes('/')) throw new Error(`first argument contains an invalid key (${k}) in property '${where}'`);
      checkValue(x, `${where}.${k}`);
    }
  }
}
function checkUpdate(base, obj) {
  checkPath(base, 'update');
  if (!obj || typeof obj !== 'object') throw new Error('update: first argument must be an object');
  const keys = Object.keys(obj).map((k) => { checkPath(k, 'update'); checkValue(obj[k], `${base}/${k}`); return split(k).join('/'); });
  const sorted = [...keys].sort();
  for (let i = 1; i < sorted.length; i++) if (sorted[i].startsWith(sorted[i - 1] + '/') || sorted[i] === sorted[i - 1]) throw new Error(`update: Path ${sorted[i - 1]} is an ancestor of ${sorted[i]}`);
}
const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const norm = (v) => { if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return null; return v; };

export function connect(host) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://${host}`);
    let tree = {}; let offset = 0; let uid = null; let seq = 0;
    const listeners = new Set(); const pending = new Map();
    const fire = (changedPath) => {
      const cp = split(changedPath);
      for (const l of listeners) {
        const lp = split(l.path); const n = Math.min(cp.length, lp.length);
        let rel = true; for (let i = 0; i < n; i++) if (cp[i] !== lp[i]) { rel = false; break; }
        if (!rel) continue;
        const v = JSON.stringify(norm(getAt(tree, lp)) ?? null);
        if (v !== l.last) { l.last = v; l.cb(clone(JSON.parse(v))); }
      }
    };
    // uid も送る（サーバーが本番と同じルールで読み書きを確かめる）。はじかれた書き込みは本番と同じく PERMISSION_DENIED で失敗する
    const send = (msg) => new Promise((res) => { msg.id = ++seq; msg.uid = uid; pending.set(msg.id, res); ws.send(JSON.stringify(msg)); });
    const write = (msg) => send(msg).then((r) => { if (r && r.ok === false) { const e = new Error(r.err || 'PERMISSION_DENIED'); e.code = 'PERMISSION_DENIED'; throw e; } });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.op === 'hello') {
        tree = m.tree || {}; offset = m.now - Date.now();
        // タブごとに uid を保つ（本番の匿名認証がリロード後も同じ uid になるのに合わせる）
        uid = sessionStorage.getItem('fakeUid') || m.uid; sessionStorage.setItem('fakeUid', uid);
        resolve(api);
      } else if (m.op === 'patch') {
        for (const [p, v] of Object.entries(m.changes)) tree = setAt(tree, split(p), clone(v));
        for (const p of Object.keys(m.changes)) fire(p);
      } else if (m.op === 'ack') { const r = pending.get(m.id); pending.delete(m.id); r?.(m.err ? { ok: false, err: m.err } : m.ok); }
    };
    const api = {
      get uid() { return uid; },
      TS: { '.sv': 'timestamp' },
      now: () => Date.now() + offset,
      sub(path, cb) {
        const l = { path, cb, last: undefined }; let on = true;
        // 本番と同じく、読む権限がなければ何も返さない（console.warn だけ）
        send({ op: 'canRead', path }).then((ok) => {
          if (!on) return;
          if (!ok) { console.warn('read denied', path); return; }
          listeners.add(l);
          const v = JSON.stringify(norm(getAt(tree, split(path))) ?? null); l.last = v; cb(clone(JSON.parse(v)));
        });
        return () => { on = false; listeners.delete(l); };
      },
      async get(path) { const ok = await send({ op: 'canRead', path }); if (!ok) { const e = new Error('PERMISSION_DENIED: read ' + path); throw e; } return clone(norm(getAt(tree, split(path)))); },
      set: (path, v) => { checkPath(path, 'set'); checkValue(v, path); return write({ op: 'update', base: '', changes: { [path]: v } }); },
      update: (path, obj) => { checkUpdate(path, obj); return write({ op: 'update', base: path, changes: obj }); },
      remove: (path) => { checkPath(path, 'remove'); return write({ op: 'update', base: '', changes: { [path]: null } }); },
      key: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      setIfAbsent: (path, v) => send({ op: 'setIfAbsent', path, value: v }).then((r) => r === true),
      online(path, get) { const put = () => write({ op: 'update', base: '', changes: { [path]: get() } }).catch(() => {}); send({ op: 'bye', path }); put(); return put; },
      onConnected(cb) { setTimeout(() => cb(true), 0); return () => {}; },
    };
  });
}
