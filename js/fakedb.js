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
    const send = (msg) => new Promise((res) => { msg.id = ++seq; pending.set(msg.id, res); ws.send(JSON.stringify(msg)); });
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
      } else if (m.op === 'ack') { pending.get(m.id)?.(m.ok); pending.delete(m.id); }
    };
    const api = {
      get uid() { return uid; },
      TS: { '.sv': 'timestamp' },
      now: () => Date.now() + offset,
      sub(path, cb) {
        const l = { path, cb, last: undefined }; listeners.add(l);
        const v = JSON.stringify(norm(getAt(tree, split(path))) ?? null); l.last = v; setTimeout(() => cb(clone(JSON.parse(v))), 0);
        return () => listeners.delete(l);
      },
      async get(path) { return clone(norm(getAt(tree, split(path)))); },
      set: (path, v) => send({ op: 'update', base: '', changes: { [path]: v } }),
      update: (path, obj) => send({ op: 'update', base: path, changes: obj }),
      remove: (path) => send({ op: 'update', base: '', changes: { [path]: null } }),
      key: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      setIfAbsent: (path, v) => send({ op: 'setIfAbsent', path, value: v }),
      onConnected(cb) { setTimeout(() => cb(true), 0); return () => {}; },
    };
  });
}
