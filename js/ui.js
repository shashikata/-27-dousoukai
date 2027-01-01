// 3画面で共通の表示まわり
import { esc, arr } from './common.js?v=myce1vt4';

// その人のスマホに出す画面。司会が「始める」で配信した画面（game/assign/{pid}）。phoneFollow なら司会のモードに合わせる
export function phoneMode(game, pid) {
  const g = game || {};
  if (g.phoneFollow) return g.mode || 'lobby';
  return g.assign?.[pid] || 'lobby';
}
// 大画面の分割の形（game/screen/layout）と比率（game/screen/ratio: 1つ目の列/行の割合 0.25〜0.75）
// areas の a,b,c,d が game/screen/show の 1〜4番目。dir は比率をかける向き（col=横幅 / row=高さ / ''=均等）
export const SCR_LAYOUTS = {
  2: { lr: { n: '左右', a: ['a b'], dir: 'col' }, tb: { n: '上下', a: ['a', 'b'], dir: 'row' } },
  3: { t2b1: { n: '上2・下1', a: ['a b', 'c c'], dir: 'row' }, t1b2: { n: '上1・下2', a: ['a a', 'b c'], dir: 'row' }, l1r2: { n: '左1・右2', a: ['a b', 'a c'], dir: 'col' }, l2r1: { n: '左2・右1', a: ['a c', 'b c'], dir: 'col' }, row3: { n: '横に3つ', a: ['a b c'], dir: '' } },
  4: { g4: { n: '4分割', a: ['a b', 'c d'], dir: 'col' }, l1r3: { n: '左1・右3', a: ['a b', 'a c', 'a d'], dir: 'col' }, t1b3: { n: '上1・下3', a: ['a a a', 'b c d'], dir: 'row' }, row4: { n: '横に4つ', a: ['a b c d'], dir: '' } },
};
export function scrLayout(n, key, ratio) {
  const L = SCR_LAYOUTS[n]; if (!L) return { key: '', style: '' };
  const k = L[key] ? key : Object.keys(L)[0]; const d = L[k];
  const r = Math.min(0.75, Math.max(0.25, +ratio || 0.5));
  const nc = d.a[0].split(' ').length; const nr = d.a.length;
  const split = (cnt) => (cnt === 2 ? `${r.toFixed(2)}fr ${(1 - r).toFixed(2)}fr` : `repeat(${cnt}, 1fr)`);
  const cols = d.dir === 'col' ? split(nc) : `repeat(${nc}, 1fr)`;
  const rows = d.dir === 'row' ? split(nr) : `repeat(${nr}, 1fr)`;
  return { key: k, dir: d.dir, style: `grid-template-areas:${d.a.map((x) => `'${x}'`).join(' ')};grid-template-columns:${cols};grid-template-rows:${rows}` };
}
export const SCR_AREAS = ['a', 'b', 'c', 'd'];
export const SCREEN_NAMES = { lobby: 'ロビー', quiz: 'クイズ', bingo: 'ビンゴ', photos: '写真', vote: '投票', ranking: 'ランキング', baba: 'ババ抜き', dfg: '大富豪', word: 'ワード人狼', num: '数字ならべ' };

// 画面の「いまの状態」（司会・参加者・大画面で同じになっているかの確認用）
export function stateKey(game) {
  const g = game || {}; const m = g.mode || 'lobby';
  if (m === 'quiz' && g.q) return `quiz:${g.q.key}:${g.q.phase}`;
  if (m === 'vote') return g.vote?.key ? `vote:${g.vote.key}:${g.vote.phase}` : 'vote';
  if (m === 'word' || m === 'num') { const w = m === 'word' ? g.ww : g.nm; return w?.key ? `${m}:${w.key}:${w.phase}:${w.round || 1}` : m; }
  return m;
}

