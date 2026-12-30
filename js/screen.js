// 大画面（プロジェクター用）。読むだけで、何も書き込まない。
import { initDB } from './db.js?v=my9uiv3z';
import { $, esc, arr, bingoLetter, keepAwake, normalizeAnswer } from './common.js?v=my9uiv3z';
import { relayTeamHTML, relayTeamSig, teamName, tkRule, boardHTML, tkCards, shownText, fillHints, DUMMIES, dummyRow, senHTML, repWord, teamReps, isBench, teamAt, teamOn, cutOf, bankText, gReady, relayNow as nowOf, relayRest, relaySeq, relayHTML, limText, phoneMode, SCR_LAYOUTS, scrLayout, SCR_AREAS, SHAPES, typeName, connBanner, minhayaShown, startTicker, view, ranking, rosterList, visibleDrawn, pageURL, choiceHTML, dispName, stateKey, drawTimer, drawEnd, teamScores, TEAM_COLORS, qimgLoader, fuwa, barAttrs, secAttrs, qTimerSource , onlyOf , relayNow, fillHTML, bankHTML, numsHTML, isNums, relayWait } from './ui.js?v=my9uiv3z';
qTimerSource(() => S.game?.q);
import { TITLES } from './dfg.js?v=my9uiv3z';
import { cardHTML } from './baba.js?v=my9uiv3z';
import { GlassKit } from './glass.js?v=my9uiv3z';
import { startFit } from './fit.js?v=my9uiv3z';
startFit();
import { screenHTML, startWnTicker } from './wnview.js?v=my9uiv3z';

const S = { roster: undefined, claims: undefined, game: undefined, settings: undefined, scores: undefined, bingo: undefined };
const stage = $('#stage');
// 出すものが切り替わったときだけガラスの動き。順位・写真・クイズの途中は、それぞれの演出のまま。分割の中とプレビューでは使わない
const glass = window.top !== window ? null : GlassKit({
  root: '#stage', title: '#stage .s-title, #stage .s-big', pane: '.s-cell, .sb-table, .sx-table, .sx-set, .sx-side .wx-card, .sx-side .num-board',
  light: '.sb-table, .sx-table', box: { '.s-cell': 'iframe', '.sb-table': '.sb-felt', '.sx-table': '.sx-oval' },
  text: '.s-center > *, #stage > :not(.s-center):not(:has(.s-cell, .sb-table, .sx-table)), .sx-head, .sx-prompt',
});
const OWN = ['rank', 'ph', 'open', 'bz', 'mh', 'rl', 'hn', 'pt', 'rv', 'unk'];
let scene = '';
const show = view(stage, (kind, last, sig) => {
  const sc = kind === 'word' || kind === 'num' || kind === 'dfg' ? sig.split(':').slice(0, 4).join(':') : ''; const was = scene; scene = sc;
  if (sc && kind === last && sc !== was) { if (glass) glass.go(); else fuwa(stage); return true; } // 配ったとき・場面が変わったとき
  if (!glass) return false;
  if (last !== undefined && (OWN.includes(kind) || (kind === last && kind !== 'multi'))) { glass.off(); return false; }
  glass.go(); return true;
});
let db;
try {
  db = await initDB();
} catch (e) {
  stage.innerHTML = `<div class="s-center"><p class="s-big">接続できませんでした</p><p>${esc(e.message)}</p></div>`;
  gReady();
  throw e;
}
connBanner(db);
keepAwake();
for (const k of Object.keys(S)) db.sub(k, (v) => { S[k] = v; if (k === 'game') { onAward(); onFlash(); } render(); try { tick(db.now()); } catch { /* 起動中 */ } });
startTicker(db, (now) => { if (!CHILD) { drawTimer($('#tmr'), S.game?.timer, now); drawEnd($('#endc'), S.settings, now); timerSound(now); } render(); tick(now); }); // 描き替えたあとに問題文を入れる
startWnTicker(() => db.now());

if ($('#fs')) $('#fs').onclick = () => { document.documentElement.requestFullscreen?.(); };

