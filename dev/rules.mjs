// テスト用の簡易DBで、本番と同じように database.rules.json を効かせる（読み・書き・.validate）。
// 本番だけ「権限がありません」で止まる、をテストで見つけるため。完全な再現ではないが、アプリで使う書き方は網羅する。
import { readFileSync } from 'node:fs';

const split = (p) => String(p).split('/').filter(Boolean);
const getAt = (tree, parts) => { let t = tree; for (const k of parts) { if (t == null || typeof t !== 'object') return null; t = t[k]; } return t === undefined ? null : t; };

// ルールの中で使う文字列のメソッド（Firebase 独自のもの）
if (!String.prototype.beginsWith) Object.defineProperty(String.prototype, 'beginsWith', { value(s) { return this.startsWith(s); } });
if (!String.prototype.contains) Object.defineProperty(String.prototype, 'contains', { value(s) { return this.includes(s); } });

class Snap {
  constructor(tree, parts) { this.tree = tree; this.parts = parts; }
  val() { const v = getAt(this.tree, this.parts); return v; }
  child(p) { return new Snap(this.tree, [...this.parts, ...split(p)]); }
  parent() { return new Snap(this.tree, this.parts.slice(0, -1)); }
  exists() { return getAt(this.tree, this.parts) != null; }
  hasChild(p) { return this.child(p).exists(); }
  hasChildren(ks) { const v = this.val(); if (!v || typeof v !== 'object') return false; return ks ? ks.every((k) => v[k] != null) : Object.keys(v).length > 0; }
  isString() { return typeof this.val() === 'string'; }
  isNumber() { return typeof this.val() === 'number'; }
  isBoolean() { return typeof this.val() === 'boolean'; }
  numChildren() { const v = this.val(); return v && typeof v === 'object' ? Object.keys(v).length : 0; }
}

const cache = new Map();
function evalRule(rule, ctx, vars) {
  if (rule === true || rule === false) return rule;
  const names = Object.keys(vars);
  const k = rule + '|' + names.join(',');
  let fn = cache.get(k);
  if (!fn) { fn = new Function('auth', 'root', 'data', 'newData', 'now', ...names, `return (${rule});`); cache.set(k, fn); }
  try { return fn(ctx.auth, ctx.root, ctx.data, ctx.newData, ctx.now, ...names.map((n) => vars[n])) === true; } catch { return false; }
}

export function loadRules(file) {
  const rules = JSON.parse(readFileSync(file, 'utf8')).rules;
  // パスに沿ってルールの節をたどる（固定のキー → なければ $変数）
  function walk(parts) {
    const out = [{ node: rules, depth: 0, vars: {} }];
    let node = rules; const vars = {};
    for (let i = 0; i < parts.length; i++) {
      const key = parts[i]; let next = node?.[key];
      if (!next || typeof next !== 'object' || key.startsWith('.')) {
        const w = node && Object.keys(node).find((x) => x.startsWith('$'));
        if (!w) break; next = node[w]; vars[w] = key;
      }
      node = next; out.push({ node, depth: i + 1, vars: { ...vars } });
    }
    return out;
  }
  function canRead(tree, path, uid, now) {
    const parts = split(path); const auth = uid ? { uid } : null;
    for (const { node, depth, vars } of walk(parts)) {
      if (node['.read'] === undefined) continue;
      const d = new Snap(tree, parts.slice(0, depth));
      if (evalRule(node['.read'], { auth, root: new Snap(tree, []), data: d, newData: d, now }, vars)) return true;
    }
    return false;
  }
  // changes: { 絶対パス: 新しい値 }（1回の update）。全部通れば null、だめなら理由
  function checkWrite(oldTree, newTree, changes, uid, now) {
    const auth = uid ? { uid } : null;
    for (const path of Object.keys(changes)) {
      const parts = split(path); let ok = false;
      for (const { node, depth, vars } of walk(parts)) {
        if (node['.write'] === undefined) continue;
        const pp = parts.slice(0, depth);
        if (evalRule(node['.write'], { auth, root: new Snap(oldTree, []), data: new Snap(oldTree, pp), newData: new Snap(newTree, pp), now }, vars)) { ok = true; break; }
      }
      if (!ok) return `write denied: ${path}`;
      // .validate：書いた所とその下で、新しい値がある節すべて（消す所は見ない）
      const bad = validateTree(oldTree, newTree, parts, auth, now);
      if (bad) return `validate failed: ${bad}`;
    }
    return null;
  }
  function validateTree(oldTree, newTree, parts, auth, now) {
    const steps = walk(parts);
    // 書いた所の祖先も、値が変わるので .validate を見る
    for (const { node, depth, vars } of steps) {
      if (node['.validate'] === undefined) continue;
      const pp = parts.slice(0, depth);
      if (getAt(newTree, pp) == null) continue;
      if (!evalRule(node['.validate'], { auth, root: new Snap(oldTree, []), data: new Snap(oldTree, pp), newData: new Snap(newTree, pp), now }, vars)) return pp.join('/') || '/';
    }
    const last = steps[steps.length - 1];
    if (last.depth !== parts.length) return null; // ルールの無い深さ（下に .validate は無い）
    const rec = (node, pp, vars) => {
      const v = getAt(newTree, pp);
      if (v == null || typeof v !== 'object' || !node) return null;
      for (const key of Object.keys(v)) {
        let child = node[key]; const vs = { ...vars };
        if (!child || typeof child !== 'object' || key.startsWith('.')) { const w = Object.keys(node).find((x) => x.startsWith('$')); if (!w) continue; child = node[w]; vs[w] = key; }
        const cp = [...pp, key];
        if (child['.validate'] !== undefined && getAt(newTree, cp) != null && !evalRule(child['.validate'], { auth, root: new Snap(oldTree, []), data: new Snap(oldTree, cp), newData: new Snap(newTree, cp), now }, vs)) return cp.join('/');
        const r = rec(child, cp, vs); if (r) return r;
      }
      return null;
    };
    return rec(last.node, parts, last.vars);
  }
  return { canRead, checkWrite };
}