export const SHAPES = [
  { cls: 'c0', mark: '▲', name: '赤' },
  { cls: 'c1', mark: '◆', name: '青' },
  { cls: 'c2', mark: '●', name: '黄' },
  { cls: 'c3', mark: '■', name: '緑' },
];
export const TYPE_SHORT = { choice: '4択', buzzer: '早押し', free: '自由記述', own: '人ごと', majority: '多数派', minhaya: 'みんはや', relay: 'リレー', points: 'ポイント', hint: 'ヒント当て', moji: '文字を持ち寄る', uniq: 'かぶったらアウト', same: '心を1つに' };
// チームで答える問題。問題では type:'moji'|'uniq'|'same'、出すと game/q は type:'free'＋tk（答え方・締切は自由記述と同じ）
export const TK_RULE = { moji: '1人ずつ届く文字を持ち寄って、1つの言葉にしよう', uniq: 'チームで相談して、全員ちがう答えを書こう', same: '相談なし。チームで同じ答えをそろえよう' };
export const tkRule = (q) => (q.tk === 'uniq' && q.one ? 'チームで1つだけ答えよう。ほかのチームとかぶったらアウト' : q.tk === 'uniq' && q.vs ? '1人1つ答えよう。ほかのチームのだれかとかぶったらアウト' : TK_RULE[q.tk]);
// 全員の解答をチームごとに並べた一覧（game/q/board。司会が「大画面に全員の解答を出す」で書く）。○×は発表してから
export function boardHTML(q, nameOf) {
  const L = arr(q.board); const rv = q.phase === 'reveal'; const r = q.result || {}; const big = L.length === 1; const mx = Math.max(1, ...L.map((t) => arr(t.a).length));
  return `<div class="s-board ${big ? 'one' : ''}" style="--c:${big ? (mx > 20 ? 4 : mx > 10 ? 3 : 2) : L.length > 4 ? 3 : L.length};--fs:${big ? (mx > 20 ? 1.6 : 1.9) : L.length > 4 ? 1.4 : mx > 9 ? 1.5 : mx > 6 ? 1.75 : 2}vw">${L.map((t) => `<section style="--tc:${t.i == null || t.i < 0 ? 'var(--sep)' : TEAM_COLORS[t.i % 6]}">${big ? '' : `<h4>${esc(t.n)}</h4>`}<ul>${arr(t.a).map((x) => { const no = x.v == null; const hit = rv && r.gains?.[x.p] > 0; return `<li class="${no ? 'none' : !rv ? '' : hit ? 'ok' : 'ng'}"><small>${esc(nameOf(x.p))}</small><b>${no ? '−' : esc(x.v)}</b>${rv && !no ? `<i>${hit ? '○' : r.dup?.[x.p] ? 'かぶり' : '×'}</i>` : ''}</li>`; }).join('')}</ul></section>`).join('')}</div>`;
}
// 発表：チームごとの箱（game/q/result/tm）。only を渡すと、そのチームだけ
export function tkCards(q, nameOf, only) {
  const L = arr(q?.result?.tm).filter((t) => only == null || t.i === only); const mk = { ok: '○', dup: 'かぶり', ng: '×' };
  return `<div class="tkc k-${q.tk} n${Math.min(L.length, 6)}">${L.map((t) => { const a = arr(t.a); return `<section class="${t.ok ? 'ok' : 'ng'}" style="--tc:${TEAM_COLORS[t.i % 6]}"><h4><b>${esc(t.n)}</b><em>${q.tk === 'moji' ? (t.ok ? `${t.r}番` : '×') : q.tk === 'uniq' ? (q.one ? (t.ok ? '○' : arr(t.a)[0]?.s === 'dup' ? 'かぶり' : '×') : `${t.c || 0} / ${t.m}人`) : t.ok && t.c === t.m ? 'そろった' : `${t.c || 0} / ${t.m}人`}</em></h4>
    ${q.tk === 'moji' ? `<p>${t.ok ? `${esc(nameOf(t.by))} が正解` : '時間切れ'}</p>` : `<ul>${a.map((x) => `<li class="${x.s}">${esc(x.t)}${q.tk === 'uniq' ? q.one ? '' : `<small>${mk[x.s] || ''}</small>` : `<small>${x.n}人</small>`}</li>`).join('') || '<li class="ng">回答なし</li>'}</ul>`}</section>`; }).join('')}</div>`;
}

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
// 字の幅のめやす（全角1、半角0.56）。長い答えの字を縮めるのに使う
const em = (s) => [...String(s ?? '').replace(/(.)先生$/, '$1生')].reduce((w, c) => w + (/[ -~｡-ﾟ]/.test(c) ? 0.56 : 1), 0) || 1;