// ---- 効果音（WebAudioで合成。最初にどこかをクリックすると鳴るようになる） ----
let ac = null;
document.addEventListener('pointerdown', () => { try { ac ??= new AudioContext(); ac.resume(); } catch { /* 非対応 */ } });
function tone(freq, dur, { type = 'sine', vol = 0.18, at = 0, slide } = {}) {
  if (CHILD) { try { window.parent.__tone?.(freq, dur, { type, vol, at, slide }); } catch { /* 別オリジン */ } return; }
  if (!ac || ac.state !== 'running') return;
  const t0 = ac.currentTime + at; const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
const SFX = {
  ok: () => { tone(880, 0.18); tone(1318.5, 0.35, { at: 0.12 }); },
  ng: () => { tone(196, 0.45, { type: 'square', vol: 0.08, slide: 150 }); },
  tick: () => tone(1200, 0.04, { vol: 0.05 }),
  land: () => { tone(660, 0.12); tone(990, 0.3, { at: 0.08 }); },
  end: () => { for (let i = 0; i < 3; i++) tone(988, 0.2, { at: i * 0.28, vol: 0.14 }); },
};
let timerRang = null;
function timerSound(now) {
  const t = S.game?.timer;
  if (t?.end && now >= t.end && now < t.end + 1500 && timerRang !== t.end) { timerRang = t.end; SFX.end(); }
}
document.addEventListener('fullscreenchange', () => { if ($('#fs')) $('#fs').hidden = !!document.fullscreenElement; });

const nameOf = (pid) => dispName(S.roster?.[pid] ?? dummyRow(pid));
let qr = null;
const joinURL = pageURL('index.html');
import('../vendor/lib.js').then((L) => L.qrToDataURL(joinURL, { margin: 1, width: 600, errorCorrectionLevel: 'M' })).then((u) => { qr = u; show.reset(); render(); });

// ---- 大画面に出すもの：司会が game/screen/show で選んだもの（モードには連動しない）。2〜4個は分割 ----
const QS = new URLSearchParams(location.search);
const CHILD = QS.get('panel'); // 分割の1マス（iframe）として開かれた
const SOLO = QS.get('solo') === '1' || !!CHILD;
const FOLLOW = QS.get('follow') === '1'; // テスト用：モードに合わせる
export const PANELS = ['lobby', 'quiz', 'bingo', 'photos', 'vote', 'ranking', 'baba', 'dfg', 'word', 'num', 'mirror'];
function panelsOf(g) {
  if (CHILD) return [CHILD];
  if (FOLLOW || g.screen?.follow) return [g.mode || 'lobby'];
  const L = arr(g.screen?.show).filter((x) => PANELS.includes(x)).slice(0, 4);
  return L.length ? L : ['lobby'];
}
let curPanel = 'lobby';
if (CHILD) { document.body.classList.add('child'); for (const id of ['#tmr', '#endc', '#mini', '#songs']) $(id).remove(); document.querySelector('.s-btns').remove(); }
// 分割のときは各マスの音を親の AudioContext で鳴らす（iframe はクリックを受けないので）
window.__tone = (...a) => tone(...a);

function render() {
  if (S.game?.q?.set) for (const e of document.querySelectorAll('[data-qset]')) if (e.textContent !== S.game.q.set) e.textContent = S.game.q.set; // 出題中にセクションの名前が変わったら、文字だけ替える（入力中の答えを消さない）
  if (Object.values(S).some((v) => v === undefined)) return;
  document.title = `大画面 | ${S.settings?.title || '同窓会'}`;
  const g = S.game || {};
  const ps = panelsOf(g);
  stage.dataset.state = ps.length === 1 && ps[0] === (g.mode || 'lobby') ? stateKey(g) : `show:${ps.join('+')}`;
  if (!CHILD) { drawMini(g, ps); drawSongs(g); }
  if (ps.length > 1) {
    curPanel = null; drawQimg({}); drawTeamBar(g, ps);
    const f = QS.get('fake');
    show(`multi:${ps.join('+')}`, () => `<div class="s-multi n${ps.length}">${ps.map((p, i) => `<div class="s-cell c${i}" style="grid-area:${SCR_AREAS[i]}"><iframe title="${p}" src="screen.html?panel=${p}${f ? `&fake=${encodeURIComponent(f)}` : ''}"></iframe></div>`).join('')}</div>`);
    const mx = stage.querySelector('.s-multi'); const lay = scrLayout(ps.length, g.screen?.layout?.[ps.length], g.screen?.ratio?.[ps.length]);
    if (mx && mx.getAttribute('style') !== lay.style) mx.setAttribute('style', lay.style); // 形を変えても iframe は読み込み直さない
    return;
  }
  const p = ps[0]; curPanel = p;
  drawQimg(p === 'quiz' ? g : {}); drawTeamBar(g, ps);
  if (p === 'quiz') return g.q ? (renderQuiz(g.q), fillHints(g.q)) : show('quiz-idle', '<div class="s-center"><p class="s-big">クイズ</p><p class="s-sub">まもなく始まります</p></div>');
  if (p === 'vote') return renderVote(g.vote || {});
  if (p === 'bingo') return renderBingo();
  if (p === 'baba') return renderBaba(g.baba || {});
  if (p === 'dfg') return renderDfg(g.dfg || {});
  if (p === 'ranking') return renderRanking(g);
  if (p === 'photos') return renderPhotos(g.photo);
  if (p === 'word' || p === 'num') return renderWN(p, p === 'word' ? g.ww : g.nm);
  if (p === 'mirror') return renderMirror();
  return renderLobby();
}

// ---- iPhoneの画面：AirPlay の受信アプリに映った窓を、このPCのブラウザの画面共有で取り込む。
// 取り込みは一番外の大画面（分割の親）が持つので、分け方を変えても切れない。司会のプレビューでは選べない。
const PREVIEW = !CHILD && window.top !== window;
let mirStream = null;
if (!CHILD) {
  const changed = () => { render(); document.querySelectorAll('#stage iframe').forEach((f) => { try { f.contentWindow.__mirrorChanged?.(); } catch { /* 読み込み中 */ } }); };
  window.__mirror = {
    get: () => mirStream,
    async pick() {
      if (PREVIEW) return;
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window', frameRate: 30 }, audio: false, selfBrowserSurface: 'exclude', preferCurrentTab: false });
        mirStream?.getTracks().forEach((t) => t.stop());
        mirStream = s;
        s.getVideoTracks()[0]?.addEventListener('ended', () => { if (mirStream === s) { mirStream = null; changed(); } });
      } catch (e) { mirErr = e?.name === 'NotAllowedError' ? '' : String(e?.message || e); }
      changed();
    },
    stop() { mirStream?.getTracks().forEach((t) => t.stop()); mirStream = null; changed(); },
  };
} else window.__mirrorChanged = () => render();
let mirErr = '';
const mirAPI = () => { try { return (CHILD ? window.parent : window).__mirror; } catch { return null; } };
function renderMirror() {
  const M = mirAPI(); const s = M?.get?.() || null;
  const can = !!M && !PREVIEW && !!navigator.mediaDevices?.getDisplayMedia;
  show(`mirror:${s ? s.id : 'off'}:${can}:${mirErr}`, () => s
    ? '<div class="s-mirror"><video autoplay muted playsinline></video><button class="mir-stop" data-mir="stop" type="button">映すのをやめる</button></div>'
    : `<div class="s-center s-mirwait"><p class="s-big">iPhoneの画面</p>${can
      ? '<button class="btn primary mir-pick" data-mir="pick" type="button">映す窓を選ぶ</button><p class="s-sub">AirPlay の受信アプリの窓を選んでね</p>'
      : '<p class="s-sub">大画面のPCで「映す窓を選ぶ」を押してね</p>'}${mirErr ? `<p class="s-sub">${esc(mirErr)}</p>` : ''}</div>`);
  if (s) { const v = stage.querySelector('.s-mirror video'); if (v && v.srcObject !== s) { v.srcObject = s; v.play?.().catch(() => {}); } }
}
stage.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mir]'); if (!b) return;
  const M = mirAPI(); if (!M) return;
  if (b.dataset.mir === 'pick') { mirErr = ''; M.pick(); } else M.stop();
});

// ---- ワード人狼・数字ならべ（お題・数字などの秘密は出さない）
function renderWN(k, w) {
  if (!w?.key) return show(`${k}:none`, `<div class="s-center"><h1 class="s-title">${k === 'word' ? 'ワード人狼' : '数字ならべ'}</h1><p class="s-sub">まもなく始まります</p></div>`);
  const html = screenHTML(w, nameOf, db.now());
  show(`${k}:${w.key}:${w.round || 1}:${w.phase}:${w.step}:${JSON.stringify(w.done || {})}:${JSON.stringify(w.board || {})}:${w.topic}:${w.endsAt}:${w.paused}`, html);
}

// ---- 隅の小さい表示：大画面に出していない別進行のババ抜き・大富豪 ----
const mini = $('#mini'); const showMini = mini ? view(mini) : null;
function miniTables(kind, x) {
  const ts = Object.entries(x.tables).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
  return ts.map(([, t], ti) => {
    const seats = arr(t.seats); const titles = kind === 'dfg' ? TITLES(seats.length) : [];
    const ppl = seats.map((p) => {
      const r = t.out?.[p]; const c = t.counts?.[p] ?? 0;
      let tag = `${c}`; let cls = '';
      if (kind === 'baba') {
        if (t.loser === p) { tag = 'ババ'; cls = 'ng'; } else if (r) { tag = `${r}位`; cls = 'out'; } else if (t.turn === p) { tag = '引く'; cls = 'turn'; } else if (t.from === p) { cls = 'from'; }
      } else if (r) { tag = titles[r - 1]; cls = r === 1 ? 'ok' : 'out'; } else if (t.turn === p) cls = 'turn'; else if (t.passes?.[p]) { tag = 'パス'; cls = 'pass'; }
      return `<span class="mn-p ${cls}">${esc(nameOf(p))}<i>${esc(tag)}</i></span>`;
    }).join('');
    const field = kind === 'dfg' && t.turn ? arr(t.field) : [];
    const sub = !t.turn ? (kind === 'baba' && t.loser ? `おしまい・${esc(nameOf(t.loser))} さんがババ` : 'おしまい')
      : kind === 'baba' ? `${esc(nameOf(t.turn))} → ${esc(nameOf(t.from))} から引く` : `${field.length ? `場 ${field.map((c) => cardHTML(c, 'xs')).join('')}` : '場は空'}${t.rev ? '<b class="mn-rev">革命中</b>' : ''}`;
    return `<div class="mn-t ${t.turn ? '' : 'done'}"><div class="mn-th"><b>${ts.length > 1 ? `テーブル${ti + 1}` : 'テーブル'}</b><span>${sub}</span></div><div class="mn-ps">${ppl}</div></div>`;
  }).join('');
}
// 通った曲を右側に5つ。出している間は、まんなかの画面を8割に縮めて左に寄せる（重ならないように）
function drawSongs(g) {
  const el = $('#songs'); const L = g.songs?.off ? [] : arr(g.songs?.list).filter(Boolean).slice(0, 5); const sig = JSON.stringify(L);
  if (el.dataset.h === sig) return; const old = new Set([...el.querySelectorAll('li')].map((x) => x.dataset.id)); el.dataset.h = sig;
  el.hidden = !L.length; document.body.classList.toggle('songs', L.length > 0);
  el.innerHTML = L.length ? `<h2>リクエスト曲</h2><ol>${L.map((x) => `<li data-id="${esc(x.id)}" class="${old.size && !old.has(x.id) ? 'new' : ''}"><span>${esc(x.t)}</span></li>`).join('')}</ol>` : '';
}
function drawMini(g, ps) {
  if (!mini) return;
  const pos = g.screen?.pos || 'br';
  const items = [];
  for (const kind of ['baba', 'dfg']) {
    const x = g[kind];
    if (!x?.tables || ps.includes(kind)) continue;
    const first = Object.values(x.tables)[0];
    items.push(`<div class="mn-g"><div class="mn-h"><b>${kind === 'baba' ? 'ババ抜き' : '大富豪'}</b><span>${x.sep ? '別進行' : ''}${kind === 'dfg' && first?.round > 1 ? `　${first.round}回目` : ''}</span></div>${miniTables(kind, x)}</div>`);
  }
  const on = !SOLO && pos !== 'off' && items.length > 0;
  if (on && mini.hidden) setTimeout(() => fuwa(mini), 0);
  mini.hidden = !on; mini.className = `s-mini ${pos}`;
  if (on) showMini(items.join(''), items.join('')); else showMini.reset();
}

