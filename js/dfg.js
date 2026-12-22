// 大富豪：ルールの判定（司会もスマホも同じ関数で確かめる）
// 強さ 3 < 4 < … < K < A < 2 < ジョーカー。ルール：8切り・革命（4枚以上）・階段（同じマーク3枚以上の連番）・ジョーカーは何にでもなる・スペ3返し
import { isJoker } from './baba.js?v=mxymsuw9';

const ORDER = '3456789TJQKA2';
export const sv = (c) => (isJoker(c) ? 13 : ORDER.indexOf(c[1]));
export const sortHand = (h) => [...h].sort((a, b) => sv(a) - sv(b) || a.localeCompare(b));
export const TITLES = (n) => (n <= 2 ? ['大富豪', '大貧民'] : n === 3 ? ['大富豪', '平民', '大貧民'] : ['大富豪', '富豪', ...Array(n - 4).fill('平民'), '貧民', '大貧民']);

// 出すカードの形。{ kind: 'set'|'stairs', n, v: 一番弱いカードの強さ, top } か null（出せない形）
export function parse(cs) {
  const n = cs.length; if (!n) return null;
  const jk = cs.filter(isJoker).length; const nat = cs.filter((c) => !isJoker(c));
  if (!nat.length) return { kind: 'set', n, v: 13, top: 13, joker: true };
  if (nat.every((c) => c[1] === nat[0][1])) return { kind: 'set', n, v: sv(nat[0]), top: sv(nat[0]) };
  if (n < 3 || !nat.every((c) => c[0] === nat[0][0])) return null;
  const vs = nat.map(sv).sort((a, b) => a - b);
  if (vs.some((v, i) => i && v === vs[i - 1]) || vs.at(-1) > 12) return null;
  const gaps = vs.at(-1) - vs[0] + 1 - vs.length; if (gaps > jk) return null;
  // 余ったジョーカーは上に足す（上が2を超えるなら下に）
  let lo = vs[0]; let hi = vs.at(-1) + (jk - gaps);
  if (hi > 12) { lo -= hi - 12; hi = 12; }
  if (lo < 0) return null;
  return { kind: 'stairs', n, v: lo, top: hi, suit: nat[0][0] };
}
export const has8 = (cs, p) => cs.some((c) => !isJoker(c) && c[1] === '8') || (p?.kind === 'set' && p.v === 5 && !p.joker);

// f: 場のカード（配列）。戻り値はエラー文（出せるなら null）
export function check(cs, field, rev) {
  const p = parse(cs);
  if (!p) return '同じ数字か、同じマークの3枚以上の連番で出してね';
  if (!field?.length) return null;
  const f = parse(field);
  if (p.kind !== f.kind || p.n !== f.n) return `場と同じ形（${f.kind === 'stairs' ? '階段' : ''}${f.n}枚）で出してね`;
  // ジョーカー1枚にはスペードの3だけ勝てる
  if (f.joker && f.n === 1) return cs.length === 1 && cs[0] === 'S3' ? null : 'ジョーカーにはスペードの3しか勝てない';
  if (p.joker && p.n === 1) return null;
  if (rev ? p.top < f.v : p.v > f.top) return null;
  return rev ? '革命中：場より弱いカードを出してね' : '場より強いカードを出してね';
}
// 手札から出せる組み合わせが1つでもあるか（パスしか無いときの表示に使う）
export function canPlay(hand, field, rev) {
  if (!field?.length) return hand.length > 0;
  const n = field.length; const jk = hand.filter(isJoker); const nat = hand.filter((c) => !isJoker(c));
  const by = new Map(); for (const c of nat) { if (!by.has(c[1])) by.set(c[1], []); by.get(c[1]).push(c); }
  for (const cs of by.values()) for (let j = 0; j <= jk.length; j++) if (cs.length + j >= n && j <= n) { const t = [...cs.slice(0, n - j), ...jk.slice(0, j)]; if (t.length === n && !check(t, field, rev)) return true; }
  if (jk.length >= n && !check(jk.slice(0, n), field, rev)) return true;
  if (n === 1 && hand.includes('S3') && !check(['S3'], field, rev)) return true;
  if (n >= 3) {
    for (const s of 'SHDC') {
      const mine = new Map(nat.filter((c) => c[0] === s).map((c) => [sv(c), c]));
      for (let lo = 0; lo + n - 1 <= 12; lo++) {
        const t = []; let used = 0;
        for (let v = lo; v < lo + n; v++) { if (mine.has(v)) t.push(mine.get(v)); else if (used < jk.length) t.push(jk[used++]); else { t.length = 0; break; } }
        if (t.length === n && !check(t, field, rev)) return true;
      }
    }
  }
  return false;
}