// クイズの制限時間の表示（司会が止めている間は残りを固定して点滅）
// data-qt の付いた要素は、描き直さなくても毎回いまの game/q から残りを計算する
export const barAttrs = (q) => `data-qt data-bar-start="${q.barStart ?? q.openedAt}" data-bar-end="${q.deadline}"`;
// リレーで1分以上なら「1:45」の形で出す（秒は付けない）
const isMS = (q) => q.type === 'relay' && q.limit >= 60;
export const secAttrs = (q) => `data-qt data-deadline="${q.deadline}"${isMS(q) ? ' data-ms="1"' : ''}`;
export const secUnit = (q) => (isMS(q) ? '' : '秒');
export const limText = (s) => (s >= 60 ? `${Math.floor(s / 60)}分${s % 60 ? `${s % 60}秒` : ''}` : `${s}秒`);
// リレーの答える順番。往復（back）なら 1→5 のあと 5→1（最後の人は続けて2回）
export const relaySeq = (q) => { const o = arr(q?.order); const s = q?.back && !q?.fill ? [...o, ...[...o].reverse()] : o; const cut = Object.keys(cutOf(q)).length; const left = (q?.nums || q?.slotN || q?.total0 || 0) - cut; return isNums(q) || (cut && left > 0 && !q.fill) ? s.slice(0, left) : s; };
// リレーで出題前に消した答え（game/q/cut/{k番号-1}: 答え）。{ 番号-1: 答え }
export const cutOf = (q) => Object.fromEntries(Object.entries(q?.cut || {}).map(([k, v]) => [+k.slice(1), v]));
// 番号を選ぶリレー（1周・往復で、答えに ①②③… と順に番号が振ってあるもの。nums＝答えの数）。決まっているのは答える人の順番だけで、どの番号に答えるかは本人が選ぶ
export const isNums = (q) => !!q?.nums && !q.fill;
export const numsOf = (accept) => { const L = arr(accept); return L.length > 1 && L.every((a, i) => { const m = /^\s*(?:([①-⑳])|(\d{1,2})[.．)）])\s*\S/.exec(String(a ?? '')); return m && (m[1] ? m[1].charCodeAt(0) - 0x245f : +m[2]) === i + 1; }) ? L.length : 0; };
// リレーの答える人のチーム（チーム戦のときだけ）。[{ i: チーム番号, n: 人数 }]
export const relayTeams = (q, T) => { const c = new Map(); if (q?.type === 'relay' && teamOn(T)) for (const p of arr(q.order)) { const t = teamAt(T, p); if (t != null) c.set(t, (c.get(t) || 0) + 1); } return [...c].map(([i, n]) => ({ i, n })); };
export const relayTeamHTML = (q, T) => relayTeams(q, T).map((x) => `<span class="rteam" style="--tc:${TEAM_COLORS[x.i % 6]}">${esc(teamName(T, x.i))}</span>`).join('');
export const relayTeamSig = (q, T) => relayTeams(q, T).map((x) => `${x.i}${teamName(T, x.i)}${x.n}`).join();
// 人のマスの上の線をチームの色にする
const tcOf = (T, p) => { const t = p == null ? null : teamAt(T, p); return t == null ? null : `--tc:${TEAM_COLORS[t % 6]}`; };
// 端まで行ったら折り返す並びの t 番目（5人なら 1→5→5→1→1→5…）
export const foldAt = (o, t) => { const n = o.length; if (!n) return null; const k = t % (2 * n); return o[k < n ? k : 2 * n - 1 - k]; };
// いま答える人。穴埋め（fill）は答えが全部出るまで、端で折り返しながら回る（turn は○の通し回数）
export const relayNow = (q) => { const o = arr(q?.order); const t = q?.turn || 0; return q?.fill ? foldAt(o, t) : relaySeq(q)[t] ?? null; };
// 穴埋めリレーの表示（大画面と司会のプレビューで共通）。上＝写真と番号つきの答えの枠、下＝座っている順の人。answers を渡すと残りの答えも開ける
export function fillHTML(q, name, { img = null, answers = null, open = false, T = null } = {}) {
  const N = q.slotN || arr(answers).length || 0; const steps = arr(q.steps); const by = {}; for (const x of steps) if (x.i != null) by[x.i] = x; const cut = cutOf(q);
  const o = arr(q.order); const now = open ? relayNow(q) : null; const miss = q.miss || {};
  const cols = img ? (N <= 6 ? 1 : N <= 14 ? 2 : 3) : (N <= 5 ? Math.max(1, N) : N <= 12 ? Math.ceil(N / 2) : Math.ceil(N / 3));
  // 答えの長さに合わせて字を小さくする（列が多いと名前が1文字しか出なくなるため）。em＝全角何文字ぶんか、vw＝1つの枠で字に使える幅
  const vw = ((img ? 41 : 90) - 1.2 * (cols - 1)) / cols - 4.4;
  const fit = (s) => { const e = em(s); return vw / e < 1.2 ? `class="two" style="--fit:${Math.max(0.9, vw / (e / 2 + 1)).toFixed(2)}vw"` : `style="--fit:${(vw / e).toFixed(2)}vw"`; }; // 長い答えは2行にして、字が小さくなりすぎないように
  const slot = (i) => cut[i] != null ? `<div class="fs cut"><span class="n">${i + 1}</span><b ${fit(bankText(cut[i]))}>${senHTML(bankText(cut[i]))}</b></div>` : `<div class="fs ${by[i] ? 'hit' : answers ? 'left' : ''}"><span class="n">${i + 1}</span><b ${fit(by[i] ? by[i].a : answers?.[i])}>${by[i] ? senHTML(by[i].a) : answers ? senHTML(answers[i]) : ''}</b></div>`; // だれが答えたかは出さない（下の人の欄に○の数が出る）
  const person = (p) => { const h = steps.filter((x) => x.pid === p).length; const m = miss[p] || 0;
    return `<div class="fp ${p === now ? 'now' : ''} ${tcOf(T, p) ? 'tmd' : ''}" style="${tcOf(T, p) || ''}"><b>${esc(name(p))}</b><span class="fo">${h ? `<i>○</i>${h}` : ''}${m ? `<i class="x">×</i>${m}` : ''}${!h && !m ? '&nbsp;' : ''}</span>${p === now ? '<small>回答中</small>' : '<small>&nbsp;</small>'}</div>`; };
  return `<div class="s-fill ${img ? 'has-img' : ''}">${img ? `<img class="f-img" src="${img}" alt="">` : ''}<div class="f-slots" style="--c:${cols};--r:${Math.ceil(N / cols)}">${Array.from({ length: N }, (_, i) => slot(i)).join('')}</div></div>
    <div class="f-people" style="--n:${o.length || 1}">${o.map(person).join('')}</div>`;
}
// リレーで × のあとの待ち時間。game/q/waitUntil（サーバー時刻）まで大画面をぼかし、司会も ○× を押せない。残りミリ秒を返す
export const RELAY_WAIT = 5000;
export const relayWait = (q, now) => Math.max(relayRest(q, now), q?.type === 'relay' && q.phase === 'open' && q.waitUntil > now ? Math.min(RELAY_WAIT, q.waitUntil - now) : 0);
// 全員がひととおり答えたあとの休憩（はしの指示）。game/q/restUntil まで。休憩ぶん deadline と barStart を後ろにずらしてあり、その間は残り時間の表示も止める
export const RELAY_REST = 10000;
export const relayRest = (q, now) => (q?.type === 'relay' && q.phase === 'open' && q.restUntil > now ? Math.min(RELAY_REST, q.restUntil - now) : 0);
// リレーの選択肢（game/q/bank。出題のときに順番をバラバラにして入る）。もう出た答えは線を引いて薄くする
// 答えの表示。うしろの「先生」は名前より小さく出す（はしの指示）
export const senHTML = (a) => esc(a ?? '').replace(/(.)先生$/, '$1<small class="sfx">先生</small>');
export const bankText = (a) => String(a ?? '').replace(/^\s*(?:[①-⑳]|\d{1,2}[.．)）])\s*/, '');
export function bankHTML(q, cls = '') {
  const L = arr(q.bank); if (!L.length || q.fill) return '';
  const used = new Set(arr(q.steps).map((x) => bankText(x.a)));
  return `<div class="bank ${cls} ${L.length > 10 ? 'many' : ''}" style="--r:${Math.ceil(L.length / (L.length > 10 ? 3 : 2))}">${L.map((a) => `<span class="${used.has(a) ? 'used' : ''}">${senHTML(a)}</span>`).join('')}</div>`;
}
// 番号を選ぶリレーの答えの枠。司会が押した番号だけ答えが開く。answers を渡すと残りの答えも（発表のとき）
const eFit = (s) => { const e = em(s); return e > 9 ? `class="two" style="--e:${(e / 2 + 1).toFixed(2)}"` : `style="--e:${e}"`; }; // 長い答えは2行
export function numsHTML(q, { answers = null } = {}) {
  if (!isNums(q)) return '';
  const by = {}; for (const x of arr(q.steps)) if (x.i != null) by[x.i] = x; const N = q.nums; const cut = cutOf(q); const c = N <= 5 ? N : N <= 10 ? 5 : N <= 18 ? 6 : 7;
  return `<div class="rnum" style="--c:${c}">${Array.from({ length: N }, (_, i) => { if (cut[i] != null) return `<div class="cut"><i>${i + 1}</i><b><span ${eFit(bankText(cut[i]))}>${senHTML(bankText(cut[i]))}</span></b></div>`; const a = by[i] ? bankText(by[i].a) : answers ? bankText(answers[i]) : ''; return `<div class="${by[i] ? 'hit' : answers ? 'left' : ''}"><i>${i + 1}</i><b><span ${eFit(a)}>${senHTML(a)}</span></b></div>`; }).join('')}</div>`;
}
// 大画面用のマス目。人数ぶんの列に分ける。往復は上の段が行き、下の段が帰り（同じ人が縦に並ぶ）。slots＝選ばれる前の空きも出す
export function relayHTML(q, name, { t = 0, steps = [], now = false, cls = '', slots = 0, T = null } = {}) {
  const o = arr(q.order); const n = Math.max(o.length, slots); const all = Array.from({ length: n }, (_, i) => o[i] || null);
  const seq = q.back ? [...all, ...[...all].reverse()] : all;
  const st = (i) => (i < t ? 'done' : now && i === t ? 'now' : '');
  const total = isNums(q) ? q.nums - Object.keys(cutOf(q)).length : seq.length; const said = (i) => (isNums(q) ? '' : steps[i]?.a || '正解'); // 番号を選ぶ形は、答えは番号の枠に出る
  const cell = (p, i) => i >= total ? '' : `<div class="${st(i)} ${p ? '' : 'blank'} ${tcOf(T, p) ? 'tmd' : ''}" style="${tcOf(T, p) || '--x:0'};grid-area:${i < n ? `${q.back ? 2 : 1}/${i + 1}` : `4/${2 * n - i}`}"><span class="n">${i < t ? '○' : isNums(q) && cls !== 'ready' ? '' : i + 1}</span><b>${p ? esc(name(p)) : '？'}</b><small style="--e:${i < t ? em(said(i)) : 3}">${i < t ? senHTML(said(i)) : now && i === t ? '回答中' : ''}</small></div>`;
  const dir = q.back ? '<p class="rl-dir" style="grid-row:1">行き →</p><p class="rl-dir back" style="grid-row:3">← 帰り</p>' : '';
  return `<div class="s-relay cols ${q.back ? 'back' : ''} ${isNums(q) && cls !== 'ready' ? 'nums' : ''} ${cls}" style="--n:${n}">${dir}${seq.map(cell).join('')}</div>`;
}
let qSrc = () => null;
export const qTimerSource = (fn) => { qSrc = fn; };

