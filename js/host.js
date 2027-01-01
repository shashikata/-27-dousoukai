// 司会画面。判定・集計・得点計算はすべてここで行う。
import { initDB } from './db.js?v=myce1vt4';
import { parse, check, has8, sortHand, TITLES } from './dfg.js?v=myce1vt4';
import { GlassKit } from './glass.js?v=myce1vt4';
import { startFit, holdHeight, fitNow } from './fit.js?v=myce1vt4';
startFit();
import { SAMPLE_QS } from './samples.js?v=myce1vt4';
import { initMemo } from './memo.js?v=myce1vt4';
import { initWN } from './wnhost.js?v=myce1vt4';
import { cardHTML, deck, deckCount, shuffle, dropPairs, splitTables, seatOrder, nextActive, isJoker, rankOf } from './baba.js?v=myce1vt4';
import { $, esc, arr, QTYPES, loginKey, normPass, idOf, passOf, pad2, normalizeAnswer, isCorrectText, isOwnRight, speedScore, bingoCard, bingoStatus, bingoLetter, keepAwake } from './common.js?v=myce1vt4';
import { payDue, isLate, DRAW_ANIM_MS, relayTeams, relayTeamHTML, TK_RULE, tkRule, HINT_TYPES, DUMMIES, isDummy, dummyRow, senHTML, trackOnline, openState, teamOn, teamAt, isStaff, isBench, teamReps, teamSubs, repPids, repWord, cutOf, gReady, relaySeq, foldAt, isNums, numsOf, relayWait, relayRest, RELAY_WAIT, RELAY_REST, secUnit, limText, SCR_LAYOUTS, scrLayout, SCR_AREAS, SHAPES, TYPE_SHORT, typeName, connBanner, toast, minhayaShown, startTicker, pageURL, withParams, rosterList, ranking, choiceHTML, dispName as pubDispName, stateKey, phoneMode, SCREEN_NAMES, drawTimer, drawEnd, teamScores, teamName, TEAM_COLORS, shrinkImage, qimgLoader , infoHTML, barAttrs, secAttrs, qTimerSource , ONLY_TYPES, onlyOf , relayNow, bankText } from './ui.js?v=myce1vt4';
qTimerSource(() => S.game?.q);

const S = { admins: undefined, settings: null, roster: null, claims: null, qbank: null, game: null, scores: null, bingo: null, invites: null, secrets: null, results: null, answers: {}, buzz: {} };
let db;
const main = $('#main');

try {
  db = await initDB();
} catch (e) {
  main.innerHTML = `<div class="card error">接続できませんでした<br><small>${esc(e.message)}</small></div>`;
  gReady();
  throw e;
}
connBanner(db);
const wn = initWN({ destBar: (k) => destBar(k, false), db, S, toast, render: () => renderRun(), nameOf: (p) => nameOf(p), pubName: (p) => pubName(p), claimed: () => rosterList(S.roster).filter((r) => S.claims?.[r.pid]).map((r) => r.pid), isDriver: () => S.game?.driver === db.uid, driverNote: () => (S.game?.driver === db.uid ? '<p class="drv ok">進行はこの端末がしてる（この画面を閉じないでね）</p>' : '<div class="drv ng"><span>進行を別の司会端末がしてる。その端末が閉じてると、自動で進まへん</span><button class="btn sm primary" data-act="take-driver">この端末で進行する</button></div>') });

// ---------- 司会者の登録 ----------
let started = false;
db.sub('admins', (a) => {
  S.admins = a;
  if (a?.[db.uid]) { if (!started) startAdmin(); else renderSettings(); } else if (!started) showLogin(); else { location.reload(); return; } // ほかの司会に登録を消された
  gReady();
});

function showLogin() {
  if (!S.admins) {
    main.innerHTML = `<div class="card center">
      <h2>司会者の登録</h2>
      <p>まだ司会者がいません。この端末を最初の司会者にしますか？</p>
      <button class="btn primary big" id="becomeAdmin">この端末を司会者にする</button></div>`;
    $('#becomeAdmin').onclick = () => db.set(`admins/${db.uid}`, true).catch((e) => toast('登録できませんでした: ' + e.message));
  } else {
    main.innerHTML = `<form class="card center" id="inviteForm">
      <h2>司会者の登録</h2>
      <p>ほかの司会者の画面（設定 → 司会者を追加）で出した6文字のコードを入れてね。</p>
      <input id="inviteCode" maxlength="6" autocomplete="off" autocapitalize="characters" class="codein" placeholder="ABC123">
      <button class="btn primary big">登録</button></form>`;
    $('#inviteForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const code = $('#inviteCode').value.trim().toUpperCase();
      if (!code) return;
      try {
        await db.set(`admins/${db.uid}`, code);
        await db.remove(`adminInvites/${code}`).catch(() => {});
      } catch { toast('コードが違うか、使えません'); }
    };
  }
}

// ---------- 起動 ----------
let currentRk = null; let unsubA = null; let unsubB = null; const loaded = {};
let ansIn = false; let buzzIn = false; // この問題の回答・早押しを読み終えたか
// 読み込み直した直後は、点数や回答が届く前に採点しない（届く前に採点すると、点が上書きされたり正解が時間切れ扱いになる）
const quizReady = () => !!(loaded.scores && loaded.qbank && loaded.results && loaded.roster && loaded.claims && ansIn && buzzIn);
const WIDE = matchMedia('(min-width: 1200px)');
function openWide() { if (WIDE.matches) for (const d of document.querySelectorAll('details.wide-open')) d.open = true; }
// 右の列：上のボタンで下の中身だけ切り替える（この端末に覚える）
// 画面の切り替えのガラスの動き（glass.js）。動かすのはタブ・モード・場面・右の列の切り替え
const glassTab = GlassKit({ root: '#tabBody', title: '#brand', pane: '.card, #modebar, #modebar2:not(.closed), #runPanel, #runPanel2, #deliverPanel', text: '#modebar2.closed, #memoList > :not(.card)', box: { '#runPanel': '.card', '#runPanel2': '.card', '#deliverPanel': '.card' }, tap: '#tabs button' });
const glassMode = GlassKit({ root: '.run-grid', title: '#modebar .on', pane: '#runPanel, #runPanel2, #modebar2:not(.closed), .st.chg', text: '#modebar2.closed', box: { '#runPanel': '.card', '#runPanel2': '.card' }, tap: '#modebar button, #runPanel .btn', open: false });
const glassSide = GlassKit({ root: '.side-card', title: '#sideTabs .on', pane: '.side-pane', tap: '#sideTabs button', open: false });
// 場面（クイズの段階・投票・ワード人狼など）が変わったパネルだけを動かす
const glassScene = ['#runPanel', '#runPanel2'].map((pane) => GlassKit({ root: '.run-main', title: pane, pane, box: { [pane]: '.card' }, tap: `${pane} .btn`, open: false }));
const glassQz = GlassKit({ root: '.qz-left', title: '#qzRun', pane: '#qzRun', box: { '#qzRun': '.card' }, tap: '#qzRun .btn, #qList .btn', open: false });
function sceneOf(m) {
  const g = S.game || {}; const ks = {
    quiz: () => [g.q?.key, g.q?.phase], vote: () => [g.vote?.key, g.vote?.phase], bingo: () => [S.bingo?.seed],
    word: () => [g.ww?.key, g.ww?.phase, g.ww?.round], num: () => [g.nm?.key, g.nm?.phase, g.nm?.round],
    baba: () => [g.baba?.key], dfg: () => [g.dfg?.key, ...Object.values(g.dfg?.tables || {}).map((t) => t.round || 1)],
  }[m];
  return `${m}:${ks ? ks().map((x) => x ?? '').join(':') : ''}`;
}
let sideSel = localStorage.getItem('hostSide') || 'screen';
function showSide(name) {
  if (name) { sideSel = name; localStorage.setItem('hostSide', name); }
  let cur = $(`#sideTabs [data-side="${sideSel}"]`); if (!cur || cur.hidden) { cur = $('#sideTabs [data-side="screen"]'); }
  const k = cur.dataset.side;
  for (const b of document.querySelectorAll('#sideTabs button')) { b.classList.toggle('on', b === cur); b.setAttribute('aria-selected', b === cur); }
  for (const p of document.querySelectorAll('.side-pane')) { p.hidden = p.dataset.pane !== k; }
}
document.querySelector('#sideJump').addEventListener('click', (e) => { const b = e.target.closest('[data-jump]'); if (!b) return; showSide(b.dataset.jump); $('.side-card').scrollIntoView({ block: 'start' }); });
$('#sideTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-side]'); if (b) { if (b.dataset.side !== sideSel) glassSide.go(); showSide(b.dataset.side); } });
showSide();
WIDE.addEventListener?.('change', openWide);
// Firebase のルールが古いと、新しい機能の書き込みが全部はじかれる。起動時に確かめて、古ければ上に大きく出す
async function checkRules() {
  const paths = ['babaAct', 'babaHands', 'dfgAct', 'dfgHands', 'memos', 'memoFiles', 'memoThumbs', 'results', 'hintWord', 'qimg', 'ballots', 'voteLog', 'wwSec', 'wwAct', 'nmSec', 'nmAct', 'wnUndo', 'wnWords', 'paid', 'paidImg', 'songs', 'online', 'adminInfo'];
  const ng = [];
  for (const p of paths) { try { await db.set(`${p}/_rulecheck`, null); } catch (e) { if (/permission|denied/i.test(String(e?.message || e))) ng.push(p); } }
  if (!ng.length) return;
  const el = document.createElement('div'); el.className = 'rule-warn';
  el.innerHTML = `<b>Firebase のルールが古いままです</b>（${ng.join('・')} が書けない）。ババ抜き・大富豪・メモなどが動きません（online・adminInfo だけなら、画面を開いてるかの表示と端末の名前が出ないだけ）。<br>
    <a href="https://raw.githubusercontent.com/shashikata/-27-dousoukai/main/database.rules.json" target="_blank" rel="noopener">① ここを全部コピー</a>　<a href="https://console.firebase.google.com/project/dousoukai-d748e/database/dousoukai-d748e-default-rtdb/rules" target="_blank" rel="noopener">② ここに貼って「公開」</a>　→ この画面を更新`;
  document.body.prepend(el);
}
function startAdmin() {
  started = true;
  if (!new URLSearchParams(location.search).get('fake')) checkRules();
  openWide();
  keepAwake();
  main.hidden = true;
  $('#tabs').hidden = false;
  showTab('run'); $('#qLineBox').open = localStorage.getItem('hostQLine') === '1'; $('#qLineBox').addEventListener('toggle', (e) => localStorage.setItem('hostQLine', e.target.open ? '1' : ''));
  const subs = { settings: 'settings', roster: 'roster', claims: 'claims', qbank: 'qbank', game: 'game', scores: 'scores', bingo: 'bingo', invites: 'adminInvites', online: 'online', adminInfo: 'adminInfo', secrets: 'secrets', results: 'results', voteLog: 'voteLog', photoThumbs: 'photoThumbs', photoMeta: 'photoMeta' };
  let songSeen = null; // 届いたら知らせる（開いたときに既にある分は知らせない）
  db.sub('songs', (v) => {
    SONGS = v || {}; const l = songList();
    if (songSeen) { const n = l.filter((x) => !songSeen.has(x.id) && !x.st); if (n.length) toast(`曲のリクエスト：${nameOf(n[0].pid)}「${n[0].t}」`, 4000); }
    songSeen = new Set(l.map((x) => x.id)); songsIn = true; syncSongs(); renderSongs();
  });
  db.sub('paid', (v) => { PAID = v || {}; renderPaid(); });
  for (const [k, path] of Object.entries(subs)) {
    db.sub(path, (v) => {
      const first = !loaded[k]; S[k] = v; loaded[k] = true;
      if (k === 'game' && first && v?.mode === 'quiz' && !$('#tab-run').hidden) showTab('qbank'); // クイズの途中で読み込み直した
      if (k === 'game') { syncSongs(); const o = $('#songPanel [data-songscr]'); if (o) o.checked = !v?.songs?.off; watchRound(); watchVote(); watchBaba(); watchDfg(); wn.watch(); }
      onChange(k);
    });
  }
  trackOnline(db, 'h'); db.update(`adminInfo/${db.uid}`, { ua: deviceName(), at: db.TS }).catch(() => {});
  startTicker(db, tick);
  initMemo(db);
  // 司会の画面が裏のタブ（大画面を前に出してる等）だと、ブラウザがタイマーを1分に1回まで落とす。
  // 処理が止まらんように、タイマーは Worker で回す（Worker のタイマーは落とされへん）。使えなければ普通のタイマー
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 150);'], { type: 'text/javascript' })));
    w.onmessage = () => { try { drive(); } catch (e) { console.error(e); } };
  } catch { setInterval(drive, 150); }
}

let rawA = {}; let rawB = {};
function watchRound() {
  const rk = S.game?.q?.key || null;
  if (rk === currentRk) return;
  currentRk = rk; unsubA?.(); unsubB?.(); S.answers = {}; S.buzz = {}; rawA = {}; rawB = {}; ansIn = false; buzzIn = false; pendingSince = null;
  if (rk) {
    unsubA = db.sub(`answers/${rk}`, (v) => { if (rk !== currentRk) return; ansIn = true; rawA = v || {}; S.answers = onlyPick(rawA); onChange('answers'); });
    unsubB = db.sub(`buzz/${rk}`, (v) => { if (rk !== currentRk) return; buzzIn = true; rawB = v || {}; S.buzz = onlyPick(rawB); onChange('buzz'); });
  }
}

// 出している問題が問題一覧から消されたら、司会・スマホ・大画面から下げる
let staleT = 0;
const isStale = () => loaded.qbank && loaded.game && G()?.qid && !S.qbank?.[G().qid];
function dropStale() {
  if (!isStale() || staleT) return;
  staleT = setTimeout(() => { staleT = 0; if (isStale()) db.update('game', { q: null }).then(() => toast('消した問題を画面から下げました')).catch(() => {}); }, 700);
}
function onChange(k) {
  if (k === 'qbank' || k === 'game') dropStale();
  if (k === 'settings' || k === 'game') { $('#brand').textContent = `司会｜${S.settings?.title || '同窓会'}`; }
  renderInfo();
  if (['game', 'qbank', 'answers', 'buzz', 'scores', 'roster', 'claims', 'bingo', 'ballots', 'voteLog'].includes(k) || (['photoThumbs', 'photoMeta', 'settings'].includes(k) && (S.game?.mode === 'photos' || mode2 === 'photos'))) renderRun();
  if (['scores', 'roster', 'claims'].includes(k)) { renderScores(); renderAward(); }
  if (['results', 'roster', 'claims', 'scores'].includes(k)) renderHistory();
  if (k === 'results' && (G()?.phase === 'judging' || G()?.snd)) renderRun();
  if (k === 'online') renderStatus();
  if (k === 'game') renderTimerPanel();
  if (['game', 'roster', 'claims', 'scores'].includes(k)) renderTeams();
  if (k === 'game') setHTML($('#tbSw'), teamBarPick()); // 押している間も待たずに変える
  if (k === 'qbank' || k === 'game') { if (!chipDrag) renderQList(); renderQLine(); }
  if (['roster', 'claims', 'secrets'].includes(k)) renderRoster();
  if (['settings', 'invites', 'online', 'adminInfo'].includes(k)) renderSettings();
  if (['roster'].includes(k)) { renderPaid(); renderSongs(); }
}

function renderInfo() {
  const r = rosterList(S.roster);
  $('#hostInfo').textContent = `参加 ${claimedPids().length}/${r.length}人`;
}

// ---------- クイズ専用の画面（クイズタブ） ----------
// 進行パネル・参加者の状況・大画面のコピーは1つだけ作って、開いているタブのほうへ移す（どちらのタブでも同じ続きを操作できる）
const move = (n, to, after) => { const ref = after ? after.nextSibling : null; if (!n || (n.parentNode === to && (!after || n.previousElementSibling === after))) return; if (to.moveBefore && n.isConnected) { try { to.moveBefore(n, ref); return; } catch { /* 下で移す */ } } to.insertBefore(n, ref); };
const onQuizTab = () => !$('#tab-qbank').hidden;
const quizSlot = () => ((S.game?.mode || 'lobby') === 'quiz' ? $('#runPanel') : mode2 === 'quiz' ? $('#runPanel2') : null);
const PHONE_TYPES = ['choice', 'majority', 'free', 'buzzer', 'minhaya']; // スマホで答える形式
let qzPick = ''; // 右側を自分で切り替えたとき：'問題のキー:出題中か:list|stat'（次の問題・次の段階では自動に戻る）
function layoutQuiz() {
  const qt = onQuizTab(); const run = !$('#tab-run').hidden; if (!qt && !run) return;
  setHTML($('#tbSw'), teamBarPick());
  const sl = qt ? quizSlot() : null; const L = $('.run-main');
  for (const [p, bar] of [['#runPanel', '#modebar'], ['#runPanel2', '#modebar2']]) { if ($(p) === sl) move(sl, $('#qzRun')); else move($(p), L, $(bar)); }
  move($('#statusPanel'), qt ? $('#qzStat') : $('.run-mid')); if (!qt && $('.run-mid').firstElementChild !== $('#statusPanel')) $('.run-mid').prepend($('#statusPanel'));
  move($('.live-scr'), qt ? $('#qzLive') : $('.live-row')); if (!qt && $('.live-row').firstElementChild !== $('.live-scr')) $('.live-row').prepend($('.live-scr'));
  if (!qt) return;
  const g = sl ? G() : null; const on = !!g && (PHONE_TYPES.includes(g.type) ? g.phase !== 'ready' : g.phase === 'reveal'); /* 口で答える形式も、発表のあとは直せるように人の一覧を出す */ const k = `${g?.key || ''}:${on ? 1 : 0}:`;
  const want = qzPick.startsWith(k) ? qzPick.slice(k.length) : on ? 'stat' : 'list';
  if ($('#qzStat').hidden !== (want !== 'stat')) { $('#qzStat').hidden = want !== 'stat'; $('#qzList').hidden = want !== 'list'; const R = $('.qz-right'); if (want === 'stat') { R._y = R.scrollTop; R.scrollTop = 0; } else R.scrollTop = R._y || 0; } // 一覧に戻ったら、さっき見ていた所から
  for (const b of document.querySelectorAll('#qzSeg button')) { b.classList.toggle('on', b.dataset.qzr === want); b.setAttribute('aria-selected', b.dataset.qzr === want); }
  $('#qzSeg').dataset.k = k;
  setHTML($('#qzIdle'), sl || Date.now() - goQuizAt < 1200 ? '' : `<div class="card"><h2>クイズ</h2><p class="muted">いまは「${esc(MODES.find(([m]) => m === (S.game?.mode || 'lobby'))?.[1] || '')}」を出しています。</p><button class="btn primary big" data-act="mode" data-mode="quiz">クイズを始める${G() ? '（続きから）' : ''}</button></div>`);
  setHTML($('#qzAns'), quizAnswerCard(g));
}
$('#qzSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-qzr]'); if (b) { qzPick = $('#qzSeg').dataset.k + b.dataset.qzr; layoutQuiz(); } });
let goQuizAt = 0;
// 多数派で正解になった選択肢の番号（発表のあと）
const majOK = (g) => (g.type === 'majority' && g.phase === 'reveal' ? arr(g.result?.correct) : []);
// 真ん中の下：いまの問題の解答（司会だけ）
function quizAnswerCard(g) {
  if (!g) return '<h2>解答</h2><p class="muted">問題を出すと、ここに解答が出ます。</p>';
  const q = curQ(); const acc = acceptOf(q); let body = '';
  const hit = (i) => (g.type === 'choice' ? i === q.answer : majOK(g).includes(i));
  if (g.type === 'choice' || g.type === 'majority') body = `<ul class="qa-list">${arr(q.choices).map((t, i) => `<li class="${hit(i) ? 'hit' : ''}"><i>${SHAPES[i].mark}</i><b>${esc(t)}</b>${hit(i) ? '<em>正解</em>' : ''}</li>`).join('')}</ul>${g.type === 'majority' ? (g.phase === 'reveal' ? (majOK(g).length ? '' : '<p class="muted">回答がありませんでした</p>') : '<p class="muted">一番多く選ばれた答えが正解（発表のとき決まる）</p>') : q.answer == null ? '<p class="warn">正解が未設定です。右の一覧の「編集」で設定できます</p>' : ''}`;
  else if (g.type === 'points') body = '<p class="muted">決まった解答はありません。司会が点をあげる人を選びます。</p>';
  else if (g.own) body = `<ul class="qa-list two">${rosterList(S.roster).filter((r) => q.own?.[r.pid]).map((r) => `<li><b>${esc(nameOf(r.pid))}</b><em>${esc(q.own[r.pid])}</em></li>`).join('')}</ul>`;
  else if (!acc.length) body = '<p class="warn">正解が未設定です。右の一覧の「編集」で設定できます</p>';
  else if (g.type === 'relay') { const st = arr(g.phase === 'reveal' ? g.result?.steps : g.steps); const did = new Set(st.map((x) => x.i).filter((i) => i != null)); const num = g.fill || isNums(g); const ct = cutNow(g, q); body = `<ul class="qa-list two">${acc.map((a, i) => `<li class="${ct[i] != null ? 'cut' : did.has(i) ? 'hit' : ''}"><i>${num ? i + 1 : '・'}</i><b>${senHTML(num ? bankText(a) : a)}</b></li>`).join('')}</ul>`; const fk = g.fill || !q.opts ? [] : fakesOf(q); if (fk.length) body += `<p class="fk-l"><span class="tag">フェイク</span>${fk.map(senHTML).join(' ／ ')}</p>`; }
  else body = `<p class="qa-big">${senHTML(acc[0])}</p>${acc.length > 1 ? `<p class="muted">これも正解：${acc.slice(1).map(esc).join(' ／ ')}</p>` : ''}`;
  return `<div class="row between"><h2>${g.type === 'hint' ? 'お題' : '解答'}</h2><span class="muted">司会だけに見えています</span></div>${body}`;
}

// ---------- タブ ----------
function showTab(name) {
  if ($(`#tab-${name}`).hidden) glassTab.go();
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== `tab-${name}`;
  if (name === 'roster') drawRosterTable();
  if (name === 'settings') renderSettings();
  if (started) { layoutQuiz(); renderStatus(); }
}
$('#tabs').addEventListener('click', (e) => { const t = e.target.closest('button')?.dataset.tab; if (t) showTab(t); });

// ---------- ヘルパー ----------
// クイズのセクション。qbank/{qid}/set に名前、game/qsecs に並び（空のセクションもここに残る）。game/qset で出題するセクションを選ぶ（空なら全部）
const secName = (v) => String(v ?? '').trim().slice(0, 20).trim().replace(/^\*$/, '＊'); // '*' は「並べた順」の印なので名前には使わない
const byOrder = () => Object.entries(S.qbank || {}).map(([id, q]) => ({ id, ...q, set: secName(q.set) })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : 1));
// 名前つきのセクションを並び順で（一覧に無い名前が問題に付いていたら後ろに足す）
const secNames = () => [...new Set([...arr(S.game?.qsecs).map(secName), ...byOrder().map((q) => q.set)])].filter(Boolean);
// 問題の一覧。セクションの順 → その中の順。セクションなしは最後
const sortedQ = () => { const at = new Map(secNames().map((n, i) => [n, i])); const k = (q) => (q.set ? at.get(q.set) : at.size); return byOrder().sort((a, b) => k(a) - k(b)); };
const inSec = (n) => sortedQ().filter((q) => q.set === n);
const qsetNames = () => [...new Set(sortedQ().map((q) => q.set))]; // 問題が入っているセクション
const newSecName = () => { const has = secNames(); for (let i = 0; i < 26; i++) { const n = `セクション${String.fromCharCode(65 + i)}`; if (!has.includes(n)) return n; } let k = 27; while (has.includes(`セクション${k}`)) k++; return `セクション${k}`; };
// 問題が動いても空になったセクションが消えないように、いまの並びを一緒に書く
const secU = (add) => { const L = secNames(); if (add && !L.includes(add)) L.push(add); return L.length ? { 'game/qsecs': L } : {}; };
// 出題する順番：game/qline に問題IDの並び。game/qset が '*' のときはこの順で出す（IDだけなので、全員に読めてもネタバレしない）
const qLine = () => [...new Set(arr(S.game?.qline))].filter((id) => S.qbank?.[id]);
const useLine = () => S.game?.qset === '*' && qLine().length > 0;
async function setLine(ids) {
  const was = useLine(); const L = [...new Set(ids)];
  await db.update('game', L.length ? { qline: L, qset: '*' } : { qline: null, ...(S.game?.qset === '*' ? { qset: null } : {}) });
  if (L.length && !was) toast('この順番で出題します');
}
// ids を、at の問題の前（after なら後ろ）に入れる。at が無ければ最後
// セクションを、落とした先のセクションの前か後ろへ動かす
async function secMoveTo(n, to, d) {
  if (!n || n === to) return; const L = secNames(); const a = L.indexOf(n); if (a < 0) return;
  const down = !to || L.indexOf(to) > a; const R = L.filter((x) => x !== n); const i = to ? R.indexOf(to) : -1; // 下へ動かしたら後ろ、上へなら前
  R.splice(i < 0 ? R.length : i + (down ? 1 : 0), 0, n); await db.set('game/qsecs', R);
}
function lineInsert(ids, at, after) {
  const rest = qLine().filter((x) => !ids.includes(x)); let i = at ? rest.indexOf(at) : -1;
  if (at && ids.includes(at)) return null; // 自分の上に落とした
  i = i < 0 ? rest.length : i + (after ? 1 : 0); rest.splice(i, 0, ...ids); return rest;
}
const curSet = () => { const s = S.game?.qset; return s != null && qsetNames().includes(s) ? s : null; };
const runQs = () => { if (useLine()) return qLine().map((id) => ({ id, ...S.qbank[id] })); const s = curSet(); return s == null ? sortedQ() : inSec(s); };
const setLabel = (n) => n || 'セクションなし';
// 画面に出す番号。セクションで分けているときは、全部を続けて出していても「セクションB 第1問 / 3」と、その中の番号にする
function qNo(qs, i) {
  const q = qs[i]; if (!q || useLine() || !secNames().length) return { set: null, i, n: qs.length };
  const L = qs.filter((x) => x.set === q.set); return { set: q.set || null, i: L.findIndex((x) => x.id === q.id), n: L.length };
}
const noText = (qs, i) => { const x = qNo(qs, i); return `${x.set ? `${esc(x.set)} ` : curSet() === '' && !useLine() ? 'セクションなし ' : ''}第${x.i + 1}問`; };
// セクションを1つ選んで出しているときの、次のセクション（問題が入っているもの）
const nextSec = () => { const s = useLine() ? null : curSet(); if (s == null) return null; const L = qsetNames(); return L[L.indexOf(s) + 1] ?? null; };
function setBar() {
  const names = qsetNames(); const ln = qLine().length; const sets = names.length > 1 || names[0]; if (!sets && !ln) return '';
  const cur = useLine() ? '*' : curSet(); const cnt = (n) => inSec(n).length;
  return `<div class="qset-bar"><span class="muted">出題するセクション</span><div class="seg">${[...(ln ? [['*', `並べた順（${ln}）`]] : []), [null, `全部（${sortedQ().length}）`], ...(sets ? names : []).map((n) => [n, `${setLabel(n)}（${cnt(n)}）`])].map(([n, l]) => `<button class="btn sm ${cur === n ? 'on' : ''}" data-act="qset-pick" data-set="${n == null ? '' : esc(n)}" data-all="${n == null ? 1 : ''}">${esc(l)}</button>`).join('')}</div></div>`;
}
const claimedPids = () => Object.keys(S.claims || {}).filter((p) => S.roster?.[p]);
// クイズに参加する人（名簿で「見学」にした人を除く）
// 別進行のババ抜きで遊んでいる人（テーブルが終わっていない人）
const sepBusy = () => { const o = {}; for (const b of [S.game?.baba, S.game?.dfg]) if (b?.sep) for (const t of Object.values(b.tables || {})) if (t.turn) for (const p of arr(t.seats)) o[p] = true; return o; };
// クイズに参加できる人（見学でない・ログイン中）と、いまスマホがクイズの画面の人
const quizEligible = () => claimedPids().filter((p) => !S.roster[p].noQuiz);
const onScreen = (m) => { const sb = sepBusy(); return claimedPids().filter((p) => !sb[p] && phoneMode(S.game, p) === m); };
// テスト進行のときは、架空の回答者も答える人に入れる
const quizAll = () => [...onScreen('quiz').filter((p) => !S.roster[p].noQuiz), ...(G()?.test ? DUMMIES.map((x) => x.pid) : [])];
const quizFolk = () => [...rosterList(S.roster), ...(G()?.test ? DUMMIES : [])];
// 人ごとの正解。架空の回答者には、登録してある正解を順に割り当てる
const ownMap = (q) => { const o = q?.own || {}; const v = Object.values(o); return G()?.test && v.length ? { ...o, ...Object.fromEntries(DUMMIES.map((x, i) => [x.pid, v[i % v.length]])) } : o; };
// この問題に答える人（回答者を指定した問題では、その人だけ）
const quizPids = () => { const o = onlyOf(G()); return o ? quizAll().filter((p) => o[p] || (isDummy(p) && !G().fw)) : quizAll(); };
// 早押しの「N人が正解するまで続ける」：N（答える人が足りなければ全員）。0 は今までどおり押した順に1人ずつ、1人が正解したら終わり
const firstPool = (g) => { const o = g.fw ? g.only0 : onlyOf(g); return o ? quizAll().filter((p) => o[p] || isDummy(p)) : quizAll(); }; // 記入中は only がその回の人だけになるので、元の人で数える
const firstN = (g) => (g?.first ? Math.max(1, Math.min(g.first, firstPool(g).length || g.first)) : 0);
const firstOk = (g) => (g?.fw ? fwOk() : Object.values(g?.fj || {}).filter(Boolean).length); // いま何人正解しているか
const firstLeft = (g, ok = firstOk(g)) => (g?.first && firstPool(g).some((p) => !arr(g.queue).includes(p)) ? Math.max(0, firstN(g) - ok) : 0); // あと何人の正解を待つか。もう押せる人がいなければ 0
// ヒントの問題（自由記述＋ヒント）の「N人が正解するまで続ける」：game/q/goal。時間制限なしで、不正解の人は次のヒントでもう1回答えられる
const goalN = (g) => (g?.goal && g.hn && g.type === 'free' ? Math.max(1, Math.min(g.goal, quizPids().length || g.goal)) : 0);
const goalMarks = () => { const o = {}; const P = new Set(quizPids()); for (const gr of freeGroups()) for (const p of gr.pids) if (P.has(p)) o[p] = !!gr.ok; return o; };
// 指定した人以外の回答・早押しは数えない（ルールでも断るが、ルールが古いままでも点に入らないように）
const onlyPick = (v) => { const g = G(); const o = g?.fw ? g.only0 : onlyOf(g); return !v ? {} : o ? Object.fromEntries(Object.entries(v).filter(([p]) => o[p] || isDummy(p))) : v; }; // N人までの早押しの記入中は only がその回の人だけなので、元の指定で見る（締め切る瞬間に押せた人を落とさない）
const nAnswered = () => quizPids().filter((p) => S.answers[p]).length;
const voteCands = () => rosterList(S.roster).filter((r) => !r.noVote);
// 司会画面ではニックネームと本名を両方出す（例: はなこ（山田 花子））。大画面やスマホに出す名前は pubName
const dispName = (r) => (r?.nick && r.nick !== r.name ? `${r.nick}（${r.name}）` : r?.name || '');
const nameOf = (pid) => dispName(S.roster?.[pid] ?? dummyRow(pid)) || '（不明）';
const pubName = (pid) => (S.roster?.[pid] ? pubDispName(S.roster[pid]) : '');
const G = () => S.game?.q;
// いまの問題が一覧の何番目か（途中で並べ替えても、次・前がずれないように問題そのもので探す）
const qPos = (g) => { const i = runQs().findIndex((q) => q.id === g.qid); return i >= 0 ? i : useLine() ? -1 : Math.min(g.index, runQs().length) - 1; }; // 並べた順に入っていない問題のときは -1（次は1番目から）。出題中の問題をほかのセクションへ動かしたときは、空いた場所の次から
const qPrev = (g) => { const p = qPos(g); return runQs()[p]?.id === g.qid ? p - 1 : p; };
const curQ = () => (G() ? S.qbank?.[G().qid] || {} : {});
const acceptOf = (q) => arr(q.accept);
// チームごとに分けて名前のボタンを並べる。head(i) はチーム名の横に置くボタン
const teamedGrid = (people, cell, head = () => '') => {
  const T = S.game?.teams; if (!teamOn(T)) return `<div class="award-grid">${people.map(cell).join('')}</div>`;
  const G1 = [...Array.from({ length: T.n || 2 }, (_, i) => i), null, 'staff']; const at = (p) => (isStaff(T, p) ? 'staff' : T.members?.[p] ?? null);
  return G1.map((i) => { const m = people.filter((r) => at(r.pid) === i); const no = i == null || i === 'staff'; return m.length ? `<div class="tgrp" style="--tc:${no ? 'var(--sep)' : TEAM_COLORS[i % 6]}"><div class="tgrp-h"><b>${i === 'staff' ? '運営チーム' : no ? 'チームなし' : esc(teamName(T, i))}</b>${no ? '' : head(i, m)}</div><div class="award-grid">${m.map(cell).join('')}</div></div>` : ''; }).join('');
};
const teamGains = (gains) => { const T = S.game?.teams; const o = {}; if (teamOn(T)) for (const [p, v] of Object.entries(gains || {})) { const t = T.members?.[p]; if (t != null && !isBench(T, p)) o[t] = (o[t] || 0) + v; } return Object.entries(o); };
// 出題前に消した答え。問題を直して文が変わったものは無視する
const cutNow = (g, q) => { const L = acceptOf(q); return Object.fromEntries(Object.entries(cutOf(g)).filter(([i, t]) => L[i] === t)); };
// 編集画面で決めておいた「最初から消す答え」（qbank/{qid}/cuts）。出すときに game/q/cut へ入れる
const cutsOf = (q) => { const L = acceptOf(q); const c = new Set(arr(q?.cuts)); const o = Object.fromEntries(L.map((a, i) => [`k${i}`, a]).filter(([, a]) => c.has(a) || c.has(bankText(a)))); return Object.keys(o).length < L.length ? o : {}; };
const cutSig = (q) => Object.keys(cutsOf(q)).join();
const cutInit = (q) => { const c = cutsOf(q); const n = Object.keys(c).length; return n ? { cut: c, cutN: n, total0: acceptOf(q).length } : {}; };
const leftN = (g, q) => acceptOf(q).length - Object.keys(cutNow(g, q)).length;

// 裏の書き込み（回答数の更新など）の最中に押されたら、捨てずに終わるのを待ってから実行する。
// 待っている間に場面が変わっていたら、各操作の中の確認（phase など）で何もしない
const lock = () => { busy = true; busyAt = Date.now(); };
const wfail = (e) => { console.error(e); toast('書き込みに失敗: ' + (e?.message || e)); };
const busyWrap = (fn) => async (...a) => { myOpAt = Date.now(); for (const t = Date.now(); busy;) { if (Date.now() - t > 21000) return; await new Promise((res) => setTimeout(res, 25)); } busy = true; busyAt = Date.now(); try { await fn(...a); } catch (e) { console.error(e); toast('書き込みに失敗: ' + e.message); } finally { busy = false; } };
let busy = false; let busyAt = 0;
// 押している間に描き替えるとボタンが消えて「押したのに効かない」になるので、指を離すまで描き替えを待つ
let pressing = false; let pressT = 0; let runDirty = false;
function pressEnd() { clearTimeout(pressT); if (!pressing) return; pressing = false; if (runDirty) { runDirty = false; renderRun(); } }
document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.run-main, .run-mid, .run-side')) return; pressing = true; clearTimeout(pressT); pressT = setTimeout(pressEnd, 1500); }, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { clearTimeout(pressT); pressT = setTimeout(pressEnd, 60); }, true);
document.addEventListener('click', () => { pressing = false; clearTimeout(pressT); if (runDirty) setTimeout(() => { if (runDirty && !pressing) { runDirty = false; renderRun(); } }, 0); }, true);
// 中身が同じなら触らない（開いた所・入力中の文字・押しかけのボタンを残す）
function setHTML(el, h) { if (el._h === h) return false; if (el._h != null) holdHeight(el); el._h = h; el.innerHTML = h; return true; }
// 問題の並べ替え：描き替えても見ていた所を動かさない。↑↓で動かした物は、押した位置に留める（続けて押せる）
let stick = null; // { sel, until }：この間は sel の行を同じ高さに見せる
const stickTo = (sel) => { stick = { sel, until: Date.now() + 1500 }; };
const qScroller = () => { const c = $('.qz-right'); return getComputedStyle(c).overflowY === 'auto' && c.scrollHeight > c.clientHeight ? c : document.scrollingElement; };
const topOf = (sel) => { const r = (typeof sel === 'string' ? $(sel) : sel)?.getBoundingClientRect(); return r?.height ? r.top : null; };
function keepPlace(draw) {
  if (!onQuizTab()) return draw();
  const sc = qScroller(); const tab = $('#tab-qbank'); const st = stick && Date.now() < stick.until && topOf(stick.sel) != null ? stick.sel : null;
  const list = $('#qList'); const lt = topOf(list); const ref = st || (lt != null && lt < innerHeight / 2 ? list : null); // 一覧を見ているとき、上の「出題する順番」が伸び縮みしてもずらさない
  const y = ref ? topOf(ref) : 0; const s0 = sc.scrollTop;
  tab.style.overflowAnchor = 'none'; if (draw() !== false) fitNow(); // 字の大きさを合わせ終えてから位置を測る。 ブラウザの自動の位置合わせと二重に動かない
  const y1 = ref ? topOf(ref) : null; const s1 = y1 == null ? s0 : sc.scrollTop + y1 - y; if (Math.abs(sc.scrollTop - s1) > 0.5) sc.scrollTop = s1;
  requestAnimationFrame(() => requestAnimationFrame(() => { tab.style.overflowAnchor = ''; }));
}
// 場面が変わった直後（ボタンの文字が変わった直後）の連打は無視する
let sceneKey = ''; let sceneAt = 0; let stepUsed = '';
let myOpAt = 0; let holdUntil = 0; let holdT = 0; // myOpAt＝この端末で最後に操作した時刻。holdUntil＝ほかの端末が進めた直後の、操作を受け付けない時間
const held = () => Date.now() < holdUntil;
function holdOps(ms, say) {
  holdUntil = Date.now() + ms; document.body.classList.add('held'); clearTimeout(holdT);
  holdT = setTimeout(() => document.body.classList.remove('held'), ms + 30);
  if (say) toast('ほかの司会端末で場面が進みました', 1600);
}
const stepSig = () => { const g = G(); return `${g?.key}:${g?.phase}${g?.aloud ? ':aloud' : ''}${g?.type === 'buzzer' ? `:${arr(g.hints).length}:${g.answerer || ''}` : ''}${g?.first ? `:${g.winUntil || ''}${g.fb ? 'b' : ''}${Object.keys(g.fj || {}).length}${g.fw && g.phase === 'judging' ? fwOk() : ''}` : ''}${g?.goal ? `:${arr(g.hints).length}:${Object.values(g.miss || {}).reduce((a, b) => a + b, 0)}` : ''}`; };
function tapOK(once) {
  if (held() || Date.now() - sceneAt < 450) return false;
  if (once) { const k = stepSig(); if (stepUsed === k && Date.now() - tapOK.at < 2500) return false; stepUsed = k; tapOK.at = Date.now(); }
  return true;
}
// 通信が切れて書き込みが返ってこないと busy のまま全部止まるので、20秒で解除する
setInterval(() => { if (busy && Date.now() - busyAt > 20000) busy = false; }, 2000);
const qimg = qimgLoader({ get: (p) => db.get(p) }, () => renderRun());
// 自由記述の○×の切り替えは results/{rk}/j に置く（司会だけが読める。司会端末が2台でも同じ判定になる）
const jKey = (k) => encodeURIComponent(k).replace(/\./g, '%2E');
const awardOf = () => G()?.award || {}; // ポイント形式の問題で配る点 pid → 点（game/q/award。司会端末が2台でも同じ）

// ---------- 進行：モード ----------
const MODES = [['lobby', 'ロビー'], ['quiz', 'クイズ'], ['bingo', 'ビンゴ'], ['photos', '写真'], ['vote', '投票'], ['baba', 'ババ抜き'], ['dfg', '大富豪'], ['word', 'ワード人狼'], ['num', '数字ならべ'], ['ranking', 'ランキング']];
function renderModebar() {
  const m = S.game?.mode || 'lobby';
  $('#modebar').innerHTML = MODES.map(([k, l]) => `<button class="${m === k ? 'on' : ''}" data-act="mode" data-mode="${k}">${l}</button>`).join('');
  const open2 = !!mode2 || mb2Open;
  const h2 = open2 ? `<span class="mb2-h">もう1つ同時に進める（この端末だけ）</span>${[['', 'なし'], ...MODES.filter(([k]) => k !== 'lobby')].map(([k, l]) => `<button class="${mode2 === k ? 'on' : ''}" data-act="mode2" data-mode="${k}" ${k && k === m ? 'disabled' : ''}>${l}</button>`).join('')}`
    : '<button class="mb2-open" data-act="mode2-open">＋ もう1つ同時に進める（クイズとビンゴなど）</button>';
  $('#modebar2').classList.toggle('closed', !open2);
  if ($('#modebar2').dataset.h !== h2) { $('#modebar2').dataset.h = h2; $('#modebar2').innerHTML = h2; }
}
// 下の2つ目の進行パネル（この端末だけの表示。2種類のゲームを同時に回す用）
let mode2 = localStorage.getItem('hostMode2') || ''; let mb2Open = false;
function panelHTML(m) {
  if (m === 'quiz') return quizPanel();
  if (m === 'bingo') return bingoPanel();
  if (m === 'ranking') return rankingPanel();
  if (m === 'photos') return photosPanel();
  if (m === 'vote') return votePanel();
  if (m === 'baba') return babaPanel();
  if (m === 'dfg') return dfgPanel();
  if (m === 'word' || m === 'num') return wn.panel(m);
  return lobbyPanel();
}
const setMode = busyWrap(async (mode) => {
  // クイズにしたらクイズ専用の画面へ。ほかのモードにしたら進行へ戻る（押した端末だけ）
  if (mode === 'quiz') { goQuizAt = Date.now(); if (!onQuizTab()) showTab('qbank'); } else if (onQuizTab()) showTab('run');
  const upd = { mode, driver: db.uid };
  if (mode === 'ranking') upd.rankAt = db.TS;
  if (mode === 'bingo' && !S.bingo?.seed) await newBingo();
  await db.update('game', upd);
});

function renderRun() {
  if (!started) return;
  { const g = G(); const k = `${g?.key}:${g?.phase}:${g?.answerer || ''}:${g?.aloud ? 1 : ''}`; if (k !== sceneKey) { const was = sceneKey; sceneKey = k; sceneAt = Date.now();
    // 自分が押して進めたのでなければ（ほかの司会端末・自動の締め切り）、見えていた画面への押し間違いを防ぐ
    if (was && Date.now() - myOpAt > 1500) { const ph = (x) => x.split(':').slice(0, 2).join(':'); const big = ph(was) !== ph(k); const other = S.game?.driver !== db.uid; if (big || other) holdOps(big ? 1200 : 700, big && other); } } }
  if (pressing) { runDirty = true; return; }
  renderModebar();
  const m = S.game?.mode || 'lobby';
  const el = $('#runPanel');
  if (wn.editing()) { renderStatus(); return; }
  const keep = new Set([...document.querySelectorAll('#runPanel details[data-keep][open], #runPanel2 details[data-keep][open]')].map((x) => x.dataset.keep));
  const jumpOpen = el.querySelector('.qjump')?.open;
  el.dataset.state = stateKey(S.game);
  // モードのほか、カードを配った・ワード人狼などを始めた・片付けたときも切り替え
  const on = { baba: S.game?.baba?.tables, dfg: S.game?.dfg?.tables, word: S.game?.ww?.key, num: S.game?.nm?.key }[m]; const mk = `${m}:${on ? 1 : 0}`;
  const m2 = mode2 && mode2 !== m ? mode2 : '';
  const sc = [sceneOf(m), m2 && sceneOf(m2)]; const was0 = renderRun.sc || []; const vis = renderRun.m !== undefined && !$('#tab-run').hidden;
  if (renderRun.m !== mk) { if (vis) { glassMode.go(); cardsChg = true; } }
  else if (vis) sc.forEach((s, i) => { if (s && s !== was0[i]) glassScene[i].go(); });
  else if (onQuizTab() && quizSlot()) { const i = quizSlot() === el ? 0 : 1; if (was0[i] && sc[i] !== was0[i]) glassQz.go(); }
  renderRun.m = mk; renderRun.sc = sc;
  layoutQuiz();
  setHTML(el, panelHTML(m));
  const el2 = $('#runPanel2'); const j2 = el2.querySelector('.qjump')?.open;
  el2.hidden = !m2; setHTML(el2, m2 ? panelHTML(m2) : '');
  if (j2) { const j = el2.querySelector('.qjump'); if (j) j.open = true; }
  // 別進行のババ抜きは右の列で見張る
  const sideOn = !!S.game?.baba?.sep && m !== 'baba' && m2 !== 'baba';
  const dOn = !!S.game?.dfg?.sep && m !== 'dfg' && m2 !== 'dfg';
  const was = [$('#dfgTab').hidden, $('#babaTab').hidden];
  $('#dfgTab').hidden = !dOn; if (dOn) $('#dfgSide').innerHTML = dfgPanel(true).replace(/^<div class="card">|<\/div>$/g, '');
  $('#babaTab').hidden = !sideOn; if (sideOn) $('#babaSide').innerHTML = babaPanel(true).replace(/^<div class="card">|<\/div>$/g, '');
  if (was[0] !== !dOn || was[1] !== !sideOn) showSide();
  if (jumpOpen) { const j = el.querySelector('.qjump'); if (j) j.open = true; }
  const dp = chipDrag ? null : deliverPanel(); if (dp != null && $('#deliverPanel').dataset.h !== dp) { $('#deliverPanel').dataset.h = dp; $('#deliverPanel').innerHTML = dp; }
  const sp = chipDrag ? null : screenPanel(); if (sp != null && $('#screenPanel').dataset.h !== sp) { $('#screenPanel').dataset.h = sp; $('#screenPanel').innerHTML = sp; }
  for (const x of document.querySelectorAll('#runPanel details[data-keep], #runPanel2 details[data-keep]')) if (keep.has(x.dataset.keep)) x.open = true;
  drawPeekSel(); loadPeek(); loadLive();
  renderStatus();
}

// クイズの全員の正誤：pid → 'ok' | 'ng' | 'none'（未回答）。発表前でも司会にだけ見せる（4択は正解の番号、自由記述は○×の判定、早押しはお手つきから）
function quizMarks() {
  const g = G(); const o = {}; if (!g || g.phase === 'ready') return o;
  const rv = g.phase === 'reveal'; const gains = g.result?.gains || {}; const ans = S.answers; const q = curQ();
  if (['choice', 'majority', 'free'].includes(g.type)) {
    const okBy = {}; if (g.tk && !rv) { for (const t of tkState(g)) for (const p of t.okp) okBy[p] = true; } else if (g.type === 'free' && !rv) for (const gr of freeGroups()) for (const p of gr.pids) okBy[p] = gr.ok;
    for (const p of new Set([...quizPids(), ...Object.keys(ans)])) {
      if (rv) o[p] = gains[p] > 0 ? 'ok' : ans[p] || g.miss?.[p] ? 'ng' : 'none';
      else if (g.tk === 'same' && g.phase === 'open') o[p] = ans[p] ? undefined : 'none';
      else if (g.tk && okBy[p]) o[p] = 'ok';
      else if (!ans[p]) o[p] = 'none';
      else if (g.type === 'free') o[p] = okBy[p] ? 'ok' : 'ng';
      else if (g.type === 'choice' && q.answer != null) o[p] = ans[p].v === q.answer ? 'ok' : 'ng';
    }
  } else if (g.type === 'buzzer' || g.type === 'minhaya') { for (const [p, v] of Object.entries(g.fj || {})) o[p] = v ? 'ok' : 'ng'; for (const p of Object.keys(g.locked || {})) o[p] = 'ng'; }
  else if (g.type === 'relay' && rv) for (const p of arr(g.order)) o[p] = 'ng';
  else if (g.type === 'hint' && rv) arr(g.hg).forEach((x, k) => { for (const p of arr(x.m)) o[p] = arr(g.result?.ok)[k] ? 'ok' : 'ng'; });
  if (rv) for (const [p, v] of Object.entries(gains)) { if (v > 0) o[p] = 'ok'; else if (v < 0) o[p] = 'ng'; }
  return o;
}
// 正解・不正解・未回答の人数と名前
function marksBar(mk) {
  const g = G(); const by = { ok: [], ng: [], none: [] };
  for (const x of quizFolk()) if (mk[x.pid]) by[mk[x.pid]].push(pubDispName(x));
  if (!g || g.phase === 'ready' || !Object.keys(mk).length) return '';
  const wait = ['choice', 'majority', 'free'].includes(g.type); const rv = g.phase === 'reveal';
  const row = (k, m, n) => `<div class="mk-row ${k}"><b>${m} ${n} ${by[k].length}人</b><span>${by[k].map(esc).join('、') || 'なし'}</span></div>`;
  const known = rv || !(g.type === 'majority' || (g.tk === 'same' && g.phase === 'open') || (g.type === 'choice' && curQ().answer == null)); // 多数派は発表まで○×が決まらない
  const ng = g.type === 'buzzer' || g.type === 'minhaya' ? 'お手つき' : '不正解';
  return `<div class="mk-bar">${known ? row('ok', '○', '正解') + row('ng', '×', ng) : ''}${wait ? row('none', '－', g.phase === 'open' ? 'まだの人' : '未回答') : ''}${!rv && known ? '<p class="muted">○×は司会だけに見えています</p>' : ''}</div>`;
}

// ---------- 参加者の状況（全員を一覧） ----------
// カードは1枚ずつ、中身が変わった人の分だけ描き替える。モードを切り替えたときは、その人のカードだけが押したボタンから広がって出る（.chg を glassMode が動かす）
let cardsChg = false;
function drawCards(grid, list) {
  const old = new Map([...grid.children].map((e) => [e.dataset.pid, e])); const chg = cardsChg && old.size > 0; cardsChg = false;
  if (chg) for (const e of old.values()) e.classList.remove('chg');
  list.forEach(([pid, h], i) => {
    let e = old.get(pid); old.delete(pid);
    if (!e || e._h !== h) {
      const t = document.createElement('template'); t.innerHTML = h.trim(); const n = t.content.firstElementChild;
      if (!e) e = n; else { const on = e.classList.contains('chg') || chg; for (const a of [...e.attributes]) if (!n.hasAttribute(a.name)) e.removeAttribute(a.name); for (const a of n.attributes) e.setAttribute(a.name, a.value); e.classList.toggle('chg', on); e.replaceChildren(...n.childNodes); }
      e._h = h;
    }
    if (grid.children[i] !== e) grid.insertBefore(e, grid.children[i] || null);
  });
  for (const e of old.values()) e.remove();
}
const PZ_WORD = { away: '別のアプリ・ロック中', shut: '画面を閉じてる' };
function renderStatus() {
  const el = $('#statusPanel'); if (!el) return;
  const all = rosterList(S.roster);
  const tix = (r) => teamAt(S.game?.teams, r.pid) ?? 99; if (teamOn(S.game?.teams)) all.sort((a, b) => tix(a) - tix(b)); // チームごとにまとめて並べる
  const inn = all.filter((r) => S.claims?.[r.pid]); const out = all.filter((r) => !S.claims?.[r.pid]);
  const m = onQuizTab() && quizSlot() ? 'quiz' : S.game?.mode || 'lobby'; const g = G(); // クイズの画面ではいつもクイズの状況
  let title = '参加者の状況'; let sum = `ログイン <b>${inn.length}</b> / ${all.length}`;
  const sb = sepBusy(); const pz = (r) => (loaded.online && S.claims?.[r.pid] ? openState(S.online, S.claims[r.pid], 'p') : ''); // 画面を開いているか（ルールが古いと読めないので出さない）
  let cell = (r) => (r.noQuiz ? { cls: '', v: 'クイズ見学（タップで参加）', act: 'quiz-toggle' } : { cls: 'done', v: pz(r) === 'on' ? '画面を開いてる' : 'ログイン中', act: 'quiz-toggle' });
  if (m === 'lobby') sum += `　クイズ参加 <b>${quizEligible().length}</b>`;
  if (m === 'quiz' && g?.test) inn.push(...DUMMIES);
  if (m === 'quiz' && g) {
    title = `${g.set ? `${esc(g.set)} ` : ''}第${g.index + 1}問の状況`;
    const ans = S.answers; const gains = g.result?.gains || {}; const rv = g.phase === 'reveal';
    const resCls = (pid, base) => (rv ? (gains[pid] > 0 ? 'good' : gains[pid] < 0 ? 'bad' : base) : base);
    const gainTxt = (pid) => (rv && gains[pid] ? `　${gains[pid] > 0 ? '+' : ''}${gains[pid]}` : '');
    if (['choice', 'majority', 'free'].includes(g.type)) {
      sum = g.tk === 'moji' || g.one ? `答える人 <b>${quizPids().length}</b>人` : `回答 <b>${rv ? Object.values(quizMarks()).filter((x) => x !== 'none').length : nAnswered()}</b> / ${quizPids().length}人`;
      cell = (r) => {
        const a = ans[r.pid];
        if (!a) return { cls: g.phase === 'ready' ? '' : resCls(r.pid, ''), v: g.phase === 'ready' ? '待機中' : '未回答' };
        const sec = g.openedAt ? ` ${((a.at - g.openedAt) / 1000).toFixed(1)}秒` : '';
        const v = typeof a.v === 'number' ? `<span class="${SHAPES[a.v]?.cls}"><span class="mark">${SHAPES[a.v]?.mark}</span></span> ${esc(arr(g.choices)[a.v] ?? '')}` : esc(a.v);
        return { cls: resCls(r.pid, 'done'), v: v + `<small>${sec}${gainTxt(r.pid)}</small>`, raw: true };
      };
    } else if (g.type === 'buzzer' || g.type === 'minhaya') {
      const order = buzzOrder().map((b) => b.pid);
      sum = `押した人 <b>${order.length}</b> / ${quizPids().length}人`;
      cell = (r) => {
        const i = order.indexOf(r.pid); const a = ans[r.pid];
        if (g.answerer === r.pid) return { cls: 'now', v: `回答中${a ? `「${esc(a.v)}」` : ''}`, raw: true };
        if (g.locked?.[r.pid]) return { cls: resCls(r.pid, 'bad'), v: `× ${a ? `「${esc(a.v)}」` : 'お手つき'}${gainTxt(r.pid)}`, raw: true };
        if (rv && gains[r.pid] > 0) return { cls: 'good', v: `正解${gainTxt(r.pid)}` };
        if (i >= 0) return { cls: 'done', v: `${i + 1}番目に押した` };
        return { cls: '', v: g.phase === 'ready' ? '待機中' : '—' };
      };
    } else if (g.type === 'relay') {
      const order = relaySeq(g); const t = g.turn || 0; const steps = arr(g.steps);
      sum = `<b>${steps.length}</b> / ${order.length}${g.back ? '回' : '人'}正解`;
      cell = (r) => {
        const my = order.flatMap((p, i) => (p === r.pid ? [i] : [])); const no = `${my.map((i) => i + 1).join('・')}番`;
        if (!my.length) return { cls: g.phase === 'ready' ? '' : 'off', v: g.phase === 'ready' ? 'タップで順番に入れる' : '—', act: g.phase === 'ready' ? 'relay-pick' : null };
        const said = my.filter((i) => i < t).map((i) => `○ ${steps[i]?.a || ''}`).join(' ');
        if (rv) return { cls: gains[r.pid] > 0 ? 'good' : 'bad', v: `${no} ${my.map((i) => (steps[i] ? `○ ${steps[i].a || ''}` : '×')).join(' ')}${gainTxt(r.pid)}` };
        if (my.includes(t) && g.phase === 'open') return { cls: 'now', v: `${t + 1}番 回答中${said ? `　${said}` : ''}` };
        if (my.every((i) => i < t)) return { cls: 'good', v: `${no} ${said}` };
        return { cls: 'done', v: `${no}${said ? ` ${said}` : ''}`, act: g.phase === 'ready' ? 'relay-pick' : null };
      };
    } else if (g.type === 'hint') {
      const gu = g.guessers || {}; const hg = arr(g.hg); const done = g.done || {};
      const gk = (p) => hg.findIndex((x) => arr(x.m).includes(p));
      sum = g.phase === 'ready' ? `当てる人 <b>${Object.keys(gu).length}</b>人` : `正解 <b>${Object.keys(done).length}</b> / ${hg.length}`;
      cell = (r) => {
        if (g.phase === 'ready') return gu[r.pid] != null ? { cls: 'now', v: '当てる人', act: 'hint-pick' } : { cls: '', v: 'タップで当てる人に', act: 'hint-pick' };
        const k = gk(r.pid); if (k < 0) return { cls: 'off', v: '—' };
        if (rv) return { cls: gains[r.pid] > 0 ? 'good' : 'bad', v: `${gu[r.pid] != null ? '当てる人' : 'ヒント'}${gainTxt(r.pid)}` };
        if (done[k]) return { cls: 'good', v: gu[r.pid] != null ? '○ 当てた' : '○' };
        return gu[r.pid] != null ? { cls: 'now', v: '当てる人', act: g.phase === 'open' ? 'hint-ok' : null } : { cls: 'done', v: 'ヒントを出す' };
      };
    } else if (g.type === 'points') {
      sum = `付与 <b>${rv ? Object.keys(gains).length : Object.keys(awardOf()).length}</b>人`;
      cell = (r) => (rv ? { cls: gains[r.pid] ? 'good' : '', v: gains[r.pid] ? `+${gains[r.pid]}` : '—' }
        : awardOf()[r.pid] != null ? { cls: 'now', v: `+${awardOf()[r.pid]}（タップで取り消し）`, act: 'pt-toggle' } : { cls: '', v: g.phase === 'open' ? 'タップで付与' : '—', act: g.phase === 'open' ? 'pt-toggle' : null });
    }
  } else if (m === 'baba' && S.game?.baba?.tables) {
    title = 'ババ抜きの状況';
    const tabs = Object.entries(S.game.baba.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
    const where = {}; tabs.forEach(([, t], i) => arr(t.seats).forEach((p) => { where[p] = { t, i }; }));
    sum = `${tabs.length}テーブル　終了 <b>${tabs.filter(([, t]) => !t.turn).length}</b>`;
    cell = (r) => {
      const w = where[r.pid]; if (!w) return { cls: 'off', v: '参加なし' };
      const t = w.t; const c = t.counts?.[r.pid] ?? 0; const pre = `T${w.i + 1} `;
      if (t.loser === r.pid) return { cls: 'bad', v: pre + 'ババ' };
      if (t.out?.[r.pid]) return { cls: 'good', v: pre + `あがり ${t.out[r.pid]}位` };
      if (t.turn === r.pid) return { cls: 'now', v: pre + `引く番（${c}枚）` };
      return { cls: 'done', v: pre + `${c}枚${t.from === r.pid ? '・引かれる' : ''}` };
    };
  } else if (m === 'dfg' && S.game?.dfg?.tables) {
    title = '大富豪の状況';
    const tabs = Object.entries(S.game.dfg.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
    const where = {}; tabs.forEach(([, t], i) => arr(t.seats).forEach((p) => { where[p] = { t, i }; }));
    sum = `${tabs.length}テーブル　終了 <b>${tabs.filter(([, t]) => !t.turn).length}</b>`;
    cell = (r) => {
      const w = where[r.pid]; if (!w) return { cls: 'off', v: '参加なし' };
      const t = w.t; const pre = `T${w.i + 1} `; const ti = dfgTitleOf(t, r.pid);
      if (ti) return { cls: t.out[r.pid] === 1 ? 'good' : t.out[r.pid] === arr(t.seats).length ? 'bad' : 'done', v: pre + ti };
      if (t.turn === r.pid) return { cls: 'now', v: pre + `番（${t.counts?.[r.pid] ?? 0}枚）` };
      return { cls: 'done', v: pre + `${t.counts?.[r.pid] ?? 0}枚${t.passes?.[r.pid] ? '・パス' : ''}` };
    };
  } else if (m === 'bingo' && S.bingo?.seed) {
    title = 'ビンゴの状況';
    const drawn = arr(S.bingo.drawn); const set = new Set(drawn); const w = S.bingo.winners || {};
    sum = `リーチ <b>${S.bingo.reachCount || 0}</b>　ビンゴ <b>${Object.keys(w).length}</b>`;
    cell = (r) => {
      if (w[r.pid]) return { cls: 'win', v: `ビンゴ（${w[r.pid]}個目）` };
      const st = bingoStatus(bingoCard(S.bingo.seed, r.pid), set);
      return st.reach ? { cls: 'reach', v: `リーチ${st.reach > 1 ? ` ×${st.reach}` : ''}` } : { cls: '', v: `あと${minLeft(S.bingo.seed, r.pid, set)}個` };
    };
  } else if (m === 'vote') {
    const v = S.game?.vote || {}; const b = S.ballots || {};
    title = v.title ? `投票「${v.title}」` : '投票';
    const got = {}; for (const t of Object.values(b)) got[t] = (got[t] || 0) + 1;
    sum = `投票 <b>${Object.keys(b).length}</b> / ${inn.length}`;
    cell = (r) => ({ cls: b[r.pid] ? 'done' : '', v: `${b[r.pid] ? '投票済み' : v.key ? '未投票' : '—'}${v.phase === 'reveal' && got[r.pid] ? `　${got[r.pid]}票` : ''}` });
  } else if ((m === 'word' || m === 'num') && wn.status(m)) {
    ({ title, sum, cell } = wn.status(m));
  } else if (m === 'photos') {
    title = '写真を送った人';
    const cnt = {}; for (const x of Object.values(S.photoMeta || {})) cnt[x.pid] = (cnt[x.pid] || 0) + 1;
    sum = `<b>${Object.keys(S.photoMeta || {}).length}</b>枚`;
    cell = (r) => (cnt[r.pid] ? { cls: 'done', v: `${cnt[r.pid]}枚` } : { cls: '', v: '—' });
  } else if (m === 'ranking') {
    title = '順位';
    const rk = Object.fromEntries(ranking(S.roster, S.claims, S.scores).map((x) => [x.pid, x.rank]));
    cell = (r) => ({ cls: rk[r.pid] <= 3 ? 'good' : 'done', v: `${rk[r.pid] ?? '-'}位` });
  }
  const mk = m === 'quiz' && g ? quizMarks() : {};
  const ox = { ok: '<span class="mk ok" aria-label="正解">○</span>', ng: '<span class="mk ng" aria-label="不正解">×</span>' };
  if (m === 'quiz' && g) { const base = cell; const oo = onlyOf(g); cell = (r) => (r.noQuiz ? { cls: 'off', v: '見学' } : oo && !oo[r.pid] && !isDummy(r.pid) && !(g.phase === 'reveal' && g.result?.gains?.[r.pid]) ? { cls: 'off', v: 'この問題は答えない' } : base(r)); }
  const sorted = m === 'ranking' ? [...inn].sort((a, b) => (S.scores?.[b.pid] || 0) - (S.scores?.[a.pid] || 0)) : inn;
  const revealTap = m === 'quiz' && g?.phase === 'reveal';
  if (loaded.online && inn.length) { const n = inn.filter((r) => pz(r) === 'on').length; sum += `　画面を開いてる <b>${n}</b>`; }
  const card = (r, c0) => { const c = revealTap && !r.noQuiz ? { ...c0, act: 'gain-toggle' } : m === 'quiz' && g?.phase === 'judging' && g.tk !== 'same' && S.answers[r.pid] ? { ...c0, act: 'judge-pid' } : c0; return `<div class="st ${c.cls || ''} ${pz(r) ? `pz-${pz(r)}` : ''} ${mk[r.pid] ? `v-${mk[r.pid]}` : ''}" data-pid="${r.pid}" ${c.act ? `data-act="${c.act}" data-def="${G()?.points ?? 100}" role="button"` : ''}>
      ${ox[mk[r.pid]] || ''}<span class="nm">${teamAt(S.game?.teams, r.pid) != null ? `<span class="tdot" style="--tc:${TEAM_COLORS[S.game.teams.members[r.pid] % 6]}"></span>` : ''}${esc(pubDispName(r))}</span>${r.nick && r.nick !== r.name ? `<span class="rn">${esc(r.name)}</span>` : ''}<span class="v">${c.raw ? c.v : esc(c.v)}</span>${PZ_WORD[pz(r)] ? `<span class="st-pz">${PZ_WORD[pz(r)]}</span>` : ''}${S.claims?.[r.pid] && !S.game?.phoneFollow && phoneMode(S.game, r.pid) !== m ? `<span class="st-where">スマホ: ${SCREEN_NAMES[phoneMode(S.game, r.pid)]}</span>` : ''}<span class="sc">${S.scores?.[r.pid] || 0}</span>${m === 'lobby' ? `<span class="st-btns"><button class="st-nick" data-act="nick-edit" data-pid="${r.pid}" title="ニックネームを変える">名前</button>${S.claims?.[r.pid] ? `<button class="st-out" data-act="unclaim" data-pid="${r.pid}" title="ログアウトさせる" aria-label="ログアウトさせる">ログアウト</button>` : ''}</span>` : ''}</div>`; };
  if (!el.querySelector('.st-grid')) el.innerHTML = '<div class="st-top"></div><div class="st-grid"></div><div class="st-foot"></div>';
  setHTML(el.querySelector('.st-top'), `<div class="st-head"><h2>${title}</h2><span class="st-sum">${sum}</span></div>${marksBar(mk)}`);
  drawCards(el.querySelector('.st-grid'), [...sorted.map((r) => [r.pid, card(r, sb[r.pid] && m !== 'baba' && m !== 'dfg' ? { cls: 'now', v: 'カードゲーム中' } : cell(r))]), ...out.map((r) => [r.pid, card(r, { cls: 'off', v: '未参加' })])]);
  setHTML(el.querySelector('.st-foot'), all.length ? '' : '<p class="muted">名簿がまだありません</p>');
}
function minLeft(seed, pid, set) {
  const card = bingoCard(seed, pid); let best = 5;
  const L = [];
  for (let i = 0; i < 5; i++) { L.push([0, 1, 2, 3, 4].map((j) => [i, j])); L.push([0, 1, 2, 3, 4].map((j) => [j, i])); }
  L.push([0, 1, 2, 3, 4].map((j) => [j, j])); L.push([0, 1, 2, 3, 4].map((j) => [j, 4 - j]));
  for (const line of L) best = Math.min(best, line.filter(([r, c]) => card[r][c] !== 0 && !set.has(card[r][c])).length);
  return best;
}

function lobbyPanel() {
  const r = rosterList(S.roster);
  return `<div class="card"><h2>ロビー</h2>${destBar('lobby')}
    <p>参加用のQRコードと人数を大画面に出す画面です。ログイン済み <b>${claimedPids().length}</b> / ${r.length}人</p>
    ${r.length ? '' : '<p class="warn">名簿がまだありません。「名簿」タブで登録してね。</p>'}
    ${setBar()}${runQs().length ? `<button class="btn primary big" data-act="q-prepare" data-i="0">クイズを始める（${noText(runQs(), 0)}へ）</button>` : '<p class="warn">問題がまだありません。</p><button class="btn primary" data-act="go-qbank">クイズのタブで問題を登録する</button>'}
  </div>`;
}

// ---------- 進行：投票 ----------
// game/vote = { key, title, phase: 'open'|'closed'|'reveal', noSelf, rank: 何位まで選ぶか(1=1人1票), count, result: { top: [[pid, 票 or 点, 1位の票]], total } }
// ballots/{key}/{pid} = 投票先の pid、順位つきなら [1位pid, 2位pid, …]（司会しか読めない。締め切りまで入れ直せる）
let voteKey = null; let unsubV = null;
function watchVote() {
  const k = S.game?.vote?.key || null; if (k === voteKey) return;
  voteKey = k; unsubV?.(); S.ballots = {};
  if (k) unsubV = db.sub(`ballots/${k}`, (v) => { S.ballots = v || {}; onChange('ballots'); });
}
const VOTE_PRESETS = ['一番変わってない人', '一番変わった人', 'ベストドレッサー', '一番出世しそうな人', '学生時代一番モテてた人', '一番面白かった人'];
// 順位つきは 1位=N点・2位=N-1点…（N=選ぶ人数）。同点なら1位の票が多い方が上
function voteTally() {
  const R = Math.max(1, S.game?.vote?.rank || 1); const got = {}; const first = {};
  for (const b of Object.values(S.ballots || {})) {
    const list = typeof b === 'string' ? [b] : [...new Set(arr(b).filter(Boolean))].slice(0, R);
    list.forEach((t, i) => { got[t] = (got[t] || 0) + (R - i); if (!i) first[t] = (first[t] || 0) + 1; });
  }
  return Object.entries(got).map(([p, c]) => [p, c, first[p] || 0]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
}
const vUnit = (v) => ((v?.rank || 1) > 1 ? '点' : '票');
// 同じ点なら同じ順位
const vRank = (top, i) => top.findIndex((x) => x[1] === top[i][1]) + 1;
function votePanel() {
  const v = S.game?.vote || {}; const n = Object.keys(S.ballots || {}).length;
  const log = Object.entries(S.voteLog || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const logHTML = log.length ? `<details class="qjump"><summary>これまでの投票（${log.length}）</summary><div class="row gap" style="margin:6px 0"><button class="btn sm ghost ngt" data-act="vlog-clear">これまでの結果を全部消す</button></div>${log.map(([k, x]) => { const t = arr(x.top); return `<div class="qrow"><span class="qt">${esc(x.title)}<small>${t.slice(0, 3).map(([p, c], i) => `${vRank(t, i)}位 ${esc(nameOf(p))}（${c}${vUnit(x)}）`).join('　')}</small></span><span class="qbtns"><button class="btn sm ghost" data-act="vlog-del" data-k="${k}">消す</button></span></div>`; }).join('')}</details>` : '';
  if (!v.key || v.phase === 'done') {
    const R = +(localStorage.getItem('voteRank') || 1);
    return `<div class="card"><h2>投票</h2>${destBar('vote')}
      <p class="hint">お題を決めて始めると、全員のスマホに名簿の名前が出て投票できる。締め切るまでは入れ直せる。誰が誰に入れたかは司会にも出さない。</p>
      <input id="voteTitle" maxlength="30" placeholder="お題（例: 一番変わってない人）">
      <div class="chips">${VOTE_PRESETS.map((t) => `<button class="chip" data-act="vote-preset" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <p class="muted" style="margin:10px 0 4px">投票のしかた</p>
      <div class="seg" id="voteRank">${[[1, '1人に1票'], [2, '1位・2位'], [3, '1〜3位']].map(([k, t]) => `<button class="btn sm ${R === k ? 'on' : ''}" data-act="vote-rank" data-r="${k}">${t}</button>`).join('')}</div>
      <p class="hint">${R > 1 ? `順位をつけて${R}人選ぶ。${Array.from({ length: R }, (_, i) => `${i + 1}位=${R - i}点`).join('・')}で集計` : '1人だけ選ぶ。票の多い順'}</p>
      <label class="chk"><input type="checkbox" id="voteNoSelf" checked> 自分には投票できない</label>
      <p class="hint">投票の候補: ${voteCands().length}人（名簿タブで候補から外せる）</p>
      <button class="btn primary big" data-act="vote-start">投票を始める</button>${logHTML}</div>`;
  }
  const tally = voteTally(); const u = vUnit(v);
  const live = tally.slice(0, 10).map(([p, c], i) => `<div class="vrow"><span class="rk">${vRank(tally, i)}</span><span class="nm">${esc(nameOf(p))}</span><span class="bar"><i style="--w:${c / (tally[0]?.[1] || 1)}"></i></span><b>${c}</b></div>`).join('') || '<p class="muted">まだ票がありません</p>';
  const top = arr(v.result?.top); const ranks = [...new Set(top.map((_, i) => vRank(top, i)))].filter((r) => r <= 3);
  const btn = v.phase === 'open' ? `<button class="btn primary big" data-act="vote-close">締め切る</button>`
    : v.phase === 'closed' ? `<button class="btn primary big" data-act="vote-reveal">結果を発表（${S.game?.screen?.follow || scrShow().includes('vote') ? '大画面に出す' : 'スマホだけ'}）</button><button class="btn sm ghost" data-act="vote-reopen">受付に戻す</button>`
    : `${ranks.map((r) => `<div class="row wrap gap vaward"><span class="muted">${r}位（${top.filter((_, i) => vRank(top, i) === r).map(([p]) => esc(nameOf(p))).join('・')}）に</span>${[30, 50, 100, 200].map((p) => `<button class="btn sm" data-act="vote-award" data-r="${r}" data-p="${p}">${p}点</button>`).join('')}</div>`).join('')}
       <button class="btn primary big" data-act="vote-new">次の投票へ</button><button class="btn sm ghost ngt" data-act="vote-clear">この結果を消す</button>`;
  return `<div class="card"><div class="qhead"><span class="qno">投票${(v.rank || 1) > 1 ? `（1〜${v.rank}位）` : ''}</span><span class="phase">${{ open: '受付中（入れ直しOK）', closed: '締め切り', reveal: '発表中' }[v.phase] || ''}</span></div>
    <p class="qtext">${esc(v.title)}</p>${destBar('vote')}<p>投票 <b>${n}</b> / ${claimedPids().length}人</p>
    ${btn}<h3 class="vlive">${v.phase === 'reveal' ? '結果の内訳' : '途中経過'}（司会だけに見えてる・${u}）</h3><div class="vlist">${live}</div>
    ${v.phase !== 'reveal' ? '<button class="btn sm ghost" data-act="vote-cancel">この投票をやめる</button>' : ''}${logHTML}</div>`;
}
const voteStart = busyWrap(async () => {
  const title = $('#voteTitle')?.value.trim().slice(0, 30);
  if (!title) return toast('お題を入れてね');
  const rank = +(localStorage.getItem('voteRank') || 1);
  await db.update('game', { mode: 'vote', driver: db.uid, vote: { key: db.key(), title, phase: 'open', noSelf: $('#voteNoSelf')?.checked !== false, rank, count: 0 } });
});
const voteReveal = busyWrap(async () => {
  const v = S.game?.vote; if (!v?.key) return;
  const tally = voteTally(); const top = tally.slice(0, 10);
  const total = Object.keys(S.ballots || {}).length;
  await db.update('', { 'game/vote/phase': 'reveal', 'game/vote/result': { top: top.length ? top : null, total }, 'game/vote/count': total, [`voteLog/${v.key}`]: { title: v.title, at: db.now(), rank: v.rank || 1, top: top.length ? top : null, total } });
});
const voteAward = busyWrap(async (r, pts) => {
  const top = arr(S.game?.vote?.result?.top); if (!top.length) return toast('票がありません');
  const winners = top.filter((_, i) => vRank(top, i) === r).map(([p]) => p);
  if (!winners.length) return;
  if (!confirm(`${r}位の ${winners.map(nameOf).join('、')} さんに ${pts}点 付与しますか？`)) return;
  const u = { 'game/award': { key: db.key(), at: db.TS, pts, note: `投票「${S.game.vote.title}」${r}位`, pids: Object.fromEntries(winners.map((p) => [p, true])) } };
  for (const p of winners) u[`scores/${p}`] = (S.scores?.[p] || 0) + pts;
  await db.update('', u); toast('付与しました');
});

// ---------- 進行：写真上映 ----------
// 大画面は game/photo.id の写真だけ読める。一覧（サムネ）と誰が送ったかは司会だけ
const photoList = () => Object.entries(S.photoMeta || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => (a.at || 0) - (b.at || 0));
function photosPanel() {
  const L = photoList(); const cur = S.game?.photo?.id; const o = S.game?.photoOpt || {};
  const i = L.findIndex((x) => x.id === cur);
  return `<div class="card"><h2>懐かしの写真</h2>${destBar('photos')}
    <div class="row wrap gap">
      <label class="chk"><input type="checkbox" id="phUpload" ${S.settings?.photoUpload ? 'checked' : ''}> スマホから受け付ける</label>
      <label class="chk"><input type="checkbox" id="phBy" ${o.by !== false ? 'checked' : ''}> 送った人の名前を出す</label>
    </div>
    <div class="row wrap gap"><span class="muted">自動で送る</span>${[[0, 'しない'], [5, '5秒'], [8, '8秒'], [12, '12秒']].map(([k, l]) => `<button class="btn sm ${(o.auto || 0) === k ? 'on' : ''}" data-act="ph-auto" data-s="${k}">${l}</button>`).join('')}</div>
    <div class="navbar"><button class="btn" data-act="ph-step" data-d="-1" ${L.length ? '' : 'disabled'}>‹ 前</button>
      <span class="navpos">${i >= 0 ? `${i + 1} / ${L.length}枚` : `${L.length}枚`}</span>
      <button class="btn" data-act="ph-step" data-d="1" ${L.length ? '' : 'disabled'}>次 ›</button></div>
    <div class="row gap"><button class="btn sm ghost" data-act="ph-hide" ${cur ? '' : 'disabled'}>画面から消す</button><span class="hint">→キー/スペースで次の写真。写真をタップで大画面に出す</span></div>
    ${L.length ? `<div class="phgrid">${L.map((x, k) => `<figure class="ph ${x.id === cur ? 'on' : ''}" data-act="ph-show" data-id="${x.id}" role="button">
      ${S.photoThumbs?.[x.id] ? `<img src="${S.photoThumbs[x.id]}" alt="" loading="lazy">` : '<div class="noimg"></div>'}
      <figcaption><b>${k + 1}</b> ${esc(nameOf(x.pid))}${x.cap ? `<small>${esc(x.cap)}</small>` : ''}</figcaption>
      <button class="del" data-act="ph-del" data-id="${x.id}" aria-label="削除">×</button></figure>`).join('')}</div>`
    : `<p class="muted">まだ写真がありません。${S.settings?.photoUpload ? 'スマホのトップ画面から送れます。' : '「スマホから受け付ける」をオンにすると、参加者のトップ画面に送信ボタンが出ます。'}</p>`}
  </div>`;
}
const showPhoto = busyWrap(async (id) => {
  const L = photoList(); const i = L.findIndex((x) => x.id === id); const m = L[i];
  if (!m) return db.update('game', { photo: null, driver: db.uid });
  const by = S.game?.photoOpt?.by !== false ? pubName(m.pid) : null;
  await db.update('game', { photo: { id, at: db.now(), cap: m.cap || null, by, i, n: L.length }, driver: db.uid });
});
function stepPhoto(d) {
  const L = photoList(); if (!L.length) return;
  const i = L.findIndex((x) => x.id === S.game?.photo?.id);
  showPhoto(L[(i < 0 ? (d > 0 ? 0 : L.length - 1) : (i + d + L.length) % L.length)].id);
}
const delPhoto = busyWrap(async (id) => {
  const m = S.photoMeta?.[id]; if (!confirm('この写真を削除しますか？（元に戻せません）')) return;
  const upd = { [`photos/${id}`]: null, [`photoThumbs/${id}`]: null, [`photoMeta/${id}`]: null };
  if (m?.pid) upd[`photoMine/${m.pid}/${id}`] = null;
  if (S.game?.photo?.id === id) upd['game/photo'] = null;
  await db.update('', upd);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'phUpload') db.set('settings/photoUpload', e.target.checked);
  if (e.target.id === 'phBy') db.set('game/photoOpt/by', e.target.checked);
});

// ---------- 進行：クイズ ----------
const RESET_BTN = '<div class="row gap"><button class="btn sm ghost ngt" data-act="quiz-reset">クイズを初期化</button></div>';
function quizPanel() {
  const g = G(); const qs = runQs();
  const list = `${setBar()}<details class="qjump"><summary>問題を選んで出す（${curSet() != null ? esc(setLabel(curSet())) + '・' : ''}全${qs.length}問）</summary>
    ${qs.map((q, i) => { const no = qNo(qs, i); return `${no.i === 0 && curSet() == null && (no.set || i) ? `<div class="qset-h"><b>${esc(setLabel(no.set))}</b><span class="muted">${no.n}問</span></div>` : ''}<div class="qrow"><span class="qn">${no.i + 1}</span><span class="tag t-${q.type}">${TYPE_SHORT[q.type]}</span><span class="qt">${esc(q.text)}</span><button class="btn sm" data-act="q-prepare" data-i="${i}">出す</button></div>`; }).join('')}</details>`;
  if (!g) {
    return `<div class="card"><h2>クイズ</h2>${qs.length ? `<button class="btn primary big" data-act="q-prepare" data-i="0">${noText(qs, 0)}へ</button>` : '<p class="warn">問題がありません</p>'}${testBar(g)}${list}${RESET_BTN}</div>`;
  }
  const q = curQ(); const pos = qPos(g); const no = g.index + 1; const tot = Math.max(g.total || 0, no); const ns = nextSec();
  let body = '';
  switch (g.phase) {
    case 'ready':
      if (g.type === 'relay') body = relayPicker(g, q);
      else if (g.type === 'hint') body = hintPicker(g);
      else if (g.tk) body = g.aloud ? '' : tkReady(g);
      else if (ONLY_TYPES.includes(g.type) && !g.aloud) body = (g.type === 'buzzer' ? firstPick(g) : goalPick(g)) + onlyPicker(g);
      break;
    case 'open':
      if (['choice', 'majority', 'free'].includes(g.type)) {
        body = goalN(g) || g.tk ? judgingPanel() : g.type !== 'free' ? choiceTally(g) : `<p class="muted center">${g.own ? '締め切ると、1人ずつの正解と自動で照らし合わせます' : '締め切ると、答えごとに○×を決める画面になります'}</p>${g.fw ? `<div class="buzzq"><h3>いま答える人（押した順）</h3><ol>${arr(g.queue).filter((p) => g.only?.[p]).map((p, i) => `<li>${i + 1}. ${esc(nameOf(p))}${S.answers[p] ? ` <small>「${esc(S.answers[p].v)}」</small>` : ''}</li>`).join('')}</ol></div>` : ''}`;
      } else if (g.type === 'buzzer') body = buzzerPanel(g, q);
      else if (g.type === 'minhaya') body = minhayaPanel(g, q);
      else if (g.type === 'points') body = pointsPanel(g, q);
      else if (g.type === 'relay') body = relayPanel(g, q);
      else if (g.type === 'hint') body = hintPanel(g, q);
      break;
    case 'closed': body = choiceTally(g); break;
    case 'judging': body = judgingPanel(g, q); break;
    case 'reveal': body = revealSummary(g); break;
  }
  // 司会ボード：上から どの問題か・残り時間 → 段階 → 問題と正解 → 人数 → いますることと大きいボタン → 中身 → 次の問題
  const pts = g.phase === 'ready' ? `<div class="ptsbar"><span>配点</span>${[...new Set([50, 100, 200, 300, g.points ?? 100])].sort((x, y) => x - y).map((p) => `<button class="btn sm ${(g.points ?? 100) === p ? 'on' : ''}" data-act="q-points" data-p="${p}">${p}</button>`).join('')}</div>` : '';
  const redo = g.phase !== 'ready' ? `<button class="btn sm ghost" data-act="q-redo">${g.phase === 'reveal' ? '得点を取り消してやり直す' : 'この問題を最初から'}</button>` : '';
  const nx = qs[pos + 1];
  return `<div class="card qz"><div class="qtop"><div class="qhead"><span class="qno">${g.set ? `${esc(g.set)}　` : ''}第${no}問<small> / ${tot}</small></span><span class="tag t-${g.type}">${typeName(g)}</span><span class="tag">${g.points ?? 100}点</span></div>${qClock(g)}</div>
    ${S.game?.qtest ? testBar(g) : ''}${stepsBar(g)}
    <dl class="qa"><dt>問題</dt><dd class="qa-q">${esc(q.text ?? g.text ?? '')}</dd>${g.img ? `<dt>写真</dt><dd>${qimg(g.qid) ? `<img class="qimg-host" src="${qimg(g.qid)}" alt="">` : '<span class="muted">（読み込み中）</span>'}</dd>` : ''}${answerLine(q, g)}</dl>
    ${qStats(g, q)}
    ${destBar('quiz')}
    ${actBox(g, q, qs)}${boardBtn(g)}${!S.game?.qtest && g.phase === 'ready' ? testBar(g) : ''}
    ${g.type === 'relay' && g.phase === 'ready' ? relayMemo(q) : ''}${body}${g.type === 'relay' && g.phase !== 'ready' ? relayMemo(q) : ''}${pts}
    ${redo ? `<div class="row wrap gap qopts">${redo}</div>` : ''}
    <div class="qnext"><span class="qnext-l">${nx ? `次：${noText(qs, pos + 1)} <span class="tag t-${nx.type}">${TYPE_SHORT[nx.type]}</span> ${esc(String(nx.text || ''))}` : ns != null ? `次：${esc(setLabel(ns))}（${esc(setLabel(curSet()))}はこれが最後）` : '次：ランキング（これが最後の問題）'}</span></div>
    <div class="navbar">
      <button class="btn sm" data-act="q-prepare" data-i="${qPrev(g)}" ${qPrev(g) >= 0 ? '' : 'disabled'} title="←キー">‹ 前の問題</button>
      <span class="navpos">第${no}問 / ${tot}</span>
      <button class="btn sm" data-act="${nx ? 'q-prepare' : ns != null ? 'sec-next' : 'mode'}" data-i="${pos + 1}" data-mode="ranking">${nx ? '次の問題 ›' : ns != null ? '次のセクション ›' : 'ランキング ›'}</button>
    </div>${list}${RESET_BTN}</div>`;
}
// 時間のある形式（残り時間と時間調整を出す）
const TIMED = ['choice', 'majority', 'free', 'relay', 'hint'];
// 大画面に全員の解答をチームごとの一覧で出す（締め切ってから。○×は発表してから付く）
const canBoard = (g) => ['choice', 'majority', 'free'].includes(g?.type) && !g.first && ['closed', 'judging', 'reveal'].includes(g.phase);
const boardBtn = (g) => (canBoard(g) ? `<div class="row gap boardrow"><button class="btn ${g.board ? 'on' : ''}" data-act="board" data-v="${g.board ? 0 : 1}">${g.board ? '全員の解答の一覧をしまう' : '大画面に全員の解答を出す'}</button></div>` : '');
const setBoard = busyWrap(async (on) => {
  const g = G(); if (!canBoard(g) || !!g.board === on) return; if (!on) return db.set('game/q/board', null); const T = S.game?.teams; const q = curQ();
  const ps = quizFolk().map((r) => r.pid).filter((p) => S.answers[p] || quizPids().includes(p)); const tof = (p) => (!teamOn(T) ? 0 : isDummy(p) ? dummyTeam(p) : T.members?.[p] ?? -1); if (!ps.length) return toast('答えた人がいません');
  const val = (v) => (typeof v === 'number' ? `${SHAPES[v]?.mark || ''} ${arr(g.choices)[v] ?? arr(q.choices)[v] ?? ''}` : String(v)); const ids = [...new Set(ps.map(tof))].sort((a, b) => (a < 0) - (b < 0) || a - b);
  await db.set('game/q/board', ids.map((i) => ({ i, n: !teamOn(T) ? '全員' : i < 0 ? 'チームなし' : teamName(T, i), a: ps.filter((p) => tof(p) === i).map((p) => ({ p, v: S.answers[p] ? val(S.answers[p].v) : null })) })));
});
// 右上：残り時間と、時間の調整（±10秒・止める）
function qClock(g) {
  const adj = (d, l) => `<button class="btn sm" data-act="q-time" data-d="${d}" aria-label="${d > 0 ? `${d}秒のばす` : `${-d}秒へらす`}">${l}</button>`;
  if (!TIMED.includes(g.type) || goalN(g)) {
    if (g.type === 'minhaya' && g.phase === 'open' && g.answerer) return `<div class="qclock"><small>入力の残り</small><b class="qc-n"><span data-deadline="${g.answerDeadline}"></span>秒</b></div>`;
    return g.phase === 'ready' || g.phase === 'open' ? '<div class="qclock none"><small>制限時間</small><b class="qc-s">なし</b></div>' : '';
  }
  if (g.phase === 'ready') return `<div class="qclock"><small>制限時間</small><b class="qc-n">${limText(+g.limit || 20)}</b><div class="qc-adj">${adj(-10, '−10秒')}${adj(10, '＋10秒')}</div></div>`;
  if (g.phase === 'open' && g.deadline) {
    const st = g.tPause != null;
    return `<div class="qclock ${st ? 'paused' : ''}"><small>${st ? '止めています' : '残り'}</small><b class="qc-n"><span ${secAttrs(g)}></span>${secUnit(g)}</b><div class="timer"><div class="bar"><i ${barAttrs(g)}></i></div></div>
      <div class="qc-adj">${adj(-10, '−10秒')}${adj(10, '＋10秒')}<button class="btn sm ${st ? 'primary' : ''}" data-act="q-pause">${st ? '再開' : '止める'}</button></div></div>`;
  }
  return '';
}
// 人数の帯：答える人・回答数・正解・不正解・まだ（形式ごとに、いま意味のあるものだけ）
function qStats(g, q) {
  const n = quizPids().length; let five = false; const cells = []; const cell = (l, v, c = '') => cells.push(`<div class="qstat ${c}"><small>${l}</small><b>${v}</b></div>`);
  const mk = quizMarks(); const cnt = (k) => Object.values(mk).filter((x) => x === k).length; const rv = g.phase === 'reveal';
  if (g.type === 'relay') cell('答える人', arr(g.order).length ? `${relayTeams(g, S.game?.teams).map((x) => `${esc(teamName(S.game.teams, x.i))} `).join('')}${arr(g.order).length}人${g.fill ? '・穴埋め' : g.back ? '・往復' : ''}` : '未選択');
  else if (g.type === 'hint') cell('当てる人', Object.keys(g.guessers || {}).length ? `${Object.keys(g.guessers).length}人` : '未選択');
  else if (g.type === 'points') cell('点をあげる人', `${Object.keys(rv ? g.result?.gains || {} : awardOf()).length}人`);
  else cell('答える人', `${n}人<small> ${g.tk ? 'チーム' : onlyOf(g) ? '指定' : '全員'}</small>`);
  if (g.phase !== 'ready') {
    if (g.tk === 'moji' || g.one) { // チームで答える：人数ではなくチームで数える
      const st = tkState(g); const k = g.tk === 'moji' ? Object.keys(g.ts || {}).length || st.filter((t) => t.ok).length : st.filter((t) => t.by).length;
      cell(g.tk === 'moji' ? '正解したチーム' : '答えたチーム', `${k} / ${st.length}`, g.tk === 'moji' && k ? 'ok' : '');
    } else if (['choice', 'majority', 'free'].includes(g.type)) {
      const a = rv ? n - cnt('none') : nAnswered(); five = true; const known = rv || !(g.type === 'majority' || (g.tk === 'same' && g.phase === 'open') || (g.type === 'choice' && q.answer == null));
      cells.push(`<div class="qstat"><small>回答</small><b class="big-num"><b>${a}</b><span class="of"> / ${n}人</span></b></div>`);
      if (known) { cell('正解', cnt('ok'), 'ok'); cell('不正解', cnt('ng'), 'ng'); }
      cell(g.phase === 'open' ? 'まだ' : '未回答', Math.max(0, n - a));
    } else if (g.type === 'buzzer' || g.type === 'minhaya') {
      if (g.first) cell('正解', `${firstOk(g)} / ${firstN(g)}人`, 'ok'); cell('押した人', arr(g.queue).length); cell(g.first ? '不正解' : 'お手つき', g.first ? Object.values(g.fj || {}).filter((v) => !v).length : Object.keys(g.locked || {}).length, 'ng');
      if (!g.first || rv) cell(rv ? '正解した人' : 'いま答える人', rv ? (g.result?.winner ? (g.result.winners || [g.result.winner]).map((p) => esc(nameOf(p))).join('・') : 'なし') : g.answerer ? esc(nameOf(g.answerer)) : '—', rv && g.result?.winner ? 'ok' : '');
    } else if (g.type === 'relay') { const len = g.fill ? leftN(g, q) : relaySeq(g).length; const t = rv ? arr(g.result?.steps).length : g.fill ? arr(g.steps).length : g.turn || 0; if (g.fill && !rv) cell('いま答える人', esc(nameOf(relayNow(g)))); cell('正解した数', `${t} / ${len}`, rv && g.result?.cleared ? 'ok' : ''); }
    else if (g.type === 'hint') { const hg = arr(g.hg); const dn = rv ? arr(g.result?.ok).filter(Boolean).length : Object.keys(g.done || {}).length; cell('当たり', `${dn} / ${hg.length}`, dn ? 'ok' : ''); }
    if (rv && !five) cell('点が入った人', `${Object.values(g.result?.gains || {}).filter((v) => v > 0).length}人`);
  }
  return `<div class="qstats ${five ? 'five' : ''}">${cells.join('')}</div>`;
}
// 段階の帯：いまどこにいるか
function stepsBar(g) {
  const mid = { choice: [['open', '回答中'], ['closed', '締め切り']], majority: [['open', '回答中'], ['closed', '締め切り']], free: [...(g.fw ? [['x', '早押し']] : []), ['open', g.fw ? '記入中' : g.goal ? 'ヒントと回答' : '回答中'], ['judging', '○×判定']], points: [['open', '点をあげる人を選ぶ']], buzzer: g.first && g.fway !== 'voice' ? [['open', '早押し中'], ['x', '記入']] : [['open', '早押し中']], minhaya: [['open', '早押し中']] }[g.type] || [['open', '挑戦中']];
  const L = [['ready', '準備'], ...(g.type === 'free' && !g.fw && !g.goal ? [['aloud', '読み上げ']] : []), ...mid, ['reveal', '正解発表']]; const now = g.phase === 'ready' && g.aloud ? 'aloud' : g.phase; const at = L.findIndex(([k]) => k === now);
  return `<ol class="qsteps">${L.map(([, n], i) => `<li class="${i === at ? 'on' : i < at ? 'did' : ''}" ${i === at ? 'aria-current="step"' : ''}>${n}</li>`).join('')}</ol>`;
}
// その画面がスマホ・大画面に出ていないときだけ、出すボタンを見せる（phone=false: 遊ぶ人だけのスマホに出るゲーム）
function destBar(m, phone = true) {
  const sc = S.game?.screen || {}; const out = [];
  if (phone && !S.game?.phoneFollow) {
    const all = claimedPids(); const n = onScreen(m).length; const rest = all.filter((p) => phoneMode(S.game, p) !== m && !sepBusy()[p]);
    if (all.length && rest.length) out.push(`<div class="dest ${n ? '' : 'ng'}"><span>スマホ：${PANEL_NAMES[m]}の画面は <b>${n}</b> / ${all.length}人</span><button class="btn sm ${n ? '' : 'primary'}" data-act="dest-phone" data-m="${m}">${n ? `残り${rest.length}人にも出す` : '全員に出す'}</button></div>`);
  }
  if (!sc.follow && !scrShow().includes(m)) out.push(`<div class="dest ng two"><span>大画面：${PANEL_NAMES[m]}が出ていません</span><button class="btn sm primary" data-act="scr-only" data-p="${m}">大画面に出す</button>${scrShow().length < 4 ? `<button class="btn sm" data-act="scr-add" data-p="${m}">いまのに並べる</button>` : ''}</div>`);
  return out.join('');
}
// いますること（1〜2行）と、押すボタン
function actBox(g, q, qs) {
  const step = nextStep(g, qs); const n = quizPids().length; let msg = ''; let btn = ''; let sub = '';
  const big = (s) => `<button class="btn ${s.warn ? 'warn' : 'primary'} big stepbtn" data-act="step" data-sig="${stepSig()}" title="→キー / スペース">${s.label}</button>`;
  const end = (t) => `<button class="btn sm ghost" data-act="q-reveal">${t}</button>`;
  if (step) btn = big(step);
  if (g.phase === 'ready') {
    if (!step) { msg = g.rep ? `チームの${repWord(g.rep)}を決めてください` : g.type === 'relay' ? '下で答える人を順番に選んでください' : '下で当てる人を選んでください'; btn = '<button class="btn primary big stepbtn" disabled>出題する（先に下で選ぶ）</button>'; }
    if (g.type === 'relay' && (g.cutN || 0) > Object.keys(cutNow(g, q)).length) sub = `<p class="warn">消す答えがあと ${g.cutN - Object.keys(cutNow(g, q)).length}個 選ばれていません（このまま出題もできます）</p>`;
    if (g.rep && !onlyOf(g)) sub = `<p class="warn">${repWord(g.rep)}がまだ決まっていません（下の「答える人」で決める）</p>`;
    if (step) msg = { buzzer: g.hn ? '押すと問題と1つ目のヒントが出て、早押しが始まります' : '押すと問題文が1文字ずつ出て、早押しが始まります', minhaya: '押すと問題文が1文字ずつ出ます。判定は自動です', points: '押すとお題が出ます。終わったら点をあげる人を選びます', relay: `押すとタイマー（${limText(g.limit)}）が始まります`, hint: `押すと当てる人以外のスマホにお題が出て、タイマー（${limText(g.limit)}）が始まります` }[g.type] || `押すと問題が出て、タイマー（${limText(g.limit)}）が始まります`;
    if (g.type === 'choice' && q.answer == null) sub = '<p class="warn">この問題は正解が未設定です（問題一覧の「編集」で設定できます）</p>';
    if (g.own) { const om = ownMap(q); const no = quizPids().filter((p) => !om[p]); if (no.length) sub = `<p class="warn">正解が入っていない人が${no.length}人います：${no.slice(0, 8).map((p) => esc(nameOf(p))).join('・')}${no.length > 8 ? ' ほか' : ''}（問題の「編集」で入れる）</p>`; }
    if (step && goalN(g)) msg = `押すと問題と1つ目のヒントが出ます。${goalN(g)}人が正解するまで続きます（時間制限なし）`;
    else if (step && g.type === 'free') { msg = g.aloud ? `${aloudBox(g, q)}押すと大画面に問題${g.hn ? 'と1つ目のヒント' : ''}が出て、${limText(+g.limit || 20)}のタイマーが動きます` : '押すと下に読み上げる文が大きく出ます。大画面にはまだ問題を出しません'; sub += g.aloud ? '<button class="btn sm ghost" data-act="q-aloud" data-on="0">準備に戻る</button>' : '<button class="btn sm ghost" data-act="q-noread">読み上げずにすぐ出す</button>'; }
    if (step && readBz(g)) { msg = '押すと早押しが始まって、下に読み上げる文が大きく出ます。読んでいる途中でも押せます。大画面にはまだ問題を出しません'; sub += '<button class="btn sm ghost" data-act="q-noread">読み上げずに、大画面に1文字ずつ出す</button>'; }
    const aw = onlyAway(g); if (aw.length) sub += `<p class="warn">答える人のうち ${aw.map((p) => esc(nameOf(p))).join('・')} のスマホがクイズの画面になっていません${n ? '' : '（このままだと誰も答えられません）'}</p>`;
    else if (onlyOf(g)) sub += `<p class="muted">この問題に答えるのは ${n}人（${quizPids().map((p) => esc(nameOf(p))).join('・')}）</p>`;
  } else if (g.phase === 'open') {
    if (goalN(g)) { const mk = Object.values(goalMarks()); msg = `<b class="who1">正解 ${mk.filter(Boolean).length} / ${goalN(g)}人</b><br>${goalN(g)}人が正解すると自動で締め切ります。${mk.includes(false) ? `不正解の${mk.filter((v) => !v).length}人は、${hintLeft(g, q) ? '次のヒントを出すと' : '下のボタンで'}もう1回答えられます` : ''}`; if (!step?.warn) sub = '<button class="btn sm ghost" data-act="goal-close">ここで締め切る</button>'; }
    else if (['choice', 'majority', 'free'].includes(g.type)) { msg = g.tPause != null ? 'タイマーを止めています' : `${g.fw ? `押した${n}人がスマホで解答中。` : ''}${g.tk === 'moji' ? '時間切れか、全部のチームが正解すると' : g.one ? '時間切れか、全部のチームが答えると' : '時間切れか、全員が答えると'}自動で締め切ります`; if (hintLeft(g, q)) sub = `<button class="btn" data-act="hint-next" data-n="${arr(g.hints).length}">次のヒントを出す（${arr(g.hints).length + 1} / ${g.hn}）</button>`; }
    else if (g.type === 'points') { const k = Object.keys(awardOf()).length; msg = k ? `${k}人を選択中。よければ確定` : '下で点をあげる人をタップ'; if (!k) { btn = '<button class="btn primary big stepbtn" disabled>確定して発表（0人）</button>'; sub = end('だれにも点をあげずに終わる'); } }
    else if (g.type === 'buzzer' && g.first) {
      const N = firstN(g); const Q = buzzOrder(); const fj = g.fj || {}; const k = firstOk(g); const bt = Q.filter((b) => fj[b.pid] == null).map((b) => esc(nameOf(b.pid))); const okL = Q.filter((b) => fj[b.pid]).map((b) => esc(nameOf(b.pid)));
      if (g.answerer) { msg = `<b class="who1">${esc(nameOf(g.answerer))}</b> さんの答えを聞いて、○か×${bt.length > 1 ? `（このあと ${bt.slice(1).join('・')}）` : ''}<br><small class="muted">○×は、全員の答えを聞き終わるまで大画面に出ません</small>`;
        btn = `<div class="ox2"><button class="btn ok big" data-act="buzz-judge" data-ok="1" data-pid="${g.answerer}">○ 正解</button><button class="btn ng big" data-act="buzz-judge" data-ok="0" data-pid="${g.answerer}">× 不正解</button></div>`; }
      else if (g.fb) msg = `${k >= N ? `${N}人の正解がそろいました。` : 'もう押せる人がいません。'}${okL.length ? `正解は <b class="who1">${okL.join('・')}</b> さん` : '正解した人はいませんでした'}`;
      else if (g.winUntil) msg = `<b class="who1">${bt.join('・')}</b> さんが押した。あと <b data-deadline="${g.winUntil}"></b> 秒だけほかの人も押せます（いままでの正解 ${k} / ${N}人）${g.aloud ? aloudBox({ ...g, answerer: 1 }, q, '読むのを止めてください') : ''}`;
      else { msg = `だれかが押すのを待っています（正解 ${k} / ${N}人）`; if (g.aloud) msg = aloudBox(g, q, Object.keys(fj).length ? '続きを読み上げてください（途中でも押せます）' : '読み上げてください（途中でも押せます）') + msg; sub = end(k ? 'ここで終わって正解を発表' : '正解者なしで正解を発表'); }
    }
    else if (g.type === 'buzzer') {
      const lock = Object.keys(g.locked || {}).length; const left = n - lock;
      msg = g.answerer ? `<b class="who1">${esc(nameOf(g.answerer))}</b> さんの答えを聞いて、○か×` : left > 0 ? '誰かが押すのを待っています' : '全員お手つきです';
      if (g.aloud && left > 0) msg = g.answerer ? `${msg}${aloudBox(g, q, '読むのを止めてください')}` : `${aloudBox(g, q, lock ? '続きを読み上げてください（途中でも押せます）' : '読み上げてください（途中でも押せます）')}${msg}`;
      if (g.answerer) btn = `<div class="ox2"><button class="btn ok big" data-act="buzz-judge" data-ok="1" data-pid="${g.answerer}">○ 正解</button><button class="btn ng big" data-act="buzz-judge" data-ok="0" data-pid="${g.answerer}">× 不正解</button></div>`;
      if (!g.answerer && left <= 0) btn = '<button class="btn primary big stepbtn" data-act="q-reveal">正解を発表</button>'; else sub = `${end('正解者なしで正解を発表')}`;
    } else if (g.type === 'minhaya') { msg = g.answerer ? `<b class="who1">${esc(nameOf(g.answerer))}</b> さんが入力中（残り<b data-deadline="${g.answerDeadline}"></b>秒）。判定は自動です` : '誰かが押すのを待っています。全文が出て5秒で自動で発表'; sub = end('正解者なしで正解を発表'); }
    else if (g.type === 'relay') {
      const order = relaySeq(g); const t = g.turn || 0; const u = g.back ? '回' : '人';
      if (g.fill) { const o = arr(g.order); const nw = relayNow(g); const nxp = foldAt(o, t + 1);
        msg = `${relayTeamHTML(g, S.game?.teams)}<span class="relay-now"><small>${arr(g.steps).length} / ${leftN(g, q)}個 正解</small><b>${esc(nameOf(nw))}</b><span>次: ${esc(nameOf(nxp))}</span></span>`;
        btn = `<div class="ox2 one"><button class="btn ng big" data-act="relay-ng" data-t="${t}">× 不正解（同じ人がもう一度）</button></div><p class="muted">正解は、下の一覧で言われた答えの ○ を押す（番号は写真の穴の番号）</p>`; sub = end('ここで終了して結果発表');
      } else {
      msg = `${relayTeamHTML(g, S.game?.teams)}<span class="relay-now"><small>${t + 1}${u}目 / ${order.length}${u}</small><b>${esc(nameOf(order[t]))}</b><span>${order[t + 1] ? `次: ${esc(nameOf(order[t + 1]))}` : 'ラスト'}</span></span>`; const by = {}; for (const x of arr(g.steps)) if (x.i != null) by[x.i] = x;
      btn = isNums(g) ? `<p class="muted">合ってたら、言われた番号を押す。答えが大画面に開いて次の人へ</p><div class="numpad">${acceptOf(q).map((a, i) => (cutOf(g)[i] != null ? `<span class="np cut"><i>${i + 1}</i><b>${senHTML(bankText(a))}</b></span>` : by[i] ? `<span class="np hit"><i>${i + 1}</i><b>${senHTML(bankText(a))}</b></span>` : `<button class="np" data-act="relay-ok" data-t="${t}" data-i="${i}" data-a="${esc(a)}" aria-label="${i + 1}番 ${esc(bankText(a))} 正解"><i>${i + 1}</i><b>${senHTML(bankText(a))}</b></button>`)).join('')}</div><div class="ox2 one"><button class="btn ng big" data-act="relay-ng">× 不正解</button></div>`
        : `<div class="ox2"><button class="btn ok big" data-act="relay-ok" data-t="${t}">○ 正解 → 次へ</button><button class="btn ng big" data-act="relay-ng">× 不正解</button></div>`;
      sub = `${arr(g.steps).length ? `<button class="btn sm ghost" data-act="relay-undo" data-t="${t}">1つ戻す（押し間違い）</button>` : ''}${end('ここで終了して結果発表')}`; }
    } else if (g.type === 'hint') { msg = '当てる人が口で答えたら、下の ○ を押す'; sub = end('ここで終了して結果発表'); }
  } else if (g.phase === 'closed') msg = n && nAnswered() >= n ? '全員が答えたので締め切りました' : '締め切りました。まだ正解は出ていません';
  else if (g.phase === 'judging' && g.fw) { // 早押しの1回ぶんの判定
    const l = firstLeft(g); const k = fwOk(); msg = `○×を確かめてください（正解 ${k} / ${firstN(g)}人）。${l ? '続きから再開します' : k >= firstN(g) ? '人数がそろいました' : 'もう押せる人がいません'}`;
    if (l) sub = end('ここで終わって正解を発表');
  } else if (g.phase === 'judging' && goalN(g)) { msg = `正解 ${fwOk()} / ${goalN(g)}人。○×を確かめて発表`; if (fwOk() < goalN(g)) sub = '<button class="btn" data-act="goal-back">締め切らずに続ける</button>'; }
  else if (g.phase === 'judging' && g.tk) msg = { moji: 'チームごとの○×は自動で付いています。確かめて発表', uniq: '○×を確かめて発表（かぶりは自動で外れます）', same: 'チームごとに、そろったかを確かめて発表' }[g.tk];
  else if (g.phase === 'judging') msg = g.own ? '○×は自動で付いています。確かめて発表' : '下の答えをタップして○×を決めてから発表';
  else if (g.phase === 'reveal') { const nx = qs[qPos(g) + 1]; msg = nx ? `正解を発表中。次は ${TYPE_SHORT[nx.type]}「${esc(String(nx.text || ''))}」` : nextSec() != null ? `正解を発表中。${esc(setLabel(curSet()))}はこれで終わり。次は「${esc(setLabel(nextSec()))}」` : '正解を発表中。これが最後の問題です'; }
  return `<div class="actbox ${g.phase}"><p class="act-msg">${msg}</p>${g.type === 'relay' && g.phase === 'open' ? '<p class="rlw" data-rlwait></p><button class="btn sm restskip" data-act="rest-skip">すぐ再開する</button>' : ''}${testActs(g)}${btn}${sub}</div>`;
}

// 記述は、司会が読み上げてから大画面に出す。game/q/aloud の間は phase が ready のままなので、問題文はまだ game に書かない
const setAloud = busyWrap(async (on) => { const g = G(); if (g?.phase !== 'ready' || g.type !== 'free' || !!g.aloud === on) return; await db.update('game', { 'q/aloud': on || null, driver: db.uid }); });
// 早押しも読み上げる（ヒントつきは問題文を最初から出すので別）。読んでいる途中で押せるように、phase は open で game/q/aloud を付け、text は空のまま
const readBz = (g) => g.type === 'buzzer' && !g.hn;
const showAloud = busyWrap(async () => { const g = G(); const q = curQ(); if (g?.phase !== 'open' || g.type !== 'buzzer' || !g.aloud || g.answerer || g.winUntil || g.fb) return; await db.update('game', { 'q/aloud': null, 'q/text': q.text || '', driver: db.uid }); });
function aloudBox(g, q, t = '読み上げてください（大画面とスマホにはまだ出ていません）') {
  return `<div class="aloud ${g.answerer ? 'stop' : ''}"><small>${t}</small>${g.answerer ? '' : `<p>${esc(q.text || '')}</p>`}</div>`; // 押されたあとは止める合図だけ（問題文はすぐ上にある）。○×を画面の中に入れるため
}
const hintLeft = (g, q) => g.hn && arr(g.hints).length < hintsOf(q).length;
// いまの段階で「次へ」を押したら何をするか
function nextStep(g, qs) {
  const pos = qPos(g); const last = pos + 1 >= qs.length;
  const ns = nextSec();
  const toNext = last && ns != null ? { label: `次のセクションへ（${esc(setLabel(ns))}）`, run: () => goSec(ns) } : last ? { label: 'ランキングを出す', run: () => setMode('ranking') } : { label: `次の問題へ（${noText(qs, pos + 1)}）`, run: () => prepareQ(pos + 1) };
  switch (g.phase) {
    case 'ready': return (g.type === 'relay' && !arr(g.order).length) || (g.rep && !onlyOf(g) && !g.test) || (g.type === 'hint' && !Object.keys(g.guessers || {}).length) ? null : g.type === 'free' && !goalN(g) ? (g.aloud ? { label: '大画面に問題を出す', run: openQ } : { label: '問題を読み上げる', run: () => setAloud(true) }) : readBz(g) ? { label: '問題を読み上げる（早押し開始）', run: openQ } : { label: g.test ? 'テストで出題する' : '出題する', run: openQ };
    case 'open':
      if (goalN(g)) { const k = arr(g.hints).length; if (hintLeft(g, curQ())) return { label: `次のヒントを出す（${k + 1} / ${g.hn}）`, run: () => nextTry(k) }; if (Object.values(goalMarks()).includes(false)) return { label: '不正解の人に、もう1回答えてもらう', run: () => nextTry(null, true) }; }
      if (['choice', 'majority', 'free'].includes(g.type)) return { label: '締め切る', run: closeQ, warn: true };
      if (g.type === 'points') return !Object.keys(awardOf()).length ? null : { label: `確定して発表（${Object.keys(awardOf()).length}人）`, run: () => revealQ() };
      if (g.type === 'buzzer' && !g.answerer && hintLeft(g, curQ())) { const k = arr(g.hints).length; return { label: `次のヒントを出す（${k + 1} / ${g.hn}）`, run: () => nextHint(k) }; }
      if (g.first && g.fb) return g.answerer ? null : { label: '正解を発表', run: () => revealQ() };
      if (g.type === 'buzzer' && g.aloud && !g.answerer && !g.winUntil) return { label: '読み終わったので大画面にも出す', run: showAloud };
      return null; // 早押し・みんはや・リレーは上の ○/× で進める
    case 'closed': return { label: '正解を発表', run: () => revealQ() };
    case 'judging': if (g.fw && firstLeft(g)) return { label: `${g.aloud ? '読み上げ' : '早押し'}を再開（あと${firstLeft(g)}人 正解するまで）`, run: firstGo }; return { label: '正解を発表', run: () => revealQ() };
    case 'reveal': return toNext;
  }
  return null;
}
// 得点を取り消して、同じ問題をもう一度
// クイズを最初の状態に戻す（問題と出題順は残す）
const resetQuiz = busyWrap(async () => {
  if (!confirm('クイズを最初の状態に戻しますか？\n\n消えるもの: いま出ている問題、みんなの回答、回答履歴\n残るもの: 登録した問題、出題する順番、名簿')) return;
  const zero = confirm('点数も全員0に戻しますか？\n\nOK＝0に戻す／キャンセル＝点数はそのまま');
  await db.update('', { 'game/q': null, 'game/qtest': null, ...(useLine() ? {} : { 'game/qset': null }), answers: null, buzz: null, results: null, hintWord: null, ...(zero ? { scores: null } : {}) });
  toast(`クイズを初期化しました${zero ? '（点数も0）' : ''}`);
});
const redoQ = busyWrap(async () => {
  const g = G(); if (!g) return;
  if (!S.qbank?.[g.qid]) return toast('この問題は問題一覧から消されています');
  const gains = g.test ? {} : S.results?.[g.key]?.g ?? (g.phase === 'reveal' ? g.result?.gains : null) ?? {}; // 履歴を消したあとでも、発表に出ている点を取り消す
  const has = Object.values(gains).some(Boolean);
  if (!confirm(has ? 'この問題で入った得点を取り消して、もう一度出しますか？' : 'この問題を最初からやり直しますか？')) return;
  if (G()?.key !== g.key) return;
  const u = {};
  for (const [pid, v] of Object.entries(gains)) if (v) u[`scores/${pid}`] = (S.scores?.[pid] || 0) - v;
  u[`results/${g.key}`] = null; u[`hintWord/${g.key}`] = null;
  Object.assign(u, newRound(g.qid, g.index)); // 取り消しと出し直しを1回で書く（途中で止まって点だけ消える、を防ぐ）
  await db.update('', u);
});

function answerLine(q, g) {
  const hs = hintsOf(q); const open = g.phase === 'ready' ? 0 : g.phase === 'reveal' ? hs.length : arr(g.hints).length;
  const hr = hs.length && g.hn ? `<dt>ヒント</dt><dd class="hhost">${hs.map((t, i) => `<span class="${i < open ? 'on' : ''}"><b>${i + 1}</b>${esc(t)}<small>${i < open ? '表示中' : 'まだ'}</small></span>`).join('')}</dd>` : '';
  const row = (l, v, c = 'ans') => `${hr}<dt class="qa-a">${l}</dt><dd class="qa-a ${c}">${v}</dd>`; // クイズタブでは真ん中に出すので隠す（.qa-a）
  const acc = acceptOf(q).map(senHTML);
  if (g.type === 'choice') return row('正解', q.answer != null && SHAPES[q.answer] ? `${SHAPES[q.answer].mark} ${esc(arr(q.choices)[q.answer] ?? '')}` : '未設定', q.answer != null ? 'ans' : 'ans warn');
  if (g.type === 'majority') { const L = majOK(g); return g.phase !== 'reveal' ? row('正解', '一番多く選ばれた答え（発表のとき決まる）', 'muted') : L.length ? row('正解', L.map((i) => `${SHAPES[i].mark} ${esc(arr(q.choices)[i] ?? '')}`).join(' ／ ')) : row('正解', '回答なし', 'muted'); }
  if (g.tk === 'same') return row('正解', `なし（${g.part ? 'いちばん多い答えをそろえた人' : '全員の答えがそろったチーム'}に点）`, 'muted');
  if (g.own) return row('正解', `人ごとに違う（${Object.keys(q.own || {}).length}人ぶん登録）`, 'muted');
  if (g.type === 'points') return row('正解', '司会が点をあげる人を選ぶ', 'muted');
  if (g.type === 'hint') return row('お題', acc[0] || '未設定', acc.length ? 'ans' : 'ans warn');
  if (g.type === 'relay' && g.phase === 'open' && (g.fill || isNums(g))) return hr; // すぐ下のボタンに全部の答えが出ているので、二重に出さない
  if (g.type === 'relay') return row('解答例', acc.length ? `${acc.slice(0, 12).join(' ／ ')}${acc.length > 12 ? ` ほか${acc.length - 12}個` : ''}` : '未設定', acc.length ? 'ans' : 'ans warn');
  return row(acc.length > 1 ? '正解（例）' : '正解', acc.join(' ／ ') || '未設定', acc.length ? 'ans' : 'ans warn');
}
function counts(g) {
  const n = arr(g.choices).length || 4; const c = Array(n).fill(0);
  for (const a of Object.values(S.answers)) if (typeof a.v === 'number' && a.v < n) c[a.v]++;
  return c;
}
function choiceTally(g) {
  if (!['choice', 'majority'].includes(g.type)) return '';
  const c = counts(g); const ch = arr(g.choices);
  return `<div class="tally">${ch.map((t, i) => `<div class="trow ${SHAPES[i].cls}">${choiceHTML(i, t)}<b>${c[i]}</b></div>`).join('')}</div>`;
}

function buzzOrder() {
  const L = Object.entries(S.buzz).map(([pid, b]) => ({ pid, at: b.at })).sort((a, b) => a.at - b.at);
  return L;
}
function buzzerPanel(g) {
  const order = buzzOrder(); const locked = g.locked || {};
  const rows = order.map((b, i) => `<li class="${b.pid === g.answerer ? 'now' : ''} ${locked[b.pid] ? 'out' : ''}">${i + 1}. ${esc(nameOf(b.pid))} <small>+${((b.at - order[0].at) / 1000).toFixed(2)}秒</small>${locked[b.pid] ? ' ×' : g.fj?.[b.pid] ? ' ○' : ''}</li>`).join('');
  return `${g.readStart ? '<p class="mh-host"><span data-minhaya></span></p>' : ''}<div class="buzzq"><h3>${g.first ? `押した人　${order.length}人（正解 ${firstOk(g)} / ${firstN(g)}人）` : '押した順'}</h3><ol>${rows || '<li class="muted">まだ誰も押していません</li>'}</ol></div>`;
}
function minhayaPanel(g) {
  const len = (g.text || '').length; const locked = Object.keys(g.locked || {});
  const ans = g.answerer ? S.answers[g.answerer] : null;
  return `<p class="mh-host"><span data-minhaya></span></p>
    <p>表示 <b data-minhaya-n></b> / ${len}文字 ${g.paused ? '（一時停止中）' : ''}</p>
    ${ans ? `<p class="big-num">「${esc(ans.v)}」</p>` : ''}
    ${g.lastWrong ? `<p>直前の誤答: ${esc(nameOf(g.lastWrong.pid))}「${esc(S.answers[g.lastWrong.pid]?.v ?? g.lastWrong.v)}」 ${g.lastWrong.v !== '（時間切れ）' || S.answers[g.lastWrong.pid] ? '<button class="btn sm ok" data-act="mh-override">やっぱり正解</button>' : ''}</p>` : ''}
    ${locked.length ? `<p class="muted">お手つき: ${locked.map((p) => esc(nameOf(p))).join('、')}</p>` : ''}
    `;
}
function pointsPanel(g, q) {
  const people = quizFolk().filter((r) => isDummy(r.pid) || S.claims?.[r.pid] || teamAt(S.game?.teams, r.pid) != null).map((r) => ({ ...r, name: dispName(r) }));
  const def = g.points ?? 100;
  return `<p class="hint">ゲームの結果に合わせて、点をあげる人をタップ（もう一度で取り消し）。点数は個別に変えられる。</p>
    ${teamedGrid(people, (r) => `<div class="aw ${awardOf()[r.pid] != null ? 'on' : ''}">
      <button class="nm" data-act="pt-toggle" data-pid="${r.pid}" data-def="${def}">${esc(r.name)}</button>
      ${awardOf()[r.pid] != null ? `<span class="adj"><button data-act="pt-adj" data-pid="${r.pid}" data-d="-10">−</button><b>${awardOf()[r.pid]}</b><button data-act="pt-adj" data-pid="${r.pid}" data-d="10">＋</button></span>` : ''}</div>`, (i) => `<button class="btn sm" data-act="pt-team" data-t="${i}" data-def="${def}">チーム全員</button>`)}`;
}

// 早押しの終わり方：1人が正解したら終わり（押した順に1人ずつ）か、N人が正解するまで続ける。答え方は、スマホに書く（write）か、口で順番に（voice）
const FIRST_NS = [3, 5, 10];
function firstPick(g) {
  const n = +g.first || 0; const b = (v, t) => `<button class="btn sm ${n === v ? 'on' : ''}" data-act="bz-first" data-n="${v}">${t}</button>`;
  const w = (v, t) => `<button class="btn sm ${(g.fway || 'write') === v ? 'on' : ''}" data-act="bz-way" data-w="${v}">${t}</button>`;
  return `<div class="ptsbar"><span>正解する人数</span>${b(0, '1人で終わり')}${[...new Set([...FIRST_NS, ...(n ? [n] : [])])].sort((x, y) => x - y).map((v) => b(v, `${v}人まで`)).join('')}</div>${n ? `<div class="ptsbar"><span>答え方</span>${w('write', 'スマホに書く')}${w('voice', '口で順番に')}</div><p class="hint">${`だれかが押したら読み上げを止めて、そこから3秒だけほかの人も押せる。押した人全員が${g.fway === 'voice' ? '押した順に口で答えて' : `スマホに書いて（${limText(g.limit)}）`}判定。正解が${n}人になるまで、続きから再開して繰り返す。不正解の人は、この問題ではもう押せない。正解した人は、早く押した順に高い点。`}</p>` : ''}`;
}
async function setFirst(v) { // 出題前だけ。いまの問題と、問題そのものの両方に残す
  const g = G(); if (!g || g.phase !== 'ready' || g.type !== 'buzzer') return;
  const u = {}; for (const [k, x] of Object.entries(v)) { u[`game/q/${k}`] = x; if (S.qbank?.[g.qid]) u[`qbank/${g.qid}/${k}`] = x; }
  await db.update('', u).catch(wfail);
}
// 押せる3秒が終わった：その回に押した人だけがスマホで答える自由記述に切り替える。このあとの締め切り・○×・発表は自由記述と同じ
const firstClose = (g) => {
  const now = db.now(); const queue = buzzOrder().map((b) => b.pid); const bt = queue.filter((p) => g.fj?.[p] == null); if (!bt.length) return null;
  const u = { type: 'free', fw: true, queue, only: Object.fromEntries(bt.map((p) => [p, true])), only0: onlyOf(g) || null, rep0: g.rep || null, winUntil: null, rep: null, answerer: null, acceptBuzz: false, acceptAnswers: true, answeredCount: 0, openedAt: now, barStart: null, deadline: now + (g.limit || 20) * 1000 };
  return u;
};
// N人が正解するまで：だれかが押したら読み上げを止めて、そこから3秒だけほかの人も押せる → その回に押した人全員の答えを聞く（書く）→ 判定
// → 正解がN人に足りなければ読み上げを再開、を繰り返す（同じ回に正解した人は、N人を超えても全員正解）。g.fj/{pid} = その人の○×（判定ずみ）、g.fb = その回の答えを聞いている間の人、g.winUntil = 押せる残り時間
const FIRST_WAIT = 3000;
const fwOk = () => freeGroups().filter((x) => x.ok).flatMap((x) => x.pids).length;
function firstResume(g, fj) { // もう一度、早押しの受付に戻す
  const u = { type: 'buzzer', phase: 'open', fw: null, fb: null, winUntil: null, answerer: null, acceptBuzz: true, acceptAnswers: false, deadline: null, barStart: null, tPause: null, tFull: null, stopAt: null, fj };
  if (g.fw) Object.assign(u, { only: g.only0 || null, rep: g.rep0 || null, only0: null, rep0: null });
  for (const [p, v] of Object.entries(fj)) if (!v) u[`locked/${p}`] = true;
  if (g.readStart) Object.assign(u, { paused: false, readStart: db.now() });
  return u;
}
const firstGo = busyWrap(async () => {
  const g = G(); if (!g?.first || !firstLeft(g)) return;
  if (g.fw && g.phase === 'judging') { const ok = new Set(freeGroups().filter((x) => x.ok).flatMap((x) => x.pids)); await db.update('game', { ...Object.fromEntries(Object.entries(firstResume(g, Object.fromEntries(arr(g.queue).map((p) => [p, ok.has(p)])))).map(([k, v]) => [`q/${k}`, v])), driver: db.uid }); }
  else if (g.type === 'buzzer' && g.fb && !g.answerer) await db.update('game', { ...Object.fromEntries(Object.entries(firstResume(g, { ...(g.fj || {}) })).map(([k, v]) => [`q/${k}`, v])), driver: db.uid });
});
// 上から順に開くヒント（qbank/{qid}/hints）。1つ目は出題と同時に出る
const hintsOf = (q) => (HINT_TYPES.includes(q?.type) ? arr(q.hints).map((x) => String(x).trim()).filter(Boolean) : []);
// 「N人が正解するまで」のヒント問題：次のヒントを出して（again はヒントなしで）、不正解だった人がもう1回答えられるようにする
const nextTry = busyWrap(async (n, again) => {
  const g = G(); if (!goalN(g) || g.phase !== 'open') return; const L = hintsOf(curQ()); const i = arr(g.hints).length; if (!again && (n !== i || i >= L.length)) return;
  const mk = goalMarks(); const u = again ? {} : { [`game/q/hints/${i}`]: L[i].slice(0, 200), 'game/q/hn': L.length };
  for (const p of Object.keys(mk)) if (!mk[p]) { u[`answers/${g.key}/${p}`] = null; u[`game/q/fj/${p}`] = null; u[`game/q/miss/${p}`] = (g.miss?.[p] || 0) + 1; }
  if (Object.keys(u).length) await db.update('', { ...u, 'game/driver': db.uid });
});
const goalBack = busyWrap(async () => { const g = G(); if (!goalN(g) || g.phase !== 'judging' || fwOk() >= goalN(g)) return; await db.update('game', { 'q/phase': 'open', 'q/acceptAnswers': true, driver: db.uid }); });
function goalPick(g) {
  if (g.type !== 'free' || !g.hn || g.own) return ''; const n = +g.goal || 0; const b = (v, t) => `<button class="btn sm ${n === v ? 'on' : ''}" data-act="hint-goal" data-n="${v}">${t}</button>`;
  return `<div class="ptsbar"><span>終わり方</span>${b(0, '時間で締め切る')}${[...new Set([...FIRST_NS, ...(n ? [n] : [])])].sort((x, y) => x - y).map((v) => b(v, `${v}人が正解するまで`)).join('')}</div>${n ? '<p class="hint">時間制限なし。ヒントを1つ出すごとに、1人1回答えられる。不正解の人は、次のヒントでもう1回。正解した人は、早い順に高い点。</p>' : ''}`;
}
async function setGoal(n) { const g = G(); if (!g || g.phase !== 'ready' || g.type !== 'free' || !g.hn) return; await db.update('', { 'game/q/goal': n || null, ...(S.qbank?.[g.qid] ? { [`qbank/${g.qid}/goal`]: n || null } : {}) }).catch(wfail); }
const nextHint = busyWrap(async (n) => { const g = G(); const L = hintsOf(curQ()); const i = arr(g?.hints).length; if (!g || g.phase !== 'open' || !g.hn || g.answerer || (n != null && n !== i) || i >= L.length) return; await db.update('game/q', { [`hints/${i}`]: L[i].slice(0, 200), hn: L.length }); });

// ---- リレー（順番に口頭で答える。○で次の人へ、×は同じ人がもう一度） ----
// リレーの運営メモ（解答例など）。司会だけに見える。大画面・参加者には出さない
let memoOpen = true;
// ---- 問題ごとの回答者の指定 ----
let onlyOpen = false;
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('onlybox') && e.target.isConnected) onlyOpen = e.target.open; }, true);
// 代表者・サブリーダーの印と、選ぶ欄（チーム戦のパネルと「答える人」で共通）
const roleTag = (T, p) => (teamReps(T).includes(p) ? '<span class="rep">代表</span>' : teamSubs(T).includes(p) ? '<span class="rep sub">サブ</span>' : '');
// 点数に入れない人：チームごとに何人でも。選ぶと札が付き、札の×で戻す
// 代表・サブリーダー・点数に入れない人の枠。名前をドラッグして入れる。中の名前はタップか、枠の外へドラッグで外れる
const ROLE_BOX = { rep: '代表', sub: 'サブリーダー', bench: '点数に入れない' };
const roleBoxes = (T, i, m) => `<div class="roleboxes">${Object.entries(ROLE_BOX).map(([k, label]) => { const L = k === 'bench' ? m.filter((p) => isBench(T, p)) : [(k === 'sub' ? teamSubs(T) : teamReps(T))[i]].filter(Boolean);
  return `<div class="rolebox ${L.length ? '' : 'empty'}" data-drop-team="${k}:${i}"><small>${label}</small>${L.map((p) => `<button class="chip dragc" data-act="role-del" data-role="${k}" data-t="${i}" data-pid="${p}" title="タップで外す">${esc(nameOf(p))}<i aria-hidden="true">×</i></button>`).join('') || '<span class="muted">ドラッグで入れる</span>'}</div>`; }).join('')}</div>`;
// 名前を箱に落としたとき。to = チーム番号 | 'none' | 'staff' | '役:チーム番号'。role = 役の枠から引っぱってきたときの、その役
async function dropTeam(pid, to, role) {
  const T = S.game?.teams || {}; const [k, n] = to.includes(':') ? to.split(':') : [null, to]; const st = n === 'staff'; const v = st || n === 'none' ? null : +n; const was = T.members?.[pid] ?? null; const u = {}; const N = { ...T, reps: { ...(T.reps || {}) }, subs: { ...(T.subs || {}) } };
  const put = (a, i, x) => { u[`${a}/${i}`] = x; N[a][i] = x; }; const off = (a) => { for (const i of Object.keys(N[a])) if (N[a][i] === pid) put(a, i, null); };
  if (was !== v || isStaff(T, pid) !== st) { Object.assign(u, { [`members/${pid}`]: v, [`staff/${pid}`]: st || null, [`bench/${pid}`]: null }); N.members = { ...T.members, [pid]: v }; off('reps'); off('subs'); }
  else if (role === 'bench' && k !== 'bench') u[`bench/${pid}`] = null;
  else if ((role === 'rep' || role === 'sub') && k !== role) off(`${role}s`);
  if (k === 'bench') u[`bench/${pid}`] = v; else if (k) { off(k === 'rep' ? 'subs' : 'reps'); put(`${k}s`, v, pid); }
  if (!Object.keys(u).length) return; const g = G(); const up = Object.fromEntries(Object.entries(u).map(([p, x]) => [`game/teams/${p}`, x])); if (g?.rep && g.phase === 'ready') up['game/q/only'] = repOnly(g.rep, N);
  await db.update('', up);
}
// 人数の差：名簿にいる人で数えて、いちばん少ないチーム（0人は除く）に合わせる。先に外してある人は、要らなくなっていれば戻す
//   返り値：[{ t, over: 外す人数（マイナスなら戻す人数）}]。点数に入る人数がもうそろっていれば空
const benchGap = (T, ts) => {
  const L = ts.map((t) => { const m = t.members.filter((p) => S.roster?.[p]); return { t, m, out: m.filter((p) => isBench(T, p)) }; }).filter((x) => x.m.length);
  if (L.length < 2 || new Set(L.map((x) => x.m.length - x.out.length)).size === 1) return [];
  const lo = Math.min(...L.map((x) => x.m.length)); return L.map((x) => ({ ...x, over: x.m.length - lo - x.out.length })).filter((x) => x.over);
};
const benchEven = busyWrap(async (how) => {
  const T = S.game?.teams || {}; const pt = (p) => S.scores?.[p] || 0; const add = []; const back = [];
  for (const { t, m, out, over } of benchGap(T, teamScores({ ...T, n: T.n || 2 }, S.scores, true))) {
    const L = shuffled(over > 0 ? m.filter((p) => !out.includes(p)) : out); if (how === 'low') L.sort((a, b) => (over > 0 ? pt(a) - pt(b) : pt(b) - pt(a)));
    for (const p of L.slice(0, Math.abs(over))) (over > 0 ? add : back).push([p, t]);
  }
  if (!add.length && !back.length) return; const line = ([p, t]) => `${t.name}: ${nameOf(p)}（${pt(p)}点）`;
  if (!confirm([add.length ? `この人の点を、チームの点数に入れません（本人の点はそのまま。あとで戻せます）\n${add.map(line).join('\n')}` : '', back.length ? `この人の点は、チームの点数に戻します\n${back.map(line).join('\n')}` : ''].filter(Boolean).join('\n\n'))) return;
  const key = (x) => JSON.stringify([x?.members || {}, x?.bench || {}]); if (key(await db.get('game/teams')) !== key(T)) { toast('ほかの司会がチームを変えました。もう一度押してね'); return; } // 確認を出している間に変わっていたら、外しすぎになるのでやめる
  await db.update('game/teams/bench', Object.fromEntries([...add.map(([p, t]) => [p, t.i]), ...back.map(([p]) => [p, null])]));
});
const roleSel = (T, i, k, people, label) => { const now = (k === 'sub' ? teamSubs(T) : teamReps(T))[i]; return `<label class="repsel">${label}<select data-${k}="${i}"><option value="">決めていません</option>${people.filter((r) => T.members?.[r.pid] === i).map((r) => `<option value="${r.pid}" ${now === r.pid ? 'selected' : ''}>${esc(dispName(r))}${S.claims?.[r.pid] ? '' : '（未参加）'}</option>`).join('')}</select></label>`; };
function onlyPicker(g) {
  const o = onlyOf(g) || {}; const n = Object.keys(o).length; const T = S.game?.teams; const sb = sepBusy();
  const people = rosterList(S.roster).filter((r) => !r.noQuiz);
  const where = (r) => (!S.claims?.[r.pid] ? '未参加' : sb[r.pid] || phoneMode(S.game, r.pid) !== 'quiz' ? '別の画面' : '');
  const reps = repPids(T, g.rep);
  const teams = teamOn(T) ? Array.from({ length: T.n || 2 }, (_, i) => { const m = people.filter((r) => T.members?.[r.pid] === i); const all = m.length && m.every((r) => o[r.pid]); return m.length ? `<button class="btn sm ${all ? 'on' : ''}" data-act="only-team" data-t="${i}">${esc(teamName(T, i))}</button>` : ''; }).join('') : '';
  return `<details class="onlybox" ${n || g.rep || onlyOpen ? 'open' : ''}><summary>答える人：<b>${g.rep ? `${repWord(g.rep)}だけ（${reps.map((p) => esc(nameOf(p))).join('・') || '未定'}）` : n ? `${n}人を指定` : '全員'}</b>${n || g.rep ? '' : '<span class="muted">　タップで指定できます</span>'}</summary>
    <p class="hint">この問題に答える人をタップ（もう一度で外す）。選ばなければ全員。指定はこの問題に保存されます。</p>
    <div class="row wrap gap"><button class="btn sm ${n || g.rep ? '' : 'on'}" data-act="only-all">全員</button>${teamOn(T) ? [true, 'sub', 'both'].map((k) => `<button class="btn sm ${g.rep === k ? 'on' : ''}" data-act="only-rep" data-k="${k}">${k === 'both' ? '代表者とサブ' : `${repWord(k)}だけ`}</button>`).join('') : ''}${teams}</div>
    ${g.rep && T ? `<div class="reps">${Array.from({ length: T.n || 2 }, (_, i) => `${g.rep === 'sub' ? '' : roleSel(T, i, 'rep', people, `${esc(teamName(T, i))}の代表者`)}${g.rep === true ? '' : roleSel(T, i, 'sub', people, `${esc(teamName(T, i))}のサブリーダー`)}`).join('')}</div>` : ''}
    ${teamedGrid(people, (r) => `<div class="aw ${o[r.pid] ? 'on' : ''}"><button class="nm" data-act="only-pick" data-pid="${r.pid}">${roleTag(T, r.pid)}${esc(dispName(r))}${where(r) ? `<small class="aw-w">${where(r)}</small>` : ''}</button></div>`)}</details>`;
}
// 出題前だけ変えられる。いまの問題（game/q）と問題そのもの（qbank）の両方に書く
async function setOnly(next) {
  const g = G(); if (!g || g.phase !== 'ready' || !ONLY_TYPES.includes(g.type)) return;
  const v = Object.keys(next).length ? next : null; const u = { 'game/q/only': v, 'game/q/rep': null };
  if (S.qbank?.[g.qid]) { u[`qbank/${g.qid}/only`] = v; u[`qbank/${g.qid}/rep`] = null; }
  await db.update('', u).catch(wfail);
}
// 代表者解答：答えるのは各チームの代表者・サブリーダーだけ（game/q/rep と only、問題には qbank/{qid}/rep。種類は ui.js の repPids）
const repOnly = (k, T = S.game?.teams) => { const r = repPids(T, k).filter((p) => S.roster?.[p] && !S.roster[p].noQuiz); return r.length ? Object.fromEntries(r.map((p) => [p, true])) : null; };
async function setRep(k) {
  const g = G(); if (!g || g.phase !== 'ready' || !ONLY_TYPES.includes(g.type)) return;
  const o = repOnly(k); if (!o) toast(`チームごとの${repWord(k)}を選んでね`);
  const u = { 'game/q/rep': k, 'game/q/only': o }; if (S.qbank?.[g.qid]) { u[`qbank/${g.qid}/rep`] = k; u[`qbank/${g.qid}/only`] = null; }
  await db.update('', u).catch(wfail);
}
// 代表者（k='rep'）・サブリーダー（'sub'）を決めた・替えたとき。1人で両方はできないので、もう片方からは外す。出題前の「代表者解答」の問題なら、答える人も入れ替える
async function setTeamRep(k, i, pid) {
  const T = S.game?.teams || {}; const g = G(); const a = `${k}s`, b = k === 'rep' ? 'subs' : 'reps'; const u = { [`game/teams/${a}/${i}`]: pid || null };
  const N = { ...T, [a]: { ...(T[a] || {}), [i]: pid || null } }; if (pid && T[b]?.[i] === pid) { u[`game/teams/${b}/${i}`] = null; N[b] = { ...T[b], [i]: null }; }
  if (g?.rep && g.phase === 'ready') u['game/q/only'] = repOnly(g.rep, N);
  await db.update('', u).catch(wfail);
}
// 指定した人のうち、いまクイズの画面にいない人
const onlyAway = (g) => { const o = onlyOf(g); if (!o) return []; const here = new Set(quizAll()); return Object.keys(o).filter((p) => !here.has(p)); };
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('qmemo') && e.target.isConnected) memoOpen = e.target.open; }, true);
function relayMemo(q) {
  return `<details class="qmemo" ${memoOpen && q.memo ? 'open' : ''}><summary>運営メモ（解答例）${q.memo ? '' : '　まだありません'}</summary>${q.memo ? `<p class="qmemo-t">${esc(q.memo)}</p>` : ''}<div class="row between"><span class="muted">司会だけに見えます</span><button class="btn sm" data-act="q-edit" data-id="${esc(G()?.qid || '')}">メモを${q.memo ? '直す' : '書く'}</button></div></details>`;
}
function relayPicker(g, q) {
  const order = arr(g.order); const N = g.runners || 5;
  const people = quizFolk().filter((r) => !r.noQuiz);
  const L = acceptOf(q); const ct = cutNow(g, q); const nc = Object.keys(ct).length; const cn = Math.max(g.cutN || 0, nc); const num = g.fill || isNums(g);
  const cutBox = L.length > 1 ? `<div class="cutbox"><p class="muted rl-h">先に消す答え：<b>${cn ? `${cn}個` : 'なし'}</b>${cn ? `（残り <b>${L.length - cn}</b>個で挑戦）` : ''}</p>
    <div class="row wrap gap"><button class="btn sm" data-act="cut-n" data-d="-1" ${cn < 1 ? 'disabled' : ''}>−</button><b class="cut-c">${cn}</b><button class="btn sm" data-act="cut-n" data-d="1" ${cn >= L.length - 1 ? 'disabled' : ''}>＋</button>${[5, 10].filter((k) => k < L.length).map((k) => `<button class="btn sm" data-act="cut-n" data-n="${L.length - k}">${k}個にする</button>`).join('')}${nc ? '<button class="btn sm ghost" data-act="cut-clear">選び直す</button>' : ''}</div>
    ${cn ? `<p class="hint">相手チームに選んでもらって、消す答えをタップ（もう一度で戻す）。<b>${nc}</b> / ${cn}個　大画面にも「消した答え」として出ます。</p><div class="cut-list">${L.map((a, i) => `<button class="cutb ${ct[i] != null ? 'on' : ''}" data-act="cut-pick" data-i="${i}">${num ? `<i>${i + 1}</i>` : ''}${senHTML(num ? bankText(a) : a)}</button>`).join('')}</div>` : ''}</div>` : '';
  return `${cutBox}<p class="muted rl-h">人数</p><div class="row wrap gap">${[...new Set([4, 5, 6, 7, N])].sort((a, b) => a - b).map((n) => `<button class="btn sm ${n === N ? 'on' : ''}" data-act="relay-size" data-n="${n}">${n}人</button>`).join('')}</div>
    <p class="hint">答える人を順番にタップ（もう一度で外す）。大画面とスマホに順番が出る。</p>
    ${teamedGrid(people, (r) => { const i = order.indexOf(r.pid); return `<div class="aw ${i >= 0 ? 'on' : ''}"><button class="nm" data-act="relay-pick" data-pid="${r.pid}">${i >= 0 ? `${i + 1}. ` : ''}${esc(dispName(r))}${S.claims?.[r.pid] || isDummy(r.pid) ? '' : '<small class="aw-w">未参加</small>'}</button></div>`; }, (i) => `<button class="btn sm" data-act="relay-rand" data-t="${i}" data-n="${N}">このチームから${N}人</button>`)}
    <div class="row wrap gap"><button class="btn sm" data-act="relay-rand" data-n="${N}">ランダムで${N}人</button>${order.length ? '<button class="btn sm ghost" data-act="relay-clear">選び直す</button>' : ''}<span class="muted"><b>${order.length}</b> / ${N}人</span></div>
    <p class="muted rl-h">回り方</p><div class="row wrap gap">${[[0, '1周'], [1, '往復'], [2, '穴埋め']].map(([v, n]) => `<button class="btn sm ${(g.fill ? 2 : g.back ? 1 : 0) === v ? 'on' : ''}" data-act="relay-back" data-v="${v}">${n}</button>`).join('')}${g.fill ? `<span class="muted">${order.length > 1 ? `${[...order.map((_, i) => i + 1), ...order.map((_, i) => order.length - i)].join('→')}→… と折り返して、` : ''}答え${acceptOf(q).length}個が全部出るまで。答えられるまで同じ人</span>` : ''}${g.back && order.length ? `<span class="muted">${relaySeq(g).map((p) => order.indexOf(p) + 1).join('→')}（${relaySeq(g).length}回答）</span>` : ''}${isNums(g) ? '<span class="muted">番号は答える人が自分で選ぶ</span>' : ''}</div>
    <p class="muted rl-h">合計の制限時間：<b>${limText(g.limit)}</b></p><div class="row wrap gap">${[30, 60, RELAY_SEC, 120, 180, 300].map((n) => `<button class="btn sm ${+g.limit === n ? 'on' : ''}" data-act="relay-limit" data-n="${n}">${limText(n)}</button>`).join('')}<button class="btn sm" data-act="relay-limit" data-d="-10">−10秒</button><button class="btn sm" data-act="relay-limit" data-d="10">+10秒</button></div>`;
}
function relayPanel(g, q) {
  const order = relaySeq(g); const t = g.turn || 0; const steps = arr(g.steps);
  if (g.fill) { // 穴埋め：番号つきの答えを全部見せて、言われた所の○を押す
    const by = {}; for (const x of steps) if (x.i != null) by[x.i] = x; const miss = g.miss || {}; const now = relayNow(g);
    return `<div class="fill-list">${acceptOf(q).map((a, i) => cutOf(g)[i] != null ? `<div class="fl cut"><span class="n">${i + 1}</span><b>${senHTML(a)}</b><small>消した</small></div>` : `<div class="fl ${by[i] ? 'hit' : ''}"><span class="n">${i + 1}</span><b>${senHTML(a)}</b>${by[i] ? `<small>${esc(nameOf(by[i].pid))}</small><button class="btn sm ghost" data-act="fill-undo" data-i="${i}" aria-label="${i + 1}番の○を取り消す">取り消す</button>` : `<button class="btn ok" data-act="relay-ok" data-t="${t}" data-i="${i}" data-a="${esc(a)}" aria-label="${i + 1}番 正解">○</button>`}</div>`).join('')}</div>
      <div class="fill-ppl">${arr(g.order).map((p) => `<span class="${p === now ? 'now' : ''}">${esc(nameOf(p))} <b>○${steps.filter((x) => x.pid === p).length}</b>${miss[p] ? ` <i>×${miss[p]}</i>` : ''}</span>`).join('')}</div>`;
  }
  const used = new Set(steps.map((x) => normalizeAnswer(x.a)).filter(Boolean));
  return `${acceptOf(q).length && !isNums(g) ? `<p class="hint">言った答えをタップすると、○にして答えも記録する（灰色はもう出た答え）</p>
    <div class="chips sel">${acceptOf(q).filter((_, i) => cutOf(g)[i] == null).map((a) => `<button class="chip ${used.has(normalizeAnswer(a)) ? 'gone' : ''}" data-act="relay-ok" data-t="${t}" data-a="${esc(a)}">${senHTML(a)}</button>`).join('')}</div>` : ''}
    ${steps.length ? `<ol class="relay-steps">${steps.map((x) => `<li>${esc(nameOf(x.pid))}<span>${senHTML(x.a || '○')}</span></li>`).join('')}</ol>` : ''}`;
}
const relaySetOrder = busyWrap(async (order) => { await db.update('game/q', { order: order.length ? order : null }); });
let relayAt = 0;
// ○で全員がひととおり答えたら、10秒休憩してから次へ。止まっている間に減らないよう、制限時間も同じだけ後ろへ（一時停止中は deadline を触らない）
const restU = (g, turn, now) => { const n = arr(g.order).length; return n > 1 && turn % n === 0 ? { restUntil: now + RELAY_REST, ...shiftDL(g, RELAY_REST) } : { restUntil: null }; };
const shiftDL = (g, ms) => (g.tPause == null && g.deadline ? { deadline: g.deadline + ms, barStart: (g.barStart ?? g.openedAt) + ms } : {});
const restSkip = busyWrap(async () => { const g = G(); const now = db.now(); const w = relayRest(g, now); if (w) await db.update('game/q', { restUntil: null, ...shiftDL(g, -w) }); });
const relayJudge = busyWrap(async (ok, ans, at, slot) => {
  const g = G(); if (!g || g.phase !== 'open' || g.type !== 'relay') return;
  const order = relaySeq(g); const t = g.turn || 0; const pid = relayNow(g); if (!pid) return;
  if ((Number.isInteger(at) && at !== t) || Date.now() - relayAt < 250) return; // 連打で次の人まで○×にしない
  relayAt = Date.now();
  const now = db.now(); if (relayWait(g, now)) return; // × のあとの3秒は押せない
  if (g.fill) { // 穴埋め：○はその番号を開けて次の人へ、×は同じ人がもう一度
    const steps = arr(g.steps); const N = acceptOf(curQ()).length; const cut = cutOf(g);
    if (!ok) { await db.update('game/q', { [`miss/${pid}`]: (g.miss?.[pid] || 0) + 1, flash: { t: 'ng', at: now, pid }, waitUntil: now + RELAY_WAIT }); return; }
    if (!Number.isInteger(slot) || slot < 0 || slot >= N) { toast('下の一覧で、言われた答えの ○ を押してね'); return; }
    if (cut[slot] != null) { toast('その番号は消してあるで'); return; }
    if (steps.some((x) => x.i === slot)) { toast('その番号はもう開いてるで'); return; }
    const next = [...steps, { pid, a: ans || '', i: slot }];
    const fin = next.length >= N - Object.keys(cut).length;
    await db.update('game/q', { steps: next, turn: t + 1, flash: { t: 'ok', at: now, pid }, ...(fin ? {} : restU(g, t + 1, now)) });
    if (fin) await doReveal({ cleared: true });
    return;
  }
  if (!ok) { await db.update('game/q', { flash: { t: 'ng', at: now, pid }, waitUntil: now + RELAY_WAIT }); return; }
  const st = { pid, a: ans || '' };
  if (isNums(g)) { // 押した番号の答えを開く
    const L = acceptOf(curQ()); if (!Number.isInteger(slot) || slot < 0 || slot >= g.nums || !L[slot] || cutOf(g)[slot] != null) { toast('言われた番号を押してね'); return; }
    if (arr(g.steps).some((x) => x.i === slot)) { toast('その番号はもう開いてるで'); return; }
    st.a = L[slot]; st.i = slot;
  } else if (ans && arr(g.steps).some((x) => normalizeAnswer(x.a) === normalizeAnswer(ans))) { toast('その答えはもう出てるで'); return; }
  const steps = [...arr(g.steps), st];
  await db.update('game/q', { steps, turn: t + 1, flash: { t: 'ok', at: now, pid, a: st.i != null ? st.a : null }, ...(t + 1 >= order.length ? {} : restU(g, t + 1, now)) });
  if (t + 1 >= order.length) await doReveal({ cleared: true });
});
// 1周・往復の最後の○を取り消して、その人の番に戻す
const relayUndo = busyWrap(async (at) => {
  const g = G(); if (!g || g.phase !== 'open' || g.type !== 'relay' || g.fill) return;
  const steps = arr(g.steps); const t = g.turn || 0; if (!steps.length || !t || at !== t || Date.now() - relayAt < 250) return;
  relayAt = Date.now(); await db.update('game/q', { steps: steps.length > 1 ? steps.slice(0, -1) : null, turn: t - 1, flash: null, waitUntil: null, restUntil: null, ...shiftDL(g, -relayRest(g, db.now())) });
});
// 穴埋めの○を取り消す（押し間違い）。順番は戻さない
const fillUndo = busyWrap(async (slot) => {
  const g = G(); if (!g || g.phase !== 'open' || !g.fill) return;
  const steps = arr(g.steps).filter((x) => x.i !== slot); if (steps.length === arr(g.steps).length) return;
  await db.update('game/q', { steps: steps.length ? steps : null });
});

// ---- ヒント当て（グループの1人以外にお題が見える。ヒントを聞いて当てる） ----
// グループ = チーム戦ならチームごと、そうでなければクイズ参加者全員で1つ
// チーム戦なら、司会が選んだ「答えるチーム」だけ（game/q/hteams/{i}）。メンバーはチーム全員（正解したら全員に点）
const dummyTeam = (p) => (+p.slice(2) - 1) % (S.game?.teams?.n || 2); // ヒント当てのときだけ、架空の回答者をチームに割り振る
function allHintGroups() {
  const T = S.game?.teams;
  if (teamOn(T)) {
    const ps = quizEligible(); const n = T.n || 2;
    return Array.from({ length: n }, (_, i) => ({ i, name: teamName(T, i), m: [...ps.filter((p) => T.members?.[p] === i), ...(G()?.test ? DUMMIES.map((x) => x.pid).filter((p) => dummyTeam(p) === i) : [])] })).filter((x) => x.m.length);
  }
  return [{ i: 0, name: '全員', m: quizPids() }];
}
function hintGroups() {
  const all = allHintGroups(); if (!teamOn(S.game?.teams)) return all;
  const ht = G()?.hteams || {}; return all.filter((x) => ht[x.i]);
}
function hintPicker(g) {
  const team = teamOn(S.game?.teams); const all = allHintGroups(); const gs = hintGroups(); const gu = g.guessers || {}; const ht = g.hteams || {};
  const teamRow = team ? `<p class="muted">① 答えるチームを選ぶ（いくつでも）</p><div class="row wrap gap">${all.map((x) => `<button class="btn sm ${ht[x.i] ? 'on' : ''}" data-act="hint-team" data-gi="${x.i}">${esc(x.name)}</button>`).join('')}</div>` : '<p class="hint">チーム戦がオフなので全員で1グループ（チームで遊ぶなら「進行」タブの「チーム戦」をオン）。</p>';
  const pick = gs.length ? `${team ? '<p class="muted">② そのチームから当てる人を1人ずつ選ぶ</p>' : '<p class="muted">当てる人を1人選ぶ</p>'}
    ${gs.map((x) => `<div class="hgroup">${team ? `<h4>${esc(x.name)}</h4>` : ''}<div class="award-grid">${x.m.map((p) => `<div class="aw ${gu[p] != null ? 'on' : ''}"><button class="nm" data-act="hint-pick" data-pid="${p}" data-gi="${x.i}">${gu[p] != null ? '当てる: ' : ''}${esc(nameOf(p))}</button></div>`).join('')}</div></div>`).join('')}
    <div class="row wrap gap"><button class="btn sm" data-act="hint-rand">ランダムで選ぶ</button><span class="muted">制限時間 ${g.limit}秒</span></div>` : '';
  return `${teamRow}${pick}<p class="hint">当てる人以外のスマホにお題が出る（当てる人と大画面には出ない）。当てたら${team ? 'そのチーム全員' : '全員'}に点。</p>`;
}
const hintTeam = busyWrap(async (gi) => {
  const g = G(); if (!g || g.phase !== 'ready') return;
  const on = !g.hteams?.[gi]; const gu = { ...(g.guessers || {}) };
  if (!on) for (const [p, v] of Object.entries(gu)) if (v === gi) delete gu[p];
  await db.update('game/q', { [`hteams/${gi}`]: on || null, guessers: Object.keys(gu).length ? gu : null, guesserUids: hintUids(gu) });
});
function hintPanel(g) {
  const hg = arr(g.hg); const done = g.done || {};
  return `<div class="timer"><div class="bar"><i ${barAttrs(g)}></i></div><span class="sec"><b ${secAttrs(g)}></b>秒</span></div>
    <div class="hint-rows">${hg.map((x, k) => `<div class="hrow ${done[k] ? 'ok' : ''}"><span class="nm">${hg.length > 1 ? `<small>${esc(x.n)}</small>` : ''}${esc(nameOf(x.g))}</span>${done[k] ? '<b class="okc">○ 正解</b>' : `<button class="btn ok" data-act="hint-ok" data-k="${k}">○ 正解</button>`}</div>`).join('')}</div>
    <p class="hint">当てる人が口で答えたら ○。ヒントで答えそのものを言ったら、司会の判断で取り消してOK。</p>`;
}
const hintPick = busyWrap(async (pid, gi) => {
  const g = G(); if (!g || g.phase !== 'ready') return;
  const gu = { ...(g.guessers || {}) };
  if (gu[pid] != null) delete gu[pid];
  else { for (const [p, v] of Object.entries(gu)) if (v === gi) delete gu[p]; gu[pid] = gi; }
  // 状況カードから選んだときも、その人のチームを「答えるチーム」に入れる
  const ht = teamOn(S.game?.teams) && gu[pid] != null ? { [`hteams/${gi}`]: true } : {};
  await db.update('game/q', { guessers: Object.keys(gu).length ? gu : null, guesserUids: hintUids(gu), ...ht });
});
function hintUids(gu) { const o = {}; for (const p of Object.keys(gu)) if (S.claims?.[p]) o[S.claims[p]] = true; return Object.keys(o).length ? o : null; }
const hintRand = busyWrap(async () => {
  const g = G(); if (!g || g.phase !== 'ready') return;
  const gu = {}; for (const x of hintGroups()) { const p = x.m[Math.floor(Math.random() * x.m.length)]; if (p) gu[p] = x.i; }
  await db.update('game/q', { guessers: Object.keys(gu).length ? gu : null, guesserUids: hintUids(gu) });
});
const hintOk = busyWrap(async (k) => {
  const g = G(); if (!g || g.phase !== 'open' || g.type !== 'hint') return;
  const hg = arr(g.hg); if (!hg[k] || g.done?.[k]) return;
  const now = db.now(); const done = { ...(g.done || {}), [k]: now };
  await db.update('game/q', { done, flash: { t: 'ok', at: now, pid: hg[k].g } });
  if (hg.every((_, i) => done[i])) await doReveal();
});

// ---- チームで答える問題（game/q/tk） ----
const tkAlias = (q) => acceptOf(q).map((s) => String(s).split(/[／/＝=]/).map((x) => x.trim()).filter(Boolean)).filter((L) => L.length);
const mojiOf = (q) => [...String(acceptOf(q)[0] || '').replace(/\s/g, '')];
// チームと、いま答えるメンバー（答えたあとで画面を変えた人も入れる）。チーム分けが無ければ全員で1チーム
function tkGroups() {
  const T = S.game?.teams; const ps = [...new Set([...quizAll(), ...Object.keys(S.answers).filter((p) => S.roster?.[p])])]; if (!teamOn(T)) return [{ i: 0, name: '全員', m: ps }];
  return Array.from({ length: T.n || 2 }, (_, i) => ({ i, name: teamName(T, i), m: ps.filter((p) => (isDummy(p) ? dummyTeam(p) : T.members?.[p]) === i) })).filter((t) => t.m.length);
}
const tkSeen = (p) => isDummy(p) || !loaded.online || openState(S.online, S.claims?.[p], 'p') !== 'shut'; // 画面を閉じている人
// チームごとの結果：okp＝点が入る人、a＝チームの中の答え
function tkState(g, list = freeGroups()) {
  const of = {}; for (const gr of list) for (const p of gr.pids) of[p] = gr; const j = S.results?.[g.key]?.j || {}; const at = (p) => S.answers[p]?.at || 0;
  const one = g.tk === 'uniq' && g.one; const first = (t) => t.m.filter((p) => of[p]).sort((a, b) => at(a) - at(b))[0]; const G1 = tkGroups(); const ks = one ? G1.map((t) => of[first(t)]?.k).filter(Boolean) : []; // チームで1つ：最初に届いた答えがチームの答え
  const inT = {}; if (g.vs) for (const t of G1) for (const p of t.m) if (of[p]) (inT[of[p].k] ||= new Set()).add(t.i); // ほかのチームとのかぶり：その答えを書いたチーム
  return G1.map((t) => {
    if (one) { const p = first(t); const gr = of[p]; const s = !gr ? '' : !gr.ok ? 'ng' : ks.filter((k) => k === gr.k).length > 1 ? 'dup' : 'ok'; return { ...t, a: gr ? [{ k: gr.k, t: String(S.answers[p].v), n: 1, p: [p], s }] : [], by: p || null, ok: s === 'ok', at: p ? at(p) : 0, okp: s === 'ok' ? t.m : [] }; }
    const by = new Map(); for (const p of t.m) if (of[p]) { const gr = of[p]; if (!by.has(gr.k)) by.set(gr.k, { k: gr.k, t: String(S.answers[p].v), ok: gr.ok, p: [] }); by.get(gr.k).p.push(p); }
    const a = [...by.values()].map((x) => ({ ...x, n: x.p.length, at: Math.min(...x.p.map(at)) })).sort((x, y) => y.n - x.n || x.at - y.at); const r = { ...t, a };
    if (g.tk === 'moji') { const w = a.filter((x) => x.ok).flatMap((x) => x.p).filter((p) => !g.snd || g.snd[p]).sort((x, y) => at(x) - at(y))[0]; return { ...r, ok: !!w, by: w || null, at: w ? at(w) : 0, okp: w ? t.m : [] }; }
    if (g.tk === 'uniq') { for (const x of a) x.s = !x.ok ? 'ng' : (g.vs ? inT[x.k].size > 1 : x.n > 1) ? 'dup' : 'ok'; const okp = a.filter((x) => x.s === 'ok').flatMap((x) => x.p); return { ...r, ok: okp.length > 0, okp }; }
    a.forEach((x, i) => { x.s = (j[jKey(`t:${t.i}:${x.k}`)] ?? i === 0) ? 'ok' : 'ng'; }); // 心を1つに：いちばん多い答え。司会が同じ意味の答えを足せる
    const inc = a.filter((x) => x.s === 'ok').flatMap((x) => x.p); const miss = t.m.filter((p) => !of[p] && tkSeen(p)); const skip = j[jKey(`t:${t.i}:_none`)] === true;
    const all = inc.length > 1 && a.every((x) => x.s === 'ok') && (skip || !miss.length); const ok = g.part ? inc.length > 1 : all;
    return { ...r, ok, all, miss, skip, inc, okp: !ok ? [] : all ? t.m : inc };
  });
}
function tkResult(g, q, st, pts, result, gains) {
  const rk = st.filter((t) => t.ok).sort((a, b) => a.at - b.at).map((t) => t.i); const n = Math.max(2, st.length);
  for (const t of st) for (const p of t.okp) gains[p] = g.tk === 'moji' ? Math.round(pts * (1 - 0.5 * (rk.indexOf(t.i) / (n - 1)))) : pts;
  result.tm = st.map((t) => ({ i: t.i, n: t.name, ok: t.ok, m: t.m.length, c: g.tk === 'same' && !t.ok ? t.inc.length : t.okp.length, r: rk.indexOf(t.i) + 1, by: t.by || null, a: g.tk === 'moji' ? null : t.a.map((x) => ({ t: x.t, n: x.n, s: g.tk === 'same' && !t.ok ? 'ng' : x.s })) }));
  if (g.tk === 'moji') result.answerText = acceptOf(q)[0] || '';
  if (g.tk === 'uniq') { const dup = st.flatMap((t) => t.a.filter((x) => x.s === 'dup').flatMap((x) => (g.one ? t.m : x.p))); if (dup.length) result.dup = Object.fromEntries(dup.map((p) => [p, true])); const used = new Set(st.flatMap((t) => t.a.map((x) => x.k))); const more = tkAlias(q).map((L) => L[0]).filter((x) => !used.has(normalizeAnswer(x))); if (more.length) { result.more = more.slice(0, 10); result.moreN = more.length; } }
}
// 文字カードを配る。番号は並びの答えにならないように混ぜてから振る（全チーム同じ番号）。画面を閉じている人には配らない
function dealMoji(q) {
  const w = mojiOf(q); let o = shuffled(w); for (let i = 0; i < 30 && o.join('') === w.join(''); i++) o = shuffled(w);
  const deck = o.map((c, i) => ({ n: i + 1, c })); const out = {};
  for (const t of tkGroups()) { const on = t.m.filter(tkSeen); const ms = shuffled(on.length ? on : t.m); for (let k = 0; k < Math.max(ms.length, deck.length); k++) (out[ms[k % ms.length]] ||= []).push(deck[k % deck.length]); }
  return out;
}
// 答えを送る人：チームの代表者（画面を閉じていればサブリーダー、どちらもいなければチームのだれでも）。game/q/snd。この形では、間違えても何回でも送れる
function mojiSnd() {
  const T = S.game?.teams; const L = [teamReps(T), teamSubs(T)]; const o = {};
  for (const t of tkGroups()) { const p = L.map((x) => x[t.i]).find((x) => x && t.m.includes(x) && tkSeen(x)); for (const x of p ? [p, ...t.m.filter(isDummy)] : t.m) o[x] = true; }
  return Object.keys(o).length ? o : null;
}
const tkDeal = busyWrap(async () => { const g = G(); if (g?.tk !== 'moji' || g.phase !== 'open') return; await db.update('game', { 'q/moji': dealMoji(curQ()), 'q/snd': g.any ? null : mojiSnd(), driver: db.uid }); toast('いま画面を開いている人で配り直しました'); });
function tkReady(g) {
  const T = S.game?.teams; const L = tkGroups(); const out = teamOn(T) ? quizAll().filter((p) => !isDummy(p) && T.members?.[p] == null) : [];
  return `<p class="hint">${tkRule(g)}</p>${g.tk === 'moji' ? `<div class="ptsbar"><span>答えを送る人</span><button class="btn sm ${g.any ? '' : 'on'}" data-act="tk-any" data-v="0">代表者だけ（何回でも）</button><button class="btn sm ${g.any ? 'on' : ''}" data-act="tk-any" data-v="1">だれでも（1人1回）</button></div>${!g.any && teamOn(T) ? `<p class="hint">${L.map((t) => { const p = teamReps(T)[t.i]; return `${esc(t.name)}：${p ? esc(nameOf(p)) : '<b class="warn">代表者が未定（だれでも送れます）</b>'}`; }).join('　')}</p>` : ''}` : ''}${g.tk === 'uniq' ? `<div class="ptsbar"><span>答え方</span><button class="btn sm ${!g.one && !g.vs ? 'on' : ''}" data-act="tk-one" data-v="0">1人1つ・同じチームの人とかぶったらアウト</button><button class="btn sm ${g.vs ? 'on' : ''}" data-act="tk-one" data-v="vs">1人1つ・ほかのチームとかぶったらアウト</button><button class="btn sm ${g.one ? 'on' : ''}" data-act="tk-one" data-v="1">チームで1つ・ほかのチームとかぶったらアウト</button></div>` : ''}${g.tk === 'same' ? `<div class="ptsbar"><span>点が入る人</span><button class="btn sm ${g.part ? '' : 'on'}" data-act="tk-part" data-v="0">全員そろったチームだけ</button><button class="btn sm ${g.part ? 'on' : ''}" data-act="tk-part" data-v="1">多くそろった人たち</button></div>` : ''}
    <div class="tkh">${L.map((t) => `<div style="--tc:${TEAM_COLORS[t.i % 6]}"><b>${esc(t.name)}</b><span>${t.m.length}人</span></div>`).join('')}</div>${teamOn(T) ? '' : '<p class="warn">チーム分けがまだなので、全員で1チームになります（「進行」タブの「チーム戦」で分ける）</p>'}${out.length ? `<p class="warn">チームに入っていない${out.length}人は見るだけになります：${out.map((p) => esc(nameOf(p))).join('・')}</p>` : ''}`;
}
// 司会の手元：チームごとの状況と、○×の直し
function tkPanel(g, list) {
  const jd = g.phase === 'judging'; const st = tkState(g, list); const box = (t, s, h) => `<div class="tkbox ${s}" style="--tc:${TEAM_COLORS[t.i % 6]}"><h4>${esc(t.name)}<span>${h[0]}</span></h4>${h[1]}</div>`;
  const chips = (t, f) => `<div class="chips">${t.a.map(f).join('') || '<span class="muted">まだ回答なし</span>'}</div>`;
  const body = st.map((t) => {
    if (g.tk === 'moji') { const cs = {}; for (const p of t.m) for (const c of arr(g.moji?.[p])) (cs[c.n] ||= { c: c.c, p: [] }).p.push(p); const tw = S.results?.[g.key]?.tw || {}; const ng = [...t.a.filter((x) => !x.ok), ...t.m.flatMap((p) => arr(tw[p]).map((v) => ({ t: v, n: 1 })))]; return box(t, t.ok ? 'ok' : '', [t.ok ? `○ ${esc(nameOf(t.by))}` : jd ? '× 時間切れ' : `相談中${g.snd ? `（送る人：${t.m.filter((p) => g.snd[p]).length > 2 ? 'だれでも' : t.m.filter((p) => g.snd[p]).map((p) => esc(nameOf(p))).join('・')}）` : ''}`, `<div class="chips">${Object.entries(cs).map(([n, x]) => `<span class="chip"><b>${esc(x.c)}</b> ${x.p.map((p) => esc(nameOf(p))).join('・')}</span>`).join('')}</div>${ng.length ? `<p class="hint">× ${ng.map((x) => `「${esc(x.t)}」${x.n > 1 ? `${x.n}人` : ''}`).join('　')}</p>` : ''}`]); }
    if (g.tk === 'uniq') return box(t, t.ok ? 'ok' : '', [g.one ? (t.by ? `${esc(nameOf(t.by))} が送信` : 'まだ') : `○ ${t.okp.length} / ${t.m.length}人`, chips(t, (x) => `<span class="chip ${x.s === 'ok' ? 'on' : 'neg'}">${esc(x.t)}${x.s === 'dup' ? (g.one || g.vs ? ' かぶり' : ` かぶり${x.n}人`) : x.s === 'ng' ? ' ×' : ''}</span>`)]);
    return box(t, t.ok && jd ? 'ok' : '', [jd ? (t.all ? '○ そろった' : g.part ? `${t.ok ? '○ ' : ''}${t.inc.length} / ${t.m.length}人` : `× ${t.inc.length} / ${t.m.length}人`) : `回答 ${t.m.length - t.m.filter((p) => !S.answers[p]).length} / ${t.m.length}人`, jd ? `${chips(t, (x) => `<button class="chip ${x.s === 'ok' ? 'on' : ''}" data-act="tk-j" data-k="${esc(`t:${t.i}:${x.k}`)}" data-v="${x.s === 'ok' ? 0 : 1}">${esc(x.t)} ${x.n}人</button>`)}${t.miss.length ? `<button class="btn sm ${t.skip ? 'on' : ''}" data-act="tk-j" data-k="t:${t.i}:_none" data-v="${t.skip ? 0 : 1}">未回答${t.miss.length}人を数えない</button>` : ''}` : chips(t, (x) => `<span class="chip">${esc(x.t)} ${x.n}人</span>`)]);
  }).join('');
  const jl = jd && g.tk !== 'same' && list.length ? `<p class="hint">答えごとの○×。違っていたらタップで切り替え。</p><div class="judge">${list.map((gr) => `<button class="jrow ${gr.ok ? 'ok' : 'ng'}" data-act="judge" data-k="${esc(gr.k)}"><span class="mk">${gr.ok ? '○' : '×'}</span><span class="t">${esc(gr.t)}</span><span class="n">${gr.pids.length}人</span></button>`).join('')}</div>` : '';
  return `${jd && g.tk === 'same' ? '<p class="hint">薄紫の答えを「そろった答え」として数えます。同じ意味の答え（鮭と しゃけ など）は、タップで足せます。</p>' : ''}<div class="tkboxes">${body}</div>${g.tk === 'moji' && !jd ? '<button class="btn sm ghost" data-act="tk-deal">いま画面を開いている人で、文字を配り直す</button>' : ''}${jl}`;
}

function freeGroups() {
  if (G()?.own) { // 人ごとに正解が違う：1人ずつ照合する
    const own = ownMap(curQ()); const j = S.results?.[G().key]?.j || {};
    return quizFolk().filter((r) => S.answers[r.pid]).map((r) => { const k = `p:${r.pid}`; const t = String(S.answers[r.pid].v); return { k, t, pids: [r.pid], right: own[r.pid] ?? null, ok: j[jKey(k)] ?? isOwnRight(t, own[r.pid]) }; });
  }
  const groups = new Map(); const al = ['uniq', 'same'].includes(G()?.tk) ? tkAlias(curQ()) : null; // チームの問題は、1枚のカードの「／」の書き方を同じ答えとして数える
  for (const [pid, a] of Object.entries(S.answers)) {
    let k = normalizeAnswer(a.v) || '（空欄）'; const m = al?.find((L) => isCorrectText(a.v, L)); if (m) k = normalizeAnswer(m[0]);
    if (!groups.has(k)) groups.set(k, { k, t: String(a.v), pids: [] });
    groups.get(k).pids.push(pid);
  }
  const acc = al ? al.flat() : acceptOf(curQ());
  const list = [...groups.values()].sort((a, b) => b.pids.length - a.pids.length);
  const j = S.results?.[G()?.key]?.j || {};
  for (const gr of list) gr.ok = j[jKey(gr.k)] ?? isCorrectText(gr.t, acc);
  return list;
}
function judgingPanel() {
  const list = freeGroups(); if (G()?.tk) return tkPanel(G(), list);
  if (G()?.own) return `<p class="hint">1人ずつの正解と照らし合わせて、○×は付けてあります。違っていたらタップで切り替え。</p>
    <div class="judge">${list.map((gr) => `<button class="jrow ${gr.ok ? 'ok' : 'ng'}" data-act="judge" data-k="${esc(gr.k)}"><span class="mk">${gr.ok ? '○' : '×'}</span><span class="t">${esc(nameOf(gr.pids[0]))}：${esc(gr.t)}</span><span class="n">正解 ${esc(gr.right ?? '未登録')}</span></button>`).join('') || '<p class="muted">回答なし</p>'}</div>`;
  return `<p class="hint">同じ答え（表記ゆれは吸収済み）ごとにまとめています。タップで ○/× を切り替え。</p>${judgeRows(list)}`;
}
// 答えごとの○×と、そう答えた人の名前。判定中も発表のあとも、タップで切り替え
const judgeRows = (list) => `<div class="judge">${list.map((gr) => `<button class="jrow ${gr.ok ? 'ok' : 'ng'}" data-act="judge" data-k="${esc(gr.k)}"><span class="mk">${gr.ok ? '○' : '×'}</span><span class="t">${esc(gr.t)}<small>${gr.pids.map((p) => esc(nameOf(p))).join('、')}</small></span><span class="n">${gr.pids.length}人</span></button>`).join('') || '<p class="muted">回答なし</p>'}</div>`;
function revealSummary(g) {
  const r = g.result || {}; const gains = Object.entries(r.gains || {}).sort((a, b) => b[1] - a[1]);
  return `<div class="reveal-sum"><p class="hint">${g.type === 'points' ? '点をあげる人を直すときは' : '正誤を直すときは'}、「解答状況」（スマホでは下）で名前をタップ。${['points', 'relay', 'hint'].includes(g.type) ? '点の有り・無しが入れ替わる。' : '○⇔×が入れ替わって点も直る。'}</p>${r.note ? `<p>${esc(r.note)}</p>` : ''}${g.type === 'free' && !g.tk && !g.own ? `<p class="hint">答えごとにまとめて直すなら、ここをタップ。</p>${judgeRows(freeGroups().map((gr) => ({ ...gr, ok: gr.pids.some((p) => r.gains?.[p] > 0) })))}` : ''}
    ${teamGains(r.gains).length ? `<p class="tgain">${teamGains(r.gains).map(([t, v]) => `<span><span class="tdot" style="--tc:${TEAM_COLORS[t % 6]}"></span>${esc(teamName(S.game.teams, +t))} <b>${v > 0 ? '+' : ''}${v}</b></span>`).join('')}</p>` : ''}
    <p>得点した人 ${gains.filter(([, v]) => v > 0).length}人</p>
    <div class="chips">${gains.map(([pid, v]) => `<span class="chip ${v > 0 ? 'on' : 'neg'}">${esc(nameOf(pid))} ${v > 0 ? '+' : ''}${v}</span>`).join('')}</div></div>`;
}

// ---- クイズの操作 ----
// 新しいラウンドの書き込み内容。番号は、出す順番の中の位置（入っていなければ fallback）
function newRound(qid, fallback = 0, qs = runQs(), test = !!S.game?.qtest) {
  const q = { id: qid, ...S.qbank[qid] }; const at = qs.findIndex((x) => x.id === qid); const no = at >= 0 ? qNo(qs, at) : { set: G()?.set || null, i: fallback, n: G()?.total || qs.length }; const i = no.i;
  const u = { 'game/driver': db.uid, 'game/q': { key: db.key(), qid, index: i, total: Math.max(no.n, i + 1), set: no.set, type: q.type === 'own' || TK_RULE[q.type] ? 'free' : q.type, tk: TK_RULE[q.type] ? q.type : null, part: q.type === 'same' && q.part ? true : null, any: q.type === 'moji' && q.any ? true : null, one: q.type === 'uniq' && q.one ? true : null, vs: q.type === 'uniq' && q.vs && !q.one ? true : null, own: q.type === 'own' || null, img: !!q.img, back: q.type === 'relay' && q.back && !q.fill ? true : null, fill: q.type === 'relay' && q.fill ? true : null, slotN: q.type === 'relay' && q.fill ? arr(q.accept).length : null, nums: (q.type === 'relay' && numsOf(q.accept)) || null, runners: q.type === 'relay' ? +q.runners || 5 : null, limit: +q.limit || 20, points: Number.isFinite(+q.points) ? +(q.points ?? 100) : 100, phase: 'ready', acceptAnswers: false, acceptBuzz: false, answeredCount: 0 } };
  if (q.type === 'relay') { const g0 = G(); const sg = cutSig(q); if (sg) u['game/q'].cutS = sg; if (g0?.qid !== qid || g0.type !== 'relay' || (g0.cutS || '') !== sg) Object.assign(u['game/q'], cutInit(q)); else { const c = Object.entries(cutNow(g0, q)); if (c.length) { u['game/q'].cut = Object.fromEntries(c.map(([i, t]) => [`k${i}`, t])); u['game/q'].total0 = arr(q.accept).length; } if (g0.cutN) u['game/q'].cutN = g0.cutN; } } // 出し直しても、消した答えはそのまま
  if (ONLY_TYPES.includes(q.type) && q.rep) { u['game/q'].rep = q.rep; const o = repOnly(q.rep); if (o) u['game/q'].only = o; }
  else if (ONLY_TYPES.includes(q.type) && q.only) { const o = {}; for (const p of Object.keys(q.only)) if (S.roster?.[p] && !S.roster[p].noQuiz) o[p] = true; if (Object.keys(o).length) u['game/q'].only = o; }
  if (q.type === 'buzzer' && +q.first > 0) Object.assign(u['game/q'], { first: Math.min(99, Math.floor(+q.first)), fway: q.fway === 'voice' ? 'voice' : 'write' });
  if (hintsOf(q).length) u['game/q'].hn = hintsOf(q).length;
  if (q.type === 'free' && hintsOf(q).length && +q.goal > 0) u['game/q'].goal = Math.min(99, Math.floor(+q.goal));
  const old = G(); if (old?.test) Object.assign(u, testClean(old));
  if (test) { // テスト進行：答える人が要る形式は、架空の回答者を先に入れておく
    const R = u['game/q']; R.test = true;
    if (q.type === 'relay') R.order = DUMMIES.slice(0, R.runners).map((x) => x.pid);
    if (q.type === 'hint') { const T = S.game?.teams; const n = teamOn(T) ? T.n || 2 : 1; R.guessers = Object.fromEntries(DUMMIES.slice(0, n).map((x, i) => [x.pid, i])); if (teamOn(T)) R.hteams = Object.fromEntries(DUMMIES.slice(0, n).map((_, i) => [i, true])); }
  }
  if (!(mode2 === 'quiz' && S.game?.mode !== 'quiz')) u['game/mode'] = 'quiz'; // 「もう1つ」で進めているときは上のモードを変えない
  return u;
}
// ---- テスト進行：答える人がいなくても全部の形式を最後まで回せる。点数（scores）と履歴（results）には書かない ----
const testClean = (g) => ({ [`answers/${g.key}`]: null, [`buzz/${g.key}`]: null, [`results/${g.key}`]: null, [`hintWord/${g.key}`]: null });
const setTest = busyWrap(async (on) => {
  const g = G(); if (!!S.game?.qtest === on) return;
  if (on && g && !g.test && ['open', 'closed', 'judging'].includes(g.phase)) return toast('いまの問題が終わってからオンにしてね');
  const u = { 'game/qtest': on || null };
  if (g && (on ? g.phase === 'ready' : g.test)) { // 出しかけの問題は、切り替えたほうの進み方で最初から
    if (S.qbank?.[g.qid]) { Object.assign(u, newRound(g.qid, g.index, runQs(), on)); delete u['game/mode']; } else Object.assign(u, { 'game/q': null }, testClean(g));
  }
  await db.update('', u); toast(on ? 'テスト進行をオンにしました' : 'テスト進行を終わりました。ここからは点が入ります', 3000);
});
function testBar(g) {
  if (!S.game?.qtest) return '<div class="qtest"><span>答える人がいなくても、最後まで試せます</span><button class="btn sm" data-act="qtest" data-on="1">テスト進行</button></div>';
  return `<div class="qtest on"><span><b>テスト進行中</b>　${g && !g.test ? '次の問題からテストになります' : '点数と履歴には残りません。本番の前に必ず終わってね'}</span><button class="btn sm" data-act="qtest" data-on="0">テストを終わる</button></div>`;
}
// 架空の回答者を動かすボタン（回答・早押し・入力）
const nextPress = () => DUMMIES.find((x) => !S.buzz[x.pid]);
function testActs(g) {
  if (!g.test || g.phase !== 'open') return '';
  const b = (k, t) => `<button class="btn sm" data-act="qtest-do" data-k="${k}">${t}</button>`; let h = '';
  if (['choice', 'majority', 'free'].includes(g.type)) { const n = DUMMIES.filter((x) => quizPids().includes(x.pid) && !S.answers[x.pid]).length; if (n) h = b('ans', `テストの${n}人に答えさせる`); }
  else if (g.type === 'buzzer' || g.type === 'minhaya') {
    if (!g.answerer) { const p = nextPress(); if (p && !(g.first && !g.acceptBuzz)) h = b('buzz', `${p.name}に押させる`) + (g.first ? b('buzzall', `まとめて${firstN(g)}人に押させる`) : ''); }
    else if (g.type === 'minhaya' && isDummy(g.answerer) && !S.answers[g.answerer]) h = b('right', '正解を入力させる') + b('wrong', 'まちがいを入力させる');
  }
  return h ? `<div class="qtest-acts">${h}</div>` : '';
}
const testDo = busyWrap(async (k) => {
  const g = G(); const q = curQ(); if (!g?.test || g.phase !== 'open') return;
  const say = (v) => ({ v: typeof v === 'number' ? v : String(v || 'テスト').slice(0, 60), at: db.TS });
  if (k === 'buzz') { const p = nextPress(); if (g.answerer || !p) return; return db.set(`buzz/${g.key}/${p.pid}`, { at: db.TS }); }
  if (k === 'buzzall') { if (g.answerer || !g.first) return; const n = firstN(g); const L = DUMMIES.filter((x) => !S.buzz[x.pid]).slice(0, Math.max(0, n)); if (L.length) await db.update(`buzz/${g.key}`, Object.fromEntries(L.map((x) => [x.pid, { at: db.TS }]))); return; }
  if (k === 'right' || k === 'wrong') { if (g.type !== 'minhaya' || !isDummy(g.answerer) || S.answers[g.answerer]) return; return db.set(`answers/${g.key}/${g.answerer}`, say(k === 'right' ? acceptOf(q)[0] : 'まちがい')); }
  if (k !== 'ans' || !['choice', 'majority', 'free'].includes(g.type)) return;
  const n = arr(g.choices).length || 4; const own = ownMap(q); const u = {};
  DUMMIES.forEach((x, i) => { // 3人に1人くらいは間違える
    if (S.answers[x.pid] || !quizPids().includes(x.pid)) return; const hit = g.goal ? i < 2 || !!g.miss?.[x.pid] : i % 3 < 2; let v;
    if (g.type === 'choice') v = q.answer == null ? i % n : hit ? q.answer : (q.answer + 1 + (i % (n - 1 || 1))) % n;
    else if (g.type === 'majority') v = hit ? 0 : i % n;
    else if (g.tk) { const t = tkGroups().find((z) => z.m.includes(x.pid)); const k = t.m.indexOf(x.pid); const L = tkAlias(q).map((z) => z[0]); v = g.tk === 'same' ? (t.i === 0 || k < 2 ? 'りんご' : 'みかん') : g.tk === 'uniq' ? L[(k === 1 && t.i ? 0 : k) % (L.length || 1)] : t.i === 0 && k === 0 ? 'まちがい' : acceptOf(q)[0]; }
    else v = !hit ? 'まちがい' : g.own ? String(own[x.pid] ?? '').split(/[／/]/)[0] : acceptOf(q)[0];
    u[x.pid] = say(v);
  });
  if (Object.keys(u).length) await db.update(`answers/${g.key}`, u);
});
const prepareQ = busyWrap(async (i, force, sec, list) => { // sec: このセクションに切り替えてから、その i 番目。list: 一覧から直接出すとき
  const qs = list || (sec == null ? runQs() : inSec(sec)); const q = qs[i]; if (!q) return;
  const old = G();
  if (!force && old && ['open', 'closed', 'judging'].includes(old.phase) && !confirm('今の問題がまだ終わっていません。次へ進みますか？（点数は入りません）')) return;
  if (G()?.key !== old?.key) return; // 確認している間に別の端末が進めていた
  const u = newRound(q.id, i, qs); if (sec != null) u['game/qset'] = sec;
  if (old && S.results?.[old.key] && !S.results[old.key].t) u[`results/${old.key}`] = null; // 判定の途中で離れた問題の○×の下書きを片付ける
  if (old?.type === 'hint') u[`hintWord/${old.key}`] = null;
  if (u['game/mode'] && S.game?.mode !== 'quiz' && !onQuizTab()) { goQuizAt = Date.now(); showTab('qbank'); } // ロビーなどから始めたとき
  await db.update('', u);
});

const goSec = (n) => prepareQ(0, false, n);
// 問題一覧の「出す」：いま出題している並びに無い問題なら、その問題のセクションに切り替えて出す（「並べた順」のときは並びはそのまま）
function showQid(id) {
  const at = (L) => L.findIndex((q) => q.id === id); const i = at(runQs()); if (i >= 0) return prepareQ(i);
  if (useLine()) { const L = sortedQ(); return prepareQ(at(L), false, null, L); }
  const s = secName(S.qbank?.[id]?.set); return prepareQ(at(inSec(s)), false, s);
}
const shuffled = (L) => { const a = [...L]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const openQ = busyWrap(async (al = true) => { // al=false：読み上げずに、早押しの問題文を1文字ずつ大画面に出す
  const g = G(); const q = curQ(); if (!g || g.phase !== 'ready') return;
  const now = db.now();
  const u = { 'q/phase': 'open', 'q/aloud': null, 'q/text': q.text || '', 'q/openedAt': now, 'q/barStart': null, 'q/tPause': null, 'q/tFull': null, driver: db.uid };
  if (['choice', 'majority'].includes(g.type)) u['q/choices'] = arr(q.choices);
  if (['choice', 'majority', 'free'].includes(g.type)) { u['q/deadline'] = now + (g.limit || 20) * 1000; u['q/acceptAnswers'] = true; if (goalN(g)) u['q/deadline'] = null; }
  if (g.tk) { // チームの問題：チームに入っていない人は見るだけにする
    const T = S.game?.teams; if (teamOn(T)) u['q/only'] = Object.fromEntries(Object.keys(T.members).filter((p) => S.roster?.[p] && !S.roster[p].noQuiz).map((p) => [p, true]));
    if (g.tk === 'moji') { if (mojiOf(q).length < 2) { toast('正解の1枚目に、2文字以上の言葉を入れてね'); return; } u['q/moji'] = dealMoji(q); u['q/snd'] = g.any ? null : mojiSnd(); u['q/mojiN'] = mojiOf(q).length; }
  }
  const hs = hintsOf(q); Object.assign(u, { 'q/hn': hs.length || null, 'q/hints': hs.length ? [hs[0].slice(0, 200)] : null });
  if (g.type === 'buzzer' && hs.length) u['q/acceptBuzz'] = true; // ヒントが出る早押しは、問題文を最初から全部出す
  else if (g.type === 'buzzer' && al) Object.assign(u, { 'q/acceptBuzz': true, 'q/aloud': true, 'q/text': '' }); // 読み上げの早押し：読んでいる途中でも押せる。問題文は大画面に出すときか発表で書く
  else if (g.type === 'buzzer') Object.assign(u, { 'q/acceptBuzz': true, 'q/readStart': now + 1500, 'q/readOffset': 0, 'q/cps': +q.cps || 6, 'q/paused': false });
  if (g.type === 'relay') {
    if (!arr(g.order).length) { toast('答える人を選んでね'); return; }
    if (g.fill && !acceptOf(q).length) { toast('穴埋めは、問題の「正解」に答えを順番に入れてね（1個目が①）'); return; }
    const ct = cutNow(g, q); if (leftN(g, q) < 1 && acceptOf(q).length) { toast('答えを全部消してるで。1つは残してね'); return; }
    Object.assign(u, { 'q/cut': Object.keys(ct).length ? Object.fromEntries(Object.entries(ct).map(([i, t]) => [`k${i}`, t])) : null, 'q/total0': acceptOf(q).length || null, 'q/deadline': now + (g.limit || 30) * 1000, 'q/turn': 0, 'q/steps': null, 'q/miss': null, 'q/flash': null, 'q/waitUntil': null, 'q/restUntil': null, 'q/slotN': g.fill ? acceptOf(q).length : null, 'q/nums': numsOf(q.accept) || null, 'q/bank': q.opts && !g.fill && acceptOf(q).length ? shuffled([...new Set(acceptOf(q).filter((_, i) => ct[i] == null).map(bankText)), ...fakesOf(q)]) : null });
  }
  if (g.rep) { const o = repOnly(g.rep); if (!o && !g.test) { toast(`チームの${repWord(g.rep)}を決めてね`); return; } u['q/only'] = o; }
  if (g.type === 'hint') {
    const gu = g.guessers || {}; if (!Object.keys(gu).length) { toast('当てる人を選んでね'); return; }
    const word = acceptOf(q)[0] || ''; if (!word) { toast('この問題にお題（正解欄）が入ってないで'); return; }
    const hg = hintGroups().map((x) => ({ n: x.name, g: Object.keys(gu).find((p) => gu[p] === x.i) || null, m: x.m })).filter((x) => x.g);
    if (!hg.length || hg.some((x) => !arr(x.m).length)) { toast('当てる人を選び直してね（チーム分けが変わったか、クイズの画面の人がいません）'); return; }
    const pre = {}; for (const [k, v] of Object.entries(u)) pre[`game/${k}`] = v;
    Object.assign(pre, { 'game/q/deadline': now + (g.limit || 60) * 1000, 'game/q/hg': hg, 'game/q/done': null, 'game/q/flash': null, 'game/q/guesserUids': hintUids(gu), [`hintWord/${g.key}`]: word.slice(0, 60) });
    await db.update('', pre); return;
  }
  if (g.type === 'minhaya') Object.assign(u, { 'q/acceptBuzz': true, 'q/readStart': now + 3000, 'q/readOffset': 0, 'q/cps': +q.cps || 6, 'q/paused': false });
  await db.update('game', u);
});

const closeQ = busyWrap(async () => {
  const g = G(); if (!g || g.phase !== 'open' || !['choice', 'majority', 'free'].includes(g.type)) return;
  await db.update('game/q', { phase: g.type === 'free' ? 'judging' : 'closed', acceptAnswers: false, ...(goalN(g) ? { queue: Object.entries(goalMarks()).filter(([, v]) => v).map(([p]) => p).sort((a, b) => S.answers[a].at - S.answers[b].at) } : {}), answeredCount: nAnswered(), tPause: null, tFull: null });
});

// みんなが答える形式（4択・多数派・自由記述）：正解した人を答えた順に並べ、1番目が満点、後ろほど少しずつ減って最低は半分。
// 1人ごとの差は「参加人数」で割るので、大人数でも2番目と3番目の差は小さい（24人なら1人あたり約2%）
function orderGains(pids, pts) {
  const n = Math.max(2, quizPids().length, pids.length);
  const sorted = [...pids].sort((a, b) => (S.answers[a]?.at || 0) - (S.answers[b]?.at || 0));
  const out = {}; sorted.forEach((p, r) => { out[p] = Math.round(pts * (1 - 0.5 * Math.min(1, r / (n - 1)))); });
  return out;
}
// N人までの早押し：正解した人を、早く押した順に並べる（1番が満点、最低は半分）
function firstGains(g, pids, pts) { const o = arr(g.queue); const n = Math.max(2, o.length); return Object.fromEntries([...pids].sort((a, b) => o.indexOf(a) - o.indexOf(b)).map((p, r) => [p, Math.round(pts * (1 - 0.5 * Math.min(1, r / (n - 1))))])); }
// 4択：答えた時刻の差で決まる。一番早く正解した人が満点（＝配点）、そこから遅れた時間に比例して下がり、制限時間まるごと遅れると2割。タイマーを止めていた時間は数えない
const SPEED_MIN = 0.2;
function speedGains(g, pids, pts) {
  const st = [...arr(g.stops), ...(g.stopAt ? [{ a: g.stopAt, b: Infinity }] : [])];
  const el = (p) => { const at = S.answers[p]?.at || 0; return at - (g.openedAt || 0) - st.reduce((s, x) => s + Math.max(0, Math.min(at, x.b) - x.a), 0); };
  const T = (+g.limit || 20) * 1000; const t0 = Math.min(...pids.map(el));
  return Object.fromEntries(pids.map((p) => [p, Math.round(pts * (1 - (1 - SPEED_MIN) * Math.min(1, (el(p) - t0) / T)))]));
}
// 結果：game/q/result と scores をまとめて1回で書く
async function doReveal(extra = {}) {
  const g = G(); if (!g || g.phase === 'reveal' || g.phase === 'ready') return;
  if (extra.key && extra.key !== g.key) return; // 確認している間に次の問題へ進んでいた
  if (!quizReady()) { toast('読み込み中です。少し待ってからもう一度押してね'); return; }
  const q = curQ(); const pts = g.points ?? 100; const gains = {}; const result = {};
  const fwEnd = !!g.first && g.fway !== 'voice' && (g.fw || Object.keys(g.fj || {}).length > 0); const ty = fwEnd ? 'free' : g.type; // N人まで（書く）は、受付に戻っている間に発表しても自由記述として出す
  switch (ty) {
    case 'choice': {
      result.correct = q.answer ?? null; result.counts = counts(g);
      Object.assign(gains, speedGains(g, Object.entries(S.answers).filter(([, a]) => q.answer != null && a.v === q.answer).map(([p]) => p), pts));
      break;
    }
    case 'majority': {
      const c = counts(g); const max = Math.max(0, ...c);
      result.counts = c; result.correct = max > 0 ? c.map((n, i) => (n === max ? i : -1)).filter((i) => i >= 0) : [];
      Object.assign(gains, orderGains(Object.entries(S.answers).filter(([, a]) => result.correct.includes(a.v)).map(([p]) => p), pts));
      break;
    }
    case 'free': {
      const list = freeGroups();
      if (g.own) { const om = ownMap(q); result.own = Object.fromEntries(quizPids().filter((p) => om[p]).map((p) => [p, om[p]])); result.said = Object.fromEntries(list.map((gr) => [gr.pids[0], gr.t])); }
      else result.answerText = acceptOf(q)[0] || '';
      if (g.tk) { tkResult(g, q, tkState(g, list), pts, result, gains); break; }
      if (!g.own) result.groups = list.map((gr) => ({ t: gr.t, n: gr.pids.length, ok: gr.ok }));
      const okp = list.filter((gr) => gr.ok).flatMap((gr) => gr.pids); Object.assign(gains, fwEnd ? firstGains(g, okp, pts) : orderGains(okp, pts));
      if (fwEnd && +q.penalty) for (const p of arr(g.queue)) if (!okp.includes(p) && S.answers[p]) gains[p] = -q.penalty;
      break;
    }
    case 'buzzer': case 'minhaya': {
      result.answerText = acceptOf(q)[0] || '';
      const pen = +q.penalty || 0;
      if (pen) for (const pid of Object.keys(g.locked || {})) gains[pid] = -pen;
      if (g.type === 'buzzer' && g.first) { const w = arr(g.queue).filter((p) => g.fj?.[p]); for (const [p, v] of Object.entries(g.fj || {})) if (!v && pen) gains[p] = -pen; if (w.length) { Object.assign(gains, firstGains(g, w, pts)); result.winner = w[0]; result.winners = w; } break; }
      if (extra.winner) { gains[extra.winner] = pts; result.winner = extra.winner; if (extra.winnerText) result.winnerText = extra.winnerText; }
      break;
    }
    case 'points': {
      for (const [pid, v] of Object.entries(awardOf())) if (v) gains[pid] = v;
      break;
    }
    case 'hint': {
      const hg = arr(g.hg); const done = g.done || {};
      result.answerText = acceptOf(q)[0] || ''; result.ok = hg.map((_, k) => !!done[k]);
      hg.forEach((x, k) => { if (done[k]) for (const p of arr(x.m)) gains[p] = pts; });
      break;
    }
    case 'relay': {
      const steps = arr(g.steps); const order = arr(g.order);
      result.cleared = !!extra.cleared; result.answers = acceptOf(q); result.steps = steps; { const b = arr(g.bank); const fk = fakesOf(q).filter((x) => b.includes(x)); if (fk.length) result.fakes = fk; } result.total = g.fill ? leftN(g, q) : relaySeq(g).length; if (g.fill) result.miss = g.miss || null;
      for (const x of steps) gains[x.pid] = (gains[x.pid] || 0) + pts;
      if (result.cleared) for (const pid of order) gains[pid] = (gains[pid] || 0) + pts; // 全員クリアのボーナス（往復でも1人1回）
      break;
    }
  }
  result.gains = gains;
  if (['choice', 'majority', 'free', 'buzzer', 'minhaya'].includes(ty) && !g.tk && !g.own) result.who = Object.fromEntries([...new Set([...Object.keys(S.answers).filter((p) => quizPids().includes(p)), ...Object.keys(g.miss || {}), ...Object.keys(g.fj || {}), ...Object.keys(g.locked || {})])].map((p) => [p, true])); // 答えた人（大画面に、正解した人・不正解の人の名前を出すため）
  const u = { 'game/q/phase': 'reveal', 'game/q/acceptAnswers': false, 'game/q/acceptBuzz': false, 'game/q/answerer': null, 'game/q/paused': true, 'game/q/result': result, 'game/driver': db.uid };
  if (g.first) Object.assign(u, { 'game/q/winUntil': null, 'game/q/fb': null }); if (fwEnd) Object.assign(u, { 'game/q/type': 'free', 'game/q/fw': true, 'game/q/only': Object.fromEntries(arr(g.queue).map((p) => [p, true])), 'game/q/deadline': null });
  if (result.winners) u['game/q/flash'] = { t: 'ok', at: db.now(), pid: result.winners[0] };
  if (g.aloud) Object.assign(u, { 'game/q/aloud': null, 'game/q/text': q.text || '' }); // 読み上げだけで終わった問題も、発表では問題文を出す
  if (g.type === 'minhaya') u['game/q/readOffset'] = (g.text || '').length; // 全文を見せる
  if (g.hn) u['game/q/hints'] = hintsOf(q).length ? hintsOf(q).map((x) => x.slice(0, 200)) : g.hints; // 発表では全部のヒントを出す
  if (g.test) { await db.update('', u); return; } // テスト進行は、点数と履歴に残さない
  for (const [pid, v] of Object.entries(gains)) u[`scores/${pid}`] = (S.scores?.[pid] || 0) + v;
  // 回答履歴（司会だけが読める results に置く）
  const short = {};
  for (const [pid, a] of Object.entries(S.answers)) short[pid] = typeof a.v === 'number' ? (SHAPES[a.v]?.mark || '') : String(a.v);
  if (g.type === 'relay') for (const x of arr(g.steps)) short[x.pid] = `${short[x.pid] ? `${short[x.pid]}・` : ''}${String(x.a || '○')}`;
  if (g.type === 'hint') arr(g.hg).forEach((x, k) => { short[x.g] = g.done?.[k] ? '○当てた' : '×'; });
  u[`results/${g.key}`] = { i: g.index, s: g.set || null, t: g.own ? 'own' : g.tk || ty, p: pts, title: String(q.text || g.text || '').slice(0, 200), g: Object.keys(gains).length ? gains : null, a: Object.keys(short).length ? short : null, at: db.TS };
  await db.update('', u);
}
const revealQ = busyWrap(doReveal);

const buzzJudge = busyWrap(async (ok, pid) => {
  const g = G(); if (!g?.answerer || (pid && pid !== g.answerer)) return;
  if (g.first) { // その回の全員の答えを聞き終わるまで、○×は大画面とスマホに出さない（次の人がまねできてしまうので）
    const p = g.answerer; const fj = { ...(g.fj || {}), [p]: !!ok }; const nx = buzzOrder().find((b) => fj[b.pid] == null)?.pid || null;
    if (nx || !firstLeft(g, Object.values(fj).filter(Boolean).length)) { const u = { [`fj/${p}`]: !!ok, answerer: nx }; if (!nx) for (const [x, v] of Object.entries(fj)) if (!v) u[`locked/${x}`] = true; return db.update('game/q', u); }
    const hit = arr(g.fb).find((x) => fj[x]); return db.update('game/q', { ...firstResume(g, fj), flash: { t: hit ? 'ok' : 'ng', at: db.now(), pid: hit || p } }); // 正解がまだN人に足りない → 読み上げを再開
  }
  if (ok) { await db.update('game/q', { flash: { t: 'ok', at: db.now(), pid: g.answerer } }); return doReveal({ winner: g.answerer }); }
  await db.update('game/q', { flash: { t: 'ng', at: db.now(), pid: g.answerer }, [`locked/${g.answerer}`]: true, answerer: nextBuzzer({ ...g, locked: { ...(g.locked || {}), [g.answerer]: true } }) || null });
});
function nextBuzzer(g) { return buzzOrder().find((b) => !g.locked?.[b.pid])?.pid; }

// 回答履歴のマスをタップして、過去の問題の○×を直す
const toggleHist = busyWrap(async (k, pid) => {
  const h = S.results?.[k]; if (!h) return;
  const cur = h.g?.[pid] || 0; const pts = h.p ?? 100;
  const next = cur > 0 ? 0 : pts; const diff = next - cur;
  if (!confirm(`第${h.i + 1}問：${nameOf(pid)} さんを ${next > 0 ? `○（+${pts}点）` : `×（${-cur}点 取り消し）`} にしますか？`)) return;
  const u = { [`results/${k}/g/${pid}`]: next || null, [`scores/${pid}`]: (S.scores?.[pid] || 0) + diff };
  if (G()?.key === k) u[`game/q/result/gains/${pid}`] = next || null;
  await db.update('', u);
});
// 発表のあとに○×を直す（4択・多数派・自由記述・人ごと）。最初からその○×だったときと同じ点になるように、全員の点を計算し直して1回で書く
async function regrade(g, okp) {
  const q = curQ(); const pts = g.points ?? 100; const old = g.result?.gains || {}; const has = okp.filter((p) => S.answers[p]);
  const gains = has.length ? (g.fw ? firstGains(g, has, pts) : g.type === 'choice' ? speedGains(g, has, pts) : orderGains(has, pts)) : {};
  for (const p of okp) if (!S.answers[p]) gains[p] = old[p] > 0 ? old[p] : pts;
  if (g.fw && +q?.penalty) for (const p of arr(g.queue)) if (!okp.includes(p) && S.answers[p]) gains[p] = -q.penalty;
  const n = Object.keys(gains).length ? gains : null; const u = { 'game/q/result/gains': n };
  if (g.type === 'free' && g.result?.groups) u['game/q/result/groups'] = freeGroups().map((gr) => ({ t: gr.t, n: gr.pids.length, ok: gr.pids.some((p) => okp.includes(p)) }));
  if (!g.test) { u[`results/${g.key}/g`] = n; for (const p of new Set([...Object.keys(old), ...Object.keys(gains)])) { const d = (gains[p] || 0) - (old[p] || 0); if (d) u[`scores/${p}`] = (S.scores?.[p] || 0) + d; } }
  await db.update('', u);
}
// リレーの決まり（はしの指示）：制限時間は1分20秒、端まで行ったら折り返し。これと違うリレーの一覧
const RELAY_SEC = 80;
const relayOff = () => Object.entries(S.qbank || {}).filter(([, q]) => q?.type === 'relay' && (+q.limit !== RELAY_SEC || !(q.back || q.fill)));
const canRegrade = (g) => ['choice', 'majority', 'free'].includes(g?.type) && !g.tk;
const okNow = (g) => Object.entries(g.result?.gains || {}).filter(([, v]) => v > 0).map(([p]) => p);
const judgeFlip = busyWrap(async (k) => {
  const g = G(); const gr = freeGroups().find((x) => x.k === k); if (!gr) return;
  if (g?.phase === 'judging' || (g?.phase === 'open' && goalN(g))) { await db.set(`results/${g.key}/j/${jKey(k)}`, !gr.ok); return; }
  if (g?.phase !== 'reveal' || !canRegrade(g) || !quizReady()) return;
  const ok = okNow(g); const on = !gr.pids.some((p) => ok.includes(p));
  await regrade(g, on ? [...ok, ...gr.pids] : ok.filter((p) => !gr.pids.includes(p)));
  toast(`「${gr.t}」を${on ? '○' : '×'}にしました（点数も直しました）`);
});
// 結果発表のあと、名前をタップして正解扱い（配点を渡す）/取り消し
const toggleGain = busyWrap(async (pid) => {
  const g = G(); if (!g || g.phase !== 'reveal') return;
  if (canRegrade(g)) { if (!quizReady()) return; const ok = okNow(g); const on = !ok.includes(pid); await regrade(g, on ? [...ok, pid] : ok.filter((p) => p !== pid)); toast(`${nameOf(pid)} さんを${on ? '○' : '×'}にしました（点数も直しました）`); return; }
  const cur = g.result?.gains?.[pid] || 0; const pts = g.points ?? 100;
  const next = cur > 0 ? 0 : pts; const diff = next - cur;
  const u = { [`game/q/result/gains/${pid}`]: next || null, ...(g.test ? {} : { [`scores/${pid}`]: (S.scores?.[pid] || 0) + diff, [`results/${g.key}/g/${pid}`]: next || null }) };
  if ((g.type === 'buzzer' || g.type === 'minhaya') && !g.result?.winners) { if (next > 0 && !g.result?.winner) u['game/q/result/winner'] = pid; else if (!next && g.result?.winner === pid) u['game/q/result/winner'] = null; }
  await db.update('', u);
  toast(`${nameOf(pid)} さん ${diff > 0 ? '+' : ''}${diff}点`);
});

// ---------- 自動進行（最後に操作した司会端末だけが行う） ----------
let pendingSince = null;
let lastTake = 0;
// クイズの自動処理（締め切り・早押しの順番・みんはやの判定）が止まっているか
function quizStalled(now) {
  const g = G(); if (!g || g.phase !== 'open') return false;
  if (g.deadline && now - g.deadline > 3000) return true;
  if (goalN(g)) return quizPids().some((p) => S.answers[p] && g.fj?.[p] == null && now - S.answers[p].at > 3000);
  if (g.type !== 'buzzer' && g.type !== 'minhaya') return false;
  if (g.answerer) return g.type === 'minhaya' && ((S.answers[g.answerer]?.at && now - S.answers[g.answerer].at > 3000) || now - (g.answerDeadline || now) > 3500);
  if (g.first) return !g.fb && (g.winUntil ? now > g.winUntil + 3000 : buzzOrder().some((b) => g.fj?.[b.pid] == null && now - b.at > FIRST_WAIT + 3000));
  return buzzOrder().some((b) => !g.locked?.[b.pid] && now - b.at > 3000);
}
function cardStalled() {
  if (wn.stalled() || quizStalled(db.now())) return true;
  const now = db.now(); const b = S.game?.baba; const g = S.game?.dfg;
  if (b?.tables && BB.key === b.key) for (const t of Object.values(b.tables)) {
    if (!t.turn) continue; const a = BB.acts[t.turn];
    if (a?.t === 'draw' && a.at && now - a.at > 4000) return true;
    if (S.game?.babaOpt?.auto !== false && t.turnAt && now - t.turnAt > BABA_WAIT + 15000) return true;
  }
  if (g?.tables && DF.key === g.key) for (const t of Object.values(g.tables)) {
    if (!t.turn) continue; const a = DF.acts[t.turn];
    if (a?.at && now - a.at > 4000) return true;
    if (S.game?.dfgOpt?.auto !== false && t.turnAt && now - t.turnAt > DFG_WAIT + 25000) return true;
  }
  for (const [pid, a] of Object.entries(BB.acts || {})) if (a?.t === 'shuffle' && a.at && now - a.at > 4000 && BB.hands[pid]) return true;
  return false;
}
function drive() {
  const v = S.game?.vote;
  if (S.game?.driver === db.uid && v?.phase === 'open' && !busy) {
    const n = Object.keys(S.ballots || {}).length;
    if (n !== (v.count || 0)) { lock(); db.set('game/vote/count', n).finally(() => { busy = false; }); }
  }
  // 処理役（driver）の司会端末が閉じたり寝たりしてると、カードを引いても誰も処理せえへん。
  // 引く・出す操作が4秒以上たまったまま（または自動で引く時間を15秒過ぎても動かへん）なら、開いてるこの端末が引き取る
  if (S.game?.driver !== db.uid && !document.hidden && cardStalled() && db.now() - lastTake > 10000) {
    lastTake = db.now(); db.set('game/driver', db.uid).then(() => toast('自動の処理をこの端末で引き取りました')).catch(() => {});
  }
  if (S.game?.baba?.tables && S.game?.driver === db.uid && !busy) driveBaba();
  if (S.game?.dfg?.tables && S.game?.driver === db.uid && !busy) driveDfg();
  wn.drive();
  const ph = S.game?.photo; const auto = S.game?.photoOpt?.auto;
  if ((S.game?.mode === 'photos' || mode2 === 'photos' || arr(S.game?.screen?.show).includes('photos')) && S.game?.driver === db.uid && auto && ph?.at && !busy && db.now() - ph.at > auto * 1000) return stepPhoto(1);
  const g = G();
  if (!g || S.game?.driver !== db.uid || busy || !quizReady()) return;
  const now = db.now();
  const n = nAnswered();
  if (g.phase === 'open' && goalN(g)) { // ヒントの問題：自動で○×をつけて、N人が正解したら締め切る
    const mk = goalMarks(); const okp = Object.keys(mk).filter((p) => mk[p]).sort((a, b) => S.answers[a].at - S.answers[b].at); const P = quizPids();
    if (okp.length >= goalN(g) || (P.length && P.every((p) => mk[p]))) return closeQ();
    const sig = (o) => Object.entries(o || {}).map(([p, v]) => p + v).sort().join(); const u = {};
    if (sig(mk) !== sig(g.fj)) u.fj = okp.length || Object.keys(mk).length ? mk : null;
    if (okp.join() !== arr(g.queue).join()) u.queue = okp.length ? okp : null; if (n !== (g.answeredCount || 0)) u.answeredCount = n;
    if (Object.keys(u).length) { lock(); db.update('game/q', u).finally(() => { busy = false; }); }
    return;
  }
  if (g.phase === 'open' && (g.tk === 'moji' || (g.tk === 'uniq' && g.one))) { // 文字を持ち寄る：チームのだれか1人が正解したら、そのチームは終わり。チームで1つ：だれか1人が送ったら終わり
    const one = !!g.one; const st = tkState(g); if (now > g.deadline + 400 || (st.length && st.every((t) => (one ? t.by : t.ok) || (!g.snd && t.m.every((p) => S.answers[p]))))) return closeQ();
    if (g.snd) { // 代表者が送る形：不正解の答えを消して、もう1回送れるようにする
      const x = {}; for (const gr of freeGroups()) if (!gr.ok) for (const p of gr.pids) if (g.snd[p]) { x[`answers/${g.key}/${p}`] = null; x[`game/q/miss/${p}`] = (g.miss?.[p] || 0) + 1; x[`results/${g.key}/tw/${p}/${g.miss?.[p] || 0}`] = gr.t; }
      if (Object.keys(x).length) { lock(); return db.update('', x).finally(() => { busy = false; }); }
    }
    const ts = Object.fromEntries(st.filter((t) => (one ? t.by : t.ok)).sort((a, b) => a.at - b.at).map((t, i) => [`t${t.i}`, i + 1])); const fj = {}; if (!one) for (const gr of freeGroups()) for (const p of gr.pids) fj[p] = !!gr.ok;
    const sig = (o) => Object.entries(o || {}).map(([p, v]) => p + v).sort().join(); const u = {};
    if (sig(ts) !== sig(g.ts)) u.ts = ts; if (sig(fj) !== sig(g.fj)) u.fj = fj; if (n !== (g.answeredCount || 0)) u.answeredCount = n;
    if (Object.keys(u).length) { lock(); db.update('game/q', u).finally(() => { busy = false; }); }
    return;
  }
  if (g.phase === 'open' && ['choice', 'majority', 'free'].includes(g.type)) {
    const nc = quizPids().length;
    if (now > g.deadline + 400 || (nc > 0 && n >= nc)) return closeQ();
    if (n !== (g.answeredCount || 0)) { lock(); db.update('game/q', { answeredCount: n }).finally(() => { busy = false; }); }
    return;
  }
  if (g.phase === 'open' && g.type === 'buzzer') {
    const queue = buzzOrder().map((b) => b.pid); const lim = firstN(g); const full = lim && firstPool(g).every((p) => queue.includes(p));
    if (lim) {
      const bt = queue.filter((p) => g.fj?.[p] == null); const u = {}; // bt＝まだ答えを聞いていない人
      if (JSON.stringify(queue) !== JSON.stringify(arr(g.queue))) u.queue = queue;
      if (g.fb) { if (!g.answerer && bt.length) u.answerer = bt[0]; } // 締め切る瞬間に押せていた人も、続けて聞く
      else if (bt.length) {
        const at = S.buzz[bt[0]]?.at || now; const end = g.winUntil || at + FIRST_WAIT;
        if (g.readStart && !g.paused) Object.assign(u, { paused: true, readOffset: minhayaShown(g, at) });
        if (full || now > end + 150) Object.assign(u, g.fway === 'voice' ? { acceptBuzz: false, winUntil: null, fb: bt, answerer: bt[0] } : firstClose(g));
        else if (!g.winUntil) u.winUntil = end;
      }
      if (Object.keys(u).length) { lock(); db.update('game/q', u).finally(() => { busy = false; }); }
      return;
    }
    const ans = g.answerer && !g.locked?.[g.answerer] ? g.answerer : nextBuzzer(g) || null;
    const u = {};
    if (JSON.stringify(queue) !== JSON.stringify(arr(g.queue)) || (ans || null) !== (g.answerer || null)) Object.assign(u, { queue, answerer: ans });
    // 1文字ずつ出している問題文：押されたらそこで止め、×で回答者がいなくなったら続きから
    if (g.readStart) {
      if (ans && !g.paused) {
        const at = S.buzz[ans]?.at || now; const len = (g.text || '').length;
        const shown = Math.min(len, (g.readOffset || 0) + Math.max(0, Math.floor(((at - g.readStart) / 1000) * (g.cps || 6))));
        Object.assign(u, { paused: true, readOffset: shown });
      } else if (!ans && g.paused) Object.assign(u, { paused: false, readStart: now });
    }
    if (Object.keys(u).length) { lock(); db.update('game/q', u).finally(() => { busy = false; }); }
    return;
  }
  if (g.phase === 'open' && g.type === 'minhaya') return minhayaTick(g, now);
  if (g.phase === 'open' && g.type === 'relay' && now > g.deadline + 300) return revealQ({ cleared: false });
  if (g.phase === 'open' && g.type === 'hint' && now > g.deadline + 300) return revealQ();
}

const minhayaTick = busyWrap(async (g, now) => {
  const q = curQ(); const len = (g.text || '').length;
  if (g.answerer) {
    const a = S.answers[g.answerer];
    if (a) {
      if (isCorrectText(a.v, acceptOf(q))) { await db.update('game/q', { flash: { t: 'ok', at: now, pid: g.answerer } }); return doReveal({ winner: g.answerer, winnerText: a.v }); }
      return wrong(g, a.v);
    }
    if (now > g.answerDeadline + 600) return wrong(g, null);
    return;
  }
  const cands = Object.entries(S.buzz).filter(([p]) => !g.locked?.[p]).sort((a, b) => a[1].at - b[1].at);
  if (cands.length) {
    pendingSince ??= now;
    if (now - pendingSince >= 300 || g.paused) {
      pendingSince = null;
      const pid = cands[0][0];
      await db.update('game/q', { paused: true, readOffset: minhayaShown(g, now), answerer: pid, answerDeadline: now + 15000, acceptBuzz: false, queue: cands.map(([p]) => p) });
    }
    return;
  }
  pendingSince = null;
  const nc = quizPids();
  if (nc.length && nc.every((p) => g.locked?.[p])) return doReveal({});
  if (g.paused) { await db.update('game/q', { paused: false, readStart: now, acceptBuzz: true }); return; }
  const fullAt = g.readStart + (Math.max(0, len - (g.readOffset || 0)) / (g.cps || 6)) * 1000;
  if (now > fullAt + 5000) return doReveal({});
});
async function wrong(g, v) {
  await db.update('game/q', { flash: { t: 'ng', at: db.now(), pid: g.answerer }, [`locked/${g.answerer}`]: true, answerer: null, answerDeadline: null, lastWrong: { pid: g.answerer, v: v ?? '（時間切れ）' } });
}

function tick(now) {
  drawEnd($('#endc'), S.settings, now);
  const tp = $('#tmrHost'); if (tp) drawTimer(tp, S.game?.timer, now);
  const g = G(); const w = relayWait(g, now); const rest = relayRest(g, now) > 0; document.body.classList.toggle('rlwait', w > 0); document.body.classList.toggle('rlrest', rest);
  for (const el of document.querySelectorAll('[data-rlwait]')) { const t = !w ? '' : rest ? `ひととおり終わったので休憩。あと${Math.ceil(w / 1000)}秒で再開` : `不正解。あと${Math.ceil(w / 1000)}秒待ち`; if (el.textContent !== t) el.textContent = t; }
  if (!g || (g.type !== 'minhaya' && g.type !== 'buzzer')) return;
  const n = minhayaShown(g, now);
  for (const el of document.querySelectorAll('[data-minhaya]')) { const t = (g.text || '').slice(0, n); if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-minhaya-n]')) el.textContent = n;
}

// ---------- 進行：ビンゴ ----------
function computeBingo(seed, drawn) {
  const winners = {}; let reach = 0;
  for (const pid of onScreen('bingo')) {
    const card = bingoCard(seed, pid); const set = new Set();
    let won = 0;
    for (let k = 0; k < drawn.length; k++) { set.add(drawn[k]); if (!won && bingoStatus(card, set).lines > 0) won = k + 1; }
    if (won) winners[pid] = won; else if (bingoStatus(card, set).reach > 0) reach++;
  }
  return { winners: Object.keys(winners).length ? winners : null, reachCount: reach };
}
async function newBingo() {
  await db.set('bingo', { seed: Math.random().toString(36).slice(2, 10), reachCount: 0 });
}
const drawing = (b) => !!b?.lastAt && arr(b.drawn).length > 0 && db.now() < b.lastAt + DRAW_ANIM_MS;
let drawT = 0;
const drawBingo = busyWrap(async () => {
  const b = S.bingo; if (!b?.seed || drawing(b)) return; // 演出の間に続けて押しても2つ出さない
  const drawn = arr(b.drawn);
  const rest = []; for (let n = 1; n <= 75; n++) if (!drawn.includes(n)) rest.push(n);
  if (!rest.length) return toast('全部出ました');
  const n = rest[Math.floor(Math.random() * rest.length)];
  const nd = [...drawn, n]; const c = computeBingo(b.seed, nd);
  await db.update('bingo', { [`drawn/${drawn.length}`]: n, winners: c.winners, reachCount: c.reachCount, lastAt: db.TS });
});
const undoBingo = busyWrap(async () => {
  const b = S.bingo; const drawn = arr(b?.drawn); if (!drawn.length) return;
  if (!confirm(`最後の番号 ${drawn.at(-1)} を取り消しますか？`)) return;
  const nd = drawn.slice(0, -1); const c = computeBingo(b.seed, nd);
  await db.update('bingo', { [`drawn/${nd.length}`]: null, winners: c.winners, reachCount: c.reachCount, lastAt: null });
});
function bingoPanel() {
  const b = S.bingo || {}; const drawn = arr(b.drawn); const last = drawn.at(-1);
  const w = Object.entries(b.winners || {}).sort((a, x) => a[1] - x[1]);
  const wait = drawing(b); if (wait) { clearTimeout(drawT); drawT = setTimeout(renderRun, b.lastAt + DRAW_ANIM_MS - db.now() + 40); }
  return `<div class="card"><h2>ビンゴ</h2>${destBar('bingo')}
    <div class="bingo-host"><div class="last">${last ? `<small>${bingoLetter(last)}</small>${last}` : '—'}</div>
      <div><p>${drawn.length}個目 / 75　リーチ <b>${b.reachCount || 0}</b>人　ビンゴ <b>${w.length}</b>人</p>
      <button class="btn primary big" data-act="bingo-draw" ${wait ? 'disabled' : ''}>${wait ? '抽選中…' : '抽選する'}</button></div></div>
    ${w.length ? `<h3>ビンゴした人</h3><ol class="winners">${w.map(([pid, k]) => `<li>${esc(nameOf(pid))} <small>${k}個目で</small></li>`).join('')}</ol>` : ''}
    <div class="drawn">${drawn.map((n) => `<span>${n}</span>`).join('')}</div>
    <div class="row wrap gap"><button class="btn sm" data-act="bingo-undo">最後の番号を取り消す</button><button class="btn sm ghost" data-act="bingo-new">カードを配り直して最初から</button></div>
  </div>`;
}

// ---------- 進行：ランキング ----------
function rankingPanel() {
  const list = ranking(S.roster, S.claims, S.scores);
  return `<div class="card"><h2>ランキング</h2>${destBar('ranking')}<p class="hint">大画面に上位10人が下から順に出ます。</p>
    <button class="btn" data-act="mode" data-mode="ranking">もう一度アニメを流す</button>
    <ol class="rank-host">${list.map((r) => `<li><span class="rk">${r.rank}位</span>${esc(nameOf(r.pid))}<b>${r.score}点</b></li>`).join('')}</ol></div>`;
}

function renderScores() {
  const list = ranking(S.roster, S.claims, S.scores);
  $('#scorePanel').innerHTML = list.map((r) => `<div class="srow"><span>${esc(r.name)}</span><b>${r.score}</b>
    ${[-100, -10, 10, 100].map((d) => `<button class="btn sm" data-act="score-adj" data-pid="${r.pid}" data-d="${d}">${d > 0 ? '+' : ''}${d}</button>`).join('')}</div>`).join('') || '<p class="muted">参加者がいません</p>';
}

// ---------- ポイント付与（いつでも） ----------
const awardSel = new Set(); let awardPts = 100;
function renderAward() {
  const people = rosterList(S.roster).filter((r) => S.claims?.[r.pid] || S.scores?.[r.pid] || teamAt(S.game?.teams, r.pid) != null).map((r) => ({ ...r, name: dispName(r) }));
  const T = S.game?.teams; const tb = teamOn(T) ? Array.from({ length: T.n || 2 }, (_, i) => { const m = people.filter((r) => T.members?.[r.pid] === i); return m.length ? `<button class="btn sm ${m.every((r) => awardSel.has(r.pid)) ? 'on' : ''}" data-act="aw-team" data-t="${i}"><span class="tdot" style="--tc:${TEAM_COLORS[i % 6]}"></span>${esc(teamName(T, i))}</button>` : ''; }).join('') : '';
  const el = $('#awardPanel');
  const note = $('#awardNote')?.value ?? '';
  el.innerHTML = `<p class="hint">名前をタップして選び、点数を決めて「付与」。大画面とその人のスマホにお知らせが出る。マイナスもOK。</p>
    ${tb ? `<div class="row wrap gap">${tb}</div>` : ''}<div class="chips sel">${people.map((r) => `<button class="chip ${awardSel.has(r.pid) ? 'on' : ''}" data-act="aw-sel" data-pid="${r.pid}">${esc(r.name)}</button>`).join('')}</div>
    <div class="row wrap gap">${[10, 50, 100, 200, 500].map((p) => `<button class="btn sm ${awardPts === p ? 'on' : ''}" data-act="aw-pts" data-p="${p}">${p}</button>`).join('')}
      <input type="number" id="awardPtsIn" class="num" value="${awardPts}"></div>
    <input id="awardNote" maxlength="30" placeholder="理由（例: ジェスチャーゲーム1位）" value="${esc(note)}">
    <button class="btn primary" data-act="aw-go">選んだ ${awardSel.size}人に付与</button>`;
}
const doAward = busyWrap(async () => {
  const pts = parseInt($('#awardPtsIn').value, 10);
  if (!awardSel.size || !pts) return toast('人と点数を選んでね');
  const note = $('#awardNote').value.trim().slice(0, 30);
  const u = { 'game/award': { key: db.key(), at: db.TS, pts, note, pids: Object.fromEntries([...awardSel].map((p) => [p, true])) } };
  for (const pid of awardSel) u[`scores/${pid}`] = (S.scores?.[pid] || 0) + pts;
  await db.update('', u);
  toast(`${awardSel.size}人に ${pts}点 付与しました`);
  awardSel.clear(); $('#awardNote').value = ''; renderAward();
});

// ---------- 問題の編集 ----------
const qsel = new Set();
const rowMore = new Set(); // 「…」を開いている行
const secFold = new Set((() => { try { return JSON.parse(localStorage.getItem('hostSecFold')) || []; } catch { return []; } })()); // 閉じているセクション（この端末だけ）
const foldSave = () => localStorage.setItem('hostSecFold', JSON.stringify([...secFold]));
const foldMove = (a, b) => { const was = secFold.delete(a); if (b && was) secFold.add(b); foldSave(); }; // 名前を変えた・なくした・新しく作ったとき
function renderQList() {
  if (chipDrag) { chipDrag.dirty = true; return; } // つかんでいる間は描き替えない（離したあとに描く）
  const qs = sortedQ();
  for (const id of [...qsel]) if (!S.qbank?.[id]) qsel.delete(id);
  const bar = qs.length ? `<div class="qsel-bar row wrap gap"><button class="btn sm" data-act="qsel-all">${qsel.size === qs.length ? '選択を外す' : 'すべて選ぶ'}</button>${qsel.size ? `<button class="btn sm ghost ngt" data-act="qsel-del">選んだ${qsel.size}問を削除</button>` : ''}<span class="muted">左のチェックで選べる</span></div>` : '';
  const names = secNames(); const line = qLine(); const now = G()?.qid;
  const row = (q, i, L) => `<div class="qrow ${qsel.has(q.id) ? 'sel' : ''} ${q.id === now ? 'cur' : ''}" data-drop-qline="@q:${q.id}">
    ${GRIP(q.id)}<input type="checkbox" class="qchk" data-id="${q.id}" ${qsel.has(q.id) ? 'checked' : ''} aria-label="選ぶ"><span class="qn">${i + 1}</span><span class="tag t-${q.type}">${TYPE_SHORT[q.type] || q.type}</span>${q.rep ? `<span class="tag">${q.rep === 'both' ? '代表者・サブ' : repWord(q.rep)}</span>` : ''}${onlyOf(q) ? `<span class="tag">指定${Object.keys(q.only).length}人</span>` : ''}
    <span class="qt dragq" data-pid="${q.id}"><span class="qtx">${esc(q.text)}</span></span>
    <span class="qbtns"><button class="btn sm" data-act="q-show" data-id="${q.id}" ${q.id === now ? 'disabled' : ''}>出す</button><button class="btn sm" data-act="q-edit" data-id="${q.id}">編集</button><button class="btn sm ghost" data-act="row-more" data-id="${q.id}" aria-expanded="${rowMore.has(q.id)}" aria-label="ほかの操作">…</button></span>
    <small class="qsum dragq" data-pid="${q.id}">${q.id === now ? '<em>出題中</em>' : ''}${line.includes(q.id) ? `<em>${line.indexOf(q.id) + 1}番目</em>` : ''}${esc(qSummary(q))}</small>
    ${rowMore.has(q.id) ? `<span class="qbtns more">${line.includes(q.id) ? '' : `<button class="btn sm" data-act="ql-add" data-id="${q.id}">出題する順番に入れる</button>`}<button class="btn sm" data-act="q-up" data-id="${q.id}" ${i === 0 ? 'disabled' : ''} aria-label="上へ">↑</button><button class="btn sm" data-act="q-down" data-id="${q.id}" ${i === L.length - 1 ? 'disabled' : ''} aria-label="下へ">↓</button><button class="btn sm ghost ngt" data-act="q-del" data-id="${q.id}">削除</button></span>` : ''}
  </div>`;
  const setTool = qsel.size ? `<div class="qsel-to row wrap gap"><b>選んだ${qsel.size}問を</b>${names.map((n) => `<button class="btn sm" data-act="qsel-set" data-set="${esc(n)}">${esc(n)}へ</button>`).join('')}<button class="btn sm primary" data-act="qsel-new">＋ ${esc(newSecName())}を作って入れる</button>${names.length ? '<button class="btn sm ghost" data-act="qsel-set" data-set="">セクションから外す</button>' : ''}</div>` : '';
  const box = (n) => { const L = qs.filter((q) => q.set === n); if (!n && !L.length) return ''; const k = names.indexOf(n); const f = secFold.has(n); const a = `data-set="${esc(n)}"`;
    return `<div class="qsec ${n ? '' : 'none'}" data-sec="${esc(n)}" data-drop-qline="@s:${esc(n)}"><div class="qsec-h">${L.length ? GRIP(`*s:${esc(n)}`) : ''}<button class="qsec-t" data-act="sec-fold" ${a} aria-expanded="${!f}"><svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${esc(setLabel(n))}</b><span class="muted">${L.length}問</span></button>
      ${n ? `<span class="qsec-b"><button class="btn sm" data-act="q-new" ${a}>＋ 問題</button><button class="btn sm ghost" data-act="qset-rename" ${a}>名前を変える</button><button class="btn sm ghost" data-act="sec-mv" ${a} data-d="-1" ${k ? '' : 'disabled'} aria-label="${esc(n)}を上へ">↑</button><button class="btn sm ghost" data-act="sec-mv" ${a} data-d="1" ${k < names.length - 1 ? '' : 'disabled'} aria-label="${esc(n)}を下へ">↓</button><button class="btn sm ghost" data-act="sec-del" ${a}>なくす</button></span>` : ''}</div>
      ${f ? '' : L.length ? L.map(row).join('') : '<p class="ql-tip">ここに問題をドラッグ</p>'}</div>`; };
  const body = names.length ? [...names, ''].map(box).join('') : qs.length ? qs.map(row).join('') : '<p class="muted">まだ問題がありません</p>';
  const rn = relayOff().length; const rl = rn ? `<div class="rl-std"><span>制限時間や回り方が違うリレーが${rn}問あります</span><button class="btn sm" data-act="relay-std">全部を1分20秒・折り返しにする</button></div>` : '';
  keepPlace(() => setHTML($('#qList'), bar + rl + setTool + body));
}
const GRIP = (id) => `<span class="qgrip dragq" data-pid="${id}" title="ドラッグで動かす" aria-hidden="true"><svg viewBox="0 0 10 16" width="10" height="16"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></g></svg></span>`;
function renderQLine() {
  if (!started || chipDrag) return;
  const L = qLine(); $('#qLineN').textContent = L.length ? `${L.length}問${useLine() ? '' : '（今は使っていない）'}` : '（自分で並べたいとき）'; const cur = G()?.qid; const all = sortedQ().length;
  keepPlace(() => setHTML($('#qLine'), `<div class="ql-box ${L.length ? '' : 'empty'}" data-drop-qline="">${L.map((id, i) => { const q = S.qbank[id];
    return `<div class="ql ${id === cur ? 'cur' : ''}" data-drop-qline="${id}">${GRIP(id)}<b class="qn">${i + 1}</b><span class="tag t-${q.type}">${TYPE_SHORT[q.type] || q.type}</span><span class="qt dragq" data-pid="${id}">${esc(q.text)}${id === cur ? '<small>いま出している問題</small>' : ''}</span>
      <span class="ql-b"><button class="btn sm" data-act="ql-mv" data-id="${id}" data-d="-1" ${i ? '' : 'disabled'} aria-label="上へ">↑</button><button class="btn sm" data-act="ql-mv" data-id="${id}" data-d="1" ${i < L.length - 1 ? '' : 'disabled'} aria-label="下へ">↓</button><button class="btn sm ghost" data-act="ql-del" data-id="${id}" aria-label="順番から外す">×</button></span></div>`; }).join('')}
    <p class="ql-tip">${L.length ? 'ここに落とすと最後に入る' : '問題をここへドラッグ'}</p></div>
    <div class="row wrap gap"><button class="btn sm" data-act="ql-all" ${all > L.length ? '' : 'disabled'}>残りを全部入れる</button><button class="btn sm ghost" data-act="ql-clear" ${L.length ? '' : 'disabled'}>空にする</button></div>
    <p class="hint">${L.length ? (useLine() ? `上から順に出題します（${L.length}問）。` : '今は使っていません。進行タブの「出題するセクション」で「並べた順」を選ぶと、この順で出ます。') : '空のときは、左の一覧の順に出ます。'}</p>`));
}
function qSummary(q) { return (q.img ? ' 写真あり ·' : '') + (q.type === 'buzzer' && q.first ? ` 正解${q.first}人まで ·` : '') + (hintsOf(q).length ? ` ヒント${hintsOf(q).length}つ ·${q.type === 'free' && q.goal ? ` 正解${q.goal}人まで ·` : ''}` : '') + qSummary0(q); }
function qSummary0(q) {
  if (q.type === 'choice') return ` 正解: ${q.answer != null ? SHAPES[q.answer].mark + ' ' + (arr(q.choices)[q.answer] ?? '') : '未設定'}`;
  if (q.type === 'majority') return ` ${arr(q.choices).join(' / ')}`;
  if (q.type === 'points') return ` ${q.points ?? 100}点`;
  if (q.type === 'same') return q.part ? ' 多くそろった人に点' : ' 全員そろったら点';
  if (q.type === 'own') return ` 正解: 人ごと（${Object.keys(q.own || {}).length}人ぶん）`;
  return ` 正解: ${acceptOf(q).join(q.type === 'uniq' ? '、' : '／')}`;
}
const typeSel = $('#qType');
typeSel.innerHTML = Object.entries(QTYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
$('#choiceEdit').innerHTML = SHAPES.map((s, i) => `<div class="ce ${s.cls}"><label class="radio"><input type="radio" name="answer" value="${i}"><span class="mark">${s.mark}</span></label><input name="c${i}" placeholder="選択肢${i + 1}"></div>`).join('');
const TYPE_HINT = {
  choice: '◯をつけた選択肢が正解。一番早く正解した人が満点（配点）で、そこから遅れた時間に比例して下がる。制限時間まるごと遅れると2割。',
  buzzer: '司会が読み上げる問題。読んでいる途中でも押せて、押されたら読むのを止める（読み上げずに、大画面に1文字ずつ出すこともできる）。押した順に名前が出るので、口頭の答えを司会が ○/× で判定（×で次の人、誰もいなければ続きから）。「正解する人数」を5人などにすると、だれかが押して止まってから3秒だけほかの人も押せて、その全員の答えを判定する。5人が正解するまで続きから繰り返す。ヒントを入れると、上から1つずつ開く形になる。正解欄は司会の手元表示と発表用。',
  free: '締切後に答えをまとめて表示。正解欄と一致するものは最初から○になっていて、タップで変更できる。○の人は早く答えた順に高得点（最低は半分）。',
  own: '「自分の6J時の出席番号は？」のように、人によって正解が違う問題。1人ずつ正解を入れておくと、スマホで答えたあと自動で○×が付く（発表の前に直せる）。○の人は早く答えた順に高得点（最低は半分）。正解は発表まで司会にしか見えない。',
  moji: '正解の1枚目の言葉を1文字ずつばらばらにして、チームの中で1人ずつ別の文字をスマホに配る（人が多ければ同じ文字カードを2人で持ち、少なければ1人が何枚か持つ）。チームの代表者がスマホで答えを送り、正解ならチーム全員に点（間違えても何回でも送れる。代表者がいないチームはだれでも送れる）。早いチームほど高い（最低は半分）。「だれでも」にすると、全員が1人1回ずつ送れる。',
  uniq: 'チームで相談して、1人1つずつ答えを書く。正解で、チームの中でかぶっていない人に配点。かぶりの数え方は3つから選べる。「ほかのチームとかぶったらアウト」にすると、同じチームの中のかぶりはOK。「チームで1つ」にすると、チームで1つだけ答えて（最初に届いた答え）、ほかのチームとかぶったらアウト。かぶらず正解ならチーム全員に点。正解は1枚に1つで、同じ答えの別の書き方は「／」で並べる（例: アメリカ／アメリカ合衆国）。',
  same: '相談なしで1人1つ書いて、チームの答えがそろえば点。正解は無し。書き方が何通りかある答えは、下のカードに「／」で並べておくと同じ答えとして数える（例: 鮭／さけ／しゃけ）。判定のときに司会が合わせることもできる。',
  majority: '一番多く選ばれた選択肢を選んだ人が得点（同数なら全部）。早く答えた順に高得点（最低は半分）。正解の設定は不要。',
  minhaya: '問題文が1文字ずつ出る。押した人がスマホで入力→正解欄と照合して自動判定（ひらがな/カタカナ・全角半角の違いは吸収）。',
  relay: '答えがたくさんあるお題用。選んだ人が順番に口頭で答えて、司会が○を押すと次の人へ（×なら同じ人がもう一度）。全体の制限時間内に全員正解でクリア。正解1回ごとに配点、クリアしたら全員にもう一度配点ぶんのボーナス。「往復」にすると 1→5 のあと 5→1 で、5人なら10回答（回り方と時間は出題前にも変えられる）。正解欄に答えの候補を入れておくと、司会画面でタップして記録できる。',
  points: 'ゲームやお題用。問題文（お題）を表示して、司会が点をあげる人を選んで発表する。',
  hint: 'チーム戦なら、司会が答えるチームを選んで、そのチームから当てる人を1人選ぶ（チーム戦でなければ全員から1人）。ほかの人のスマホにだけ「正解」欄の1つ目がお題として出るので、答えそのものを言わずにヒントを出す。当てる人が口で答えたら司会が○。当てたチームの全員に配点。問題文は大画面に出るルール説明（例: お題を当てろ！）。',
};
function syncForm() {
  const t = typeSel.value;
  for (const el of $('#qForm').querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(t);
  $('#qForm').querySelector('.choiceEdit').classList.toggle('noanswer', t !== 'choice');
  $('#qTypeHint').textContent = TYPE_HINT[t] || ''; $('#acAccept').classList.toggle('cuts', t === 'relay'); $('#acHint').textContent = AC_HINT[t] || ''; document.querySelector('[data-acadd=acAccept]').hidden = t === 'hint';
}
typeSel.onchange = () => { const l = $('#qForm').limit; if (!editingId && typeSel.value === 'relay' && l.value === '20') { l.value = RELAY_SEC; $('#qForm').way.value = 'back'; } if (!editingId && TK_RULE[typeSel.value] && l.value === '20') l.value = 60; syncForm(); };
// 答えのカード：1枚に1つ。リレーは「消す」を押すと、出題の前から大画面に「消した答え」として出す（qbank/{qid}/cuts に答えの文字で入れる）
const AC_HINT = { moji: '1枚目の言葉を1文字ずつ配る（ひらがながおすすめ。例: しんかんせん）。2枚目からは、正解にする別の書き方（例: 新幹線）', uniq: '正解を1枚に1つずつ。別の書き方は「／」で並べる（例: アメリカ／アメリカ合衆国）', same: '無くてもOK。同じ答えとして数える書き方を「／」で並べる（例: 鮭／さけ／しゃけ）', relay: '答えを1枚に1つずつ。発表のとき大画面に出る。「消す」を押した答えは、最初から「消した答え」として大画面に出て、残りだけで挑戦になる。', hint: 'お題を1つ（例: 修学旅行）', buzzer: '司会の手元と発表用。書き方が何通りかあるなら1枚ずつ（例: 富士山、ふじさん）', free: '正解にする書き方を1枚ずつ（例: 富士山、ふじさん）', minhaya: '正解にする書き方を1枚ずつ（例: 富士山、ふじさん）' };
const acCard = (text = '', cut = false) => { const el = document.createElement('div'); el.className = `acard ${cut ? 'cut' : ''}`; el.innerHTML = `<i></i><input maxlength="80" autocomplete="off" enterkeyhint="next" value="${esc(text)}"><button type="button" class="ac-cut" aria-pressed="${cut}">消す</button><button type="button" class="ac-del" aria-label="このカードをなくす">×</button>`; return el; };
const acNum = (box) => [...box.children].forEach((c, i) => { c.firstChild.textContent = i + 1; const x = c.querySelector('input'); x.setAttribute('aria-label', `${box.dataset.word}${i + 1}`); if (box.dataset.max) x.maxLength = +box.dataset.max; });
function acSet(box, list, cuts = []) { box.replaceChildren(...(list.length ? list : ['']).map((t) => acCard(t, cuts.includes(t)))); acNum(box); }
const acGet = (box) => [...box.children].map((c) => ({ t: c.querySelector('input').value.trim(), cut: c.classList.contains('cut') })).filter((x) => x.t);
const acAdd = (box, after, list = ['']) => { const em = !after && list.length === 1 && [...box.querySelectorAll('input')].find((x) => !x.value.trim()); if (em) return em.focus(); // 空のカードがあればそれを使う
  const L = list.map((t) => acCard(t)); if (after) after.after(...L); else box.append(...L); acNum(box); L[L.length - 1].querySelector('input').focus(); };
for (const box of [$('#acAccept'), $('#acFakes'), $('#acHints')]) {
  box.addEventListener('click', (e) => {
    const c = e.target.closest('.acard'); if (!c) return;
    if (e.target.closest('.ac-del')) { if (box.children.length > 1) c.remove(); else { c.querySelector('input').value = ''; c.classList.remove('cut'); } acNum(box); }
    else if (e.target.closest('.ac-cut')) { const on = c.classList.toggle('cut'); c.querySelector('.ac-cut').setAttribute('aria-pressed', on); }
  });
  box.addEventListener('keydown', (e) => { // Enter は次のカードへ（最後なら足す）。フォームは送らない
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT') return; e.preventDefault(); if (typeSel.value === 'hint') return;
    const nx = e.target.closest('.acard').nextElementSibling; if (nx) nx.querySelector('input').focus(); else if (e.target.value.trim()) acAdd(box);
  });
  box.addEventListener('paste', (e) => { // 改行・タブで分かれた文字（スプレッドシートの列など）は、1つずつカードにする
    const L = (e.clipboardData?.getData('text') || '').split(/[\n\r\t]+/).map((x) => x.trim()).filter(Boolean); if (L.length < 2 || e.target.tagName !== 'INPUT') return;
    e.preventDefault(); const c = e.target.closest('.acard'); const empty = !e.target.value.trim(); if (empty) e.target.value = L.shift(); acAdd(box, c, L);
  });
}
// 人ごとの正解：名簿の人を1人1枚。Enter で次の人へ、列の貼り付けは下へ順に入れる
function drawOwn(own) { $('#acOwn').innerHTML = rosterList(S.roster).map((r) => `<label class="acard"><b>${esc(r.name)}</b><input data-pid="${r.pid}" maxlength="60" autocomplete="off" enterkeyhint="next" value="${esc(own[r.pid] ?? '')}"></label>`).join('') || '<p class="muted">先に名簿を登録してね</p>'; ownCount(); }
const ownCount = () => { const L = [...$('#acOwn').querySelectorAll('input')]; $('#ownCount').textContent = `${L.filter((x) => x.value.trim()).length} / ${L.length}人`; };
$('#acOwn').addEventListener('input', ownCount);
$('#acOwn').addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const L = [...$('#acOwn').querySelectorAll('input')]; L[L.indexOf(e.target) + 1]?.focus(); });
$('#acOwn').addEventListener('paste', (e) => {
  const V = (e.clipboardData?.getData('text') || '').replace(/[\r\n]+$/, '').split(/\r?\n/); if (V.length < 2) return; e.preventDefault();
  const L = [...$('#acOwn').querySelectorAll('input')]; const s = L.indexOf(e.target); V.forEach((v, i) => { if (L[s + i]) L[s + i].value = v.trim().slice(0, 60); }); ownCount();
});
$('#ownNo').addEventListener('click', () => { const L = [...$('#acOwn').querySelectorAll('input')]; if (L.some((x) => x.value.trim()) && !confirm('入っている正解を、名簿の番号で上書きしますか？')) return; for (const x of L) x.value = S.roster?.[x.dataset.pid]?.no ?? ''; ownCount(); });
document.querySelectorAll('[data-acadd]').forEach((b) => b.addEventListener('click', () => acAdd($(`#${b.dataset.acadd}`))));
const NUM_MARK = (i) => (i < 20 ? String.fromCharCode(0x2460 + i) : `${i + 1}. `);
let editingId = null; let lastSet = '';
function openEditor(id, sec) {
  editingId = id; const q = id ? { ...S.qbank[id] } : { type: 'choice', points: 100, limit: 20 };
  const f = $('#qForm'); f.reset();
  $('#qFormTitle').textContent = id ? '問題を編集' : '問題を追加';
  f.type.value = q.type; f.text.value = q.text || ''; const ss = secNames(); const nw = newSecName(); const sv = secName(id ? q.set : sec ?? lastSet);
  f.qset.innerHTML = `<option value="">セクションなし</option>${ss.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}<option value="${esc(nw)}">＋ 新しく「${esc(nw)}」を作る</option>`; f.qset.value = ss.includes(sv) ? sv : '';
  arr(q.choices).forEach((c, i) => { if (f[`c${i}`]) f[`c${i}`].value = c; });
  if (q.answer != null) f.querySelector(`input[name=answer][value="${q.answer}"]`).checked = true;
  { const num = q.type === 'relay' && numsOf(q.accept) > 0; f.nums.checked = num; const L = num ? acceptOf(q).map(bankText) : acceptOf(q); acSet($('#acAccept'), L, L.filter((_, i) => cutsOf(q)[`k${i}`])); acSet($('#acFakes'), arr(q.fakes)); } f.memo.value = q.memo || '';
  acSet($('#acHints'), arr(q.hints)); { const n = +q.first || 0; if (n && ![...f.first.options].some((o) => +o.value === n)) f.first.add(new Option(`${n}人が正解するまで`, n)); f.first.value = n ? String(n) : ''; f.fway.value = q.fway === 'voice' ? 'voice' : 'write'; const m = +q.goal || 0; if (m && ![...f.goal.options].some((o) => +o.value === m)) f.goal.add(new Option(`${m}人が正解するまで`, m)); f.goal.value = m ? String(m) : ''; f.part.value = q.part ? '1' : ''; f.any.value = q.any ? '1' : ''; f.one.value = q.one ? '1' : q.vs ? 'vs' : ''; }
  edImg = undefined; drawEdImg(null); $('#qImgPick').hidden = true;
  if (id && q.img) db.get(`qimg/${id}`).then((d) => { if (editingId === id && edImg === undefined) drawEdImg(d); });
  f.limit.value = q.limit ?? (q.type === 'relay' ? RELAY_SEC : q.type === 'hint' ? 60 : 20); f.limitB.value = q.limit ?? 20; f.runners.value = q.runners ?? 5; f.way.value = q.fill ? 'fill' : q.back ? 'back' : ''; drawOwn(q.own || {}); f.opts.checked = !!q.opts; f.rep.value = q.rep === true ? 'rep' : q.rep || ''; f.points.value = q.points ?? 100; f.penalty.value = q.penalty ?? 0; f.cps.value = q.cps ?? 6;
  syncForm();
  $('#qDialog').showModal();
}
$('#qForm').addEventListener('submit', async (ev) => {
  if (ev.submitter?.value !== 'save') return;
  ev.preventDefault();
  const f = ev.target; const type = f.type.value;
  const q = { type, text: f.text.value.trim(), points: +f.points.value || 0, limit: +(type === 'buzzer' ? f.limitB : f.limit).value || 20 };
  const st = secName(f.qset.value); if (st) q.set = st; lastSet = st;
  if (editingId && S.qbank?.[editingId]?.only && ONLY_TYPES.includes(type)) q.only = S.qbank[editingId].only; // 答える人の指定は残す
  if (!q.text) return toast('問題文を入れてね');
  if (type === 'relay') { const m = f.memo.value.trim().slice(0, 4000); if (m) q.memo = m; } // qbank は司会しか読めない
  if (type === 'choice' || type === 'majority') {
    const raw = SHAPES.map((_, i) => f[`c${i}`].value.trim());
    const ans = f.querySelector('input[name=answer]:checked');
    // 空欄を詰めて、正解の番号も合わせる
    const keep = raw.map((t, i) => [t, i]).filter(([t]) => t);
    if (keep.length < 2) return toast('選択肢を2つ以上入れてね');
    q.choices = keep.map(([t]) => t);
    if (type === 'choice') {
      const ai = keep.findIndex(([, i]) => ans && i === +ans.value);
      if (ai < 0) return toast('正解の選択肢を選んでね（左の記号をタップ）');
      q.answer = ai;
    }
  }
  const cards = acGet($('#acAccept')); const answers = cards.map((x) => x.t);
  if (type === 'hint') { q.accept = answers.slice(0, 1); if (!q.accept.length) return toast('お題（正解）を入れてね'); }
  if (type === 'own') { q.own = Object.fromEntries([...$('#acOwn').querySelectorAll('input')].map((el) => [el.dataset.pid, el.value.trim()]).filter(([, v]) => v)); if (!Object.keys(q.own).length) return toast('1人ずつの正解を入れてね'); }
  if (ONLY_TYPES.includes(type) && f.rep.value) { q.rep = f.rep.value === 'rep' ? true : f.rep.value; delete q.only; }
  if (type === 'relay') { q.accept = f.nums.checked ? answers.map((t, i) => NUM_MARK(i) + t) : answers; const ct = cards.filter((x) => x.cut).map((x) => x.t); if (ct.length && ct.length >= cards.length) return toast('答えを全部消してるで。1つは残してね'); if (ct.length) q.cuts = ct; q.runners = Math.max(1, +f.runners.value || 5); q.limit = +f.limit.value || 30; if (f.way.value) q[f.way.value] = true; if (f.opts.checked) q.opts = true; const fk = fakesOf({ ...q, fakes: acGet($('#acFakes')).map((x) => x.t) }); if (fk.length) { q.fakes = fk; if (!q.fill) q.opts = true; } }
  if (['buzzer', 'free', 'minhaya'].includes(type) || TK_RULE[type]) {
    q.accept = answers; if (type === 'same' && f.part.value) q.part = true; if (type === 'moji' && f.any.value) q.any = true; if (type === 'uniq' && f.one.value) q[f.one.value === 'vs' ? 'vs' : 'one'] = true;
    if (type === 'moji' && mojiOf(q).length < 2) return toast('正解の1枚目に、2文字以上の言葉を入れてね');
    if (type === 'minhaya' && !q.accept.length) return toast('みんはやは正解を入れてね（自動判定に使う）');
  }
  if (type === 'buzzer' || type === 'minhaya') q.penalty = +f.penalty.value || 0;
  if (type === 'buzzer' && +f.first.value) { q.first = +f.first.value; q.fway = f.fway.value; }
  if (HINT_TYPES.includes(type)) { const h = acGet($('#acHints')).map((x) => x.t.slice(0, 200)); if (h.length) q.hints = h; if (h.length && type === 'free' && +f.goal.value) q.goal = +f.goal.value; }
  if (type === 'minhaya') q.cps = +f.cps.value || 6;
  const id = editingId || db.key();
  q.order = editingId ? S.qbank[editingId].order : nextOrder();
  q.img = edImg === undefined ? !!S.qbank?.[editingId]?.img : !!edImg;
  if (!q.img) delete q.img;
  $('#qSave').disabled = true;
  try {
    if (edImg !== undefined) await db.set(`qimg/${id}`, edImg || null);
    const g = G(); const now = type === 'relay' && g?.qid === id && g.type === 'relay' && g.phase === 'ready' && cutSig(q) !== (g.cutS || ''); // 準備中の問題なら、消す答えの変更をすぐ画面にも出す
    await db.update('', { [`qbank/${id}`]: q, ...(q.set || editingId ? secU(q.set) : {}), ...(now ? Object.fromEntries(Object.entries({ cut: null, cutN: null, ...cutInit(q), cutS: cutSig(q) || null }).map(([k, v]) => [`game/q/${k}`, v])) : {}) });
  } finally { $('#qSave').disabled = false; }
  $('#qDialog').close();
  toast('保存しました');
});
// 問題の写真（edImg: undefined=変更なし / 文字列=新しい写真 / null=外す）
let edImg;
function drawEdImg(d) { const im = $('#qImgPrev'); im.hidden = !d; im.src = d || ''; $('#qImgClear').hidden = !d; }
$('#qImgFile').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
  try { edImg = await shrinkImage(f, 1600, 0.85); drawEdImg(edImg); } catch (err) { toast(err.message); }
});
$('#qImgClear').addEventListener('click', () => { edImg = null; drawEdImg(null); });
$('#qImgFromPhotos').addEventListener('click', () => {
  const el = $('#qImgPick'); el.hidden = !el.hidden; if (el.hidden) return;
  const L = photoList();
  el.innerHTML = L.length ? L.map((x) => `<figure class="ph" data-pick="${x.id}" role="button">${S.photoThumbs?.[x.id] ? `<img src="${S.photoThumbs[x.id]}" alt="">` : '<div class="noimg"></div>'}<figcaption>${esc(nameOf(x.pid))}</figcaption></figure>`).join('') : '<p class="muted">送られた写真がまだありません</p>';
});
$('#qImgPick').addEventListener('click', async (e) => {
  const id = e.target.closest('[data-pick]')?.dataset.pick; if (!id) return;
  const d = await db.get(`photos/${id}`); if (!d) return toast('読み込めませんでした');
  edImg = d; drawEdImg(d); $('#qImgPick').hidden = true;
});
// リレーのフェイクの選択肢（qbank/{qid}/fakes）。正解と同じものと、重なったものは除く
function fakesOf(q) { const ng = new Set(acceptOf(q).map((a) => normalizeAnswer(bankText(a)) || bankText(a))); return arr(q?.fakes).map((x) => bankText(x).trim()).filter((x) => { const k = normalizeAnswer(x) || x; if (!x || ng.has(k)) return false; ng.add(k); return true; }); }
const splitAccept = (s) => String(s || '').split(/[／\/|｜\n]/).map((x) => x.trim()).filter(Boolean);
const nextOrder = () => Math.max(0, ...sortedQ().map((q) => q.order ?? 0)) + 1;

async function moveQ(id, d) {
  const qs = sortedQ(); const i = qs.findIndex((q) => q.id === id); const j = i + d;
  if (i < 0 || !qs[j] || qs[j].set !== qs[i].set) return; // セクションの中だけで動かす
  [qs[i], qs[j]] = [qs[j], qs[i]];
  const u = {}; qs.forEach((q, k) => { u[`${q.id}/order`] = k + 1; });
  await db.update('qbank', u);
}

// ids をセクション sec に入れる。at の問題の前（after なら後ろ）、at が無ければ最後
async function moveToSec(ids, sec, at, after) {
  ids = ids.filter((x) => S.qbank?.[x]); if (!ids.length) return;
  if (ids.includes(at)) { if (ids.every((x) => secName(S.qbank[x].set) === sec)) return; at = null; } // 選んだ問題の上に落とした：別のセクションから混ざっているなら、そこの最後へまとめる
  const all = sortedQ(); const rest = all.filter((q) => !ids.includes(q.id)); let i = at ? rest.findIndex((q) => q.id === at) : -1;
  if (i >= 0) i += after ? 1 : 0; else { i = rest.length; while (sec && i > 0 && rest[i - 1].set !== sec) i--; if (sec && !i) i = rest.length; }
  rest.splice(i, 0, ...ids.map((x) => ({ id: x, set: sec })));
  const u = secU(sec); rest.forEach((q, k) => { const o = S.qbank[q.id]; if (o.order !== k + 1) u[`qbank/${q.id}/order`] = k + 1; if (secName(o.set) !== q.set) u[`qbank/${q.id}/set`] = q.set || null; });
  await db.update('', u);
}
async function selToSec(sec) { const ids = sortedQ().map((q) => q.id).filter((x) => qsel.has(x)); if (!ids.length) return; ids.forEach((x) => qsel.delete(x)); try { await moveToSec(ids, sec); } catch (e) { ids.forEach((x) => qsel.add(x)); renderQList(); throw e; } toast(sec ? `${ids.length}問を「${sec}」に入れました` : `${ids.length}問をセクションから外しました`); renderQList(); }

const TYPE_ALIASES = { '文字を持ち寄る': 'moji', 'かぶったらアウト': 'uniq', '心を1つに': 'same', '4択': 'choice', 'よんたく': 'choice', choice: 'choice', '早押し': 'buzzer', buzzer: 'buzzer', '自由記述': 'free', '自由': 'free', '記述': 'free', free: 'free', '多数派': 'majority', majority: 'majority', 'みんはや': 'minhaya', 'みんはや風': 'minhaya', minhaya: 'minhaya', 'ポイント': 'points', 'ポイント付与': 'points', 'ゲーム': 'points', points: 'points', 'リレー': 'relay', '往復リレー': 'relay', '穴埋めリレー': 'relay', '穴埋め': 'relay', 'リレー往復': 'relay', '5ボンバー': 'relay', 'ボンバー': 'relay', relay: 'relay', 'ヒント': 'hint', 'ヒント当て': 'hint', hint: 'hint' };
function parseTSV(text) {
  const out = []; const errs = [];
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  lines.forEach((line, li) => {
    const c = line.split('\t').map((x) => x.trim());
    if (li === 0 && c[0] === '形式') return;
    const type = TYPE_ALIASES[c[0]] || TYPE_ALIASES[normalizeAnswer(c[0])];
    if (!type) { errs.push(`${li + 1}行目: 形式「${c[0]}」がわからない`); return; }
    const q = { type, text: c[1] || '', limit: +c[7] || (type === 'free' ? 60 : 20), points: Number.isFinite(parseFloat(c[8])) ? parseFloat(c[8]) : 100 }; // 「100点」と書いてあっても読む
    if (!q.text) { errs.push(`${li + 1}行目: 問題文が空`); return; }
    if (secName(c[9])) q.set = secName(c[9]);
    if (type === 'choice' || type === 'majority') {
      q.choices = c.slice(2, 6).filter(Boolean);
      if (q.choices.length < 2) { errs.push(`${li + 1}行目: 選択肢が足りない`); return; }
      if (type === 'choice') {
        const a = c[6] || ''; const n = parseInt(normalizeAnswer(a), 10);
        q.answer = n >= 1 && n <= q.choices.length ? n - 1 : q.choices.findIndex((x) => normalizeAnswer(x) === normalizeAnswer(a));
        if (q.answer < 0) { errs.push(`${li + 1}行目: 正解「${a}」が選択肢にない`); return; }
      }
    } else if (type === 'hint') {
      q.accept = splitAccept(c[6]).slice(0, 1); q.limit = +c[7] || 60;
      if (!q.accept.length) { errs.push(`${li + 1}行目: ヒント当てのお題（正解）が空`); return; }
    } else if (type === 'relay') {
      q.accept = splitAccept(c[6]); q.runners = 5; if (/穴埋め/.test(c[0])) q.fill = true; else if (!/1周|１周/.test(c[0])) q.back = true; q.limit = +c[7] || RELAY_SEC;
    } else if (type === 'uniq' || type === 'same') { // 答えは「、」で区切る。「／」は同じ答えの別の書き方
      q.accept = String(c[6] || '').split(/[、,|｜\n]/).map((x) => x.trim()).filter(Boolean); q.limit = +c[7] || 60;
    } else if (type !== 'points') {
      q.accept = splitAccept(c[6]);
      if (type === 'buzzer' || type === 'minhaya') q.penalty = 0;
      if (type === 'minhaya') q.cps = 6;
    }
    out.push(q);
  });
  return { out, errs };
}
// photo（写真の dataURL）が付いた問題は、写真を qimg に分けて入れる。写真を先に書く（途中で切れても、写真の無い問題が一覧に残らないように）
const okPhoto = (d) => typeof d === 'string' && d.startsWith('data:image/jpeg') && d.length < 1200000;
async function importQs(list, replace) {
  const u = {}; const old = replace ? Object.keys(S.qbank || {}) : [];
  for (const id of old) u[id] = null;
  let o = replace ? 0 : nextOrder() - 1; const pics = [];
  for (const q of list) {
    const { id, photo, img, ...rest } = q; const k = db.key(); const pic = okPhoto(photo);
    if (pic) pics.push([k, photo]);
    rest.set = secName(rest.set) || null; u[k] = { ...rest, ...(pic ? { img: true } : {}), order: ++o };
  }
  for (const [k, d] of pics) await db.set(`qimg/${k}`, d);
  // 置き換えのときはセクションの並びも新しい問題に合わせる。足すだけなら、いまの並びの後ろに付く
  const L = [...new Set([...(replace ? [] : secNames()), ...list.map((q) => secName(q.set))])].filter(Boolean);
  await db.update('', { ...Object.fromEntries(Object.entries(u).map(([k, v]) => [`qbank/${k}`, v])), 'game/qsecs': L.length ? L : null });
  for (const id of old) await db.remove(`qimg/${id}`);
}
// 問題のファイル（JSON）を読む。形が違う行があれば、何も書かずに止める
async function readQFile(f) {
  const list = JSON.parse(await f.text());
  if (!Array.isArray(list) || !list.length) throw new Error('問題のファイルではありません');
  list.forEach((q, i) => { if (!q || !QTYPES[q.type] || typeof q.text !== 'string' || !q.text) throw new Error(`${i + 1}問目の形式が違います`); });
  return list;
}

// ---------- 名簿 ----------
// 名簿の表：1人1行。番号と名前をそのまま打つ。data-pid は元の人（番号を変えても点数とログインを引き継ぐため）
let rtDirty = false;
const rtNums = () => [...document.querySelectorAll('#rosterTable .rt-no')].map((x) => +x.value.normalize('NFKC')).filter((n) => n > 0);
const rtNext = () => Math.min(99, Math.max(0, ...rtNums()) + 1);
function rtRow({ pid = '', no = '', name = '', login = '', pass = '' } = {}) {
  const el = document.createElement('div'); el.className = 'rt'; el.dataset.pid = pid; el.dataset.no0 = no; el.dataset.login = login; el.dataset.pass = pass;
  el.innerHTML = `<input class="rt-no" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="番号" value="${esc(String(no))}"><input class="rt-name" maxlength="30" autocomplete="off" enterkeyhint="next" aria-label="名前" placeholder="名前" value="${esc(name)}"><span class="rt-id"></span><button class="rt-del" type="button" data-act="rt-del" title="この人を消す" aria-label="この人を消す">×</button>`;
  return el;
}
// 1行の中身。番号が元のままなら、個別に決めた ID・パスワードも残す
function rtRead(el) {
  const raw = el.querySelector('.rt-no').value.normalize('NFKC').trim(); const no = /^\d{1,2}$/.test(raw) && +raw > 0 ? +raw : null;
  const name = el.querySelector('.rt-name').value.trim().slice(0, 30); const same = no != null && String(no) === String(el.dataset.no0);
  const login = (same && el.dataset.login) || (no != null ? idOf(no) : ''); const pass = (same && el.dataset.pass) || (no != null ? passOf(no) : '');
  return { el, old: el.dataset.pid || null, raw, no, name, login, pid: login ? loginKey(login) : '', pass };
}
function rtCheck() {
  const rows = [...document.querySelectorAll('#rosterTable .rt')].map(rtRead); const cnt = {}; let bad = 0; let n = 0;
  for (const x of rows) if (x.name || x.old) cnt[x.pid] = (cnt[x.pid] || 0) + 1;
  for (const x of rows) {
    const use = x.name || x.old; const err = !use ? '' : x.no == null ? '番号を入れてね' : !x.name ? '名前を入れてね' : cnt[x.pid] > 1 ? '番号が重なってる' : '';
    x.err = err; if (err) bad++; if (use) n++;
    x.el.classList.toggle('bad', !!err); x.el.querySelector('.rt-id').textContent = err || (x.no != null && x.name ? `${x.pid} / ${x.pass}` : '');
  }
  $('#rtState').textContent = `${n}人${bad ? `　直す所が${bad}か所` : rtDirty ? '　まだ保存していません' : ''}`;
  return rows;
}
function drawRosterTable(force) {
  const box = $('#rosterTable'); if (!force && rtDirty) return;
  rtDirty = false;
  const L = rosterList(S.roster).map((x) => ({ pid: x.pid, no: x.no ?? '', name: x.name, login: x.login || x.pid, pass: S.secrets?.[x.pid] || '' }));
  const sig = JSON.stringify(L);
  if (force || box.dataset.sig !== sig) { box.dataset.sig = sig; box.replaceChildren(...L.map(rtRow)); if (!L.length) for (let i = 1; i <= 5; i++) box.append(rtRow({ no: i })); }
  rtCheck();
}
function rtAdd(n) { let el; for (let i = 0; i < n; i++) { const e = rtRow({ no: rtNext() }); $('#rosterTable').append(e); el ||= e; } rtCheck(); el.querySelector('.rt-name').focus(); }
// 「番号, 名前」の行、またはスプレッドシートの列（番号・名前・チェック欄・ID・パスワード）を表に入れる
function rtImport(text) {
  const errs = []; let n = 0; const box = $('#rosterTable');
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const c = line.split(/\t|,|，|、/).map((x) => x.normalize('NFKC').trim()).filter((x) => x && !/^(TRUE|FALSE)$/i.test(x));
    const no = c.find((x) => /^\d{1,2}$/.test(x)); const name = c.find((x) => !/^\d+$/.test(x)); const four = c.filter((x) => /^\d{4}$/.test(x));
    if (!name || no == null) { errs.push(`${i + 1}行目: 番号と名前が必要（例: 3, 山田 太郎）`); return; }
    const rows = [...box.querySelectorAll('.rt')].map(rtRead); const hit = rows.find((x) => x.no === +no);
    const add = { no: +no, name: name.slice(0, 30), login: four[0] || '', pass: four[1] ? normPass(four[1]) : '' };
    if (hit) hit.el.replaceWith(rtRow({ ...add, pid: hit.old || '', login: add.login || (hit.old ? hit.login : ''), pass: add.pass || (hit.old ? hit.pass : '') }));
    else { const free = rows.find((x) => !x.old && !x.name && x.no == null); const el = rtRow(add); if (free) free.el.replaceWith(el); else box.append(el); }
    n++;
  });
  if (n) rtDirty = true; rtCheck();
  if (errs.length) alert('読めなかった行があります:\n' + errs.join('\n'));
  return !errs.length;
}
$('#rosterTable').addEventListener('input', () => { rtDirty = true; rtCheck(); });
$('#rosterTable').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; // 変換の確定では動かさない
  e.preventDefault(); const row = e.target.closest('.rt'); if (!row) return;
  if (e.target.classList.contains('rt-no')) return row.querySelector('.rt-name').focus();
  if (!row.nextElementSibling) { if (row.querySelector('.rt-name').value.trim()) rtAdd(1); return; }
  const nx = row.nextElementSibling; nx.querySelector(nx.querySelector('.rt-no').value ? '.rt-name' : '.rt-no').focus();
});
$('#rosterTable').addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text') || ''; if (!/[\n\t]/.test(t.trim())) return; e.preventDefault(); rtImport(t); });
window.addEventListener('beforeunload', (e) => { if (rtDirty) e.preventDefault(); });
function renderRoster() {
  drawRosterTable();
  const r = rosterList(S.roster);
  $('#claimCount').textContent = `${claimedPids().length} / ${r.length}人`;
  $('#rosterList').innerHTML = r.map((x) => `<div class="srow"><span>${esc(x.name)}${x.nick ? ` <small class="muted">「${esc(x.nick)}」</small>` : ''}<small class="muted"> ID: ${esc(x.pid)}${S.secrets?.[x.pid] ? '' : ' ⚠パスワード未設定'}</small></span>
    <button class="chip" data-act="nick-edit" data-pid="${x.pid}">ニックネーム${x.nick ? '変更' : 'を付ける'}</button>
    <button class="chip ${x.noQuiz ? '' : 'on'}" data-act="roster-flag" data-f="noQuiz" data-pid="${x.pid}">クイズ${x.noQuiz ? '見学' : '参加'}</button>
    <button class="chip ${x.noVote ? '' : 'on'}" data-act="roster-flag" data-f="noVote" data-pid="${x.pid}">${x.noVote ? '投票の対象外' : '投票候補'}</button>${S.claims?.[x.pid] ? `<span class="muted">参加中</span><button class="btn sm ghost" data-act="unclaim" data-pid="${x.pid}">ログアウトさせる</button>` : '<span class="muted">未参加</span>'}</div>`).join('');
}
const saveRoster = busyWrap(async () => {
  if (!loaded.secrets || !loaded.roster) return toast('読み込み中です。少し待ってからもう一度押してね'); // 読む前に保存すると個別のパスワードを上書きしてしまう
  const ta = $('#rosterText'); if (ta.value.trim()) { if (!rtImport(ta.value)) return; ta.value = ''; }
  const rows = rtCheck().filter((x) => x.name || x.old); const bad = rows.find((x) => x.err);
  if (bad) { toast('赤い行を直してね'); (bad.no == null || bad.name ? bad.el.querySelector('.rt-no') : bad.el.querySelector('.rt-name')).focus(); return; }
  rows.sort((a, b) => a.no - b.no);
  const keep = new Set(rows.map((x) => x.pid)); const kept = new Set(rows.map((x) => x.old).filter(Boolean));
  const moved = rows.filter((x) => x.old && x.old !== x.pid); const gone = rosterList(S.roster).filter((x) => !kept.has(x.pid) && !keep.has(x.pid));
  const msg = [gone.length ? `名簿から消える人: ${gone.map((x) => x.name).join('、')}` : '', moved.length ? `番号が変わる人（ID・パスワードも変わる。点数は引き継ぐ）: ${moved.map((x) => `${x.name} ${x.old}→${x.pid}`).join('、')}` : ''].filter(Boolean);
  if (msg.length && !confirm(`${msg.join('\n')}\nよろしいですか？`)) return;
  const u = {}; const was = { roster: S.roster || {}, claims: S.claims || {}, scores: S.scores || {} };
  for (const p of [...gone.map((x) => x.pid), ...moved.map((x) => x.old)]) if (!keep.has(p)) { u[`roster/${p}`] = null; u[`claims/${p}`] = null; u[`secrets/${p}`] = null; if (moved.some((x) => x.old === p)) u[`scores/${p}`] = null; }
  rows.forEach((x, i) => {
    const base = { name: x.name, login: x.login, order: i + 1, no: x.no };
    if (x.old && x.old !== x.pid) { u[`roster/${x.pid}`] = { ...was.roster[x.old], ...base }; u[`claims/${x.pid}`] = was.claims[x.old] ?? null; u[`scores/${x.pid}`] = was.scores[x.old] ?? null; }
    else for (const [k, v] of Object.entries(base)) u[`roster/${x.pid}/${k}`] = v; // ニックネームは残すため、項目ごとに書く
    u[`secrets/${x.pid}`] = normPass(x.pass);
  });
  if (moved.length || gone.length) for (const [id, q] of Object.entries(S.qbank || {})) for (const k of ['own', 'only']) { // 問題に入れてある、人ごとの正解・答える人も新しい番号へ
    if (!q[k]) continue; const o = {}; for (const [p, v] of Object.entries(q[k])) { const m = moved.find((x) => x.old === p); if (m) o[m.pid] = v; else if (!gone.some((x) => x.pid === p) && !(o[p] != null)) o[p] = v; }
    if (JSON.stringify(o) !== JSON.stringify(q[k])) u[`qbank/${id}/${k}`] = Object.keys(o).length ? o : null;
  }
  if ((moved.length || gone.length) && S.game?.teams) { // チーム分けも新しい番号へ。名簿から消えた人はチームからも外す（人数がずれるので）
    const T = S.game.teams; const to = (p) => { const m = moved.find((x) => x.old === p); return m ? m.pid : gone.some((x) => x.pid === p) ? null : p; };
    for (const k of ['members', 'staff', 'bench']) if (T[k]) { const o = {}; for (const [p, v] of Object.entries(T[k])) { const q = to(p); if (q && v != null) o[q] = v; } u[`game/teams/${k}`] = Object.keys(o).length ? o : null; }
    for (const k of ['reps', 'subs']) for (const [i, p] of Object.entries(T[k] || {})) if (p && to(p) !== p) u[`game/teams/${k}/${i}`] = to(p);
  }
  await db.update('', u);
  drawRosterTable(true);
  toast(`名簿を保存しました（${rows.length}人）`);
});

// ---------- 設定 ----------
// 司会（運営）として登録している端末。名前は adminInfo/{uid}/n、機種は自動。「この端末」は消せない（司会が0台になると、だれでも司会になれてしまうため）
function deviceName() {
  const u = navigator.userAgent; const os = /iPhone/.test(u) ? 'iPhone' : /iPad|Macintosh/.test(u) ? (/iPad/.test(u) || navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'Chromebook' : 'PC';
  return `${os}・${/Edg/.test(u) ? 'Edge' : /CriOS|Chrome/.test(u) ? 'Chrome' : /FxiOS|Firefox/.test(u) ? 'Firefox' : 'Safari'}`;
}
const devLabel = (u) => S.adminInfo?.[u]?.n || S.adminInfo?.[u]?.ua || '機種が分からない端末';
function renderDevices() {
  const el = $('#devices'); if (!el || el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const st = (u) => (loaded.online ? openState(S.online, u, 'h') : 'shut'); const rank = { on: 0, away: 1, shut: 2 };
  const L = Object.keys(S.admins || {}).sort((a, b) => (b === db.uid) - (a === db.uid) || rank[st(a)] - rank[st(b)] || (S.adminInfo?.[b]?.at || 0) - (S.adminInfo?.[a]?.at || 0));
  const when = (u) => { const t = S.adminInfo?.[u]?.at; return t ? `最後に開いた：${new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '前に登録した端末（最近は開いていません）'; };
  setHTML(el, L.map((u) => `<div class="dev dv-${st(u)}"><i></i><div class="dev-m"><input data-dev="${esc(u)}" maxlength="20" value="${esc(S.adminInfo?.[u]?.n || '')}" placeholder="${esc(devLabel(u))}" aria-label="端末の名前"><small>${esc(S.adminInfo?.[u]?.ua || '機種は不明')}　${{ on: '画面を開いてる', away: '別のアプリ・ロック中', shut: when(u) }[st(u)]}</small></div>${u === db.uid ? '<b class="dev-me">この端末</b>' : `<button class="btn sm ghost" data-act="dev-del" data-uid="${esc(u)}">消す</button>`}</div>`).join(''));
}
document.addEventListener('change', (e) => { const u = e.target.dataset?.dev; if (u) db.set(`adminInfo/${u}/n`, e.target.value.trim().slice(0, 20) || null).then(() => toast('名前を保存しました')).catch(() => toast('保存できませんでした（ルールが古いかも）')); });
async function delDevice(u) {
  if (u === db.uid || !S.admins?.[u]) return;
  if (!confirm(`「${devLabel(u)}」の司会の登録を消しますか？\nその端末では司会の操作ができなくなります。また使うときは、招待コードで登録し直せます。`)) return;
  await db.update('', { [`admins/${u}`]: null, ...(loaded.adminInfo ? { [`adminInfo/${u}`]: null } : {}), ...(S.game?.driver === u ? { 'game/driver': db.uid } : {}) }); toast('消しました');
}
function renderSettings() {
  if (!started) return;
  const t = $('#setTitle'); if (document.activeElement !== t) t.value = S.settings?.title || '';
  $('#setShowQ').checked = S.settings?.showQuestionOnPhone !== false;
  $('#setShowEnd').checked = S.settings?.showEnd !== false;
  if (document.activeElement !== $('#setEnd')) $('#setEnd').value = S.settings?.endTime || '21:00';
  const urls = [['参加者用（みんなに配る）', 'index.html'], ['大画面用（プロジェクター）', 'screen.html'], ['司会用', 'host.html']];
  $('#urls').innerHTML = urls.map(([l, f]) => `<p>${l}<br><a href="${esc(pageURL(f))}" target="_blank">${esc(pageURL(f))}</a></p>`).join('');
  renderInfoSet(); renderPaid(); renderDevices();
  const codes = Object.keys(S.invites || {});
  $('#invites').innerHTML = codes.length ? `<p>使えるコード: ${codes.map((c) => `<b class="code">${esc(c)}</b> <button class="btn sm ghost" data-act="invite-del" data-code="${esc(c)}">無効にする</button>`).join(' ')}</p>` : '';
}
$('#setShowEnd').onchange = (e) => db.update('settings', { showEnd: e.target.checked, endTime: $('#setEnd').value || '21:00' });
$('#setEnd').onchange = (e) => db.update('settings', { endTime: e.target.value || '21:00' });
$('#setShowQ').onchange = (e) => db.update('settings', { showQuestionOnPhone: e.target.checked });
// 開催概要（settings/info）と費用徴収（paid/{pid}: {s 本人, a 管理者, img}、写真は paidImg/{pid}）
let PAID = {};
function renderInfoSet() {
  const inf = S.settings?.info || {};
  $('#infoOn').checked = !!inf.on; $('#infoList').checked = inf.list !== false;
  const ti = $('#infoTitle'); if (document.activeElement !== ti && !ti.dataset.dirty) ti.value = inf.title || '';
  const ta = $('#infoText'); if (document.activeElement !== ta && !ta.dataset.dirty) ta.value = inf.text || '';
}
$('#setPayDue').onchange = (e) => db.update('settings', { payDue: e.target.value });
$('#infoOn').onchange = (e) => db.update('settings/info', { on: e.target.checked });
$('#infoList').onchange = (e) => db.update('settings/info', { list: e.target.checked });
for (const id of ['#infoText', '#infoTitle']) $(id).addEventListener('input', (e) => { e.target.dataset.dirty = '1'; });
function renderPaid() {
  if (!started) return;
  const el = $('#paidList'); if (!el) return;
  const R = rosterList(S.roster); const n = R.length; const v = Object.values(PAID || {});
  const due = payDue(S.settings, db.now()); const late = R.filter((r) => isLate(PAID?.[r.pid], due)).length;
  if (document.activeElement !== $('#setPayDue')) $('#setPayDue').value = due?.d || '';
  el.innerHTML = `<p class="muted">本人 ${v.filter((x) => x?.s).length}/${n}人　管理者 ${v.filter((x) => x?.a).length}/${n}人${late ? `　<b class="late-n">期限切れ ${late}人</b>` : ''}</p>${infoHTML({ list: true }, S.roster, PAID, { edit: 'a', photo: true, due })}`;
}
// 曲のリクエスト：まだの分を古い順に、○×を付けた分は下へ
let SONGS = {}; let songsIn = false;
// 大画面の右側に出す曲（game/songs/list）：○を付けた順に新しいものを上へ。songs は司会しか読めないので、曲名だけを写す（名前は出さない）
function syncSongs() {
  if (!songsIn || !loaded.game) return;
  const ok = new Map(songList().filter((x) => x.st === 'ok').map((x) => [x.id, x.t])); const was = arr(S.game?.songs?.list).filter(Boolean);
  const keep = was.filter((x) => ok.has(x.id)); const has = new Set(keep.map((x) => x.id));
  const list = [...[...ok.keys()].filter((id) => !has.has(id)).reverse(), ...keep.map((x) => x.id)].map((id) => ({ id, t: ok.get(id) }));
  if (JSON.stringify(list) !== JSON.stringify(was.map((x) => ({ id: x.id, t: x.t })))) db.set('game/songs/list', list.length ? list : null).catch(() => {});
}
function songList() { return Object.entries(SONGS).flatMap(([pid, m]) => Object.entries(m || {}).map(([id, x]) => ({ pid, id, ...x }))).filter((x) => x.t).sort((a, b) => a.at - b.at); }
function renderSongs() {
  if (!started) return;
  const l = songList(); const todo = l.filter((x) => !x.st); const done = l.filter((x) => x.st).reverse();
  $('#songTab').innerHTML = `曲リクエスト${todo.length ? `<span class="tab-n">${todo.length}</span>` : ''}`;
  const li = (x) => `<li class="${x.st ? 'done' : ''}"><span class="t">${esc(x.t)}<small>${esc(nameOf(x.pid))}　${new Date(x.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}</small></span>
    ${[['ok', '○', '通す'], ['ng', '×', '拒否する']].map(([k, m, n]) => `<button class="ox ${k} ${x.st === k ? 'on' : ''}" data-act="song-st" data-st="${k}" data-pid="${esc(x.pid)}" data-id="${esc(x.id)}" title="${n}" aria-label="${n}" aria-pressed="${x.st === k}">${m}</button>`).join('')}<button class="btn sm ghost" data-act="song-del" data-pid="${esc(x.pid)}" data-id="${esc(x.id)}">消す</button></li>`;
  const sw = `<label class="chk"><input type="checkbox" data-songscr ${S.game?.songs?.off ? '' : 'checked'}> ○にした曲を大画面の右側に出す（新しい5曲・名前は出ない）</label>`;
  $('#songPanel').innerHTML = sw + (l.length ? `${todo.length ? `<ul class="songs">${todo.map(li).join('')}</ul>` : '<p class="muted">確認待ちのリクエストはありません</p>'}
    ${done.length ? `<p class="muted">○×を付けた分（もう一回押すと戻る）</p><ul class="songs">${done.map(li).join('')}</ul>` : ''}<button class="btn sm" data-act="song-clear">全部消す</button>`
    : '<p class="muted">まだ届いていません。参加者はスマホ右上の「曲」からいつでも送れます。</p>');
}
$('#songPanel').addEventListener('change', (e) => { if (e.target.matches('[data-songscr]')) db.set('game/songs/off', e.target.checked ? null : true); });
function inviteCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(6)); for (const x of r) s += a[x % a.length]; return s; }

// 保存を断られたのに何も出ないと、押せたと思ってしまう。個別に知らせていない所はここで拾う
let rejAt = 0;
addEventListener('unhandledrejection', (e) => { if (!/permission|denied/i.test(String(e.reason?.message || e.reason)) || Date.now() - rejAt < 3000) return; rejAt = Date.now(); toast('保存できませんでした（Firebaseのルールが古いか、司会の登録が外れているかも）', 5000); });

// ---------- クリック処理 ----------
document.addEventListener('click', async (e) => {
  if (held() && e.target.closest?.('#runPanel [data-act], #runPanel2 [data-act], #statusPanel [data-act]')) return; // ほかの端末が進めた直後
  if (e.target.closest?.('[data-act]')) myOpAt = Date.now();
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const d = b.dataset;
  switch (d.act) {
    case 'mode': return setMode(d.mode);
    case 'mode2-open': mb2Open = true; return renderRun();
    case 'mode2': { mode2 = d.mode || ''; if (!mode2) mb2Open = false; localStorage.setItem('hostMode2', mode2); if (mode2 === 'bingo' && !S.bingo?.seed) await newBingo(); return renderRun(); }
    case 'q-prepare': return tapOK(true) ? prepareQ(+d.i) : undefined;
    case 'sec-next': { const n = nextSec(); return n != null && tapOK(true) ? goSec(n) : undefined; }
    case 'q-show': return tapOK(true) ? showQid(d.id) : undefined;
    case 'row-more': { if (rowMore.has(d.id)) rowMore.delete(d.id); else rowMore.add(d.id); return renderQList(); }
    case 'q-open': return openQ();
    case 'gain-toggle': return toggleGain(d.pid);
    case 'team-n': { const u = { n: +d.n }; for (const [p, t] of Object.entries(S.game?.teams?.members || {})) if (t >= +d.n) { u[`members/${p}`] = null; u[`bench/${p}`] = null; } return db.update('game/teams', u); } // 無くなったチームの人は「チームなし」に戻す
    case 'team-fill': return teamFill();
    case 'team-bar': return db.set('game/screen/teamBar', d.v || null);
    case 'team-rand': return teamRandom();
    case 'team-cycle': { const T = S.game?.teams || {}; const n = T.n || 2; const cur = T.members?.[d.pid]; if (isStaff(T, d.pid)) { toast('運営チームの人は、ドラッグでチームへ動かしてね'); return; } return db.update('game/teams', { [`members/${d.pid}`]: cur == null ? 0 : cur + 1 >= n ? null : cur + 1, [`bench/${d.pid}`]: null }); }
    case 'role-del': return dropTeam(d.pid, String(d.t), d.role);
    case 'bench-even': return benchEven(d.how);
    case 'vote-preset': { const t = $('#voteTitle'); if (t) t.value = d.t; return; }
    case 'vote-start': return voteStart();
    case 'vote-close': return db.update('game/vote', { phase: 'closed' });
    case 'vote-reveal': return voteReveal();
    case 'vote-award': return voteAward(+d.r || 1, +d.p);
    case 'vote-rank': localStorage.setItem('voteRank', d.r); { const t = $('#voteTitle')?.value; const ns = $('#voteNoSelf')?.checked; renderRun(); const e = $('#voteTitle'); if (e && t) e.value = t; if ($('#voteNoSelf') && ns != null) $('#voteNoSelf').checked = ns; } return;
    case 'vote-reopen': return db.update('game/vote', { phase: 'open' });
    case 'hist-del': {
      const h = S.results?.[d.k]; if (!h) return;
      const back = confirm(`第${(h.i ?? 0) + 1}問「${h.title || ''}」の履歴を消す？\n\nOK＝この問題で入った点も取り消す／キャンセル＝点はそのまま（次で確認）`);
      if (back) { const u = { [`results/${d.k}`]: null }; if (G()?.key === d.k) { u['game/q/result/gains'] = null; u['game/q/result/winner'] = null; } for (const [p, g] of Object.entries(h.g || {})) if (g) u[`scores/${p}`] = (S.scores?.[p] || 0) - g; await db.update('', u); toast('履歴と点を取り消しました'); return; }
      if (!confirm('点はそのままで、履歴だけ消す？')) return;
      await db.remove(`results/${d.k}`); toast('履歴を消しました'); return;
    }
    case 'hist-clear': { if (!confirm('回答履歴を全部消す？（点数はそのまま。点数も0にしたいときは「点数調整」でリセットしてね）')) return; await db.remove('results'); toast('回答履歴を全部消しました'); return; }
    case 'vote-new': return db.update('game/vote', { phase: 'done' });
    case 'vote-clear': { const v = S.game?.vote; if (!v?.key || !confirm('いま出てる投票結果を消す？（大画面とスマホからも消える。履歴と票も消える。配った点はそのまま）')) return; return db.update('', { 'game/vote': null, [`ballots/${v.key}`]: null, [`voteLog/${v.key}`]: null }); }
    case 'vlog-del': { const x = S.voteLog?.[d.k]; if (!x || !confirm(`「${x.title}」の結果を消す？`)) return; const u = { [`voteLog/${d.k}`]: null, [`ballots/${d.k}`]: null }; if (S.game?.vote?.key === d.k) u['game/vote'] = null; return db.update('', u); }
    case 'vlog-clear': { if (!confirm('これまでの投票結果を全部消す？（配った点はそのまま）')) return; const u = { voteLog: null, ballots: null }; if (S.game?.vote?.key) u['game/vote'] = null; return db.update('', u); }
    case 'vote-cancel': if (confirm('この投票をやめますか？（票は消えます）')) await db.update('', { 'game/vote': null, [`ballots/${S.game?.vote?.key}`]: null }); return;
    case 'quiz-toggle': return db.set(`roster/${d.pid}/noQuiz`, S.roster?.[d.pid]?.noQuiz ? null : true);
    case 'roster-flag': return db.set(`roster/${d.pid}/${d.f}`, S.roster?.[d.pid]?.[d.f] ? null : true);
    case 'ph-show': if (e.target.closest('.del')) return; return showPhoto(d.id);
    case 'ph-del': return delPhoto(d.id);
    case 'ph-step': return stepPhoto(+d.d);
    case 'ph-hide': return db.update('game', { photo: null });
    case 'ph-auto': return db.update('game', { photoOpt: { ...(S.game?.photoOpt || {}), auto: +d.s }, driver: db.uid });
    case 'timer': return startTimer(+d.s, $('#timerLabel')?.value.trim());
    case 'timer-custom': return startTimer(+$('#timerSec').value, $('#timerLabel').value.trim());
    case 'timer-add': { const t = S.game?.timer; if (!t) return; const base = Math.max(t.end, db.now()); return db.update('game/timer', { end: base + +d.s * 1000, total: Math.max(t.total, base + +d.s * 1000 - db.now()) }); }
    case 'timer-stop': return db.remove('game/timer');
    case 'hist-toggle': return toggleHist(d.k, d.pid);
    case 'mh-override': { const g = G(); const lw = g?.lastWrong; if (!lw) return; const v = S.answers[lw.pid]?.v ?? lw.v; if (confirm(`${nameOf(lw.pid)} さんの「${v}」を正解にして結果発表しますか？`)) return revealQ({ winner: lw.pid, winnerText: String(v), key: g.key }); return; }
    case 'q-pause': { const g = G(); if (!g || g.phase !== 'open' || !g.deadline) return; const now = db.now();
      if (g.tPause == null) return db.update('game/q', { tPause: Math.max(0, g.deadline - now - relayRest(g, now)), tFull: Math.max(1, g.deadline - (g.barStart ?? g.openedAt)), stopAt: now, deadline: now + 6 * 3600000 }).catch(wfail);
      const dl = now + g.tPause + relayRest(g, now); return db.update('game/q', { deadline: dl, barStart: dl - (g.tFull || g.tPause), tPause: null, tFull: null, stopAt: null, ...(g.stopAt ? { [`stops/${arr(g.stops).length}`]: { a: g.stopAt, b: now } } : {}) }).catch(wfail); }
    case 'q-time': { const g = G(); const dd = +d.d * 1000; if (!g || !dd || !TIMED.includes(g.type)) return;
      if (g.phase === 'ready') return db.update('game/q', { limit: Math.min(3600, Math.max(5, (+g.limit || 20) + +d.d)) }).catch(wfail);
      if (g.phase !== 'open' || !g.deadline) return; const now = db.now();
      if (g.tPause != null) return db.update('game/q', { tPause: Math.max(1000, g.tPause + dd), tFull: Math.max(1000, (g.tFull || g.tPause) + dd) }).catch(wfail);
      return db.update('game/q', { deadline: Math.max(now + relayRest(g, now) + 1000, g.deadline + dd) }).catch(wfail); }
    case 'q-points': return db.update('game/q', { points: +d.p || 100 }).catch(wfail);
    case 'qset-pick': {
      const v = d.all ? null : d.set; const g = G();
      if (g && ['open', 'closed', 'judging'].includes(g.phase) && !confirm('今の問題がまだ終わってへん。セクションを切り替える？')) return;
      return db.update('game', { qset: v, q: null }); // 切り替えたら第1問から
    }
    case 'qsel-set': return selToSec(secName(d.set));
    case 'qsel-new': foldMove(newSecName()); return selToSec(newSecName());
    case 'sec-add': { const n = newSecName(); foldMove(n); await db.set('game/qsecs', [...secNames(), n]); toast(`「${n}」を作りました。問題をドラッグして入れてね`, 3500); [...document.querySelectorAll('#qList .qsec')].find((x) => x.dataset.sec === n)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    case 'sec-mv': { const L = secNames(); const i = L.indexOf(d.set); const j = i + +d.d; if (i < 0 || j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; stickTo(`#qList .qsec[data-sec="${CSS.escape(d.set)}"]`); return db.set('game/qsecs', L); }
    case 'sec-fold': { if (secFold.has(d.set)) secFold.delete(d.set); else secFold.add(d.set); foldSave(); return renderQList(); }
    case 'sec-del': {
      if (G()?.set === d.set) return toast(`「${d.set}」はいま出題中やから、なくされへん。別の問題に進んでからにしてね`, 3500);
      const L = byOrder().filter((q) => q.set === d.set); if (L.length && !confirm(`「${d.set}」をなくしますか？\n中の${L.length}問は消えずに「セクションなし」へ移ります。`)) return;
      const rest = secNames().filter((n) => n !== d.set); const u = { 'game/qsecs': rest.length ? rest : null, ...(S.game?.qset === d.set ? { 'game/qset': null } : {}) }; for (const q of L) u[`qbank/${q.id}/set`] = null;
      foldMove(d.set); return db.update('', u);
    }
    case 'qset-rename': {
      const old = d.set; const v = prompt('セクションの名前（20字まで）', old); if (v == null) return; const n = secName(v); if (!n || n === old) return;
      if (secNames().includes(n)) return toast(`「${n}」はもうあるで。別の名前にしてね`);
      const u = { 'game/qsecs': secNames().map((x) => (x === old ? n : x)) }; for (const q of byOrder()) if (q.set === old) u[`qbank/${q.id}/set`] = n;
      if (S.game?.qset === old) u['game/qset'] = n; if (G()?.set === old) u['game/q/set'] = n;
      foldMove(old, n);
      return db.update('', u);
    }
    case 'q-aloud': if (tapOK()) return setAloud(d.on === '1'); return;
    case 'q-noread': if (tapOK()) return openQ(false); return;
    case 'step': { if ((d.sig && d.sig !== stepSig()) || !tapOK(true)) return; const g = G(); const st = g && nextStep(g, runQs()); return st?.run(); }
    case 'q-redo': return redoQ();
    case 'quiz-reset': return resetQuiz();
    case 'qtest': return setTest(d.on === '1');
    case 'qtest-do': return testDo(d.k);
    case 'ql-add': return setLine(lineInsert(qsel.has(d.id) && qsel.size > 1 ? sortedQ().map((q) => q.id).filter((x) => qsel.has(x)) : [d.id]));
    case 'ql-all': return setLine([...qLine(), ...sortedQ().map((q) => q.id)]);
    case 'ql-del': return setLine(qLine().filter((x) => x !== d.id));
    case 'ql-clear': if (confirm('出題する順番を空にしますか？（問題は消えません）')) await setLine([]); return;
    case 'ql-mv': { const L = qLine(); const i = L.indexOf(d.id); const j = i + +d.d; if (i < 0 || j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; stickTo(`#qLine .ql[data-drop-qline="${d.id}"]`); return setLine(L); }
    case 'q-close': return closeQ();
    case 'dest-phone': { const L = claimedPids().filter((p) => phoneMode(S.game, p) !== d.m && !sepBusy()[p]); return deliver(d.m, L); }
    case 'q-reveal': return tapOK() ? revealQ() : undefined;
    case 'bz-first': return setFirst({ first: +d.n || null, fway: +d.n ? G()?.fway || 'write' : null });
    case 'bz-way': return setFirst({ fway: d.w });
    case 'tk-j': { const g = G(); if (g?.tk && g.phase === 'judging') await db.set(`results/${g.key}/j/${jKey(d.k)}`, d.v === '1'); return; }
    case 'tk-one': { const g = G(); if (g?.phase !== 'ready' || g.tk !== 'uniq') return; const one = d.v === '1' || null; const vs = d.v === 'vs' || null; await db.update('', { 'game/q/one': one, 'game/q/vs': vs, ...(S.qbank?.[g.qid] ? { [`qbank/${g.qid}/one`]: one, [`qbank/${g.qid}/vs`]: vs } : {}) }).catch(wfail); return; }
    case 'board': return tapOK() ? setBoard(d.v === '1') : undefined;
    case 'tk-any': { const g = G(); if (g?.phase !== 'ready' || g.tk !== 'moji') return; const v = d.v === '1' || null; await db.update('', { 'game/q/any': v, ...(S.qbank?.[g.qid] ? { [`qbank/${g.qid}/any`]: v } : {}) }).catch(wfail); return; }
    case 'tk-deal': return tapOK() ? tkDeal() : undefined;
    case 'tk-part': { const g = G(); if (g?.phase !== 'ready' || g.tk !== 'same') return; const v = d.v === '1' || null; await db.update('', { 'game/q/part': v, ...(S.qbank?.[g.qid] ? { [`qbank/${g.qid}/part`]: v } : {}) }).catch(wfail); return; }
    case 'hint-goal': return setGoal(+d.n || 0);
    case 'goal-close': return tapOK() ? closeQ() : undefined;
    case 'goal-back': return tapOK() ? goalBack() : undefined;
    case 'bz-resume': return tapOK() ? firstGo() : undefined;
    case 'hint-next': return held() ? undefined : nextHint(+d.n);
    case 'buzz-judge': return tapOK() ? buzzJudge(d.ok === '1', d.pid) : undefined;
    case 'judge': return judgeFlip(d.k);
    case 'judge-pid': { const gr = freeGroups().find((x) => x.pids.includes(d.pid)); if (gr) await judgeFlip(gr.k); return; }
    case 'pt-toggle': { const g = G(); if (g?.phase !== 'open' || g.type !== 'points') return; return db.set(`game/q/award/${d.pid}`, awardOf()[d.pid] != null ? null : +d.def || 100).catch(wfail); }
    case 'relay-pick': { const o = arr(G()?.order); const i = o.indexOf(d.pid); const N = G()?.runners || 5; if (i >= 0) o.splice(i, 1); else if (o.length >= N) return toast(`${N}人選んであるで。増やすなら「人数」を変えてね`); else o.push(d.pid); return relaySetOrder(o); }
    case 'relay-rand': { const T = S.game?.teams; const c = (d.t != null ? rosterList(S.roster).filter((r) => !r.noQuiz && T?.members?.[r.pid] === +d.t && S.claims?.[r.pid]).map((r) => r.pid) : quizPids().filter((p) => !(teamOn(T) && isStaff(T, p)))).sort(() => Math.random() - 0.5); return relaySetOrder(c.slice(0, +d.n || 5)); }
    case 'rest-skip': return restSkip();
    case 'relay-clear': return relaySetOrder([]);
    case 'cut-n': { const g = G(); if (!g || g.type !== 'relay' || g.phase !== 'ready') return; const n = acceptOf(curQ()).length; const nc = Object.keys(cutNow(g, curQ())).length; const v = Math.max(0, Math.min(n - 1, d.n ? +d.n : Math.max(g.cutN || 0, nc) + +d.d)); const u = { cutN: v || null, total0: n }; if (v < nc) u.cut = null; return db.update('game/q', u); }
    case 'cut-clear': { const g = G(); return g?.type === 'relay' && g.phase === 'ready' ? db.update('game/q', { cut: null }) : undefined; }
    case 'cut-pick': { const g = G(); if (!g || g.type !== 'relay' || g.phase !== 'ready') return; const L = acceptOf(curQ()); const ct = cutNow(g, curQ()); const i = +d.i; if (ct[i] == null && Object.keys(ct).length >= (g.cutN || 0)) return toast(`${g.cutN || 0}個選んであるで。増やすなら ＋ を押してね`); return db.update('game/q', { [`cut/k${i}`]: ct[i] != null ? null : L[i], total0: L.length }); }
    case 'only-rep': return setRep(d.k === 'true' ? true : d.k);
    case 'only-all': return setOnly({});
    case 'only-pick': { const g = G(); if (!S.roster?.[d.pid]) return; const o = { ...(onlyOf(g) || {}) }; if (o[d.pid]) delete o[d.pid]; else o[d.pid] = true; return setOnly(o); }
    case 'only-team': { const g = G(); const T = S.game?.teams; const m = rosterList(S.roster).filter((r) => !r.noQuiz && T?.members?.[r.pid] === +d.t).map((r) => r.pid); if (!m.length) return; const o = { ...(onlyOf(g) || {}) }; const all = m.every((p) => o[p]); for (const p of m) { if (all) delete o[p]; else o[p] = true; } return setOnly(o); }
    case 'relay-size': { const g = G(); if (!g || g.type !== 'relay' || g.phase !== 'ready') return; const o = arr(g.order).slice(0, +d.n); if (g.test) for (const x of DUMMIES) if (o.length < +d.n && !o.includes(x.pid)) o.push(x.pid); return db.update('game/q', { runners: +d.n, order: o.length ? o : null }); }
    case 'relay-std': {
      const L = relayOff(); if (!L.length) return; const u = {};
      for (const [id, q] of L) { u[`qbank/${id}/limit`] = RELAY_SEC; if (!q.fill) u[`qbank/${id}/back`] = true; }
      const g = G(); if (g?.type === 'relay' && g.phase === 'ready' && L.some(([id]) => id === g.qid)) { u['game/q/limit'] = RELAY_SEC; if (!g.fill) u['game/q/back'] = true; }
      await db.update('', u); return toast(`リレー${L.length}問を、1分20秒・折り返しにしました`);
    }
    case 'relay-back': case 'relay-limit': {
      const g = G(); if (!g || g.type !== 'relay' || g.phase !== 'ready') return;
      return db.update('game/q', d.act === 'relay-back' ? { back: d.v === '1' || null, fill: d.v === '2' || null, slotN: d.v === '2' ? acceptOf(curQ()).length : null } : { limit: Math.max(10, Math.min(1800, d.n ? +d.n : (+g.limit || 30) + +d.d)) });
    }
    case 'baba-size': return db.set('game/babaOpt/size', +d.s);
    case 'baba-deal': return babaDeal(!!d.sep);
    case 'baba-pick': return db.set(`game/babaOpt/pick/${d.pid}`, S.game?.babaOpt?.pick?.[d.pid] ? null : true);
    case 'dfg-size': return db.set('game/dfgOpt/size', +d.s);
    case 'dfg-deal': return dfgDeal(!!d.sep);
    case 'dfg-pick': return db.set(`game/dfgOpt/pick/${d.pid}`, S.game?.dfgOpt?.pick?.[d.pid] ? null : true);
    case 'dfg-pick-clear': return db.set('game/dfgOpt/pick', null);
    case 'dfg-autopass': { const t = S.game?.dfg?.tables?.[d.t]; return t?.turn && dfgMove(d.t, t.turn, null); }
    case 'dfg-next': return dfgNext(d.t);
    case 'dfg-award': return dfgAward();
    case 'dfg-end': if (confirm('大富豪を片付けますか？（遊んでいた人は元の画面に戻る）')) { const u = { 'game/dfg': null, ...(S.game?.mode === 'dfg' ? { 'game/mode': 'lobby' } : {}) }; for (const [p, v] of Object.entries(S.game?.assign || {})) if (v === 'dfg') u[`game/assign/${p}`] = null; await db.update('', u); } return;
    case 'seat-tap': return seatTap(d.pid);
    case 'scr-view': return openScreen(d.focus || '');
    case 'dlv-pick': if (dsel.has(d.pid)) dsel.delete(d.pid); else dsel.add(d.pid); return renderRun();
    case 'dlv-all': claimedPids().forEach((p) => dsel.add(p)); return renderRun();
    case 'dlv-lobby': dsel.clear(); claimedPids().filter((p) => phoneMode(S.game, p) === 'lobby').forEach((p) => dsel.add(p)); return renderRun();
    case 'dlv-quiz': dsel.clear(); quizEligible().forEach((p) => dsel.add(p)); return renderRun();
    case 'dlv-none': dsel.clear(); return renderRun();
    case 'dlv-go': return deliver(d.to || S.game?.mode || 'lobby');
    case 'scr-toggle': { const L = scrShow().filter((x) => S.game?.screen?.show || x !== 'lobby'); const i = L.indexOf(d.p); if (i >= 0) L.splice(i, 1); else { if (L.length >= 4) { toast('大画面に出せるのは4つまで'); return; } L.push(d.p); } return db.set('game/screen/show', L.length ? L : null); }
    case 'scr-only': return db.set('game/screen/show', [d.p]);
    case 'scr-add': { const L = scrShow(); if (!L.includes(d.p) && L.length < 4) L.push(d.p); return db.set('game/screen/show', L); }
    case 'scr-layout': return db.set(`game/screen/layout/${d.n}`, d.k);
    case 'scr-ratio-reset': return db.set(`game/screen/ratio/${d.n}`, null);
    case 'scr-pos': return db.set('game/screen/pos', d.p === 'br' ? null : d.p);
    case 'seat-rand': return db.set('game/seatOrder', shuffle(rosterList(S.roster).filter((r) => S.claims?.[r.pid]).map((r) => r.pid)));
    case 'seat-clear': return db.set('game/seatOrder', null);
    case 'baba-pick-clear': return db.set('game/babaOpt/pick', null);
    case 'baba-end': if (confirm('ババ抜きを片付けますか？（遊んでいた人は元の画面に戻る）')) { const u = { 'game/baba': null, ...(S.game?.mode === 'baba' ? { 'game/mode': 'lobby' } : {}) }; for (const [p, v] of Object.entries(S.game?.assign || {})) if (v === 'baba') u[`game/assign/${p}`] = null; await db.update('', u); } return;
    case 'baba-auto': return babaDraw(d.t, null, d.pid);
    case 'go-qbank': return showTab('qbank');
    case 'hands': localStorage.setItem('hostHands', handsOn() ? '0' : '1'); return renderRun();
    case 'take-driver': return db.set('game/driver', db.uid);
    case 'baba-award': return babaAward(+d.p);
    case 'hint-pick': { const T = S.game?.teams; const gi = d.gi != null ? +d.gi : teamOn(T) ? (isDummy(d.pid) ? dummyTeam(d.pid) : T.members?.[d.pid]) : 0; if (gi == null) { toast('その人はまだチームに入ってへん'); return; } return hintPick(d.pid, gi); }
    case 'hint-rand': return hintRand();
    case 'hint-team': return hintTeam(+d.gi);
    case 'hint-ok': return hintOk(d.k != null ? +d.k : arr(G()?.hg).findIndex((x) => x.g === d.pid));
    case 'relay-ok': return relayJudge(true, d.a || '', +d.t, d.i != null ? +d.i : undefined);
    case 'relay-ng': return relayJudge(false, '', d.t != null ? +d.t : undefined);
    case 'relay-undo': return relayUndo(+d.t);
    case 'fill-undo': return fillUndo(+d.i);
    case 'pt-team': { const g = G(); if (g?.phase !== 'open' || g.type !== 'points') return; const m = rosterList(S.roster).filter((r) => teamAt(S.game?.teams, r.pid) === +d.t).map((r) => r.pid); const all = m.every((p) => awardOf()[p] != null); const u = {}; for (const p of m) if (all) u[p] = null; else if (awardOf()[p] == null) u[p] = +d.def || 100; return db.update('game/q/award', u).catch(wfail); }
    case 'pt-adj': { const g = G(); if (g?.phase !== 'open' || g.type !== 'points' || awardOf()[d.pid] == null) return; return db.set(`game/q/award/${d.pid}`, awardOf()[d.pid] + +d.d).catch(wfail); }
    case 'bingo-draw': return drawBingo();
    case 'bingo-undo': return undoBingo();
    case 'bingo-new': if (confirm('カードを全員配り直して、抽選を最初からにしますか？')) { await newBingo(); } return;
    case 'score-adj': return db.set(`scores/${d.pid}`, (S.scores?.[d.pid] || 0) + +d.d);
    case 'aw-team': { const m = rosterList(S.roster).filter((r) => teamAt(S.game?.teams, r.pid) === +d.t).map((r) => r.pid); const all = m.every((p) => awardSel.has(p)); for (const p of m) if (all) awardSel.delete(p); else awardSel.add(p); return renderAward(); }
    case 'aw-sel': if (awardSel.has(d.pid)) awardSel.delete(d.pid); else awardSel.add(d.pid); return renderAward();
    case 'aw-pts': awardPts = +d.p; return renderAward();
    case 'aw-go': return doAward();
    case 'q-new': return openEditor(null, d.set);
    case 'q-edit': return openEditor(d.id);
    case 'qsel-all': { const qs = sortedQ(); if (qsel.size === qs.length) qsel.clear(); else qs.forEach((q) => qsel.add(q.id)); return renderQList(); }
    case 'qsel-del': {
      if (!qsel.size || !confirm(`選んだ${qsel.size}問を削除しますか？（元に戻せません）`)) return;
      const u = secU(); for (const id of qsel) { u[`qbank/${id}`] = null; u[`qimg/${id}`] = null; }
      await db.update('', u); toast(`${qsel.size}問 削除しました`); qsel.clear(); return renderQList();
    }
    case 'q-del': if (confirm('この問題を削除しますか？')) await db.update('', { ...secU(), [`qbank/${d.id}`]: null, [`qimg/${d.id}`]: null }); return;
    case 'q-up': stickTo(`#qList .qrow[data-drop-qline="@q:${d.id}"]`); return moveQ(d.id, -1);
    case 'q-down': stickTo(`#qList .qrow[data-drop-qline="@q:${d.id}"]`); return moveQ(d.id, 1);
    case 'q-samples': {
      if (!confirm(`例題を${SAMPLE_QS.length}問（全形式ひとつずつ）、問題一覧の最後に追加しますか？\n（「【例】」が付いてる。いらなくなったら消してね）`)) return;
      await importQs(SAMPLE_QS.map((q) => JSON.parse(JSON.stringify(q))), false); return toast('例題を追加しました');
    }
    case 'tsv-import': {
      const { out, errs } = parseTSV($('#tsvIn').value);
      if (errs.length) { alert('取り込めない行があります:\n' + errs.join('\n')); return; }
      if (!out.length) return toast('問題が見つかりません');
      const rep = $('#tsvReplace').checked;
      if (rep && !confirm(`今の問題を全部消して ${out.length}問を登録しますか？`)) return;
      await importQs(out, rep); $('#tsvIn').value = ''; toast(`${out.length}問を登録しました`); return;
    }
    case 'json-export': {
      const list = []; for (const { id, ...q } of sortedQ()) { const photo = q.img ? await db.get(`qimg/${id}`).catch(() => null) : null; list.push(photo ? { ...q, photo } : q); }
      const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `questions-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      return;
    }
    case 'roster-save': return saveRoster();
    case 'rt-add': return rtAdd(+d.n);
    case 'rt-del': { const row = b.closest('.rt'); const x = rtRead(row); if (x.old && !confirm(`${x.name || x.pid} さんを名簿から消す？（「名簿を保存」を押すと反映）`)) return; row.remove(); rtDirty = true; rtCheck(); return; }
    case 'rt-import': { const ta = $('#rosterText'); if (!ta.value.trim()) return toast('貼り付けてから押してね'); if (rtImport(ta.value)) { ta.value = ''; $('#rosterPaste').open = false; toast('表に入れました。確認して「名簿を保存」を押してね'); } return; }
    case 'nick-edit': {
      const cur = S.roster?.[d.pid]?.nick || '';
      const v = prompt(`${S.roster?.[d.pid]?.name} さんのニックネーム（12文字まで。空にすると本名）`, cur);
      if (v === null) return;
      await db.set(`roster/${d.pid}/nick`, v.trim().slice(0, 12) || null); toast('ニックネームを変えました'); return;
    }
    case 'unclaim': if (confirm(`${nameOf(d.pid)} さんをログアウトさせますか？\n（その人のスマホはログイン画面に戻る。点数は消えない。IDとパスワードでまた入れる）`)) { await db.remove(`claims/${d.pid}`); toast(`${nameOf(d.pid)} さんをログアウトさせました`); } return;
    case 'info-save': {
      await db.update('settings/info', { on: $('#infoOn').checked, list: $('#infoList').checked, title: $('#infoTitle').value.trim().slice(0, 40), text: $('#infoText').value.slice(0, 5000) });
      delete $('#infoText').dataset.dirty; delete $('#infoTitle').dataset.dirty; return toast('開催概要を保存しました');
    }
    case 'song-st': { const x = SONGS?.[d.pid]?.[d.id]; if (x) await db.set(`songs/${d.pid}/${d.id}/st`, x.st === d.st ? null : d.st).catch(() => toast('保存できませんでした')); return; }
    case 'song-del': if (confirm('このリクエストを消しますか？')) await db.remove(`songs/${d.pid}/${d.id}`).catch(() => toast('消せませんでした')); return;
    case 'song-clear': if (confirm('曲のリクエストを全部消しますか？')) await db.remove('songs').catch(() => toast('消せませんでした')); return;
    case 'paid': { const on = !PAID?.[d.pid]?.a; await db.set(`paid/${d.pid}/a`, on ? true : null).then(() => toast(`${S.roster?.[d.pid]?.name || ''} さんの管理者確認を${on ? '付けました' : '外しました'}`), () => toast('保存できませんでした（ルールが古いかも）')); return; }
    case 'paid-img': {
      $('#paidDlgT').textContent = `${S.roster?.[d.pid]?.name || ''} さんの振込画面`; $('#paidDlgImg').src = ''; $('#paidDlg').showModal();
      const img = await db.get(`paidImg/${d.pid}`).catch(() => null);
      if (img) $('#paidDlgImg').src = img; else $('#paidDlgT').textContent += '（写真が見つかりません）';
      return;
    }
    case 'title-save': await db.update('settings', { title: $('#setTitle').value.trim().slice(0, 40) }); return toast('保存しました');
    case 'invite': { const c = inviteCode(); await db.set(`adminInvites/${c}`, true); return; }
    case 'dev-del': return delDevice(d.uid);
    case 'invite-del': return db.remove(`adminInvites/${d.code}`);
    case 'reset-scores': if (confirm('全員の点数を0にしますか？')) await db.remove('scores'); return;
    case 'reset-all':
      if (confirm('点数・回答・ビンゴをすべて消して、ロビーに戻しますか？（名簿・問題・チーム分け・各ゲームの設定は残ります）') && confirm('本当に消しますか？元に戻せません。')) {
        await db.update('', { game: { mode: 'lobby', driver: db.uid, qline: S.game?.qline ?? null, qset: useLine() ? '*' : null, qsecs: S.game?.qsecs ?? null, ...Object.fromEntries(['teams', 'seatOrder', 'babaOpt', 'dfgOpt', 'photoOpt', 'phoneFollow'].map((k) => [k, S.game?.[k] ?? null])), screen: S.game?.screen ? { ...S.game.screen, show: null } : null }, answers: null, buzz: null, scores: null, bingo: null, results: null });
        toast('リセットしました');
      }
      return;
    default: if (d.act?.startsWith('wn-')) { try { await wn.act(d.act, d); } catch (err) { console.error(err); toast('うまくいきませんでした: ' + err.message); } }
  }
});
$('#jsonFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const list = await readQFile(f);
    if (!confirm(`今の問題を全部消して ${list.length}問を復元しますか？`)) return;
    await importQs(list, true); toast('復元しました');
  } catch (err) { alert('読み込めませんでした: ' + err.message); } finally { e.target.value = ''; }
});
$('#qAddFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const list = await readQFile(f); toast('追加しています…'); await importQs(list, false); toast(`${list.length}問を一覧の最後に追加しました`); } catch (err) { alert('追加できませんでした: ' + err.message); } finally { e.target.value = ''; }
});
$('#awardPanel').addEventListener('input', (e) => { if (e.target.id === 'awardPtsIn') awardPts = parseInt(e.target.value, 10) || 0; });

// PC用キーボード操作：→/スペース＝次へ、←＝前の問題
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#scrModal').hidden && !document.fullscreenElement) return $('#scrClose').click();
  if (!started || e.target.closest('input, textarea, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  const qt = onQuizTab() && S.game?.mode === 'quiz'; if ($('#tab-run').hidden && !qt) return;
  if (qt && e.key === ' ' && e.target.closest('.qz-right, .qz-mid')) return; // 一覧のボタンを選んでいるときのスペースは、そのボタンに使う
  const g = G();
  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault(); if (e.repeat) return;
    if (S.game?.mode === 'bingo') return drawBingo();
    if (S.game?.mode === 'photos') return stepPhoto(1);
    if (S.game?.mode === 'quiz' && g && tapOK(true)) nextStep(g, runQs())?.run();
  } else if (e.key === 'ArrowLeft' && S.game?.mode === 'photos') stepPhoto(-1);
  else if (e.key === 'ArrowLeft' && !e.repeat && S.game?.mode === 'quiz' && g && qPrev(g) >= 0 && tapOK(true)) prepareQ(qPrev(g));
});

// 大画面の上に出すチームの点数（チーム戦と大画面のパネルで共通）
// 大画面の上のチームの点数：いま出す／出さない（クイズのタブ・進行タブの大画面の下・チーム戦・大画面のパネルのどこでも押せる）
//   まだ一度も選んでいないとき（teamBar 無し）は、クイズ・ビンゴ・投票の間だけ出る
const barShown = () => { const v = S.game?.screen?.teamBar; const L = S.game?.screen?.follow ? [S.game?.mode || 'lobby'] : scrShow(); return v === 'on' || (v !== 'off' && L.some((p) => ['quiz', 'bingo', 'vote'].includes(p))); };
const teamBarPick = () => { if (!teamOn(S.game?.teams)) return ''; const on = barShown();
  return `<div class="tb-sw"><span>チームの点数</span><div class="tb-seg" role="group" aria-label="大画面のチームの点数">${[['on', '出す'], ['off', '出さない']].map(([k, t]) => { const x = on === (k === 'on'); return `<button type="button" class="${x ? 'on' : ''}" aria-pressed="${x}" data-act="team-bar" data-v="${k}">${t}</button>`; }).join('')}</div></div>`; };
// ---------- チーム戦 ----------
function renderTeams() {
  const el = $('#teamPanel'); if (!el || chipDrag) return;
  const T = S.game?.teams || {}; const n = T.n || 2;
  if (document.activeElement?.closest?.('#teamPanel input, #teamPanel select')) return;
  const people = rosterList(S.roster); const TV = { ...T, on: true, n };
  const chip = (p) => `<button class="chip dragc ${S.claims?.[p] ? '' : 'away'}" data-act="team-cycle" data-pid="${p}">${roleTag(TV, p)}${esc(nameOf(p))}${isBench(TV, p) ? '<small>点数に入らない</small>' : ''}${S.claims?.[p] ? '' : '<small>未参加</small>'}</button>`;
  const ts = teamScores({ ...T, n }, S.scores, true); const out = people.filter((r) => T.members?.[r.pid] == null); const staff = out.filter((r) => isStaff(T, r.pid)); const none = out.filter((r) => !isStaff(T, r.pid)); const gap = benchGap(TV, ts);
  el.innerHTML = `<label class="chk big"><input type="checkbox" id="teamOn" ${T.on !== false ? 'checked' : ''}> チーム戦にする</label>
    <p class="hint">まだログインしていない人（未参加）も先に入れておける。チームの点はメンバーの合計。</p>
    <div class="row wrap gap"><span class="muted">チーム数</span>${[2, 3, 4, 5, 6].map((k) => `<button class="btn sm ${n === k ? 'on' : ''}" data-act="team-n" data-n="${k}">${k}</button>`).join('')}
      <button class="btn sm primary" data-act="team-rand">ランダムに分ける</button>${none.length && none.length < people.length ? `<button class="btn sm" data-act="team-fill">残り${none.length}人を振り分ける</button>` : ''}</div>
    ${gap.length ? `<div class="benchgap"><p>点数に入る人数がちがいます（${[...ts].sort((a, b) => a.i - b.i).map((t) => `${esc(t.name)} ${t.members.filter((p) => S.roster?.[p] && !isBench(TV, p)).length}人`).join('・')}）</p><div class="row wrap gap"><button class="btn sm" data-act="bench-even" data-how="low">点の低い人を外してそろえる</button><button class="btn sm" data-act="bench-even" data-how="rand">くじ引きで外してそろえる</button></div></div>` : ''}
    <div class="teams">${ts.sort((a, b) => a.i - b.i).map((t) => `<div class="team" style="--tc:${t.color}" data-drop-team="${t.i}">
      <div class="row"><span class="tdot"></span><input class="tn" data-team="${t.i}" value="${esc(teamName(T, t.i))}" maxlength="12"><span class="muted">${t.members.length}人${t.cnt < t.members.length ? `（点は${t.cnt}人分）` : ''}</span><b>${t.score}点</b></div>
      ${roleBoxes(TV, t.i, t.members)}
      <div class="chips">${t.members.map(chip).join('') || '<span class="muted">ここに名前をドラッグ</span>'}</div></div>`).join('')}
      <div class="team-out"><div class="team none" data-drop-team="none"><div class="row"><span class="muted">チームなし</span></div><div class="chips">${none.map((r) => chip(r.pid)).join('') || '<span class="muted">（全員どこかのチーム）</span>'}</div></div>
      <div class="team none" data-drop-team="staff"><div class="row"><b>運営チーム</b><span class="muted">チーム分けに入らない</span></div><div class="chips">${staff.map((r) => chip(r.pid)).join('') || '<span class="muted">ここに名前をドラッグ</span>'}</div></div></div></div>
    <p class="hint">名前をドラッグしてチームに入れる（タップすると次のチームへ移る）。代表・サブリーダー・点数に入れない人も、その枠へドラッグ。外すときは枠の中の名前をタップか、枠の外へドラッグ。</p>${teamBarPick()}`;
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'teamOn') db.update('game/teams', { on: e.target.checked, n: S.game?.teams?.n || 2 });
  for (const k of ['rep', 'sub']) if (e.target.matches?.(`select[data-${k}]`)) { const el = e.target; el.blur(); setTeamRep(k, +el.dataset[k], el.value); }
  if (e.target.classList?.contains('tn')) db.set(`game/teams/names/${e.target.dataset.team}`, e.target.value.trim().slice(0, 12) || null);
});
// 名前をドラッグして箱へ（マウスでも指でも）。動かさずに離したら普通のタップ。
// チーム分け（#teamPanel → data-drop-team）とスマホに配信（#deliverPanel → data-drop-dlv）で使う
let chipDrag = null;
const DRAGS = [
  // 出題する順番：一覧から入れる・中で並べ替える。スマホでは左の点々だけがつまみ（文字の所は画面のスクロールに使う）
  //   一覧の中で落とすとセクションの移動・並べ替え（行き先は '@q:問題' か '@s:セクション'）、右の箱に落とすと出題する順番
  //   セクションの見出しのつまみ（data-pid が '*s:セクション'）は、中の問題をまとめて動かす。一覧の中で落とすとセクションの並べ替え
  { sel: '#qList .dragq, #qLine .dragq', zone: 'data-drop-qline', half: true, scroll: true, skip: (e, c) => e.pointerType !== 'mouse' && !c.classList.contains('qgrip'),
    many: (c, d) => (c.dataset.pid.startsWith('*s:') ? inSec(c.dataset.pid.slice(3)).map((q) => q.id) : d.from && qsel.has(c.dataset.pid) ? sortedQ().map((q) => q.id).filter((x) => qsel.has(x)) : [c.dataset.pid]),
    label: (c, ids) => c.dataset.pid.startsWith('*s:') ? `${setLabel(c.dataset.pid.slice(3))}（${ids.length}問）` : String(S.qbank?.[ids[0]]?.text || '') + (ids.length > 1 ? ` ほか${ids.length - 1}問` : ''),
    drop: async (pid, to, d) => {
      if (pid.startsWith('*s:')) {
        if (to[0] === '@') return secMoveTo(pid.slice(3), to[1] === 'q' ? secName(S.qbank?.[to.slice(3)]?.set) : to.slice(3), d);
        if (!d.ids.length) { toast('このセクションには問題がありません'); return; }
      }
      if (to[0] === '@') { if (!d.from) return; const ids = d.ids; const at = to[1] === 'q' ? to.slice(3) : null; if (ids.length > 1) ids.forEach((x) => qsel.delete(x)); await moveToSec(ids, at ? secName(S.qbank?.[at]?.set) : to.slice(3), at, d.low); return; }
      const L = lineInsert(d.ids, to || null, d.low); if (!L) return; const sc = qScroller(); const back = d.from && Math.abs(sc.scrollTop - d.s0) > 60; const row = `#qList .qrow[data-drop-qline="@q:${d.ids[0]}"]`;
      await setLine(L); if (back) { renderQList(); renderQLine(); const y = topOf(row); if (y != null) { const b = sc === document.scrollingElement ? [130, innerHeight] : [sc.getBoundingClientRect().top, innerHeight]; sc.scrollTop += y - (b[0] + b[1]) / 2; } toast(`${d.ids.length > 1 ? `${d.ids.length}問を` : ''}「出題する順番」の${L.indexOf(d.ids[0]) + 1}番目に入れました`); } }, /* 一覧の下のほうから持っていったときは、元の場所へ戻る（続けて選べる） */ after: () => { renderQList(); renderQLine(); } },
  { sel: '#teamPanel .dragc', zone: 'data-drop-team', scroll: true, drop: (pid, to, d) => dropTeam(pid, to, d.c.dataset.role), after: () => renderTeams() },
  { sel: '#screenPanel .scr-map .dragc', zone: 'data-drop-scr', drop: async (from, to) => { const L = scrShow(); const a = +from; const b = +to; if (a === b || !L[a] || !L[b]) return; [L[a], L[b]] = [L[b], L[a]]; await db.set('game/screen/show', L); }, after: () => renderRun() },
  { sel: '#deliverPanel .dragc', zone: 'data-drop-dlv', drop: async (pid, to) => { const ps = dsel.has(pid) ? [...dsel] : [pid]; const moving = ps.filter((p) => phoneMode(S.game, p) !== to); if (moving.length) await deliver(to, moving); else ps.forEach((p) => dsel.delete(p)); }, after: () => renderRun() },
];
document.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  for (const k of DRAGS) { const c = e.target.closest?.(k.sel); if (c && !k.skip?.(e, c)) { chipDrag = { k, pid: c.dataset.pid, c, x: e.clientX, y: e.clientY, on: false, ghost: null, zone: null, from: !!c.closest('#qList'), s0: c.closest('#qList') ? qScroller().scrollTop : null }; return; } }
});
// いま指（マウス）の下にある箱
function chipZone(d) {
  const z = document.elementFromPoint(d.px, d.py)?.closest(`[${d.k.zone}]`);
  if (d.k.half) { d.zone?.classList.remove('low'); d.low = false; if (z) { const b = z.getBoundingClientRect(); d.low = d.py > b.top + b.height / 2; z.classList.toggle('low', d.low); } }
  if (z !== d.zone) { d.zone?.classList.remove('drop-on'); z?.classList.add('drop-on'); d.zone = z; }
}
// 長い一覧：画面の上や下の端まで持っていくと、つかんだまま送る
function dragScroll(d) {
  d.raf = 0; if (chipDrag !== d) return;
  const col = d.c.closest('.qz-right, .run-side'); const own = !!col && getComputedStyle(col).overflowY === 'auto' && col.scrollHeight > col.clientHeight; const r = own ? col.getBoundingClientRect() : null;
  if (r && (d.px < r.left || d.px > r.right)) return; // 列の外に持っていったときは送らない（戻ったらまた動く）
  const top = r ? r.top + 50 : 130; const bot = r ? Math.min(r.bottom, innerHeight) - 50 : innerHeight - 70; const v = d.py < top ? d.py - top : d.py > bot ? d.py - bot : 0;
  if (v) { const el = own ? col : document.scrollingElement; const y = el.scrollTop; el.scrollTop = y + Math.max(-14, Math.min(14, Math.sign(v) * Math.max(1, Math.abs(v) / 4))); if (el.scrollTop !== y) chipZone(d); d.raf = requestAnimationFrame(() => dragScroll(d)); }
}
document.addEventListener('pointermove', (e) => {
  const d = chipDrag; if (!d) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.on = true; d.c.classList.add('dragging');
    d.ghost = d.c.cloneNode(true); d.ghost.className = 'chip drag-ghost';
    const many = d.k.zone === 'data-drop-dlv' && dsel.has(d.pid) && dsel.size > 1;
    if (d.k.many) d.ids = d.k.many(d.c, d);
    if (d.k.label) d.ghost.textContent = d.k.label(d.c, d.ids);
    if (many) d.ghost.textContent = `${nameOf(d.pid)} ほか${dsel.size - 1}人`;
    document.body.append(d.ghost);
  }
  e.preventDefault();
  d.ghost.style.transform = `translate(${e.clientX - d.ghost.offsetWidth / 2}px, ${e.clientY - d.ghost.offsetHeight / 2}px)`;
  d.px = e.clientX; d.py = e.clientY; chipZone(d); if (d.k.scroll && !d.raf) d.raf = requestAnimationFrame(() => dragScroll(d));
}, { passive: false });
const endChipDrag = async (e) => {
  const d = chipDrag; if (!d) return; chipDrag = null;
  if (!d.on) { if (d.dirty) { renderQList(); renderQLine(); } return; } // ただのタップ
  d.ghost?.remove(); d.c.classList.remove('dragging'); d.zone?.classList.remove('drop-on', 'low');
  const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', swallow, { capture: true }); setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 60);
  const to = e.type === 'pointerup' ? d.zone?.getAttribute(d.k.zone) : null;
  try { if (to != null) await d.k.drop(d.pid, to, d); } catch (err) { toast('動かせへんかった: ' + (err?.message || err)); }
  d.k.after();
};
document.addEventListener('pointerup', endChipDrag);
document.addEventListener('pointercancel', endChipDrag);

const teamRandom = busyWrap(async () => {
  const n = S.game?.teams?.n || 2; const ps = shuffled(rosterList(S.roster).filter((r) => !r.noQuiz && !isStaff(S.game?.teams, r.pid)).map((r) => r.pid));
  if (S.game?.teams?.members && !confirm('今のチーム分けを消して、ランダムに分け直しますか？')) return;
  await db.update('game/teams', { n, bench: null, members: Object.fromEntries(ps.map((p, i) => [p, i % n])) });
});

// まだチームに入っていない人だけ、人数の少ないチームから順に入れる
const teamFill = busyWrap(async () => {
  const T = S.game?.teams || {}; const n = T.n || 2; const cnt = Array(n).fill(0); for (const t of Object.values(T.members || {})) if (t < n) cnt[t]++;
  const u = {}; for (const p of shuffled(rosterList(S.roster).filter((r) => !r.noQuiz && T.members?.[r.pid] == null && !isStaff(T, r.pid)).map((r) => r.pid))) { const i = cnt.indexOf(Math.min(...cnt)); u[p] = i; cnt[i]++; }
  await db.update('game/teams', Object.fromEntries(Object.entries(u).flatMap(([p, i]) => [[`members/${p}`, i], [`bench/${p}`, null]])));
});

// ---------- タイマー（大画面とスマホに出る） ----------
function renderTimerPanel() {
  const el = $('#timerPanel'); if (!el) return;
  const t = S.game?.timer;
  if (el.dataset.k === String(t?.end ?? '')) return; // 入力中の欄を消さない
  el.dataset.k = String(t?.end ?? '');
  el.innerHTML = `<div id="tmrHost" class="tmr inline" hidden></div>
    <div class="row wrap gap">${[[10, '10秒'], [30, '30秒'], [60, '1分'], [180, '3分'], [300, '5分']].map(([s, l]) => `<button class="btn sm" data-act="timer" data-s="${s}">${l}</button>`).join('')}</div>
    <div class="row gap"><input id="timerSec" type="number" class="num" min="1" placeholder="秒"><input id="timerLabel" maxlength="20" placeholder="ラベル（例: 休憩）"><button class="btn sm primary" data-act="timer-custom">開始</button></div>
    ${t?.end ? `<div class="row gap"><button class="btn sm" data-act="timer-add" data-s="30">+30秒</button><button class="btn sm ghost" data-act="timer-stop">止めて消す</button></div>` : ''}`;
}
const startTimer = busyWrap(async (sec, label) => {
  if (!(sec > 0)) return toast('秒数を入れてね');
  await db.update('game', { timer: { end: db.now() + sec * 1000, total: sec * 1000, label: (label || '').slice(0, 20) } });
});

// ---------- 回答履歴（全員×全問） ----------
function renderHistory() {
  const el = $('#historyPanel'); if (!el) return;
  const hist = Object.entries(S.results || {}).filter(([, h]) => h?.t).map(([k, h]) => ({ k, ...h })).sort((a, b) => (a.at || 0) - (b.at || 0));
  const people = rosterList(S.roster).filter((r) => S.claims?.[r.pid] || S.scores?.[r.pid]);
  if (!hist.length) { el.innerHTML = '<p class="muted">結果発表した問題がここに並ぶ</p>'; return; }
  const cell = (h, pid) => {
    const g = h.g?.[pid]; const a = h.a?.[pid];
    const tip = esc(a ?? ''); const said = a != null && a !== '' ? `<i>${esc(String(a))}</i>` : '';
    const at = `data-act="hist-toggle" data-k="${h.k}" data-pid="${pid}"`;
    if (g > 0) return `<td class="o" ${at} title="${tip}">○<small>${g}</small>${said}</td>`;
    if (g < 0) return `<td class="x" ${at} title="${tip}">×<small>${g}</small>${said}</td>`;
    if (a != null) return `<td class="x" ${at} title="${tip}">×${said}</td>`;
    return `<td class="n" ${at}>·</td>`;
  };
  el.innerHTML = `<div class="hist-wrap"><table class="hist"><thead><tr><th></th>${hist.map((h) => `<th title="${esc(`${h.s ? `${h.s} ` : ''}${h.title}`)}">${h.s ? `<small>${esc(h.s.replace(/^セクション(?=.)/, ''))}</small>` : ''}${h.i + 1}<small>${esc(TYPE_SHORT[h.t] || '')}</small><button class="hist-del" data-act="hist-del" data-k="${h.k}" aria-label="この問題の履歴を消す" title="この問題の履歴を消す">×</button></th>`).join('')}<th>計</th></tr></thead>
    <tbody>${people.map((r) => `<tr><th>${esc(dispName(r))}</th>${hist.map((h) => cell(h, r.pid)).join('')}<td class="tot">${S.scores?.[r.pid] || 0}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th>正解数</th>${hist.map((h) => `<td>${Object.values(h.g || {}).filter((v) => v > 0).length}</td>`).join('')}<td></td></tr></tfoot></table></div>
    <p class="hint">○＝点が入った、×＝答えたけど0点、・＝未回答。下の小さい字はその人の答え。<b>マスをタップすると○×を切り替えて点も直す</b>（最終判定は司会）。番号の横の×でその問題の履歴を消せる。</p>
    <div class="row wrap gap"><button class="btn sm ghost ngt" data-act="hist-clear">回答履歴を全部消す</button></div>`;
}

// ---------- 参加者の画面を見る（index.html?as=pid を埋め込む。見るだけ） ----------
function peekDefault() {
  const saved = localStorage.getItem('peekPid'); if (saved && S.roster?.[saved]) return saved;
  for (const [p, u] of Object.entries(S.claims || {})) if (u === db.uid && S.roster?.[p]) return p;
  return rosterList(S.roster).find((r) => r.noQuiz)?.pid || rosterList(S.roster)[0]?.pid || '';
}
function drawPeekSel() {
  const sel = $('#peekPid'); if (!sel || !S.roster) return;
  const cur = sel.value || peekDefault();
  const html = rosterList(S.roster).map((r) => `<option value="${r.pid}">${esc(dispName(r))}${S.claims?.[r.pid] ? '' : '（未ログイン）'}</option>`).join('');
  if (sel.dataset.h !== html) { sel.dataset.h = html; sel.innerHTML = html; }
  if (cur && sel.value !== cur) sel.value = cur;
}
function loadPeek() {
  const pid = $('#peekPid').value; if (!pid) return;
  const w = withParams('index.html'); const url = w + (w.includes('?') ? '&' : '?') + `as=${encodeURIComponent(pid)}`;
  const fr = $('#peekFrame'); if (fr.dataset.src !== url) { fr.dataset.src = url; fr.src = url; }
}
// 大画面のプレビュー（screen.html をそのまま小さく）
function loadLive() {
  const fr = $('#liveFrame'); const src = withParams('screen.html');
  if (fr.dataset.src !== src) { fr.dataset.src = src; fr.src = src; }
}
// スマホの画面は 390px 幅で描いて、枠に合わせて縮める
const peekFit = () => { const w = $('#peekWrap'); if (w) w.style.setProperty('--k', String(w.clientWidth / 390)); };
new ResizeObserver(peekFit).observe($('#peekWrap'));
$('#peekPid').addEventListener('change', (e) => { localStorage.setItem('peekPid', e.target.value); loadPeek(); });
$('#peekReload').addEventListener('click', () => { const fr = $('#peekFrame'); fr.dataset.src = ''; loadPeek(); });
db.sub('roster', () => setTimeout(drawPeekSel, 0));

// ---------- ババ抜き（手札は司会が全員分を持って、引く操作を処理する） ----------
const BB = { key: null, sig: null, hands: {}, hs: {}, acts: {}, unsubs: [] };
// 手札は1人ずつ読む（本番のルールは babaHands/{key}/{pid} の単位でしか司会に読ませへん。まとめて読むと拒否される）
function seatsOf(g) { const o = new Set(); for (const t of Object.values(g?.tables || {})) for (const p of arr(t.seats)) o.add(p); return [...o]; }
function watchBaba() {
  const k = S.game?.baba?.key || null; const seats = k ? seatsOf(S.game.baba) : [];
  const sig = k ? `${k}:${seats.join(',')}` : null;
  if (sig === BB.sig) return;
  if (k !== BB.key) { BB.unsubs.forEach((u) => u()); BB.unsubs = []; BB.key = k; BB.hands = {}; BB.acts = {}; BB.hs = {}; if (k) BB.unsubs.push(db.sub(`babaAct/${k}`, (v) => { BB.acts = v || {}; renderRun(); setTimeout(drive, 0); })); }
  BB.sig = sig; if (!k) return;
  for (const p of seats) if (!BB.hs[p]) BB.hs[p] = db.sub(`babaHands/${k}/${p}`, (v) => { if (BB.key !== k) return; if (v) BB.hands[p] = v; else delete BB.hands[p]; renderRun(); setTimeout(drive, 0); });
  BB.unsubs.push(...Object.values(BB.hs).filter((u) => !BB.unsubs.includes(u)));
}
const babaPids = () => rosterList(S.roster).filter((r) => S.claims?.[r.pid] && !r.noBaba).map((r) => r.pid);
// 別進行：選んだ人だけで遊ぶ（ほかの人は今のモードのまま）。sep のテーブルに座っている人のスマホはババ抜きを優先して出す
const babaPicked = () => babaPids().filter((p) => S.game?.babaOpt?.pick?.[p]);
// ---- スマホに配信：司会が人を選んで「始める」と、その人のスマホがこの画面になる（game/assign/{pid}） ----
const dsel = new Set();

const DLV_ORDER = ['lobby', 'quiz', 'bingo', 'photos', 'vote', 'ranking', 'baba', 'dfg', 'word', 'num'];
function deliverPanel() {
  const g = S.game || {};
  const follow = !!g.phoneFollow;
  const ppl = rosterList(S.roster).filter((r) => S.claims?.[r.pid]);
  for (const p of [...dsel]) if (!S.claims?.[p]) dsel.delete(p);
  const chk = `<label class="chk"><input type="checkbox" id="phoneFollow" ${follow ? 'checked' : ''}> 司会のモードに合わせて全員のスマホを切り替える</label>`;
  if (follow) return `<div class="card dlv"><div class="row between"><h3>スマホに配信</h3><span class="muted">全員が司会のモードに合わせて切り替わる</span></div>${chk}</div>`;
  const n = dsel.size;
  const by = {}; for (const r of ppl) (by[phoneMode(g, r.pid)] ||= []).push(r.pid);
  const boxes = DLV_ORDER.map((k) => { const L = by[k] || [];
    return `<div class="dlv-box ${k === 'lobby' ? 'lobby' : ''}" data-drop-dlv="${k}">
      <div class="dlv-h"><b>${SCREEN_NAMES[k]}</b><span class="muted">${L.length}人</span>${n ? `<button class="dlv-to" data-act="dlv-go" data-to="${k}" title="選んだ${n}人をここへ" aria-label="選んだ${n}人を${SCREEN_NAMES[k]}へ"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ''}</div>
      <div class="chips">${L.map((p) => `<button class="chip dlv-c dragc ${dsel.has(p) ? 'on' : ''}" data-act="dlv-pick" data-pid="${p}">${esc(nameOf(p))}</button>`).join('')}</div></div>`; }).join('');
  return `<div class="card dlv"><div class="row between"><h3>スマホに配信</h3><span class="muted">ログイン ${ppl.length}人</span></div>
    ${ppl.length ? `<div class="dlv-grid">${boxes}</div>` : '<p class="hint">ログインしている人がまだいません</p>'}
    <div class="row wrap gap dlv-q"><button class="btn sm" data-act="dlv-all">全員を選ぶ</button><button class="btn sm" data-act="dlv-lobby">ロビーの人を選ぶ</button><button class="btn sm" data-act="dlv-quiz">見学以外を選ぶ</button><button class="btn sm ghost" data-act="dlv-none" ${n ? '' : 'disabled'}>選択を外す（${n}人）</button></div>
    <p class="hint">名前を出したい画面の箱へドラッグすると、その人のスマホがすぐ切り替わる。名前をタップして何人か選んでからドラッグすると、選んだ人全員が一緒に動く（箱の右上の矢印を押してもOK）。司会のモードを切り替えてもスマホは変わらへん。クイズは配信してから「出題」してね。</p>${chk}</div>`;
}
document.addEventListener('change', (e) => { if (e.target.classList?.contains('qchk')) { const id = e.target.dataset.id; if (e.target.checked) qsel.add(id); else qsel.delete(id); renderQList(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'phoneFollow') db.set('game/phoneFollow', e.target.checked || null); });
async function deliver(to, pids = [...dsel]) {
  if (!pids.length) return;
  const u = {}; for (const p of pids) u[p] = to === 'lobby' ? null : to;
  await db.update('game/assign', u); toast(`${pids.length === 1 ? nameOf(pids[0]) : pids.length + '人'}のスマホを「${SCREEN_NAMES[to]}」にしました`); for (const p of pids) dsel.delete(p); renderRun();
}

// ---- 大画面：出すものを司会が選ぶ（モードには連動しない）。2〜4個は分割 ----
const PANEL_NAMES = { lobby: 'ロビー（QR）', quiz: 'クイズ', bingo: 'ビンゴ', photos: '写真', vote: '投票', ranking: 'ランキング', baba: 'ババ抜き', dfg: '大富豪', word: 'ワード人狼', num: '数字ならべ', mirror: 'iPhone画面' };
const scrShow = () => { const L = arr(S.game?.screen?.show).filter((x) => PANEL_NAMES[x]); return L.length ? L : ['lobby']; };
function screenPanel() {
  const g = S.game || {}; const sc = g.screen || {}; const follow = !!sc.follow;
  const L = follow ? [g.mode || 'lobby'] : scrShow(); const pos = sc.pos || 'br';
  const ps = [['br', '右下'], ['bl', '左下'], ['tr', '右上'], ['tl', '左上'], ['off', '出さない']];
  const m = g.mode || 'lobby';

  return `<p class="muted">大画面に出すもの（タップした順に並ぶ・4つまで）</p>
    <div class="seg">${Object.entries(PANEL_NAMES).map(([k, l]) => { const i = L.indexOf(k); return `<button class="btn sm ${i >= 0 ? 'on' : ''}" data-act="scr-toggle" data-p="${k}" ${follow ? 'disabled' : ''}>${i >= 0 && L.length > 1 ? `${i + 1}. ` : ''}${l}</button>`; }).join('')}</div>
    ${scrLayoutTools(L.length, sc, follow)}<div class="scr-map" style="${scrLayout(L.length, sc.layout?.[L.length], sc.ratio?.[L.length]).style}">${L.map((k, i) => `<span class="c${i} ${L.length > 1 && !follow ? 'dragc' : ''}" data-pid="${i}" data-drop-scr="${i}" ${L.length > 1 ? `style="grid-area:${SCR_AREAS[i]}"` : ''}>${PANEL_NAMES[k]}</span>`).join('')}</div>
    ${L.includes('mirror') ? '<p class="hint">iPhone画面：iPhoneの「画面ミラーリング」で大画面のPC（AirPlay の受信アプリ）に映して、大画面のPCで「映す窓を選ぶ」→ 受信アプリの窓を選ぶ。受信アプリの窓は最小化せんといてな。</p>' : ''}
    <label class="chk"><input type="checkbox" id="scrFollow" ${follow ? 'checked' : ''}> 司会のモードに合わせて自動で切り替える</label>
    ${teamBarPick()}
    <p class="muted">大画面に出していない別進行のババ抜き・大富豪の小さい表示</p><div class="seg">${ps.map(([k, l]) => `<button class="btn sm ${pos === k ? 'on' : ''}" data-act="scr-pos" data-p="${k}">${l}</button>`).join('')}</div>
    <p class="hint">分け方と大きさは上で自由に変えられる。図の中の名前をドラッグすると場所を入れ替えられる。モードを切り替えても大画面はそのまま（スマホだけ切り替わる）。</p>`;
}
function scrLayoutTools(n, sc, follow) {
  const Ls = SCR_LAYOUTS[n]; if (!Ls || follow) return '';
  const cur = scrLayout(n, sc.layout?.[n], sc.ratio?.[n]); const r = Math.round((+sc.ratio?.[n] || 0.5) * 100);
  return `<p class="muted">分け方</p><div class="seg">${Object.entries(Ls).map(([k, v]) => `<button class="btn sm ${cur.key === k ? 'on' : ''}" data-act="scr-layout" data-n="${n}" data-k="${k}">${v.n}</button>`).join('')}</div>
    ${cur.dir ? `<label class="scr-ratio"><span class="muted">${cur.dir === 'col' ? '左の幅' : '上の高さ'}</span><input type="range" id="scrRatio" data-n="${n}" min="25" max="75" step="5" value="${r}"><b>${r}%</b><button class="btn sm ghost" data-act="scr-ratio-reset" data-n="${n}" ${r === 50 ? 'disabled' : ''}>半分に戻す</button></label>` : ''}`;
}
document.addEventListener('input', (e) => { if (e.target.id === 'scrRatio') { const b = e.target.parentElement.querySelector('b'); if (b) b.textContent = e.target.value + '%'; const m = $('#screenPanel .scr-map'); const sc = S.game?.screen || {}; const n = +e.target.dataset.n; if (m) m.setAttribute('style', scrLayout(n, sc.layout?.[n], e.target.value / 100).style); } });
document.addEventListener('change', (e) => { if (e.target.id === 'scrRatio') db.set(`game/screen/ratio/${e.target.dataset.n}`, +e.target.value === 50 ? null : e.target.value / 100); });
document.addEventListener('change', (e) => { if (e.target.id === 'scrFollow') db.set('game/screen/follow', e.target.checked || null); });
function openScreen(focus) {
  const q = new URLSearchParams(location.search); const f = q.get('fake');
  const ps = new URLSearchParams(); if (f) ps.set('fake', f); if (focus) ps.set('panel', focus);
  const src = `screen.html${ps.size ? `?${ps}` : ''}`;
  $('#scrTitle').textContent = focus === 'baba' ? 'ババ抜きのテーブル' : focus === 'dfg' ? '大富豪のテーブル' : '大画面（いま映っているもの）';
  const fr = $('#scrFrame'); if (fr.getAttribute('src') !== src) fr.src = src;
  $('#scrModal').hidden = false;
}
$('#scrClose').addEventListener('click', () => { $('#scrModal').hidden = true; $('#scrFrame').removeAttribute('src'); if (document.fullscreenElement) document.exitFullscreen(); });
$('#scrFs').addEventListener('click', () => { const m = $('#scrModal'); if (document.fullscreenElement) document.exitFullscreen(); else m.requestFullscreen?.(); });

// 引く・出すの処理（と自動進行）は driver の司会端末だけがする。別の端末が driver のままだと止まって見えるので、ここで引き取れる
function driverNote() {
  if (S.game?.driver === db.uid) return '<p class="drv ok">カードの処理はこの端末がしてる（この画面を閉じないでね）</p>';
  return '<div class="drv ng"><span>カードの処理を別の司会端末がしてる。その端末が閉じてると、引いたり出したりできへん</span><button class="btn sm primary" data-act="take-driver">この端末で処理する</button></div>';
}
const handsOn = () => localStorage.getItem('hostHands') !== '0';
const handsBtn = () => `<button class="btn sm ghost" data-act="hands">${handsOn() ? '手札を隠す' : '全員の手札を見る'}</button>`;
function babaPanel(inSide) {
  const b = S.game?.baba; const size = babaSize(); const all = babaPids(); const pick = babaPicked();
  const opts = `<div class="row wrap gap"><span>1テーブル</span>${[0, 3, 4, 5, 6, 8].map((s) => `<button class="btn sm ${size === s ? 'on' : ''}" data-act="baba-size" data-s="${s}">${s ? `${s}人` : '全員で1つ'}</button>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="babaAuto" ${S.game?.babaOpt?.auto === false ? '' : 'checked'}> 30秒たっても引かない人は自動で引く</label>
    <details class="bb-pickppl" ${pick.length ? 'open' : ''}><summary>一部の人だけで遊ぶ（別進行）— 選んだ人 ${pick.length}人</summary><p class="hint">ここで選んだ人のスマホだけがカードゲームになる。選ばれてない人のスマホは、そのままクイズやビンゴを続けられる（2つのゲームを同時に進められる）。全員で遊ぶなら選ばずに「全員で始める」。</p>
      <div class="chips">${all.map((p) => `<button class="chip ${S.game?.babaOpt?.pick?.[p] ? 'on' : ''}" data-act="baba-pick" data-pid="${p}">${esc(nameOf(p))}</button>`).join('')}</div>
      <div class="row wrap gap"><button class="btn sm ghost" data-act="baba-pick-clear">選んだ人を全部外す</button></div></details>
    ${seatPanel(all)}
    <div class="row wrap gap"><button class="btn primary" data-act="baba-deal" ${all.length >= 2 ? '' : 'disabled'}>全員（${all.length}人）で始める</button><button class="btn" data-act="baba-deal" data-sep="1" ${pick.length >= 2 ? '' : 'disabled'}>選んだ${pick.length}人だけ別進行で始める</button></div>
    <p class="hint">「全員で」はログイン中の全員のスマホがババ抜きになる。「別進行」は選んだ人のスマホだけ。大画面に映すかどうかは右の「大画面」で選ぶ。</p>`;
  if (!b?.tables) return `<div class="card"><h2>ババ抜き</h2><p class="hint">テーブルに分けて配る。各自のスマホに手札が出て、自分の番に隣の人のカードをタップして引く。同じ数字の2枚は自動で捨てる。人数が多いとトランプを何組か混ぜる。</p>${opts}</div>`;
  const ts = Object.entries(b.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
  const rows = ts.map(([tk, t], ti) => {
    const seats = arr(t.seats); const out = t.out || {};
    const ppl = seats.map((p) => {
      const tag = t.loser === p ? '<em class="ngc">ババ</em>' : out[p] ? `<em class="okc">${out[p]}位</em>` : t.turn === p ? '<em class="acc">引く番</em>' : t.from === p ? '<em>引かれる</em>' : '';
      const cards = arr(BB.hands[p]?.c); const aim = t.from === p && t.turn ? BB.acts[t.turn]?.i : null;
      return `<div class="bb-hp ${t.turn === p ? 'on' : ''}"><span class="nm">${esc(nameOf(p))}<small>${t.counts?.[p] ?? 0}枚</small>${tag}</span>${t.turn && handsOn() ? `<span class="bb-hcards">${cards.map((c, i) => cardHTML(c, `sm ${aim === i ? 'aim' : ''}`)).join('')}</span>` : ''}</div>`;
    }).join('');
    return `<div class="bb-ht"><div class="row between"><b>テーブル${ti + 1}${t.turn ? `　<span class="muted">${esc(nameOf(t.turn))} → ${esc(nameOf(t.from))}</span>` : ''}</b>${!t.turn ? '<span class="muted">終了</span>' : `<button class="btn sm" data-act="baba-auto" data-t="${tk}" data-pid="${t.turn}">代わりに引く</button>`}</div><div class="bb-hps">${ppl}</div></div>`;
  }).join('');
  const done = ts.every(([, t]) => !t.turn);
  const winners = ts.flatMap(([, t]) => arr(t.seats).filter((p) => t.out?.[p] && t.loser !== p));
  return `<div class="card"><h2>ババ抜き${b.sep ? '（別進行）' : ''}${done ? '（全テーブル終了）' : ''}</h2>${b.sep ? '' : destBar('baba', false)}${driverNote()}${done ? `<button class="btn primary big" data-act="baba-award" data-p="50">ババ以外の${winners.length}人に +50点</button><button class="btn" data-act="baba-award" data-p="100">+100点にする</button>` : ''}${done ? '' : '<p class="hint">全員の手札が見える（司会だけ）。オレンジ枠は今狙われてるカード。</p>'}<div class="row wrap gap"><button class="btn sm" data-act="scr-view" data-focus="baba">テーブルを大きく見る</button>${done ? '' : handsBtn()}</div>${rows}
    <div class="row wrap gap"><button class="btn sm ghost" data-act="baba-end">ババ抜きを片付ける（みんな元の画面へ）</button></div>
    ${inSide ? '' : `<hr>${opts}`}</div>`;
}
const babaSize = () => { const s = S.game?.babaOpt?.size; return s == null ? 0 : +s; };
const splitCount = (n, size) => (size > 0 ? Math.max(1, Math.round(n / Math.max(2, size))) : 1);
const BABA_WAIT = 30000;
document.addEventListener('change', (e) => { if (e.target.id === 'babaAuto') db.set('game/babaOpt/auto', e.target.checked); });
const babaDeal = busyWrap(async (sep) => {
  const ps = sep ? babaPicked() : babaPids(); if (ps.length < 2) return toast('2人以上選んでね');
  const b = S.game?.baba; if (b?.tables && Object.values(b.tables).some((t) => t.turn) && !confirm('今のババ抜きをやめて配り直しますか？')) return;
  const size = babaSize(); const key = db.key(); const u = {}; const tables = {}; const turns = {}; const now = db.now();
  const so = seatOrder(ps, arr(S.game?.seatOrder));
  splitTables(so.list, size, so.ordered).forEach((seats, ti) => {
    const d = shuffle(deck(deckCount(seats.length))); const hands = seats.map(() => []);
    d.forEach((c, i) => hands[i % seats.length].push(c));
    const counts = {}; const out = {}; let rank = 0;
    seats.forEach((p, i) => { const { hand } = dropPairs(hands[i]); u[`babaHands/${key}/${p}`] = { c: hand, n: 0 }; counts[p] = hand.length; });
    for (const p of seats) if (!counts[p]) out[p] = ++rank;
    const left = seats.filter((p) => !out[p]);
    const t = { seats, counts, n: 0, total: d.length, turnAt: now };
    if (Object.keys(out).length) t.out = out;
    if (left.length >= 2) { t.turn = left[0]; t.from = nextActive(seats, out, left[0]); turns[left[0]] = true; } else t.loser = left[0] || '';
    tables[`t${ti}`] = t;
  });
  Object.assign(u, { 'game/driver': db.uid, 'game/baba': { key, at: db.now(), tables, ...(sep ? { sep: true } : {}), ...(Object.keys(turns).length ? { turns } : {}) } });
  if (!sep) { u['game/mode'] = 'baba'; for (const t of Object.values(tables)) for (const p of t.seats) u[`game/assign/${p}`] = 'baba'; }
  await db.update('', u);
});
// tk のテーブルで、いまの番の人が i 番目のカードを引く（i が無効ならランダム）
const babaDraw = busyWrap(async (tk, idx, who = null) => { // who：ボタンを押したときに見えていた引く人。替わっていたら何もしない
  const b = S.game?.baba; const t = b?.tables?.[tk]; if (!t?.turn || !t.from || (who && t.turn !== who)) return;
  const drawer = t.turn; const victim = t.from; const seats = arr(t.seats);
  const vh = arr(BB.hands[victim]?.c); const dh = arr(BB.hands[drawer]?.c);
  if (!vh.length) return;
  const i = Number.isInteger(idx) && idx >= 0 && idx < vh.length ? idx : Math.floor(Math.random() * vh.length);
  const card = vh.splice(i, 1)[0];
  const j = isJoker(card) ? -1 : dh.findIndex((c) => rankOf(c) === rankOf(card));
  let pair = null;
  if (j >= 0) { pair = [dh[j], card]; dh.splice(j, 1); } else dh.splice(Math.floor(Math.random() * (dh.length + 1)), 0, card);
  const out = { ...(t.out || {}) }; let rank = Object.keys(out).length;
  if (!dh.length && !out[drawer]) out[drawer] = ++rank;
  if (!vh.length && !out[victim]) out[victim] = ++rank;
  const left = seats.filter((p) => !out[p]);
  const n = (t.n || 0) + 1;
  const nt = { seats, total: t.total || 53, turnAt: db.now(), counts: { ...t.counts, [drawer]: dh.length, [victim]: vh.length }, n, last: { by: drawer, from: victim, i, n, at: db.now(), ...(pair ? { pair } : {}) } };
  if (Object.keys(out).length) nt.out = out;
  // 本人だけが読める手札に、何が起きたかも入れておく（スマホの動きに使う）
  const u = { [`babaHands/${b.key}/${drawer}`]: { c: dh, n, from: victim, ...(pair ? { pair } : { got: card }) }, [`babaHands/${b.key}/${victim}`]: { c: vh, n, by: drawer, lost: card }, [`babaAct/${b.key}/${drawer}`]: null, [`game/baba/turns/${drawer}`]: null };
  if (left.length <= 1) { nt.loser = left[0] || ''; nt.endAt = db.now(); } else {
    nt.turn = out[victim] ? nextActive(seats, out, victim) : victim; nt.from = nextActive(seats, out, nt.turn);
    u[`game/baba/turns/${nt.turn}`] = true;
  }
  u[`game/baba/tables/${tk}`] = nt;
  await db.update('', u);
});
// シャッフル。狙われている（引く人がカードを選んでいる）間はできない。ほかの人の画面でも混ぜる動きを出すため、テーブルに shuf を残す
const babaShuffle = busyWrap(async (pid) => {
  const b = S.game?.baba; const h = arr(BB.hands[pid]?.c);
  const tk = Object.keys(b.tables || {}).find((k) => arr(b.tables[k].seats).includes(pid));
  const t = tk && b.tables[tk];
  const aimed = t && t.turn && t.from === pid && BB.acts[t.turn]?.t === 'aim' && BB.acts[t.turn].i >= 0;
  if (aimed) return db.set(`babaAct/${b.key}/${pid}`, null);
  const u = { [`babaHands/${b.key}/${pid}/c`]: shuffle(h), [`babaAct/${b.key}/${pid}`]: null };
  if (tk) u[`game/baba/tables/${tk}/shuf`] = { pid, at: db.TS };
  await db.update('', u);
});
function driveBaba() {
  const b = S.game?.baba; if (!b?.tables || BB.key !== b.key) return;
  for (const [tk, t] of Object.entries(b.tables)) {
    const a = t.turn && BB.acts[t.turn];
    if (a?.t === 'draw' && arr(BB.hands[t.from]?.c).length) return babaDraw(tk, a.i);
    // 引かない人は自動で（選んでいたカードがあればそれを）
    if (t.turn && S.game?.babaOpt?.auto !== false && t.turnAt && db.now() - t.turnAt > BABA_WAIT && arr(BB.hands[t.from]?.c).length) return babaDraw(tk, a?.t === 'aim' && a.i >= 0 ? a.i : null);
  }
  for (const [pid, a] of Object.entries(BB.acts)) if (a?.t === 'shuffle' && BB.hands[pid]) return babaShuffle(pid);
}
const babaAward = busyWrap(async (pts) => {
  const b = S.game?.baba; if (!b?.tables) return;
  const ws = Object.values(b.tables).flatMap((t) => arr(t.seats).filter((p) => t.out?.[p] && t.loser !== p));
  if (!ws.length || !confirm(`ババ以外の ${ws.length}人に +${pts}点 を配りますか？`)) return;
  const u = { 'game/award': { key: db.key(), at: db.TS, pts, note: 'ババ抜き', pids: Object.fromEntries(ws.map((p) => [p, true])) } };
  for (const p of ws) u[`scores/${p}`] = (S.scores?.[p] || 0) + pts;
  await db.update('', u); toast(`${ws.length}人に +${pts}点`);
});

// ---------- 席順（ババ抜き・大富豪で共通）。game/seatOrder = [pid…]。空ならランダム ----------
function seatPanel(pool) {
  const order = arr(S.game?.seatOrder).filter((p) => S.roster?.[p]);
  const rest = pool.filter((p) => !order.includes(p));
  return `<details class="seatbox" ${order.length ? 'open' : ''}><summary>席順を決める（${order.length ? `${order.length}人決定` : 'ランダム'}）</summary>
    <p class="hint">名前をタップした順に時計回りで座る（もう一度タップで外す）。決めてない人は後ろにランダム。テーブルが複数なら、この順で前から区切る。引くのは自分の次の席の人から。</p>
    <ol class="seat-list">${order.map((p) => `<li><button class="chip on" data-act="seat-tap" data-pid="${p}">${esc(nameOf(p))}</button></li>`).join('')}</ol>
    <div class="chips">${rest.map((p) => `<button class="chip" data-act="seat-tap" data-pid="${p}">${esc(nameOf(p))}</button>`).join('')}</div>
    <div class="row wrap gap"><button class="btn sm" data-act="seat-rand">ランダムに並べる</button>${order.length ? '<button class="btn sm ghost" data-act="seat-clear">席順をリセット</button>' : ''}</div></details>`;
}
const seatTap = (pid) => { const o = arr(S.game?.seatOrder); const i = o.indexOf(pid); if (i >= 0) o.splice(i, 1); else o.push(pid); return db.set('game/seatOrder', o.length ? o : null); };

// ---------- 大富豪（手札は司会が全員分を持って、出す・パスを処理する） ----------
const DF = { key: null, sig: null, hands: {}, hs: {}, acts: {}, unsubs: [] };
function watchDfg() {
  const k = S.game?.dfg?.key || null; const seats = k ? seatsOf(S.game.dfg) : [];
  const sig = k ? `${k}:${seats.join(',')}` : null;
  if (sig === DF.sig) return;
  if (k !== DF.key) { DF.unsubs.forEach((u) => u()); DF.unsubs = []; DF.key = k; DF.hands = {}; DF.acts = {}; DF.hs = {}; if (k) DF.unsubs.push(db.sub(`dfgAct/${k}`, (v) => { DF.acts = v || {}; setTimeout(drive, 0); })); }
  DF.sig = sig; if (!k) return;
  for (const p of seats) if (!DF.hs[p]) DF.hs[p] = db.sub(`dfgHands/${k}/${p}`, (v) => { if (DF.key !== k) return; if (v) DF.hands[p] = v; else delete DF.hands[p]; renderRun(); setTimeout(drive, 0); });
  DF.unsubs.push(...Object.values(DF.hs).filter((u) => !DF.unsubs.includes(u)));
}
const DFG_WAIT = 45000;
const dfgSize = () => +(S.game?.dfgOpt?.size ?? 5);
const dfgPicked = () => babaPids().filter((p) => S.game?.dfgOpt?.pick?.[p]);
const DFG_PTS = { 大富豪: 100, 富豪: 50, 平民: 20, 貧民: 0, 大貧民: 0 };
function dfgTitleOf(t, p) { const r = t.out?.[p]; return r ? TITLES(arr(t.seats).length)[r - 1] : ''; }
function dfgPanel(inSide) {
  const g = S.game?.dfg; const size = dfgSize(); const all = babaPids(); const pick = dfgPicked();
  const opts = `<div class="row wrap gap"><span>1テーブル</span>${[3, 4, 5, 6].map((s) => `<button class="btn sm ${size === s ? 'on' : ''}" data-act="dfg-size" data-s="${s}">${s}人</button>`).join('')}<span class="muted">${all.length}人 → ${splitCount(all.length, size)}テーブル</span></div>
    <label class="chk"><input type="checkbox" id="dfgAuto" ${S.game?.dfgOpt?.auto === false ? '' : 'checked'}> 45秒たっても出さない人は自動でパス</label>
    <details class="bb-pickppl" ${pick.length ? 'open' : ''}><summary>一部の人だけで遊ぶ（別進行）— 選んだ人 ${pick.length}人</summary><p class="hint">ここで選んだ人のスマホだけがカードゲームになる。選ばれてない人のスマホは、そのままクイズやビンゴを続けられる（2つのゲームを同時に進められる）。全員で遊ぶなら選ばずに「全員で始める」。</p>
      <div class="chips">${all.map((p) => `<button class="chip ${S.game?.dfgOpt?.pick?.[p] ? 'on' : ''}" data-act="dfg-pick" data-pid="${p}">${esc(nameOf(p))}</button>`).join('')}</div>
      <div class="row wrap gap"><button class="btn sm ghost" data-act="dfg-pick-clear">選んだ人を全部外す</button></div></details>
    ${seatPanel(all)}
    <div class="row wrap gap"><button class="btn primary" data-act="dfg-deal" ${all.length >= 2 ? '' : 'disabled'}>全員（${all.length}人）で始める</button><button class="btn" data-act="dfg-deal" data-sep="1" ${pick.length >= 2 ? '' : 'disabled'}>選んだ${pick.length}人だけ別進行で始める</button></div>
    <p class="hint">ルール：3が一番弱く2が一番強い、ジョーカーは何にでもなる（1枚ならスペードの3で返せる）。8切り・革命（4枚以上）・階段（同じマーク3枚以上の連番）あり。2回目からは前の順位でカードを交換（大貧民→大富豪に強い2枚、大富豪→大貧民に弱い2枚、貧民と富豪は1枚）。</p>`;
  if (!g?.tables) return `<div class="card"><h2>大富豪</h2>${opts}</div>`;
  const ts = Object.entries(g.tables).sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }));
  const rows = ts.map(([tk, t], ti) => {
    const seats = arr(t.seats);
    const ppl = seats.map((p) => {
      const ti2 = dfgTitleOf(t, p); const tag = ti2 ? `<em class="${t.out[p] === 1 ? 'okc' : t.out[p] === seats.length ? 'ngc' : ''}">${ti2}</em>` : t.turn === p ? '<em class="acc">番</em>' : t.passes?.[p] ? '<em>パス</em>' : '';
      return `<div class="bb-hp ${t.turn === p ? 'on' : ''}"><span class="nm">${esc(nameOf(p))}<small>${t.counts?.[p] ?? 0}枚</small>${tag}</span>${t.turn && handsOn() ? `<span class="bb-hcards">${arr(DF.hands[p]?.c).map((c) => cardHTML(c, 'sm')).join('')}</span>` : ''}</div>`;
    }).join('');
    const field = arr(t.field);
    return `<div class="bb-ht"><div class="row between"><b>テーブル${ti + 1}　<span class="muted">${t.round || 1}回目${t.rev ? '・革命中' : ''}</span></b>${t.turn ? `<button class="btn sm" data-act="dfg-autopass" data-t="${tk}" data-pid="${t.turn}">${esc(nameOf(t.turn))} さんの代わりにパス</button>` : `<button class="btn sm primary" data-act="dfg-next" data-t="${tk}">次の回（交換あり）</button>`}</div>
      <div class="dfg-hfield">場: ${field.length ? field.map((c) => cardHTML(c, 'sm')).join('') + `<small>${esc(nameOf(t.by))}</small>` : '<span class="muted">なし</span>'}</div><div class="bb-hps">${ppl}</div></div>`;
  }).join('');
  const done = ts.every(([, t]) => !t.turn);
  return `<div class="card"><h2>大富豪${g.sep ? '（別進行）' : ''}${done ? '（全テーブル終了）' : ''}</h2>${g.sep ? '' : destBar('dfg', false)}${driverNote()}${done ? '<button class="btn primary big" data-act="dfg-award">身分で点を配る<small>大富豪+100・富豪+50・平民+20</small></button>' : '<p class="hint">全員の手札が見える（司会だけ）。</p>'}<div class="row wrap gap"><button class="btn sm" data-act="scr-view" data-focus="dfg">テーブルを大きく見る</button>${done ? '' : handsBtn()}</div>${rows}
    <div class="row wrap gap"><button class="btn sm ghost" data-act="dfg-end">大富豪を片付ける（みんな元の画面へ）</button></div>
    ${inSide ? '' : `<hr>${opts}`}</div>`;
}
document.addEventListener('change', (e) => { if (e.target.id === 'dfgAuto') db.set('game/dfgOpt/auto', e.target.checked); });
// 1テーブル分を配る。prev があれば前の回の身分でカードを交換する
function dfgDealTable(key, seats, u, prev) {
  const d = shuffle(deck(seats.length > 7 ? 2 : 1)); const hands = seats.map(() => []);
  d.forEach((c, i) => hands[i % seats.length].push(c));
  const H = Object.fromEntries(seats.map((p, i) => [p, sortHand(hands[i])]));
  const ex = {};
  let first = seats.find((p) => H[p].includes('D3')) || seats[0];
  if (prev?.out) {
    const rk = (r) => seats.find((p) => prev.out[p] === r); const n = seats.length;
    const swap = (poor, rich, k) => {
      if (!poor || !rich || poor === rich) return;
      const give = H[poor].slice(-k); H[poor] = H[poor].slice(0, -k); // 強い k 枚
      const back = H[rich].slice(0, k); H[rich] = H[rich].slice(k); // 弱い k 枚
      H[rich] = sortHand([...H[rich], ...give]); H[poor] = sortHand([...H[poor], ...back]);
      ex[poor] = { gave: give, got: back }; ex[rich] = { gave: back, got: give };
    };
    swap(rk(n), rk(1), 2); if (n >= 4) swap(rk(n - 1), rk(2), 1);
    first = rk(n) || first;
  }
  const counts = {};
  for (const p of seats) { u[`dfgHands/${key}/${p}`] = { c: H[p], n: 0, ...(ex[p] ? { ex: ex[p] } : {}) }; counts[p] = H[p].length; }
  return { seats, counts, turn: first, n: 0, round: (prev?.round || 0) + 1, turnAt: db.now(), ...(Object.keys(ex).length ? { exAt: db.now() } : {}) };
}
const dfgDeal = busyWrap(async (sep) => {
  const ps = sep ? dfgPicked() : babaPids(); if (ps.length < 2) return toast('2人以上選んでね');
  const g = S.game?.dfg; if (g?.tables && Object.values(g.tables).some((t) => t.turn) && !confirm('今の大富豪をやめて配り直しますか？')) return;
  const key = db.key(); const u = {}; const tables = {}; const turns = {};
  const so = seatOrder(ps, arr(S.game?.seatOrder));
  splitTables(so.list, dfgSize(), so.ordered).forEach((seats, ti) => { const t = dfgDealTable(key, seats, u); tables[`t${ti}`] = t; turns[t.turn] = true; });
  Object.assign(u, { 'game/driver': db.uid, 'game/dfg': { key, at: db.now(), tables, turns, ...(sep ? { sep: true } : {}) } });
  if (!sep) { u['game/mode'] = 'dfg'; for (const t of Object.values(tables)) for (const p of t.seats) u[`game/assign/${p}`] = 'dfg'; }
  await db.update('', u);
});
const dfgNext = busyWrap(async (tk) => {
  const g = S.game?.dfg; const t = g?.tables?.[tk]; if (!t || t.turn) return;
  const u = {}; const nt = dfgDealTable(g.key, arr(t.seats), u, t);
  u[`game/dfg/tables/${tk}`] = nt; u[`game/dfg/turns/${nt.turn}`] = true;
  for (const p of arr(t.seats)) u[`dfgAct/${g.key}/${p}`] = null;
  await db.update('', u);
});
// 出す（cs）かパス（cs = null）
const dfgMove = busyWrap(async (tk, pid, cs) => {
  const g = S.game?.dfg; const t = g?.tables?.[tk]; if (!t || t.turn !== pid) return;
  const seats = arr(t.seats); const out = { ...(t.out || {}) }; let rank = Object.keys(out).length;
  const hand = arr(DF.hands[pid]?.c); const n = (t.n || 0) + 1; const now = db.now();
  const u = { [`dfgAct/${g.key}/${pid}`]: null, [`game/dfg/turns/${pid}`]: null };
  const nt = { ...t, n, turnAt: now };
  delete nt.exAt;
  if (cs) {
    if (!cs.every((c) => hand.includes(c)) || new Set(cs).size !== cs.length || check(cs, arr(t.field), !!t.rev)) { await db.update('', { [`dfgAct/${g.key}/${pid}`]: null }); return; }
    const left = hand.filter((c) => !cs.includes(c)); const p = parse(cs);
    const eight = has8(cs, p); const revo = p.kind === 'set' && p.n >= 4;
    if (revo) nt.rev = !t.rev;
    nt.counts = { ...t.counts, [pid]: left.length };
    u[`dfgHands/${g.key}/${pid}`] = { c: left, n };
    if (!left.length) out[pid] = ++rank;
    nt.last = { by: pid, t: 'play', cs, n, at: now, ...(eight ? { eight: true } : {}), ...(revo ? { rev: true } : {}) };
    if (eight) { nt.field = null; nt.by = null; nt.passes = null; nt.turn = out[pid] ? nextActive(seats, out, pid) : pid; }
    else { nt.field = cs; nt.by = pid; nt.passes = null; nt.turn = nextActive(seats, out, pid); }
  } else {
    const passes = { ...(t.passes || {}), [pid]: true }; nt.passes = passes;
    nt.last = { by: pid, t: 'pass', n, at: now };
    const act = seats.filter((p) => !out[p]);
    if (!t.field || act.filter((p) => p !== t.by).every((p) => passes[p])) {
      // 全員パス → 場を流して、最後に出した人から
      nt.field = null; nt.passes = null; nt.last.clear = true;
      nt.turn = t.by && !out[t.by] ? t.by : nextActive(seats, out, t.by || pid); nt.by = null;
    } else nt.turn = nextActive(seats, out, pid);
  }
  const act = seats.filter((p) => !out[p]);
  if (act.length <= 1) { if (act[0]) out[act[0]] = ++rank; nt.turn = null; nt.field = null; nt.endAt = now; }
  nt.out = Object.keys(out).length ? out : null;
  if (nt.turn) u[`game/dfg/turns/${nt.turn}`] = true;
  u[`game/dfg/tables/${tk}`] = nt;
  await db.update('', u);
});
function driveDfg() {
  const g = S.game?.dfg; if (!g?.tables || DF.key !== g.key) return;
  for (const [tk, t] of Object.entries(g.tables)) {
    if (!t.turn) continue;
    const a = DF.acts[t.turn];
    if (a?.t === 'play') return dfgMove(tk, t.turn, arr(a.cs));
    if (a?.t === 'pass') return dfgMove(tk, t.turn, null);
    if (S.game?.dfgOpt?.auto !== false && t.turnAt && db.now() - t.turnAt > DFG_WAIT + (t.exAt ? 8000 : 0)) return dfgMove(tk, t.turn, null);
  }
}
const dfgAward = busyWrap(async () => {
  const g = S.game?.dfg; if (!g?.tables) return;
  const u = {}; let k = 0;
  for (const t of Object.values(g.tables)) for (const p of arr(t.seats)) { const v = DFG_PTS[dfgTitleOf(t, p)] || 0; if (v) { u[`scores/${p}`] = (S.scores?.[p] || 0) + v; k++; } }
  if (!k || !confirm(`身分で点を配りますか？（${k}人）`)) return;
  u['game/award'] = { key: db.key(), at: db.TS, pts: 0, note: '大富豪の身分で点を配りました', pids: {} };
  await db.update('', u); toast('点を配りました');
});