// ---- ババ抜き：テーブルごとに丸く席を並べ、引いたカードを席から席へ飛ばす ----
const babaSeen = {};
function renderBaba(b) {
  if (!b.tables) return show('baba-wait', '<div class="s-center"><p class="s-big">ババ抜き</p><p class="s-sub">まもなく配ります</p></div>');
  const ts = Object.entries(b.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
  const moves = [];
  for (const [tk, t] of ts) {
    const seen = babaSeen[`${b.key}:${tk}`];
    if (seen !== undefined && t.last && t.last.n > seen) moves.push({ tk, ...t.last });
    babaSeen[`${b.key}:${tk}`] = t.last?.n ?? 0;
  }
  const sig = `baba:${b.key}:${ts.map(([, t]) => `${t.n}.${t.turn}`).join('|')}`;
  const big = ts.some(([, t]) => arr(t.seats).length > 10);
  show(sig, () => `<div class="s-baba n${ts.length} ${big ? 'big' : ''}">${ts.map(([tk, t], ti) => {
    const seats = arr(t.seats); const n = seats.length;
    const discard = (t.total || 53) - Object.values(t.counts || {}).reduce((a, x) => a + x, 0);
    const seatHTML = seats.map((p, k) => {
      const a = Math.PI / 2 + (2 * Math.PI * k) / n; // 下から時計回り
      const [x, y] = n > 14 ? boxPos(k / n) : [50 + Math.cos(a) * (n > 10 ? 45 : ts.length > 4 ? 35 : 41), 50 + Math.sin(a) * (n > 10 ? 42 : ts.length > 4 ? 35 : 37)];
      const c = t.counts?.[p] || 0;
      const cls = [t.turn === p ? 'turn' : '', t.from === p ? 'from' : '', t.out?.[p] ? 'out' : '', t.loser === p ? 'lose' : ''].join(' ');
      const tag = t.loser === p ? '<em class="ng">ババ</em>' : t.out?.[p] ? `<em class="ok">${t.out[p]}位</em>` : t.turn === p ? '<em class="acc">引く番</em>' : t.from === p ? '<em>引かれる</em>' : `<em class="dim">${c}枚</em>`;
      return `<div class="sb-seat ${cls}" data-seat="${tk}:${p}" style="left:${x}%;top:${y}%"><div class="sb-fan">${Array.from({ length: Math.min(c, n > 10 || ts.length > 1 ? 5 : 9) }, (_, i) => `<i style="--r:${(i - (Math.min(c, n > 10 || ts.length > 1 ? 5 : 9) - 1) / 2) * 7}deg"></i>`).join('')}</div><b>${esc(nameOf(p))}</b>${tag}</div>`;
    }).join('');
    const done = !t.turn;
    return `<div class="sb-table ${done ? 'done' : ''}"><div class="sb-felt"></div>${ts.length > 1 ? `<span class="sb-no">テーブル${ti + 1}</span>` : ''}
      <div class="sb-center" data-pile="${tk}">${done ? `<p class="sb-end">${t.loser ? `${esc(nameOf(t.loser))} さんがババ` : 'おしまい'}</p>` : `<div class="sb-pile">${discard ? '<span class="pc back"></span><span class="pc back"></span>' : ''}</div><small>捨て札 ${discard}</small>${n > 10 ? `<p class="sb-who"><b>${esc(nameOf(t.turn))}</b> が <b>${esc(nameOf(t.from))}</b> から引く</p>` : ''}`}</div>
      ${seatHTML}</div>`;
  }).join('')}</div>`);
  if (moves.length) requestAnimationFrame(() => moves.forEach((m) => {
    const at = (p) => stage.querySelector(`[data-seat="${m.tk}:${p}"]`)?.getBoundingClientRect();
    sFly(at(m.from), at(m.by), null);
    if (m.pair) setTimeout(() => m.pair.forEach((c, k) => sFly(at(m.by), stage.querySelector(`[data-pile="${m.tk}"]`)?.getBoundingClientRect(), c, k * 140)), 800);
  }));
}
// ---- 大富豪 ----
const dfgSeen = {};
function renderDfg(g) {
  if (!g.tables) return show('dfg-wait', '<div class="s-center"><p class="s-big">大富豪</p><p class="s-sub">まもなく配ります</p></div>');
  const ts = Object.entries(g.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
  const moves = [];
  for (const [tk, t] of ts) {
    const k = `${g.key}:${tk}`; const seen = dfgSeen[k];
    if (seen !== undefined && t.last && t.last.n > seen) moves.push({ tk, ...t.last });
    dfgSeen[k] = t.last?.n ?? 0;
  }
  const big = ts.some(([, t]) => arr(t.seats).length > 10);
  show(`dfg:${g.key}:${ts.map(([, t]) => t.round).join()}:0:${ts.map(([, t]) => `${t.n}.${t.round}.${t.turn}`).join('|')}`, () => `<div class="s-baba dfg n${ts.length} ${big ? 'big' : ''}">${ts.map(([tk, t], ti) => {
    const seats = arr(t.seats); const n = seats.length; const titles = TITLES(n); const field = arr(t.field);
    const seatHTML = seats.map((p, k) => {
      const a = Math.PI / 2 + (2 * Math.PI * k) / n;
      const x = 50 + Math.cos(a) * (n > 10 ? 45 : ts.length > 4 ? 35 : 41); const y = 50 + Math.sin(a) * (n > 10 ? 42 : ts.length > 4 ? 35 : 37);
      const c = t.counts?.[p] || 0; const r = t.out?.[p];
      const tag = r ? `<em class="${r === 1 ? 'ok' : r === n ? 'ng' : ''}">${titles[r - 1]}</em>` : t.turn === p ? '<em class="acc">番</em>' : t.passes?.[p] ? '<em>パス</em>' : `<em class="dim">${c}枚</em>`;
      return `<div class="sb-seat ${t.turn === p ? 'turn' : ''} ${r ? 'out' : ''}" data-seat="${tk}:${p}" style="left:${x}%;top:${y}%"><div class="sb-fan">${Array.from({ length: Math.min(c, n > 10 || ts.length > 1 ? 5 : 9) }, (_, i) => `<i style="--r:${(i - (Math.min(c, n > 10 || ts.length > 1 ? 5 : 9) - 1) / 2) * 7}deg"></i>`).join('')}</div><b>${esc(nameOf(p))}</b>${tag}</div>`;
    }).join('');
    return `<div class="sb-table ${t.turn ? '' : 'done'}" data-table="${tk}"><div class="sb-felt"></div><span class="sb-no">${ts.length > 1 ? `テーブル${ti + 1}　` : ''}${t.round || 1}回目${t.rev ? '　<span class="sb-rev">革命中</span>' : ''}</span>
      <div class="sb-center" data-pile="${tk}">${t.turn ? `<div class="sb-field">${field.map((c) => cardHTML(c)).join('')}</div><small>${field.length ? esc(nameOf(t.by)) : '場は空'}</small>` : '<p class="sb-end">おしまい</p>'}</div>${seatHTML}</div>`;
  }).join('')}</div>`);
  if (moves.length) requestAnimationFrame(() => moves.forEach((m) => {
    const tb = stage.querySelector(`[data-table="${m.tk}"]`);
    const at = (p) => stage.querySelector(`[data-seat="${m.tk}:${p}"]`)?.getBoundingClientRect();
    const pile = stage.querySelector(`[data-pile="${m.tk}"]`)?.getBoundingClientRect();
    if (m.t === 'play') arr(m.cs).forEach((c, k) => sFly(at(m.by), pile, c, k * 100));
    const fl = m.eight ? '8切り！' : m.rev ? '革命！' : m.clear ? '流れた' : '';
    if (fl && tb) { const s = document.createElement('div'); s.className = 'dfg-flash'; s.textContent = fl; tb.append(s); setTimeout(() => s.remove(), 1600); }
  }));
}
function sFly(from, to, face, delay = 0) {
  if (!from || !to) return;
  const el = document.createElement('div'); el.className = 'bb-fly s';
  el.innerHTML = `<div class="bb-fly-in"><div class="f ${face ? 'front' : 'back'}" style="${face ? 'transform:none' : ''}">${cardHTML(face)}</div></div>`;
  document.body.append(el);
  const w = el.offsetWidth || 80; const h = el.offsetHeight || 112;
  const x0 = from.left + from.width / 2 - w / 2; const y0 = from.top + from.height / 2 - h / 2;
  const x1 = to.left + to.width / 2 - w / 2; const y1 = to.top + to.height / 2 - h / 2;
  el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(.6) rotate(-12deg)`, opacity: 0 },
    { transform: `translate(${x0}px, ${y0 - 20}px) scale(1) rotate(-6deg)`, opacity: 1, offset: 0.15 },
    { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 80}px) scale(1.5) rotate(4deg)`, offset: 0.55 },
    { transform: `translate(${x1}px, ${y1}px) scale(.7) rotate(0deg)`, opacity: 1, offset: 0.92 },
    { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0 },
  ], { duration: 1100, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
  setTimeout(() => el.remove(), 1100 + delay + 100);
}

// ---- 問題の写真：左に大きく出し、問題（#stage）は右に縮めて並べる ----
const qimg = qimgLoader(db, () => render());
function drawQimg(g) {
  const el = $('#qimg'); const q = g.q;
  const src = q?.img && q.phase !== 'ready' && !(q.type === 'relay' && q.fill) ? qimg(q.qid) : null; // 穴埋めリレーは写真を自分の配置の中に出す
  document.body.classList.toggle('withimg', !!src);
  if (!src) { if (!el.hidden) el.hidden = true; return; }
  if (el.getAttribute('src') !== src) el.src = src;
  el.hidden = false;
}

// ---- 投票 ----
function renderVote(v) {
  if (!v.key || v.phase === 'done') return show('vote:none', () => `<div class="s-center"><h1 class="s-title">投票</h1><p class="s-sub">まもなくお題を発表</p></div>`);
  const nClaim = Object.keys(S.claims || {}).length;
  if (v.phase !== 'reveal') {
    return show(`vote:${v.key}:${v.phase}:${v.count}`, () => `<div class="s-center pop"><p class="s-sub">投票</p><h1 class="s-vtitle">${esc(v.title)}</h1>
      <p class="s-sub">${v.phase === 'open' ? ((v.rank || 1) > 1 ? `スマホで1位〜${v.rank}位を選んで投票してね` : 'スマホで1人1票、投票してね') : '締め切り！'}</p>
      <p class="s-count">投票 <b>${v.count || 0}</b><small> / ${nClaim}人</small></p></div>`);
  }
  const top = arr(v.result?.top).slice(0, 5); const max = top[0]?.[1] || 1;
  const unit = (v.rank || 1) > 1 ? '点' : '票'; const rk = (i) => top.findIndex((x) => x[1] === top[i][1]) + 1;
  // 下の順位から1つずつ出して、1位は少しためる
  return show(`vote:${v.key}:reveal`, () => `<div class="s-vote"><p class="s-sub">投票結果</p><h1 class="s-vtitle sm">${esc(v.title)}</h1>
    ${top.length ? `<ol class="s-vres">${top.map(([p, c], i) => `<li class="r${i + 1}" style="animation-delay:${(top.length - 1 - i) * 1.1 + (i === 0 ? 1.6 : 0)}s"><span class="rk">${rk(i)}</span><span class="nm">${esc(nameOf(p))}</span><span class="bar"><i style="--w:${c / max}"></i></span><b>${c}<small>${unit}</small></b></li>`).join('')}</ol>` : '<p class="s-sub">票がありませんでした</p>'}
    <p class="s-vtotal">投票 ${v.result?.total || 0}人</p></div>`);
}

// ---- 写真上映：今映す1枚だけ読める（ルールで game/photo/id と一致するものだけ） ----
const photoCache = new Map();
function loadPhoto(id) {
  if (photoCache.has(id)) return photoCache.get(id);
  const p = { url: null }; photoCache.set(id, p);
  db.get(`photos/${id}`).then((d) => { p.url = d || ''; show.reset(); render(); }).catch(() => { p.url = ''; show.reset(); render(); });
  if (photoCache.size > 12) photoCache.delete(photoCache.keys().next().value);
  return p;
}
let photoLayers = [];
function renderPhotos(ph) {
  if (!ph?.id) {
    photoLayers = [];
    return show(`ph:none:${!!qr}:${S.settings?.photoUpload}`, () => `<div class="s-center s-ph-wait"><h1 class="s-title">懐かしの写真</h1>
      ${S.settings?.photoUpload ? `<p class="s-sub">スマホのトップ画面から写真を送ってね</p>${qr ? `<img class="s-qr sm" src="${qr}" alt="">` : ''}` : '<p class="s-sub">まもなく上映</p>'}</div>`);
  }
  const p = loadPhoto(ph.id);
  if (p.url === null) return; // 読み込み中は前の写真のまま
  const by = ph.by ? `<span class="by">${esc(ph.by)}</span>` : '';
  const cap = ph.cap ? `<span class="cap">${esc(ph.cap)}</span>` : '';
  // 直前の1枚を下に残してクロスフェード
  if (photoLayers.at(-1)?.id !== ph.id) photoLayers = [...photoLayers.slice(-1), { id: ph.id, url: p.url, at: ph.at }];
  show(`ph:${ph.id}:${ph.at}:${!!p.url}:${ph.cap}:${ph.by}`, () => `<div class="s-photos">
    ${photoLayers.map((l, i) => l.url ? `<div class="ph ${i === photoLayers.length - 1 ? 'in' : 'old'}"><img class="bg" src="${l.url}" alt=""><img class="fg" src="${l.url}" alt=""></div>` : '').join('')}
    ${p.url ? '' : '<p class="s-sub">この写真は表示できません</p>'}
    ${by || cap ? `<div class="ph-cap">${cap}${by}</div>` : ''}
    ${ph.n ? `<div class="ph-no">${ph.i + 1} / ${ph.n}</div>` : ''}</div>`);
}

// チーム戦のとき：上にチームの点数。司会が選ぶ（game/screen/teamBar：'on'=出す / 'off'=出さない / 無し=まだ選んでいない。クイズ・ビンゴ・投票だけ）
// 「出す」で分割のときは一番外に1本だけ
function drawTeamBar(g, ps) {
  const how = g.screen?.teamBar; const p = ps.length === 1 ? ps[0] : ''; const usual = ['quiz', 'bingo', 'vote'].includes(p);
  const el = $('#teamBar'); const ts = teamScores(g.teams, S.scores);
  const on = ts.length && how !== 'off' && (how === 'on' ? !CHILD : usual);
  document.body.classList.toggle('tbar', !!on && !usual && p !== 'photos'); // もともと出さない画面は、中身を少し縮めて場所を空ける
  if (!on) { if (!el.hidden) el.hidden = true; return; }
  const gn = {}; if (ps.includes('quiz') && g.q?.phase === 'reveal') for (const [pid, v] of Object.entries(g.q.result?.gains || {})) { const t = g.teams.members?.[pid]; if (t != null && !isBench(g.teams, pid)) gn[t] = (gn[t] || 0) + v; } // この問題で入った点
  const html = [...ts].sort((a, b) => a.i - b.i).map((t) => `<span class="tb" style="--tc:${t.color}"><span class="tdot"></span>${esc(t.name)}<b>${t.score}</b>${gn[t.i] ? `<em>${gn[t.i] > 0 ? '+' : ''}${gn[t.i]}</em>` : ''}</span>`).join('');
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  el.hidden = false;
}

function renderLobby() {
  const r = rosterList(S.roster); const claimed = r.filter((x) => S.claims?.[x.pid]);
  const ts = teamScores(S.game?.teams, S.scores);
  if (ts.length) {
    // チーム分けの発表：チームごとにメンバーを並べる（代表者には小さく「代表」）
    const reps = teamReps(S.game.teams);
    const list = [...ts].sort((a, b) => a.i - b.i);
    const away = r.length - claimed.length;
    return show(`lobby:teams:${!!qr}:${claimed.length}:${away}:${JSON.stringify(list.map((t) => [t.name, t.members.map((p) => nameOf(p) + !!S.claims?.[p] + isBench(S.game.teams, p) + reps.includes(p))]))}`, () => `
      <div class="s-teamlobby">
        <div class="s-tl-head"><h1 class="s-title sm">チーム分け</h1><p class="s-sub s-tl-how">${away > 0 ? `QRコードを読み取ってログイン　参加 <b>${claimed.length}</b> / ${r.length}人<br><small>ID: 06＋出席番号（3番なら 0603）　パスワード: 出席番号を2回（0303）</small>` : ''}</p>${qr ? `<img class="qr sm" src="${qr}" alt="参加用QRコード">` : ''}</div>
        <div class="s-tl-grid n${list.length}">${list.map((t, k) => `<div class="s-tl" style="--tc:${t.color};animation-delay:${k * 0.25}s">
          <h2><span class="tdot"></span>${esc(t.name)}<small>${t.members.length}人</small></h2>
          <ul class="${t.members.length > 9 ? 'many' : ''}" style="--r:${Math.ceil(t.members.length / 2)}">${t.members.map((p) => `<li class="${S.claims?.[p] ? '' : 'away'}">${esc(nameOf(p))}${reps.includes(p) ? '<small class="tl-rep">代表</small>' : ''}${isBench(S.game.teams, p) ? '<small>点数に入らない</small>' : S.claims?.[p] ? '' : '<small>未参加</small>'}</li>`).join('')}</ul></div>`).join('')}</div>
      </div>`);
  }
  show(`lobby:${S.settings?.title}:${!!qr}:${claimed.length}:${r.length}`, () => `
    <div class="s-lobby">
      <div class="s-lobby-l">
        <p class="s-sub">QRコードを読み取ってログイン<br><small>ID: 06＋出席番号（3番なら 0603）<br>パスワード: 出席番号を2回（0303）</small></p>
        <p class="s-count">参加 <b>${claimed.length}</b><small> / ${r.length}人</small></p>
      </div>
      <div class="s-lobby-r">${qr ? `<img class="qr" src="${qr}" alt="参加用QRコード">` : ''}</div>
    </div>`);
}

// 相手チームが先に消した答え（出題前にも出す）
function cutHTML(q) {
  const L = Object.values(cutOf(q)); if (!L.length && !q.cutN) return '';
  return `<div class="s-cut"><p>消した答え <b>${L.length}</b>${q.cutN ? ` / ${q.cutN}` : ''}</p><div>${L.map((a) => `<span>${esc(bankText(a))}</span>`).join('')}</div></div>`;
}
function renderQuiz(q) {
  const head = `<div class="s-qhead"><span class="s-qno">${q.set ? `<small><span data-qset>${esc(q.set)}</span>　</small>` : ''}第${q.index + 1}問<small> / ${q.total}</small></span><span class="tag t-${q.type}">${typeName(q)}</span>${relayTeamHTML(q, S.game.teams)}</div>`; const rts = relayTeamSig(q, S.game.teams);
  if (q.phase === 'ready') {
    const lineup = q.type === 'relay' ? `${rts ? `<p class="s-rteams">${relayTeamHTML(q, S.game.teams)}<span>が答えます</span></p>` : ''}${relayHTML(q, nameOf, { cls: 'ready', slots: q.runners || 0, T: S.game.teams })}<p class="s-sub">${q.fill ? `答えは${(q.slotN || 0) - Object.keys(cutOf(q)).length}個　端まで行ったら折り返し、全部出るまで　` : q.back ? `往復で${Math.min(Math.max(arr(q.order).length, q.runners || 0) * 2, isNums(q) ? q.nums - Object.keys(cutOf(q)).length : 999)}回答　` : ''}${isNums(q) ? '番号は自分で選ぶ　' : ''}制限時間 ${limText(q.limit)}</p>${cutHTML(q)}` : '';
    if (q.aloud) return show(`aloud:${q.key}`, () => `<div class="s-center pop">${q.set ? `<p class="s-sub"><span data-qset>${esc(q.set)}</span></p>` : ''}<p class="s-sub">第${q.index + 1}問</p><p class="s-qbig s-aloud">問題を読み上げます</p><p class="s-sub">読み終わったら、ここに問題が出ます</p></div>`);
    const oq = onlyOf(q); const who = oq ? Object.keys(oq).filter((p) => S.roster?.[p]) : [];
    return show(`ready:${q.key}:${rts}:${arr(q.order).join()}:${!!q.back}:${!!q.fill}:${q.slotN}:${q.limit}:${q.runners}:${who.join()}:${q.rep || ''}:${q.cutN || 0}:${Object.keys(q.cut || {}).join()}`, () => `<div class="s-center pop ${q.type === 'relay' ? 'relay-ready' : ''}">${q.set ? `<p class="s-sub"><span data-qset>${esc(q.set)}</span></p>` : ''}<p class="s-qbig">第${q.index + 1}問</p><p class="s-sub"><span class="tag t-${q.type}">${typeName(q)}</span></p>${q.tk ? `<p class="s-sub s-only">${tkRule(q)}</p>` : ''}${lineup}${who.length ? `<p class="s-sub s-only">${q.rep ? repWord(q.rep) : '答える人'}　<b>${who.length <= 8 ? who.map((p) => { const t = teamAt(S.game?.teams, p); return `${t != null ? `<span class="tdot" style="--tc:${TEAM_COLORS[t % 6]}"></span>` : ''}${esc(nameOf(p))}`; }).join('・') : `${who.length}人`}</b></p>` : ''}</div>`);
  }
  const timer = q.deadline && q.phase === 'open' ? `<div class="s-timer"><b ${secAttrs(q)}></b><div class="bar"><i ${barAttrs(q)}></i></div></div>` : '';
  const sb = {}; if (S.game?.baba?.sep) for (const t of Object.values(S.game.baba.tables || {})) if (t.turn) for (const p of arr(t.seats)) sb[p] = 1;
  const nClaim = Object.keys(S.claims || {}).filter((p) => S.roster?.[p] && !S.roster[p].noQuiz && !sb[p] && phoneMode(S.game, p) === 'quiz' && (!onlyOf(q) || onlyOf(q)[p])).length + (q.test ? DUMMIES.length : 0); // 司会画面と同じ数え方
  if (q.board && ['closed', 'judging', 'reveal'].includes(q.phase)) return show(`board:${q.key}:${q.phase}:${JSON.stringify(q.board)}:${JSON.stringify(q.result?.gains || {})}`, () => `${head}<p class="s-qtext sm">${esc(q.text)}</p>${boardHTML(q, nameOf)}`);
  if (q.phase === 'reveal') return renderReveal(q, head);
  const status = q.phase === 'closed' ? '<div class="s-status">締め切り！</div>' : q.phase === 'judging' ? '<div class="s-status">判定中…</div>' : '';
  const hb = q.hn ? '<div class="s-hints" data-hints></div>' : ''; const xl = q.hn ? '' : 'xl'; // 上から順に開くヒント
  switch (q.type) {
    case 'choice': case 'majority': {
      const ch = arr(q.choices);
      return show(`open:${q.key}:${q.phase}:${q.answeredCount}:${nClaim}`, () => `${head}<p class="s-qtext">${esc(q.text)}</p>${hb}
        <div class="s-choices n${ch.length}">${ch.map((t, i) => `<div class="s-choice ${SHAPES[i]?.cls || ''}">${choiceHTML(i, t)}</div>`).join('')}</div>
        <div class="s-foot">${timer}<div class="s-answered">回答 <b>${q.answeredCount || 0}</b> / ${nClaim}</div>${status}</div>`);
    }
    case 'free':
      if (q.tk) { const T = S.game?.teams; const tl = q.tk === 'moji' || q.one ? (teamOn(T) ? Array.from({ length: T.n || 2 }, (_, i) => ({ i, n: teamName(T, i) })).filter((t) => q.test || Object.keys(q.only || {}).some((p) => S.claims?.[p] && T.members?.[p] === t.i)) : [{ i: 0, n: '全員' }]) : [];
        return show(`tk:${q.key}:${q.phase}:${q.answeredCount}:${nClaim}:${JSON.stringify(q.ts || {})}`, () => `${head}<p class="s-qtext ${tl.length ? '' : 'xl'}">${esc(q.text)}</p><p class="s-sub s-only">${tkRule(q)}</p>${tl.length ? `${q.mojiN ? `<div class="s-mojin">${'<i></i>'.repeat(Math.min(q.mojiN, 14))}</div>` : ''}<div class="s-tkt n${tl.length}">${tl.map((t) => { const r = q.ts?.[`t${t.i}`]; return `<div class="${r ? 'ok' : ''}" style="--tc:${TEAM_COLORS[t.i % 6]}"><b>${esc(t.n)}</b><span>${r ? (q.one ? '解答ずみ' : `○ ${r}番`) : q.phase === 'open' ? '相談中' : q.one ? '解答なし' : '時間切れ'}</span></div>`; }).join('')}</div>` : ''}
          <div class="s-foot">${timer}${tl.length ? '' : `<div class="s-answered">回答 <b>${q.answeredCount || 0}</b> / ${nClaim}</div>`}${status}</div>`); }
      return show(`open:${q.key}:${q.phase}:${q.answeredCount}:${nClaim}:${q.goal || q.fw ? arr(q.queue).join() : ''}`, () => `${head}${q.fw && q.aloud ? '<p class="s-qtext xl s-heard">読み上げた所までで答えてください</p>' : `<p class="s-qtext ${xl}">${esc(shownText(q))}</p>`}${hb}${q.fw ? `<div class="s-queue">${arr(q.queue).filter((p) => q.only?.[p]).map((p, i) => `<div><span>${i + 1}</span>${esc(nameOf(p))}</div>`).join('')}</div>` : q.goal ? `<div class="s-queue mini"><p class="s-first">正解 <b>${arr(q.queue).length}</b> / ${q.goal}人</p>${arr(q.queue).map((p) => `<div class="hit"><span>○</span>${esc(nameOf(p))}</div>`).join('')}</div>` : ''}
        <div class="s-foot">${timer}<div class="s-answered">回答 <b>${q.answeredCount || 0}</b> / ${q.fw ? Object.keys(q.only || {}).length : nClaim}</div>${status}</div>`);
    case 'buzzer': {
      const done = q.fb ? {} : q.fj || {}; const queue = arr(q.queue); const more = queue.length > 10 ? queue.filter((p) => q.locked?.[p]).length : 0; const line = more ? queue.filter((p) => !q.locked?.[p]) : queue; // 押した人が多いときは、×の人は人数だけ
      const rd = !!q.readStart;
      return show(`bz:${q.key}:${queue.join()}:${q.answerer}:${JSON.stringify(q.locked || {})}:${rd}:${!!q.paused}:${!!q.acceptBuzz}:${q.first ? `${q.winUntil || ''}${!!q.fb}` : ''}:${!!q.aloud}`, () => `${head}${q.aloud ? `<p class="s-qtext xl s-heard">${q.answerer ? `${esc(nameOf(q.answerer))} さんが回答中` : q.winUntil ? '読み上げストップ' : q.fb ? '判定中…' : '問題を読み上げています<small>わかったら、途中でも押してOK</small>'}</p>` : rd ? `<p class="s-qtext xl mh"><span data-minhaya></span>${q.paused ? '' : '<i class="caret"></i>'}</p>` : `<p class="s-qtext ${xl}">${esc(q.text)}</p>`}${hb}
        <div class="s-queue">${q.first ? `<p class="s-first">正解 <b>${Object.values(done).filter(Boolean).length}</b> / ${q.first}人${q.winUntil ? `　あと <b data-deadline="${q.winUntil}">3</b> 秒 押せます` : q.acceptBuzz && !q.answerer && !q.fb && !q.aloud ? `　${queue.length ? 'まだの人は押せます' : '早押し受付中！'}` : ''}</p>` : ''}${queue.length ? line.map((p) => `<div class="${p === q.answerer ? 'now' : ''} ${q.locked?.[p] ? 'out' : done[p] ? 'hit' : ''}"><span>${queue.indexOf(p) + 1}</span>${esc(nameOf(p))}${q.locked?.[p] ? ' ×' : done[p] ? ' ○' : ''}</div>`).join('') + (more ? `<div class="out">× ${more}人</div>` : '') + (!q.first && !q.aloud && q.acceptBuzz && !q.answerer && queue.every((p) => q.locked?.[p]) ? '<p class="s-sub">まだの人は押せます</p>' : '') : (q.first ? '' : '<p class="s-sub">早押し受付中！</p>')}</div>`);
    }
    case 'minhaya': {
      const locked = Object.keys(q.locked || {});
      return show(`mh:${q.key}:${q.answerer}:${locked.join()}:${q.lastWrong?.pid}:${!!q.readStart}:${!!q.acceptBuzz}`, () => `${head}
        <p class="s-qtext xl mh"><span data-minhaya></span><i class="caret"></i></p>
        <div class="s-mhstat">
          ${q.answerer ? `<div class="s-answerer"><b>${esc(nameOf(q.answerer))}</b> さんが回答中… <span class="s-sec" data-deadline="${q.answerDeadline}"></span></div>` : q.acceptBuzz && q.readStart ? '<p class="s-sub">わかったら、途中でも押してOK</p>' : ''}
          ${q.lastWrong ? `<div class="s-wrong">× ${esc(nameOf(q.lastWrong.pid))}${/^（.*）$/.test(q.lastWrong.v || '') ? esc(q.lastWrong.v) : `「${esc(q.lastWrong.v)}」`}</div>` : ''}
          ${locked.some((p) => p !== q.lastWrong?.pid) ? `<div class="s-locked">ほかのお手つき: ${locked.filter((p) => p !== q.lastWrong?.pid).map((p) => esc(nameOf(p))).join('、')}</div>` : ''}
        </div><div class="s-countin" data-countin="${q.readStart}"></div>`);
    }
    case 'relay': {
      const seq = relaySeq(q); const t = q.turn || 0; const steps = arr(q.steps);
      if (q.fill) { const im = q.img ? qimg(q.qid) : null;
        return show(`fl:${q.key}:${rts}:${t}:${steps.length}:${steps.map((x) => x.i).join()}:${JSON.stringify(q.miss || {})}:${!!im}`, () => `<div class="s-fillhead">${head}<p class="s-qtext sm">${esc(q.text)}</p>${timer}<div class="s-answered"><b>${steps.length}</b> / ${(q.slotN || 0) - Object.keys(cutOf(q)).length}</div></div>${fillHTML(q, nameOf, { img: im, open: true, T: S.game.teams })}`); }
      return show(`rl:${q.key}:${rts}:${t}:${steps.map((x) => x.i).join()}`, () => `${head}<p class="s-qtext">${esc(q.text)}</p>${numsHTML(q)}${bankHTML(q)}
        ${relayHTML(q, nameOf, { t, steps, now: true, T: S.game.teams })}
        <div class="s-foot">${timer}<div class="s-answered"><b>${t}</b> / ${seq.length}${q.back ? '回' : '人'}</div></div>`);
    }
    case 'hint': {
      const hg = arr(q.hg); const done = q.done || {};
      return show(`hn:${q.key}:${Object.keys(done).join()}`, () => `${head}<p class="s-qtext">${esc(q.text)}</p>
        <div class="s-relay">${hg.map((x, k) => `<div class="${done[k] ? 'done' : ''}"><span class="n">${done[k] ? '○' : k + 1}</span><b>${esc(nameOf(x.g))}</b><small>${hg.length > 1 ? esc(x.n) : ''}${done[k] ? ' 正解！' : ' が当てる'}</small></div>`).join('')}</div>
        <div class="s-foot">${timer}</div>`);
    }
    case 'points':
      return show(`pt:${q.key}`, () => `${head}<p class="s-qtext xl">${esc(q.text)}</p>`);
  }
  return show(`unk:${q.key}`, head);
}

// 発表のとき、正解した人・不正解の人の名前（○×を直すと入れ替わる）
function whoHTML(q) {
  const r = q.result || {}; const ok = Object.entries(r.gains || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); const ng = Object.keys(r.who || {}).filter((p) => !(r.gains?.[p] > 0));
  const mj = q.type === 'majority'; const n = ok.length + ng.length; const sz = n <= 8 ? 2 : n <= 16 ? 1.7 : 1.45;
  const col = (c, w, L) => `<div class="${c}"><b>${w} ${L.length}人</b><p>${L.join('') || '<em class="no">なし</em>'}</p></div>`;
  return `<div class="s-who" style="--fs:${sz}vw">${col('ok', mj ? '○ 多数派' : '○ 正解', ok.map(([p, v]) => `<em>${esc(nameOf(p))}${ok.length <= 10 ? `<small>+${v}</small>` : ''}</em>`))}${col('ng', mj ? '× 少数派' : '× 不正解', ng.map((p) => `<em>${esc(nameOf(p))}</em>`))}</div>`;
}
function renderReveal(q, head) {
  const r = q.result || {};
  show(`rv:${q.key}:${q.type}:${JSON.stringify(q.result?.gains || {})}:${Object.keys(q.result?.who || {}).length}:${q.result?.winner || ''}`, () => {
    const gains = Object.entries(r.gains || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const ch = arr(q.choices); const c = arr(r.counts); const max = Math.max(1, ...c);
    let body = '';
    if (q.type === 'choice' || q.type === 'majority') {
      const correct = q.type === 'choice' ? [r.correct] : arr(r.correct);
      body = `<p class="s-qtext sm">${esc(q.text)}</p><div class="s-result">${ch.map((t, i) => `<div class="s-rrow ${SHAPES[i]?.cls || ''} ${correct.includes(i) ? 'correct' : 'dim'}">
        <div class="lbl">${choiceHTML(i, t)}</div><div class="s-rbar"><i style="--w:${(c[i] || 0) / max}"></i></div><b>${c[i] || 0}人</b></div>`).join('')}</div>`;
      body += whoHTML(q);
    } else if (q.own) { // 人ごとの正解。○の人と、×の人は正解を並べる
      const L = [...rosterList(S.roster), ...(q.test ? DUMMIES : [])].filter((x) => r.own?.[x.pid] || r.said?.[x.pid]); const n = L.length; const cols = n <= 8 ? 2 : n <= 15 ? 3 : n <= 24 ? 4 : 5;
      body = `<p class="s-qtext sm">${esc(q.text)}</p><div class="s-own" style="--c:${cols};--r:${Math.max(3, Math.ceil(n / cols))};--fs:${n <= 8 ? 2.6 : n <= 15 ? 2.2 : 1.7}vw">${L.map((x) => { const hit = r.gains?.[x.pid] > 0; const said = r.said?.[x.pid]; return `<div class="${hit ? 'ok' : said ? 'ng' : 'none'}"><i>${hit ? '○' : said ? '×' : '−'}</i><b>${esc(nameOf(x.pid))}</b><span>${!hit && said ? `<s>${esc(said)}</s> ` : ''}${esc(r.own?.[x.pid] ?? said ?? '')}</span></div>`; }).join('')}</div>
        <p class="s-sub">正解 ${gains.length}人</p>`;
    } else if (q.tk) {
      body = `<p class="s-qtext sm">${esc(q.text)}</p>${q.tk === 'moji' ? `<p class="s-answer">${esc(r.answerText || '')}</p>` : ''}${tkCards(q, nameOf)}${arr(r.more).length ? `<p class="s-sub">ほかの正解：${arr(r.more).map(esc).join('、')}${r.moreN > arr(r.more).length ? ' など' : ''}</p>` : ''}`;
    } else if (q.type === 'free') {
      body = `<p class="s-qtext sm">${esc(q.text)}</p><p class="s-answer">${senHTML(r.answerText)}</p>
        <div class="s-groups">${arr(r.groups).map((gr) => `<span class="${gr.ok ? 'ok' : 'ng'}">${gr.ok ? '○' : '×'} ${esc(gr.t)} <small>${gr.n}</small></span>`).join('')}</div>${whoHTML(q)}`;
    } else if (q.type === 'buzzer' || q.type === 'minhaya') {
      body = `<p class="s-qtext sm">${esc(q.text)}</p><p class="s-answer">${senHTML(r.answerText)}</p>${whoHTML(q)}`;
    } else if (q.type === 'hint') {
      const hg = arr(q.hg);
      body = `<p class="s-qtext sm">${esc(q.text)}</p><p class="s-answer">${senHTML(r.answerText)}</p>
        <div class="s-relay">${hg.map((x, k) => `<div class="${arr(r.ok)[k] ? 'done' : ''}"><span class="n">${arr(r.ok)[k] ? '○' : '×'}</span><b>${esc(nameOf(x.g))}</b><small>${hg.length > 1 ? esc(x.n) : ''}</small></div>`).join('')}</div>`;
    } else if (q.type === 'relay' && q.fill) {
      const im = q.img ? qimg(q.qid) : null;
      body = `<div class="s-fillhead"><p class="s-qtext sm">${esc(q.text)}</p><p class="s-answer ${r.cleared ? 'clear' : 'fail'}">${r.cleared ? 'クリア' : '時間切れ'}</p><div class="s-answered"><b>${arr(r.steps).length}</b> / ${r.total || 0}</div></div>${fillHTML({ ...q, steps: r.steps, miss: r.miss }, nameOf, { img: im, answers: arr(r.answers), T: S.game.teams })}`;
    } else if (q.type === 'relay') {
      const steps = arr(r.steps); const ct = cutOf(q); const left = arr(r.answers).filter((a, i) => ct[i] == null && !steps.some((x) => normalizeAnswer(x.a) === normalizeAnswer(a)));
      body = `<p class="s-qtext sm">${esc(q.text)}</p><p class="s-answer ${r.cleared ? 'clear' : 'fail'}">${r.cleared ? 'クリア' : '時間切れ'}</p>
        ${numsHTML({ ...q, steps }, { answers: arr(r.answers) })}${q.back || isNums(q) ? relayHTML(q, nameOf, { t: steps.length, steps, T: S.game.teams }) : `<div class="s-relay">${steps.map((x) => `<div class="done"><span class="n">○</span><b>${esc(nameOf(x.pid))}</b><small>${senHTML(x.a || '正解')}</small></div>`).join('')}</div>`}
        ${left.length && !isNums(q) ? `<p class="s-sub">ほかの答え：${left.map(senHTML).join('、')}</p>` : ''}${arr(r.fakes).length ? `<p class="s-fakes">フェイク：${arr(r.fakes).map(senHTML).join('、')}</p>` : ''}`;
    } else if (q.type === 'points') {
      body = `<p class="s-qtext sm">${esc(q.text)}</p><div class="s-award-list">${gains.map(([p, v]) => `<div><b>${esc(nameOf(p))}</b><span>+${v}点</span></div>`).join('') || '<p class="s-sub">得点なし</p>'}</div>`;
    }
    return `${head}<div class="s-reveal">${q.hn ? body.replace('</p>', '</p><div class="s-hints sm" data-hints></div>') : body}</div>`;
  });
}

// ---- ビンゴ ----
let rouletteN = 1; let wasSpinning = false;
function renderBingo() {
  const b = S.bingo || {};
  if (!b.seed) return show('bingo-wait', '<div class="s-center"><p class="s-big">ビンゴ準備中…</p></div>');
  const { list, pending } = visibleDrawn(b, db.now());
  const set = new Set(list); const last = list.at(-1);
  const winners = Object.entries(b.winners || {}).filter(([, k]) => k <= list.length).sort((a, x) => a[1] - x[1]);
  show(`bingo:${b.seed}:${list.length}:${pending}:${winners.length}:${b.reachCount}`, () => `
    <div class="s-bingo">
      <div class="s-bingo-l">
        <div class="s-ball ${pending ? 'spinning' : 'landed'}">${pending ? '<span data-roulette></span>' : last ? `<small>${bingoLetter(last)}</small><span>${last}</span>` : '<span class="muted">?</span>'}</div>
        <p class="s-sub">${list.length}個目</p>
        <div class="s-bstats"><div>リーチ <b>${pending ? '…' : b.reachCount || 0}</b>人</div><div>ビンゴ <b>${winners.length}</b>人</div></div>
        ${winners.length ? `<div class="s-bwin">${winners.slice(0, 4).map(([p, k]) => `<span>${esc(nameOf(p))}<small>${k}個目</small></span>`).join('')}${winners.length > 4 ? `<span>ほか${winners.length - 4}人</span>` : ''}</div>` : ''}
      </div>
      <div class="s-board">${'BINGO'.split('').map((L, r) => `<div class="s-brow"><b>${L}</b>${Array.from({ length: 15 }, (_, i) => r * 15 + i + 1).map((n) => `<span class="${set.has(n) ? 'hit' : ''} ${n === last && !pending ? 'new' : ''}">${n}</span>`).join('')}</div>`).join('')}</div>
    </div>`);
}

// ---- ランキング ----
function renderRanking(g) {
  const list = ranking(S.roster, S.claims, S.scores).filter((r) => r.rank <= 10).slice(0, 10);
  const ts = teamScores(g.teams, S.scores);
  const rows = (L, n) => L.map((r, i) => `<li class="r${r.rank}" style="animation-delay:${(L.length - 1 - i) * 0.7 + (r.rank === 1 ? 1.2 : 0) + n}s"><span class="rk">${r.rank}</span><span class="nm">${r.color ? `<span class="tdot" style="--tc:${r.color}"></span>` : ''}${esc(r.name)}</span><b>${r.score}<small>点</small></b></li>`).join('');
  if (!ts.length) {
    return show(`rank:${g.rankAt}:${list.map((r) => r.pid + r.score).join()}`, () => `<h1 class="s-rtitle">ランキング</h1><ol class="s-rank">${rows(list, 0)}</ol>`);
  }
  const max = Math.max(1, ...ts.map((t) => t.score));
  show(`rank:${g.rankAt}:${ts.map((t) => `${t.score}/${t.cnt}`).join()}:${list.map((r) => r.pid + r.score).join()}`, () => `<div class="s-rank2">
    <div><h1 class="s-rtitle">チーム</h1><div class="s-teams">${ts.map((t, k) => `<div class="s-team" style="--tc:${t.color};animation-delay:${(ts.length - 1 - k) * 0.8}s"><span class="rk">${t.rank}</span><span class="nm">${esc(t.name)}<small>${t.members.length}人${t.cnt < t.members.length ? `（点は${t.cnt}人分）` : ''}</small></span><span class="bar"><i style="--w:${t.score / max}"></i></span><b>${t.score}</b></div>`).join('')}</div></div>
    <div><h1 class="s-rtitle">個人</h1><ol class="s-rank sm">${rows(list.map((r) => { const tm = g.teams.members?.[r.pid]; return { ...r, color: tm != null ? TEAM_COLORS[tm % 6] : null }; }), ts.length * 0.8)}</ol></div></div>`);
}

// ---- ○×の演出 ----
let lastFlash;
function onFlash() {
  const f = S.game?.q?.flash;
  if (lastFlash === undefined) { lastFlash = f?.at ?? null; return; }
  if (!f?.at || f.at === lastFlash) return;
  lastFlash = f.at;
  if (curPanel !== 'quiz') return;
  if (db.now() - f.at > 3000) return;
  const el = $('#flash');
  el.className = ''; void el.offsetWidth;
  el.innerHTML = `<div class="mk">${f.t === 'ok' ? '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38"/></svg>' : '<svg viewBox="0 0 100 100"><path d="M22 22L78 78M78 22L22 78"/></svg>'}</div>${f.a ? `<p class="fa">${senHTML(f.a)}</p>` : `<p>${esc(nameOf(f.pid))}</p>`}`; // 番号を選ぶリレーは、開いた番号と答えを大きく
  el.className = `${f.t === 'ok' ? 'ok' : 'ng'} on${f.a ? ' ans' : ''}`;
  (f.t === 'ok' ? SFX.ok : SFX.ng)(); const resting = relayRest(S.game.q, db.now()) > 0;
  clearTimeout(onFlash.t); onFlash.t = setTimeout(() => { el.className = f.t; }, (!resting && relayWait(S.game.q, db.now())) || (f.a ? 1700 : 1300));
}

// ---- ポイント付与のお知らせ ----
let lastAward;
function onAward() {
  const a = S.game?.award;
  if (lastAward === undefined) { lastAward = a?.key ?? null; return; }
  if (!a?.key || a.key === lastAward) return;
  lastAward = a.key;
  if (CHILD) return;
  const el = $('#overlay');
  el.innerHTML = `<div class="s-award pop"><p class="pts">${a.pts > 0 ? '+' : ''}${a.pts}点</p>${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}
    <div class="names">${Object.keys(a.pids || {}).map((p) => `<span>${esc(nameOf(p))}</span>`).join('')}</div></div>`;
  el.classList.add('on');
  clearTimeout(onAward.t); onAward.t = setTimeout(() => el.classList.remove('on'), 6000);
}

// 大人数の席：円だと左右で名前が重なるので、四角の辺に沿って並べる（下の真ん中から時計回り。r は 0〜1）
const boxPos = (r) => { const W = 1; const H = 0.42; const P = 2 * (W + H); let d = r * P; const L = 4; const R = 96; const T = 7; const B = 91; const at = (a, b, t) => a + (b - a) * t;
  if (d <= W / 2) return [at(50, L, d / (W / 2)), B]; d -= W / 2; if (d <= H) return [L, at(B, T, d / H)]; d -= H; if (d <= W) return [at(L, R, d / W), T]; d -= W; if (d <= H) return [R, at(T, B, d / H)]; d -= H; return [at(R, 50, d / (W / 2)), B]; };
function tick(now) {
  const q = S.game?.q;
  const w = curPanel === 'quiz' ? relayWait(q, now) : 0; const rw = $('#rlwait'); document.body.classList.toggle('rlwait', w > 0); // リレーの不正解：3秒ぼかして待つ
  const rest = curPanel === 'quiz' && relayRest(q, now) > 0; document.body.classList.toggle('rlrest', rest); // 全員がひととおり答えたあとの休憩：10秒ぼかす
  const wt = !w ? '' : rest ? `<small>休憩</small><b>${Math.ceil(w / 1000)}</b><small>次は ${esc(nameOf(nowOf(q)))} さん</small>` : String(Math.ceil(w / 1000)); if (rw && rw._h !== wt) { rw._h = wt; rw.innerHTML = wt; }
  if (curPanel === 'quiz' && (q?.type === 'minhaya' || q?.type === 'buzzer')) {
    const t = (q.text || '').slice(0, minhayaShown(q, now));
    for (const el of document.querySelectorAll('[data-minhaya]')) if (el.textContent !== t) el.textContent = t;
    const ci = document.querySelector('[data-countin]');
    if (ci) { const s = Math.ceil((+ci.dataset.countin - now) / 1000); ci.textContent = s > 0 && q.phase === 'open' ? s : ''; }
  }
  const r = document.querySelector('[data-roulette]');
  if (r) { rouletteN = 1 + Math.floor(Math.random() * 75); r.textContent = rouletteN; SFX.tick(); wasSpinning = true; }
  else if (wasSpinning) { wasSpinning = false; SFX.land(); }
}