// 100msごとにカウントダウン類を更新。extra(now) も呼ぶ
export function startTicker(db, extra) {
  setInterval(() => {
    const now = db.now(); const q = qSrc(); const qNow = now + relayRest(q, now); // 休憩中はクイズの残り時間を止めて見せる
    const qp = q && q.tPause != null;
    for (const el of document.querySelectorAll('[data-qt]')) {
      if (qp) el.dataset.pause = q.tPause; else delete el.dataset.pause;
      if (q && !qp) { if (el.dataset.deadline != null) el.dataset.deadline = q.deadline; if (el.dataset.barEnd != null) { el.dataset.barEnd = q.deadline; el.dataset.barStart = q.barStart ?? q.openedAt; } }
      if (qp) el.dataset.full = q.tFull || 1;
    }
    for (const el of document.querySelectorAll('[data-deadline]')) {
      const left = el.dataset.pause != null ? +el.dataset.pause : +el.dataset.deadline - (el.dataset.qt != null ? qNow : now);
      const sec = Math.max(0, Math.ceil(left / 1000)); const r = el.dataset.ms ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : String(sec);
      if (el.textContent !== r) el.textContent = r;
    }
    for (const el of document.querySelectorAll('[data-bar-end]')) {
      const s = +el.dataset.barStart; const e = +el.dataset.barEnd;
      const f = el.dataset.pause != null ? +el.dataset.pause / (+el.dataset.full || 1) : (e - (el.dataset.qt != null ? qNow : now)) / (e - s);
      el.style.transform = `scaleX(${Math.max(0, Math.min(1, f))})`;
    }
    for (const el of document.querySelectorAll('[data-rlrest]')) { const r = relayRest(q, now); const t = r ? `休憩中　あと${Math.ceil(r / 1000)}秒で再開` : ''; if (el.textContent !== t) el.textContent = t; }
    extra?.(now);
  }, 100);
}

