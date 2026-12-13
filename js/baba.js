// ババ抜き：カードと進行の共通ロジック。手札は司会だけが全員分を持ち、本人は自分の分だけ読める。
// カード = 'S3' 'HT' 'DQ' 'CA' … と 'JK'（ジョーカー）。1文字目がマーク、2文字目が数字（T=10）
export const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANKS = 'A23456789TJQK';
export const isJoker = (c) => c === 'JK';
export const rankOf = (c) => (isJoker(c) ? 'JK' : c[1]);
export const rankLabel = (c) => (isJoker(c) ? 'JOKER' : c[1] === 'T' ? '10' : c[1]);
export const isRed = (c) => c[0] === 'H' || c[0] === 'D';

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// k 組のトランプ（ジョーカーは全体で1枚）。同じカードが重ならないよう、2組目からは末尾に a, b… を付ける
export function deck(k = 1) {
  const d = ['JK'];
  for (let j = 0; j < k; j++) for (const s of Object.keys(SUITS)) for (const r of RANKS) d.push(s + r + (j ? 'abcdefgh'[j - 1] : ''));
  return d;
}
// 人数から組数を決める（1人あたり配られるのが8枚くらいになるように）
export const deckCount = (n) => Math.max(1, Math.min(8, Math.round((n * 8) / 52)));
// 同じ数字の2枚を捨てる。戻り値 { hand, pairs: [[c, c], ...] }
export function dropPairs(hand) {
  const by = new Map(); const pairs = [];
  for (const c of hand) { const r = rankOf(c); if (!by.has(r)) by.set(r, []); by.get(r).push(c); }
  const keep = [];
  for (const [r, cs] of by) {
    if (r === 'JK') { keep.push(...cs); continue; }
    while (cs.length >= 2) pairs.push(cs.splice(0, 2));
    keep.push(...cs);
  }
  return { hand: shuffle(keep), pairs };
}
// 人数を size 前後のテーブルに分ける（なるべく均等）
// ordered = true なら pids の順（司会が決めた席順）のまま前から区切る
export function splitTables(pids, size, ordered = false) {
  const ps = ordered ? [...pids] : shuffle([...pids]); const n = size > 0 ? Math.max(1, Math.round(ps.length / Math.max(2, size))) : 1; // size 0 = 全員で1テーブル
  const t = Array.from({ length: n }, () => []);
  if (ordered) { let k = 0; t.forEach((x, i) => { const m = Math.floor(ps.length / n) + (i < ps.length % n ? 1 : 0); x.push(...ps.slice(k, k + m)); k += m; }); }
  else ps.forEach((p, i) => t[i % n].push(p));
  return t.filter((x) => x.length >= 2);
}
// 司会が決めた席順（order）を優先して並べる。order に無い人は後ろにランダムで
export function seatOrder(pids, order) {
  const set = new Set(pids); const head = (order || []).filter((p) => set.has(p));
  const rest = shuffle(pids.filter((p) => !head.includes(p)));
  return { list: [...head, ...rest], ordered: head.length > 0 };
}
// seats の中で、i 番目の次にまだ残っている人
export function nextActive(seats, out, pid) {
  const i = seats.indexOf(pid);
  for (let k = 1; k <= seats.length; k++) { const p = seats[(i + k) % seats.length]; if (!out?.[p]) return p; }
  return null;
}

// カードの見た目（表 / 裏）
export function cardHTML(c, cls = '') {
  if (!c) return `<span class="pc back ${cls}"></span>`;
  if (isJoker(c)) return `<span class="pc joker ${cls}"><b>JOKER</b><i>★</i></span>`;
  return `<span class="pc ${isRed(c) ? 'red' : ''} ${cls}"><b>${rankLabel(c)}</b><i>${SUITS[c[0]]}</i></span>`;
}
