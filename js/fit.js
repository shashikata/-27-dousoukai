// 文字が入りきらないときに「…」で切らず、字を小さくして全部見せる（3画面共通。はしの指示）
// 対象は style.css で text-overflow: ellipsis か -webkit-line-clamp を付けた所ぜんぶ（自動で拾うので、足した所もそのまま効く）。
// 元の大きさの FLOOR まで縮めても入らなければ、折り返して全部出す
const FLOOR = 0.62; const MINPX = 9.5; // スマホ・司会で読めなくならない下限
const BOXES = '.sx-tb, .s-tl, .s-mini'; // 高さが決まっていて、中身がはみ出したら丸ごと縮める箱（大画面）
let sel = '';
function selectors() {
  const out = new Set();
  const walk = (rules) => { for (const r of rules) { if (r.style && (r.style.textOverflow === 'ellipsis' || +r.style.webkitLineClamp > 0)) out.add(r.selectorText); else if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch { /* よそのCSSは見ない */ } }
  return [...out].join(',');
}
const seen = new WeakMap(); // el → 前に合わせたときの「文字・幅」
const PROPS = ['font-size', 'white-space', 'overflow-wrap', 'text-overflow', '-webkit-line-clamp', 'line-height', 'overflow'];
const sig = (el) => `${el.textContent}|${el.clientWidth}|${innerWidth}`;
const rg = document.createRange();
// 中身の幅 ÷ 入る幅（1を超えたらはみ出し）。拡大縮小の動きの途中でも比は変わらない
function ratio(el) {
  const c = getComputedStyle(el); const b = el.getBoundingClientRect(); if (!b.width || !el.offsetWidth) return 0;
  const room = (el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)) * (b.width / el.offsetWidth);
  rg.selectNodeContents(el); let l = Infinity; let r = -Infinity; for (const x of rg.getClientRects()) if (x.width) { l = Math.min(l, x.left); r = Math.max(r, x.right); }
  return r > l && room > 0 ? (r - l) / room : 0;
}
const clamped = (el) => getComputedStyle(el).webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2;
function fitText(L) {
  for (const el of L) if (el._fit) { for (const p of PROPS) el.style.removeProperty(p); el._fit = false; }
  // 読みと書きを分けて、まとめて測る
  let work = [];
  for (const el of L) { const r = ratio(el); if (r > 1.0005 || clamped(el)) { const base = parseFloat(getComputedStyle(el).fontSize); work.push({ el, r, base, k: 1, min: Math.min(1, Math.max(FLOOR, (el.closest('.who') ? 8.2 : MINPX) / base)) }); } }
  for (let i = 0; i < 16 && work.length; i++) {
    for (const w of work) { w.k = Math.max(w.min, w.k * (w.r > 1.002 ? Math.min(0.97, 0.99 / w.r) : 0.93)); w.el.style.fontSize = `${(w.base * w.k).toFixed(2)}px`; w.el._fit = true; }
    for (const w of work) { w.r = ratio(w.el); w.bad = w.r > 1.0005 || clamped(w.el); }
    for (const w of work) if (w.bad && (w.k <= w.min || i === 15)) { // これ以上は小さくしない。折り返す
      const s = w.el.style; s.fontSize = `${(w.base * Math.max(w.min, 0.78)).toFixed(2)}px`; s.whiteSpace = 'normal'; s.overflowWrap = 'anywhere'; s.textOverflow = 'clip'; s.webkitLineClamp = 'none'; s.lineHeight = '1.2'; s.overflow = 'visible';
    }
    work = work.filter((w) => w.bad && w.k > w.min);
  }
}
const zoomKids = (box, k) => { for (const c of box.children) if (k < 1) c.style.zoom = k; else c.style.removeProperty('zoom'); };
const spill = (el) => el.scrollHeight > el.clientHeight + 2;
const bkey = (b) => `${b.textContent}|${b.clientWidth}|${b.clientHeight}|${b.scrollHeight}|${b.querySelectorAll('*').length}`;
function fitBoxes() {
  let did = false;
  const groups = new Map(); // チームの枠（.sx-tg の中）は、いちばん小さい倍率にそろえる（枠ごとに字の大きさが変わらないように）
  for (const b of document.querySelectorAll(BOXES)) { const g = b.closest('.sx-tg') || b; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
  for (const L of groups.values()) {
    if (L.every((b) => !b.clientHeight || b._k === bkey(b))) continue;
    did = true; for (const b of L) zoomKids(b, 1); for (let k = 0.93; k > 0.3 && L.some(spill); k -= 0.07) for (const b of L) zoomKids(b, k);
    for (const b of L) b._k = bkey(b);
  }
  return did;
}
// 大画面：中身が画面の高さからはみ出すときは、問題文 → 全体の順に縮める
function fitStage() {
  const st = document.getElementById('stage'); if (!st || !st.clientHeight || st._k === bkey(st)) return false;
  const qs = [...st.querySelectorAll('.s-qtext:not(.sm), .s-fillhead .s-qtext')]; /* 発表の小さい問題文は、縮めても高さが空かないので触らない */ for (const el of qs) el.style.removeProperty('font-size'); if (st._z) zoomKids(st, 1); st._z = false;
  if (spill(st)) {
    const base = qs.map((el) => parseFloat(getComputedStyle(el).fontSize));
    for (let k = 0.92; k > 0.6 && spill(st) && qs.length; k -= 0.08) qs.forEach((el, i) => { el.style.fontSize = `${(base[i] * k).toFixed(1)}px`; });
    if (!st.querySelector('.sb-table')) for (let k = 0.95; k > 0.5 && spill(st); k -= 0.05) { zoomKids(st, k); st._z = true; }
  }
  st._k = bkey(st); return true;
}
function fitAll(n = 0) {
  if (!sel) sel = selectors(); if (!sel) return;
  const L = [...document.querySelectorAll(sel)].filter((el) => el.clientWidth && el.textContent.trim() && seen.get(el) !== sig(el) && el.getBoundingClientRect().width > 0);
  if (L.length) { fitText(L); for (const el of L) { seen.set(el, sig(el)); el.style.textOverflow = 'clip'; } }
  if (document.body.classList.contains('screen') && (fitBoxes() | fitStage()) && n < 3) fitAll(n + 1); // 箱を縮めると幅が変わるので、字をもう一度合わせる
}
// 描き替えた直後は、字を縮める前の高さが一瞬短くなって、スクロールの位置が上へ飛ぶ。合わせ終わるまで前の高さを保つ
const held = new Set();
export function holdHeight(el) { const h = el.offsetHeight; if (!h) return; el.style.minHeight = `${h}px`; held.add(el); later(); }
export function fitNow() { try { fitAll(); } finally { for (const el of held) el.style.minHeight = ''; held.clear(); } }
let raf = 0;
const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fitNow(); }); };
export function startFit() {
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'open'] });
  addEventListener('resize', later); addEventListener('load', () => { sel = ''; later(); }); document.fonts?.ready.then(later);
  later();
}