// 画像を長辺 max px の JPEG（dataURL）にする。limit 文字を超えたら画質を下げる
export async function shrinkImage(file, max, q, limit = 900000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('読み込めない画像')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/jpeg', q);
    for (let qq = q - 0.1; d.length > limit && qq > 0.3; qq -= 0.1) d = c.toDataURL('image/jpeg', qq);
    return d;
  } finally { URL.revokeObjectURL(url); }
}

// 問題の写真（qimg/{qid}）。出題中だけ読める。読めたら onload を呼ぶ
export function qimgLoader(db, onload) {
  const cache = new Map();
  return (qid) => {
    if (!qid) return null;
    if (cache.has(qid)) return cache.get(qid);
    cache.set(qid, null);
    db.get(`qimg/${qid}`).then((d) => { cache.set(qid, d || ''); onload(); }).catch(() => cache.delete(qid));
    return null;
  };
}

// 切り替えの動き（glass.js）の途中でマウスで押すと、中身がまだ切り抜かれていて当たらず、1回目のクリックが消える。
// 押した瞬間に動きは止まるので（glass.js の pointerdown）、その直後に同じ場所にある部品を覚えておき、離したときに代わりに押す
const TAPPABLE = 'button, a[href], label, summary, input, select, textarea, [data-act]';
let downOn = null;
const hitAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.(TAPPABLE) || null;
document.addEventListener('pointerdown', (e) => { const h = e.button > 0 ? null : hitAt(e); downOn = h && !h.contains(e.target) ? h : null; }, true);
document.addEventListener('click', (e) => {
  const h = downOn; downOn = null;
  if (!h || !e.isTrusted || h.contains(e.target) || hitAt(e) !== h) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (h.matches('input, select, textarea')) h.focus();
  h.click();
}, true);

