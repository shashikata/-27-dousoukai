// テスト用の簡易データベースサーバー（本番では使わない）。
// 使い方: node dev/fake-server.mjs 8787  （ws パッケージが必要）
import { WebSocketServer } from 'ws';
import { loadRules } from './rules.mjs';
import { fileURLToPath } from 'node:url';
// 本番と同じ database.rules.json を効かせる（NORULES=1 で切れる）。はじいたものは標準出力に DENIED と出す
const RULES = process.env.NORULES ? null : loadRules(fileURLToPath(new URL('../database.rules.json', import.meta.url)));
const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const port = Number(process.argv[2] || 8787);
let tree = {};
const split = (p) => p.split('/').filter(Boolean);
function getAt(parts) { let t = tree; for (const k of parts) { if (t == null || typeof t !== 'object') return null; t = t[k]; } return t ?? null; }
function setAt(parts, v) {
  if (!parts.length) { tree = v ?? {}; return; }
  let t = tree;
  for (let i = 0; i < parts.length - 1; i++) { if (typeof t[parts[i]] !== 'object' || t[parts[i]] === null) t[parts[i]] = {}; t = t[parts[i]]; }
  if (v === null || v === undefined) delete t[parts.at(-1)]; else t[parts.at(-1)] = v;
}
function resolveTS(v, now) {
  if (v && typeof v === 'object') {
    if (v['.sv'] === 'timestamp') return now;
    const o = Array.isArray(v) ? [] : {};
    for (const [k, x] of Object.entries(v)) o[k] = resolveTS(x, now);
    return o;
  }
  return v;
}
const wss = new WebSocketServer({ port });
let n = 0;
const broadcast = (changes) => { const s = JSON.stringify({ op: 'patch', changes }); for (const c of wss.clients) c.send(s); };
wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ op: 'hello', tree, now: Date.now(), uid: 'u' + (++n) + Math.random().toString(36).slice(2, 6) }));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw); const now = Date.now();
    if (m.op === 'bye') { ws.on('close', () => { setAt(split(m.path), null); broadcast({ [m.path]: null }); }); ws.send(JSON.stringify({ op: 'ack', id: m.id, ok: true })); } else if (m.op === 'update') {
      const changes = {};
      for (const [p, v] of Object.entries(m.changes)) changes[[...split(m.base), ...split(p)].join('/')] = resolveTS(v, now) ?? null;
      if (RULES) {
        const old = tree; const next = clone(tree) || {};
        tree = next; for (const [p, v] of Object.entries(changes)) setAt(split(p), clone(v)); tree = old;
        const why = RULES.checkWrite(old, next, changes, m.uid, now);
        if (why) { console.log(`DENIED ${why} uid=${m.uid}`); ws.send(JSON.stringify({ op: 'ack', id: m.id, ok: false, err: `PERMISSION_DENIED: ${why}` })); return; }
      }
      for (const [p, v] of Object.entries(changes)) setAt(split(p), v);
      broadcast(changes); ws.send(JSON.stringify({ op: 'ack', id: m.id, ok: true }));
    } else if (m.op === 'canRead') {
      const ok = !RULES || RULES.canRead(tree, m.path, m.uid, now);
      if (!ok) console.log(`DENIED read ${m.path} uid=${m.uid}`);
      ws.send(JSON.stringify({ op: 'ack', id: m.id, ok }));
    } else if (m.op === 'setIfAbsent') {
      let ok = getAt(split(m.path)) == null;
      if (ok && RULES) { const next = clone(tree) || {}; const old = tree; tree = next; setAt(split(m.path), resolveTS(m.value, now)); tree = old; const why = RULES.checkWrite(old, next, { [m.path]: resolveTS(m.value, now) }, m.uid, now); if (why) { console.log(`DENIED ${why} uid=${m.uid}`); ok = false; } }
      if (ok) { const val = resolveTS(m.value, now); setAt(split(m.path), val); broadcast({ [m.path]: val }); }
      ws.send(JSON.stringify({ op: 'ack', id: m.id, ok }));
    }
  });
});
console.log('fake db on', port);
