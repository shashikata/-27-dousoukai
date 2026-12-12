// 3画面で共通の表示まわり
import { esc, arr } from './common.js';

export const SHAPES = [
  { cls: 'c0', mark: '▲', name: '赤' },
  { cls: 'c1', mark: '◆', name: '青' },
  { cls: 'c2', mark: '●', name: '黄' },
  { cls: 'c3', mark: '■', name: '緑' },
];
export const TYPE_SHORT = { choice: '4択', buzzer: '早押し', free: '自由記述', majority: '多数派', minhaya: 'みんはや', points: 'ポイント' };

// 接続が切れたら「再接続中…」を出す（つながる前の一瞬はちらつかないよう少し待つ）
export function connBanner(db) {
  const el = document.createElement('div');
  el.className = 'conn'; el.textContent = '再接続中…'; el.hidden = true;
  document.body.append(el);
  let t;
  db.onConnected((ok) => { clearTimeout(t); if (ok) el.hidden = true; else t = setTimeout(() => { el.hidden = false; }, 1500); });
}

export function toast(msg, ms = 2500) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}

// みんはや：いま表示している文字数
export function minhayaShown(q, now) {
  const len = (q?.text || '').length;
  if (!q?.readStart) return 0;
  const off = q.readOffset || 0;
  if (q.paused) return Math.min(len, off);
  return Math.min(len, off + Math.max(0, Math.floor(((now - q.readStart) / 1000) * (q.cps || 6))));
}

// 100msごとにカウントダウン類を更新。extra(now) も呼ぶ
export function startTicker(db, extra) {
  setInterval(() => {
    const now = db.now();
    for (const el of document.querySelectorAll('[data-deadline]')) {
      const r = String(Math.max(0, Math.ceil((+el.dataset.deadline - now) / 1000)));
      if (el.textContent !== r) el.textContent = r;
    }
    for (const el of document.querySelectorAll('[data-bar-end]')) {
      const s = +el.dataset.barStart; const e = +el.dataset.barEnd;
      el.style.transform = `scaleX(${Math.max(0, Math.min(1, (e - now) / (e - s)))})`;
    }
    extra?.(now);
  }, 100);
}

// 同じ見た目のときは描き直さない（入力中の欄が消えないように）
export function view(el) {
  let last;
  const fn = (sig, html) => { if (sig === last) return false; last = sig; el.innerHTML = typeof html === 'function' ? html() : html; el.querySelector('[autofocus]')?.focus(); return true; };
  fn.reset = () => { last = undefined; };
  return fn;
}

// ?fake= を引き継いだリンク
export function withParams(file) {
  const f = new URLSearchParams(location.search).get('fake');
  return file + (f ? `?fake=${encodeURIComponent(f)}` : '');
}
export const pageURL = (file) => new URL(withParams(file), location.href).href;

// 名簿順の一覧
export const dispName = (r) => (r ? r.nick || r.name : '');
export const rosterList = (roster) => Object.entries(roster || {}).map(([pid, r]) => ({ pid, ...r })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

// 順位（同点は同順位）。名前を確保した人と、点数を持っている人が対象
export function ranking(roster, claims, scores) {
  const list = rosterList(roster)
    .filter((r) => claims?.[r.pid] || scores?.[r.pid])
    .map((r) => ({ pid: r.pid, name: dispName(r), score: scores?.[r.pid] || 0 }))
    .sort((a, b) => b.score - a.score || 0);
  for (const r of list) r.rank = 1 + list.filter((x) => x.score > r.score).length;
  return list;
}

// ビンゴの抽選演出の長さ。スクリーンもスマホもこの時間だけ最新番号を伏せる
export const DRAW_ANIM_MS = 2600;
export function visibleDrawn(bingo, now) {
  const d = arr(bingo?.drawn);
  if (d.length && bingo.lastAt && now < bingo.lastAt + DRAW_ANIM_MS) return { list: d.slice(0, -1), pending: true };
  return { list: d, pending: false };
}

export const choiceHTML = (i, text, extra = '') => `<span class="mark">${SHAPES[i].mark}</span>${text != null ? `<span class="ctext">${esc(text)}</span>` : ''}${extra}`;