// ---- チーム戦（game/teams = { on, n, names[], members{pid: 番号} }）----
export const TEAM_COLORS = ['#0a84ff', '#ff9f0a', '#30d158', '#ff375f', '#bf5af2', '#64d2ff'];
export const teamName = (teams, i) => arr(teams?.names)[i] || `チーム${'ABCDEF'[i] || i + 1}`;
// チーム戦が前提：切っていなくて（on !== false）、だれかがチームに入っていれば効く
export const teamOn = (T) => !!T && T.on !== false && Object.keys(T.members || {}).length > 0;
export const teamAt = (T, pid) => (teamOn(T) ? T.members?.[pid] ?? null : null);
// 運営チーム（game/teams/staff/{pid}: true）。どのチームにも入らず、ランダム・振り分けでも動かさない
export const isStaff = (T, pid) => !!T?.staff?.[pid] && T.members?.[pid] == null;
// 点数に入れない人（game/teams/bench/{pid}: チーム番号）。人数の差をならす用。チームの合計にだけ入らず、本人の点はそのまま。別のチームへ移ると効かなくなる
export const isBench = (T, pid) => T?.bench?.[pid] != null && T.bench[pid] === T.members?.[pid];
// 代表者（game/teams/reps/{チーム番号}: pid）。いまもそのチームにいる人だけ
export const teamReps = (T) => (teamOn(T) ? Array.from({ length: T.n || 2 }, (_, i) => T.reps?.[i] || null).map((p, i) => (p && T.members?.[p] === i ? p : null)) : []);
// サブリーダー（game/teams/subs/{チーム番号}: pid）
export const teamSubs = (T) => teamReps({ ...(T || {}), reps: T?.subs });
// 代表者解答の種類（qbank・game/q の rep）：true=代表者だけ / 'sub'=サブリーダーだけ / 'both'=両方
export const repPids = (T, k) => [...new Set([...(k === 'sub' ? [] : teamReps(T)), ...(k === 'sub' || k === 'both' ? teamSubs(T) : [])].filter(Boolean))];
export const repWord = (k) => (k === 'sub' ? 'サブリーダー' : k === 'both' ? '代表者とサブリーダー' : '代表者');
export function teamScores(teams, scores, force = false) {
  if (!force && !teamOn(teams)) return [];
  const n = teams.n || 2; const list = Array.from({ length: n }, (_, i) => ({ i, name: teamName(teams, i), color: TEAM_COLORS[i % 6], score: 0, members: [], cnt: 0 })); // cnt＝点数に入る人数
  for (const [pid, t] of Object.entries(teams.members || {})) if (list[t]) { list[t].members.push(pid); if (!isBench(teams, pid)) { list[t].cnt++; list[t].score += scores?.[pid] || 0; } }
  const sorted = [...list].sort((a, b) => b.score - a.score);
  for (const t of sorted) t.rank = 1 + sorted.filter((x) => x.score > t.score).length;
  return sorted;
}

// みんなで見るタイマー（game/timer = { end, total, label }）
export const fmtClock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function drawTimer(el, t, now) {
  if (!t?.end || now > t.end + 6000) { if (!el.hidden) el.hidden = true; return; }
  el.hidden = false;
  const left = t.end - now; const done = left <= 0;
  const html = `${t.label ? `<small>${esc(t.label)}</small>` : ''}<b>${done ? '終了' : fmtClock(left)}</b><i style="transform:scaleX(${Math.max(0, Math.min(1, left / (t.total || 1)))})"></i>`;
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  el.classList.toggle('low', !done && left <= 10000);
  el.classList.toggle('done', done);
}

// 終わりの時刻までの残り（settings.endTime = "21:00"、settings.showEnd = false で非表示）
export function drawEnd(el, settings, now) {
  if (!el) return;
  const endTime = settings?.endTime || '21:00';
  const t = /^(\d{1,2}):(\d{2})$/.exec(endTime);
  if (!t || settings?.showEnd === false) { if (!el.hidden) el.hidden = true; return; }
  const end = new Date(now); end.setHours(+t[1], +t[2], 0, 0);
  const left = end - now; let txt;
  if (left > 12 * 3600000 || left < -3 * 3600000) { if (!el.hidden) el.hidden = true; return; } // 当日以外は出さない
  if (left <= 0) txt = `${endTime} 終了`;
  else {
    const m = Math.ceil(left / 60000); const h = Math.floor(m / 60);
    txt = `${endTime}まで あと${h ? `${h}時間${m % 60}分` : `${m}分`}`;
  }
  // 狭い画面では「21:00まで」を隠して残りだけ出す（タイトルが切れないように）
  if (el.textContent !== txt) { const k = txt.indexOf('まで '); if (k > 0) { el.innerHTML = `<span class="endc-t">${txt.slice(0, k + 3)}</span>${txt.slice(k + 3)}`; } else el.textContent = txt; }
  el.classList.toggle('low', left > 0 && left <= 15 * 60000);
  el.hidden = false;
}

// 同じ見た目のときは描き直さない（入力中の欄が消えないように）
// nav(kind, 前のkind, sig)：描き替える直前に呼ぶ。true を返したらガラスの動き（glass.js）に任せて、ふわっとは出さない
// 最初の中身を描いた直後に呼ぶ（HTML の g-pre で隠していたのを外す。失敗の表示のときも必ず）
export const gReady = () => document.documentElement.classList.add('g-ready');
export function view(el, nav) {
  let last; let lastKind;
  const fn = (sig, html) => {
    if (sig === last) return false;
    const kind = String(sig).split(':')[0]; const anim = lastKind !== undefined && kind !== lastKind;
    const glass = nav?.(kind, lastKind, sig);
    const h = typeof html === 'function' ? html() : html; // 作る途中で失敗したら、次の描き替えでやり直せるように印は後で付ける
    last = sig; lastKind = kind;
    el.innerHTML = h;
    if (el.id === 'main' || el.id === 'stage') gReady();
    if (anim && !glass) fuwa(el);
    el.querySelector('[autofocus]')?.focus(); return true;
  };
  fn.reset = () => { last = undefined; };
  return fn;
}
// スマホ・タブレットは、ぼかし（backdrop-filter）を重ねて動かすと全面が曇って見えることがあるので使わない（html.lite）
export const LITE = matchMedia('(pointer: coarse)').matches;
if (LITE) document.documentElement.classList.add('lite');
// 画面が切り替わったときに中身をふわっと出す（同じ画面の中の細かい更新では動かさない）
export function fuwa(el) {
  if (!el) return;
  el.classList.remove('fuwa'); void el.offsetWidth; el.classList.add('fuwa');
  clearTimeout(el._fuwaT); el._fuwaT = setTimeout(() => el.classList.remove('fuwa'), 700);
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
    .filter((r) => (claims?.[r.pid] && !r.noQuiz) || scores?.[r.pid])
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

export const choiceHTML = (i, text, extra = '') => (!SHAPES[i] ? '<span class="ctext">（未設定）</span>' : `<span class="mark">${SHAPES[i].mark}</span>${text != null ? `<span class="ctext">${esc(text)}</span>` : ''}${extra}`);

// ---- 新しい版の公開に気づいたら「更新」バーを出す（GitHub Pages は HTML を10分ほどキャッシュするため） ----
(() => {
  const mine = new URL(import.meta.url).searchParams.get('v');
  if (!mine || window.top !== window) return;
  let shown = false;
  const check = async () => {
    if (shown) return;
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return;
      const { v } = await r.json(); if (!v || v === mine) return;
      shown = true;
      const bar = document.createElement('div'); bar.className = 'upd';
      bar.innerHTML = '<span>新しいバージョンがあります</span><button type="button">更新する</button>';
      bar.querySelector('button').onclick = () => { const u = new URL(location.href); u.searchParams.set('r', v); location.replace(u.href); };
      document.body.append(bar);
    } catch { /* オフライン */ }
  };
  setTimeout(check, 3000); setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();

// ---------- 開催概要（ログイン前のページ） ----------
// settings/info: { on, title, text, list }。text は1行に「項目 | 内容 | リンク（任意）」。区切りは | ｜ タブ。
// 区切りのない行は、前の項目の内容の続き（改行）になる。
export function parseInfo(text) {
  const rows = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const f = line.split(/\s*[|｜\t]\s*/).map((s) => s.trim());
    if (f.length < 2) { if (rows.length) rows[rows.length - 1].v.push(line.trim()); continue; }
    const url = f.slice(2).find((s) => /^https?:\/\//.test(s)) || (/^https?:\/\//.test(f[1]) ? f[1] : '');
    rows.push({ k: f[0], v: [f[1]], u: url });
  }
  return rows;
}
const safeURL = (u) => (/^https?:\/\//.test(u) ? u : '');
// paid/{pid}: { s: 本人, a: 管理者, img: 写真あり }。edit: 'a'（司会が管理者の欄を押せる）| 's'（本人の欄を誰でも押せる。ログインなしでOK）| ''（見るだけ）
// 支払いの期限（settings/payDue。'' は期限なし、未設定は 2026-12-31）。日本時間のその日の終わりを過ぎたら late
export function payDue(settings, now) {
  const d = settings?.payDue ?? '2026-12-31'; const t = d ? Date.parse(`${d}T24:00:00+09:00`) : NaN;
  return Number.isNaN(t) ? null : { d, label: `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, late: now >= t };
}
export const isLate = (p, due) => !!due?.late && !p?.s && !p?.a; // 本人も管理者もチェックがない人だけ
// compact: ログイン前の1画面表示（文字小さめ・参加者は2列に分ける）
export function infoHTML(info, roster, paid, { edit = '', me = null, compact = false, photo = false, due = null } = {}) {
  if (!info) return '';
  const rows = parseInfo(info.text);
  const tbl = rows.length ? `<table class="info-t">${rows.map((r) => `<tr><th>${esc(r.k)}</th><td>${r.u
    ? `<a href="${esc(safeURL(r.u))}" target="_blank" rel="noopener">${r.v.map((x) => esc(x)).join('<br>')}</a>`
    : r.v.map((x) => esc(x)).join('<br>')}</td></tr>`).join('')}</table>` : '';
  const ppl = info.list !== false ? rosterList(roster) : [];
  const box = (pid, k) => {
    const on = !!paid?.[pid]?.[k];
    if (edit === 's' && k === 's') return `<button class="pchk${on ? ' on' : ''}" data-act="pay-tap" data-pid="${esc(pid)}" aria-pressed="${on}" aria-label="本人の確認"></button>`;
    return edit === 'a' && k === 'a' ? `<button class="pchk${on ? ' on' : ''}" data-act="paid" data-pid="${esc(pid)}" aria-pressed="${on}" aria-label="管理者の確認"></button>`
      : `<span class="pchk${on ? ' on' : ''}" aria-label="${on ? '済み' : 'まだ'}"></span>`;
  };
  const pic = (pid) => (photo && paid?.[pid]?.img ? `<button class="btn sm pimg" data-act="paid-img" data-pid="${esc(pid)}">写真</button>` : '');
  const part = (list) => `<table class="info-p"><thead><tr><th>番号</th><th>名前</th><th>本人</th><th>管理者</th></tr></thead><tbody>
    ${list.map((r) => `<tr class="${paid?.[r.pid]?.s && paid?.[r.pid]?.a ? 'done' : paid?.[r.pid]?.s ? 'wait' : isLate(paid?.[r.pid], due) ? 'late' : ''}${r.pid === me ? ' me' : ''}"><td>${esc(r.no ?? '')}</td><td>${esc(r.name)}</td><td>${box(r.pid, 's')}${pic(r.pid)}</td><td>${box(r.pid, 'a')}</td></tr>`).join('')}</tbody></table>`;
  const half = compact && ppl.length > 10 ? Math.ceil(ppl.length / 2) : 0;
  const list = ppl.length ? `<div class="info-ph">費用徴収（本人確認用／管理者確認用）${due ? `<span class="due${due.late ? ' late' : ''}">期限 ${due.label}${due.late ? '　赤は期限切れ' : ''}</span>` : ''}</div><div class="info-pw${half ? ' two' : ''}">${half ? part(ppl.slice(0, half)) + part(ppl.slice(half)) : part(ppl)}</div>` : '';
  return `<section class="card info${compact ? ' compact' : ''}">${info.title ? `<h2>${esc(info.title)}</h2>` : ''}${tbl}${list}</section>`;
}

// 問題ごとの回答者の指定（game/q/only/{pid}: true。無ければ全員）。効くのは全員が答える形式だけ
// 人ごとに正解が違う問題は、問題では type:'own'、出すと game/q は type:'free'＋own:true（答え方は自由記述と同じ。正解は発表まで game に書かない）
// テスト進行（game/qtest）の架空の回答者。名簿には入れない。game/q/test が付いた問題だけに出てくる
export const DUMMIES = Array.from({ length: 7 }, (_, i) => ({ pid: `_t${i + 1}`, name: `テスト${i + 1}` }));
export const isDummy = (p) => /^_t[1-7]$/.test(p || '');
export const dummyRow = (p) => (isDummy(p) ? DUMMIES[+p.slice(2) - 1] : undefined);
export const typeName = (q) => `${q?.first ? `早押し 正解${q.first}人まで` : q?.goal && q.type === 'free' ? `ヒント 正解${q.goal}人まで` : TYPE_SHORT[q?.own ? 'own' : q?.tk || q?.type] || ''}${q?.test ? '（テスト）' : ''}`;
// 早押しで記入に移ったあと（game/q/fw）は、発表までは押された所までの問題文だけを出す
export const shownText = (q) => { const t = q?.text || ''; return q?.fw && q.readStart && q.phase !== 'reveal' ? `${t.slice(0, q.readOffset || 0)}${(q.readOffset || 0) < t.length ? '…' : ''}` : t; };
// 上から順に開くヒント（game/q/hints＝開いた分だけ、hn＝全部でいくつ）。[data-hints] の中身だけを描き替えるので、入力中の文字は消えない
export const HINT_TYPES = ['choice', 'majority', 'free', 'own', 'buzzer'];
export function fillHints(q) {
  const L = arr(q?.hints); const n = Math.max(q?.hn || 0, L.length);
  for (const el of document.querySelectorAll('[data-hints]')) {
    const k = `${q?.key}:${n}:${L.join('|')}`; if (el.dataset.h === k) continue; const same = el.dataset.n === String(L.length - 1); el.dataset.h = k; el.dataset.n = L.length;
    el.innerHTML = n ? `<ol class="hlist n${Math.min(n, 6)}">${Array.from({ length: n }, (_, i) => `<li class="${i < L.length ? 'on' : ''} ${same && i === L.length - 1 ? 'new' : ''}"><b>ヒント${i + 1}</b><span>${i < L.length ? esc(L[i]) : '？'}</span></li>`).join('')}</ol>` : '';
  }
}
export const ONLY_TYPES = ['choice', 'majority', 'free', 'own', 'buzzer', 'minhaya'];
export const onlyOf = (q) => (q?.only && ONLY_TYPES.includes(q.type) && Object.keys(q.only).length ? q.only : null);

// ---- 画面を開いているかどうか（online/{uid}/{開いた画面}: { k: 'p' 参加者 | 'h' 司会, v: 見えているか, at }。閉じる・切れると消える）
export function trackOnline(db, k) {
  const put = db.online(`online/${db.uid}/${db.key()}`, () => ({ k, v: !document.hidden, at: db.TS }));
  for (const e of ['visibilitychange', 'pageshow']) document.addEventListener(e, put);
}
// 'on' 開いている / 'away' 別のアプリ・タブ・ロック中 / 'shut' 閉じている
export function openState(online, uid, k) { const L = Object.values(online?.[uid] || {}).filter((x) => x?.k === k); return L.some((x) => x.v) ? 'on' : L.length ? 'away' : 'shut'; }
