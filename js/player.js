// 参加者画面（スマホ）。answers / buzz に書くだけで、判定は司会画面が行う。
import { initDB } from './db.js?v=myce1vt4';
import { $, esc, arr, loginKey, normPass, bingoCard, bingoStatus, bingoLetter, keepAwake } from './common.js?v=myce1vt4';
import { payDue, isLate, relayTeamHTML, relayTeamSig, foldAt, tkRule, tkCards, shownText, fillHints, dummyRow, senHTML, trackOnline, repWord, isBench, teamSubs, teamAt, SHAPES, typeName, connBanner, toast, minhayaShown, startTicker, view, ranking, rosterList, visibleDrawn, choiceHTML, dispName, stateKey, phoneMode, drawTimer, drawEnd, teamScores, teamName, TEAM_COLORS, shrinkImage, qimgLoader , infoHTML, barAttrs, secAttrs, qTimerSource, fuwa, gReady, relaySeq, secUnit, limText , onlyOf , relayNow, isNums } from './ui.js?v=myce1vt4';
qTimerSource(() => S.game?.q);
import { cardHTML, SUITS, rankLabel } from './baba.js?v=myce1vt4';
import { check, canPlay, TITLES } from './dfg.js?v=myce1vt4';
import { GlassKit } from './glass.js?v=myce1vt4';
import { startFit } from './fit.js?v=myce1vt4';
startFit();
import { phoneHTML, startWnTicker } from './wnview.js?v=myce1vt4';

const S = { roster: undefined, claims: undefined, game: undefined, settings: undefined, scores: undefined, bingo: undefined };
const main = $('#main');
// 画面の切り替えはガラスの動き。クイズの答える場面は中身が遅れると不利なので使わない（ふわっとだけ）
const glass = window.top !== window ? null : GlassKit({
  root: '#main', title: '#gl0', pane: '.card, .bb-round, .wx-flat, .bb-me, .wx-set, .wx-card',
  light: '.bb-round, .bb-me', box: { '.bb-round': '.bb-oval' }, // カードゲームのテーブルと手元
  text: '#main > :not(.card):not(.bb):not(:has(.card, .bb)), .bb > :not(.bb-round):not(.wx-flat):not(.bb-me)', tap: '.btn, #me',
});
const TIMED = ['open', 'bz', 'mh', 'rl', 'hn', 'pt'];
const QKINDS = [...TIMED, 'ready', 'watch', 'done', 'closed', 'rv', 'unk'];
const grp = (k) => (QKINDS.includes(k) ? 'quiz' : k.split('-')[0]);
let glassAt = -1e9; let openAt = null; let scene = '';
const show = view(main, (kind, last, sig) => {
  // 開いた直後（円で広がっている間）に遅れて届いた分は、動きをやり直さずに中身だけ入れ替える
  if (last === undefined && openAt == null) openAt = performance.now();
  else if (glass && !TIMED.includes(kind) && performance.now() - openAt < 1400 && (kind === last || /-load$/.test(last || ''))) { scene = kind === 'word' || kind === 'num' ? sig.split(':').slice(0, 4).join(':') : ''; return true; }
  // ワード人狼・数字ならべは、配ったとき・場面（話し合い→投票→結果…）が変わったときも切り替えとして動かす
  if (kind === 'word' || kind === 'num') {
    const sc = sig.split(':').slice(0, 4).join(':'); const was = scene; scene = sc;
    if (kind === last && sc !== was) {
      if (glass && !sc.endsWith(':rank')) { glassAt = performance.now(); glass.go(); return true; }
      glass?.off(); fuwa(main); return true; // 順位表は早い者勝ちなので、すぐ押せるようにふわっとだけ
    }
  }
  if (!glass) return false;
  const now = performance.now();
  // 同じ画面の細かい更新では動かさない（始まってすぐ届いた続きだけは、続けて動かす）
  const same = kind === last || /-load$/.test(last || '') ? now - glassAt < 400 : grp(kind) === grp(last || '') && kind !== 'ready' && !/-(wait|load)$/.test(last);
  if (last !== undefined && (kind === last || /-load$/.test(last) ? !same : same || TIMED.includes(kind))) { glass.off(); return false; }
  if (kind !== last) glassAt = now;
  glass.go(); return true;
});
let db;
try {
  db = await initDB();
} catch (e) {
  main.innerHTML = `<div class="card error">接続できませんでした。電波のいい所で読み込み直してね。<br><small>${esc(e.message)}</small></div>`;
  gReady(); throw e;
}
connBanner(db);
keepAwake();
for (const k of Object.keys(S)) db.sub(k, (v) => { S[k] = v; if (k === 'game') { onGame(); onFlash(); } render(); });
let PAID = null; let paidIn = false; const bootAt = performance.now();
db.sub('paid', (v) => { PAID = v || null; paidIn = true; render(); });
const infoOn = () => { const f = S.settings?.info; return f?.on && (String(f.title || '').trim() || String(f.text || '').trim() || f.list !== false) ? f : null; }; // 中身が空のときは出さない（ログイン画面が真っ白になる）
const due = () => payDue(S.settings, db.now());
const paidSig = () => JSON.stringify(PAID || {}) + payBusy + JSON.stringify(due());
startTicker(db, (now) => { tickMinhaya(now); drawTimer($('#tmr'), S.game?.timer, now); drawEnd($('#endc'), S.settings, now); render(); });

// 司会画面の「参加者の画面を見る」から開かれたとき（?as=pid）。見るだけで何も書かない
const PEEK = new URLSearchParams(location.search).get('as');
if (PEEK) document.body.classList.add('peek'); else trackOnline(db, 'p'); // 司会の「参加者の状況」に、画面を開いているかを出す
const myPid = () => { if (PEEK) return S.roster?.[PEEK] ? PEEK : null; for (const [p, u] of Object.entries(S.claims || {})) if (u === db.uid && S.roster?.[p]) return p; return null; };
const nameOf = (pid) => dispName(S.roster?.[pid] ?? dummyRow(pid));
const onlyOut = (q, pid) => { const o = onlyOf(q); return !!o && !o[pid]; };
const showQ = () => S.settings?.showQuestionOnPhone !== false;
const vib = (ms = 40) => navigator.vibrate?.(ms);

// この端末で何を答えたかの記録（answers は司会しか読めないので手元に持つ）
const memBak = new Map();
const mem = {
  get: (k) => { if (memBak.has(k)) return memBak.get(k); try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { memBak.set(k, v); } }, // 容量不足・プライベートモードでも動くように
};
// 見るだけモード（司会のプレビュー）では、司会のブラウザに残っている記録を他人のものとして出さない
// 「N人が正解するまで」のヒント問題は、不正解のあと次のヒントでもう1回答えられる。何回目かを、この端末に残す印に入れる
const aKey = (q) => { const n = (q.goal || q.snd) && q.miss?.[myPid()]; return n ? `${q.key}#${n}` : q.key; };
const myAns = (rk) => (PEEK ? null : mem.get(`ans:${rk}`));
const myBuzz = (rk) => (PEEK ? null : mem.get(`buzz:${rk}`));
const asked = (pid) => !!mem.get(`nickAsked:${pid}`);
const setAsked = (pid) => mem.set(`nickAsked:${pid}`, 1);
const sending = new Set();

// ポイント付与のお知らせ
let lastAward;
function onGame() {
  const a = S.game?.award; const pid = myPid();
  if (a?.key && a.key !== lastAward) {
    if (lastAward !== undefined && pid && a.pids?.[pid]) { toast(`${a.pts > 0 ? '+' : ''}${a.pts}点！ ${a.note || ''}`, 4000); vib([60, 40, 60]); }
    lastAward = a.key;
  } else if (lastAward === undefined) lastAward = a?.key ?? null;
}

// 自分への○×（早押し・みんはや・リレー）
let lastFlash;
function onFlash() {
  const f = S.game?.q?.flash;
  if (lastFlash === undefined) { lastFlash = f?.at ?? null; return; }
  if (!f?.at || f.at === lastFlash) return;
  lastFlash = f.at;
  if (f.pid !== myPid() || db.now() - f.at > 3000) return;
  document.body.classList.remove('fx-ok', 'fx-ng'); void document.body.offsetWidth;
  document.body.classList.add(f.t === 'ok' ? 'fx-ok' : 'fx-ng');
  vib(f.t === 'ok' ? [30, 40, 30] : [120, 60, 120]);
  setTimeout(() => document.body.classList.remove('fx-ok', 'fx-ng'), 1000);
}

// 上のバー：名前・チーム・持ち点（増えたら +N がふわっと出る）
let lastScore = null;
function drawMe(pid) {
  const me = $('#me'); const sc = S.scores?.[pid] || 0;
  const tm = teamAt(S.game?.teams, pid);
  const team = tm != null ? `<span class="tdot" style="--tc:${TEAM_COLORS[tm % 6]}"></span><span class="tname">${esc(teamName(S.game.teams, tm))}</span>` : '';
  const html = `${team}<span class="nm">${esc(nameOf(pid))}</span><b class="pts">${sc}<small>点</small></b>`;
  if (me.dataset.h !== html) { me.dataset.h = html; me.innerHTML = html; }
  if (lastScore !== null && sc !== lastScore) {
    const d = sc - lastScore; const f = document.createElement('span');
    f.className = `delta ${d > 0 ? 'up' : 'down'}`; f.textContent = `${d > 0 ? '+' : ''}${d}`;
    me.append(f); setTimeout(() => f.remove(), 1600); me.classList.remove('bump'); void me.offsetWidth; me.classList.add('bump');
  }
  lastScore = sc;
}

// ---------- 描画 ----------
let menu = false; // ニックネーム変更・ログアウトの画面
function render() {
  if (S.game?.q?.set) for (const e of document.querySelectorAll('[data-qset]')) if (e.textContent !== S.game.q.set) e.textContent = S.game.q.set; // 出題中にセクションの名前が変わったら、文字だけ替える（入力中の答えを消さない）
  if (Object.values(S).some((v) => v === undefined)) return;
  if (!paidIn && performance.now() - bootAt < 900) return; // 開いてすぐ描き直しにならないよう、会費の表まで揃ってから出す（来なければ待たない）
  $('#brand').textContent = S.settings?.title || '同窓会';
  document.title = S.settings?.title || '同窓会';
  const pid = myPid();
  const pm = pid ? phoneMode(S.game, pid) : 'lobby';
  main.dataset.state = stateKey({ ...(S.game || {}), mode: pm });
  const me = $('#me');
  me.hidden = !pid;
  if (pid) drawMe(pid);
  $('#songBtn').hidden = !pid; watchSongs(pid);
  watchMine(pid);
  watchBaba(pid);
  watchDfg(pid);
  watchWN(pid);
  if (!pid) { menu = false; return renderLogin(); }
  $('#loginBtn').hidden = true; loginOpen = false;
  if (!PEEK && (menu || (!S.roster[pid].nick && !asked(pid)))) return renderNick(pid);
  const g = { ...(S.game || {}), mode: pm };
  // 別進行のババ抜きに座っている人は、テーブルが終わって20秒たつまでババ抜きを出す
  if (g.mode !== 'baba' && sepSeat(pid)) { main.dataset.state = 'baba'; drawQimg({}); return renderBaba(pid); }
  if (g.mode !== 'dfg' && dfgSepSeat(pid)) { main.dataset.state = 'dfg'; drawQimg({}); return renderDfg(pid); }
  drawQimg(g);
  if (g.mode === 'quiz' && g.q && S.roster[pid].noQuiz) {
    return show(`watch:${g.q.key}:${g.q.phase}:${showQ()}`, () => `<div class="card center"><div class="qhead"><span class="qno">第${g.q.index + 1}問</span><span class="tag t-${g.q.type}">${typeName(g.q)}</span></div>
      <p class="big">クイズは見学中</p>${showQ() && g.q.text && g.q.phase !== 'ready' && g.q.type !== 'minhaya' && !(g.q.type === 'buzzer' && g.q.phase === 'open') ? `<p class="qtext">${esc(g.q.text)}</p>` : ''}<p class="muted">大画面を見て楽しんでね</p></div>`);
  }
  // 回答者を指定した問題で、自分が入っていないとき：発表までは見るだけ
  if (g.mode === 'quiz' && g.q && g.q.phase !== 'reveal' && onlyOut(g.q, pid)) {
    const q = g.q; const who = Object.keys(q.only).filter((p) => S.roster?.[p]);
    show(`only:${q.key}:${q.phase}:${q.rep || ''}:${showQ()}:${who.join()}:${!!q.fw}:${!!q.locked?.[pid]}`, () => `<div class="card center"><div class="qhead"><span class="qno">${q.set ? `<span data-qset>${esc(q.set)}</span>　` : ''}第${q.index + 1}問</span><span class="tag t-${q.type}">${typeName(q)}</span></div>
      <p class="big">${q.fw ? (q.locked?.[pid] ? '残念…' : q.fj?.[pid] ? '正解！発表を待ってね' : myBuzz(q.key) ? '今回は少し遅かった。次の回に答えられます' : '押した人が解答中') : 'この問題は見るだけ'}</p>${q.fw && !myBuzz(q.key) && !q.locked?.[pid] && !q.fj?.[pid] ? '<p>判定が終わったら、また押せます。少し待ってね</p>' : ''}<p class="${q.fw ? 'muted' : ''}">${q.fw ? 'いま答えている人' : g.q.rep ? `答えるのは各チームの${repWord(g.q.rep)}` : '答える人'}：${who.length <= 8 ? who.map((p) => esc(nameOf(p))).join('・') : `${who.length}人`}</p>${showQ() && q.text && q.phase !== 'ready' && q.type !== 'minhaya' && !(q.type === 'buzzer' && q.phase === 'open') ? `<p class="qtext">${esc(shownText(q))}</p><div data-hints></div>` : ''}<p class="muted">大画面を見て応援してね</p></div>`); return fillHints(q);
  }
  if (g.mode === 'quiz' && g.q) { resumeSend(pid, g.q); renderQuiz(pid, g.q); fillHints(g.q); return tickMinhaya(db.now()); } // 描き替えた直後に問題文を入れる（空で一瞬ちらつかないように）
  if (g.mode === 'vote') return renderVote(pid, g.vote || {});
  if (g.mode === 'bingo') return renderBingo(pid);
  if (g.mode === 'baba') return renderBaba(pid);
  if (g.mode === 'dfg') return renderDfg(pid);
  if (g.mode === 'word' || g.mode === 'num') return renderWN(pid, g.mode);
  if (g.mode === 'ranking') return renderRanking(pid);
  if (g.mode === 'photos') return show(`photos:${photoSig(pid)}`, () => `<div class="card center"><p class="big">写真を上映中</p><p class="muted">大画面を見てね</p></div>${photoCard(pid)}`);
  const inf = infoOn();
  return show(`lobby:${pid}:${nameOf(pid)}:${photoSig(pid)}:${inf ? JSON.stringify(inf) + paidSig() : ''}`, () => `<div class="card center hello">
    <p class="big">${esc(nameOf(pid))} さん</p><p>ようこそ。<br>始まるまで少し待っててね。</p>
    <p class="hint">この画面を開いたままにしておいてね。</p>
    <button class="btn ghost sm" data-act="logout">${esc(S.roster[pid].name)} さんじゃない？ ログアウト</button></div>${inf && inf.list !== false ? payHTML(pid) : ''}${photoCard(pid)}${inf ? `<details class="card info-d"${infoOpen ? ' open' : ''}><summary>${esc(inf.title || '開催概要')}</summary>${infoHTML({ ...inf, title: '' }, S.roster, PAID, { me: pid, edit: 's', due: due() })}</details>` : ''}`);
}

// ---------- 会費の振込（本人確認用。写真は paidImg/{pid}、司会だけが見られる） ----------
let payBusy = ''; let infoOpen = false;
main.addEventListener('toggle', (e) => { if (e.target.matches?.('.info-d')) infoOpen = e.target.open; }, true);
function payHTML(pid) {
  const p = PAID?.[pid] || {};
  const file = (t, cls = 'btn') => `<label class="${cls} filebtn">${t}<input type="file" accept="image/*" data-pay-file hidden></label>`;
  return `<section class="card pay"><h2>会費の振込</h2>
    <div class="pay-st"><span><i class="pchk${p.s ? ' on' : ''}"></i>本人確認${p.s ? (p.img ? '（写真あり）' : '（写真なし）') : '：まだ'}</span><span><i class="pchk${p.a ? ' on' : ''}"></i>管理者確認${p.a ? '' : '：まだ'}</span></div>
    ${isLate(p, due()) ? `<p class="pay-late">支払いの期限（${due().label}）を過ぎています</p>` : ''}${payBusy ? `<p class="big">${esc(payBusy)}</p>` : p.s
      ? `<div class="row wrap gap">${file(p.img ? '写真を差し替える' : '写真を添付する', 'btn sm')}<button class="btn sm ghost" data-act="pay-uncheck">チェックを外す</button></div>`
      : `<p class="hint">振り込んだら、振込画面のスクショを添えてチェックしてね。写真は司会だけが見られます。</p>${file('振込画面の写真を添えてチェック', 'btn primary big')}<button class="btn ghost" data-act="pay-check">写真なしでチェックだけ</button>`}</section>`;
}
async function payUpload(pid, f) {
  payBusy = '送信中…'; render(); toast('送信中…');
  try {
    const d = await shrinkImage(f, 1600, 0.85, 900000);
    await db.update('', { [`paidImg/${pid}`]: d, [`paid/${pid}/s`]: true, [`paid/${pid}/img`]: true });
    toast('チェックしました（写真は司会だけが見られます）');
  } catch (e) { toast(`送れませんでした ${e?.message || ''}`); }
  payBusy = ''; render();
}

// 表の「本人」の欄をタップ（ログインなしでも）→ 写真を添えてチェック／写真なしでチェック／外す
const payDlg = $('#payDlg'); let payDlgPid = null;
function openPayDlg(pid) {
  if (PEEK || !S.roster?.[pid]) return;
  payDlgPid = pid; const p = PAID?.[pid] || {}; const r = S.roster[pid];
  payDlg.innerHTML = `<h2>${esc(r.no ?? '')}番 ${esc(r.name)} さん</h2><p class="muted">会費の本人確認${p.s ? `：チェック済み${p.img ? '（写真あり）' : ''}` : ''}</p>
    <label class="btn primary big filebtn">${p.s ? (p.img ? '写真を差し替える' : '振込画面の写真を添付する') : '振込画面の写真を添えてチェック'}<input type="file" accept="image/*" data-pay-file hidden></label>
    ${p.s ? '<button class="btn" data-pd="off">チェックを外す</button>' : '<button class="btn" data-pd="on">写真なしでチェックだけ</button>'}
    <p class="hint">写真は司会だけが見られます。</p><button class="btn ghost" data-pd="close">閉じる</button>`;
  payDlg.showModal();
}
payDlg.addEventListener('click', async (e) => {
  if (e.target === payDlg) return payDlg.close();
  const b = e.target.closest('[data-pd]'); if (!b) return; const pid = payDlgPid;
  if (b.dataset.pd === 'close') return payDlg.close();
  if (b.dataset.pd === 'on') { await db.update(`paid/${pid}`, { s: true }).then(() => toast('チェックしました')).catch(() => toast('保存できませんでした')); return payDlg.close(); }
  if (b.dataset.pd === 'off') { if (!confirm('本人確認のチェックを外しますか？（添付した写真も消えます）')) return; await db.update('', { [`paid/${pid}/s`]: null, [`paid/${pid}/img`]: null, [`paidImg/${pid}`]: null }).catch(() => toast('保存できませんでした')); return payDlg.close(); }
});
payDlg.addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f && payDlgPid) { payDlg.close(); payUpload(payDlgPid, f); } });

// ---------- 曲のリクエスト（右上のボタンからいつでも。司会と本人だけが見られる） ----------
const songDlg = $('#songDlg'); let songs = { pid: null, v: {}, off: null };
songDlg.innerHTML = `<h2>曲をリクエスト</h2>
  <form id="songForm"><textarea name="t" maxlength="200" rows="3" placeholder="曲名・歌手・ひとこと" aria-label="リクエストの内容"></textarea><button class="btn primary big">送る</button></form>
  <div id="songMine"></div><button class="btn ghost" type="button" data-sg="close">閉じる</button>`;
function watchSongs(pid) {
  if (songs.pid === pid) return;
  songs.off?.(); songs = { pid, v: {}, off: null }; $('#songForm').reset(); drawSongs();
  if (!pid) { if (songDlg.open) songDlg.close(); return; }
  songs.off = db.sub(`songs/${pid}`, (v) => { if (songs.pid !== pid) return; songs.v = v || {}; drawSongs(); });
}
function drawSongs() {
  const l = Object.entries(songs.v).sort((a, b) => b[1].at - a[1].at);
  $('#songMine').innerHTML = l.length ? `<p class="muted">送ったリクエスト</p><ul class="songs">${l.map(([id, x]) => `<li class="${x.st ? 'done' : ''}"><span class="t">${esc(x.t)}</span>${x.st ? (x.st === 'ok' ? '<span class="sg-st ok">○ 通りました</span>' : '<span class="sg-st ng">× 今回は見送り</span>') : `<span class="sg-st">確認待ち</span><button class="btn sm" type="button" data-sg="del" data-id="${esc(id)}">取り消す</button>`}</li>`).join('')}</ul>` : '';
}
$('#songBtn').addEventListener('click', () => { if (myPid() && !PEEK) songDlg.showModal(); });
songDlg.addEventListener('click', async (e) => {
  if (e.target === songDlg) return songDlg.close();
  const b = e.target.closest('[data-sg]'); if (!b) return;
  if (b.dataset.sg === 'close') return songDlg.close();
  b.disabled = true; await db.remove(`songs/${songs.pid}/${b.dataset.id}`).catch(() => { b.disabled = false; toast('取り消せませんでした'); });
});
$('#songForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const pid = songs.pid; const t = f.t.value.trim().slice(0, 200); const btn = f.querySelector('button');
  if (!pid || PEEK || btn.disabled) return;
  if (!t) { f.t.focus(); return toast('曲名を入れてね'); }
  btn.disabled = true;
  try { await db.set(`songs/${pid}/${db.key()}`, { t, at: db.TS }); f.reset(); songDlg.close(); toast('リクエストを送りました'); }
  catch (err) { toast(/permission/i.test(String(err?.message || err)) ? '送れませんでした（司会に「ルールを更新して」と伝えてね）' : '送れませんでした。もう一回ためしてね', 5000); }
  btn.disabled = false;
});

// ---------- 懐かしの写真（送るだけ。見るのは大画面） ----------
const PHOTO_MAX = 10;
let mine = { pid: null, ids: {}, off: null }; let upBusy = '';
function watchMine(pid) {
  if (mine.pid === pid) return;
  mine.off?.(); mine = { pid, ids: {}, off: null };
  if (pid) mine.off = db.sub(`photoMine/${pid}`, (v) => { const n = Object.keys(mine.ids).length; mine.ids = v || {}; if (Object.keys(mine.ids).length !== n) show.reset(); render(); });
}
const photoOpen = () => S.settings?.photoUpload === true;
const photoSig = (pid) => (photoOpen() ? `${Object.keys(mine.ids).length}:${upBusy}` : 'x');
function photoCard(pid) {
  if (!photoOpen()) return '';
  const n = Object.keys(mine.ids).length; const left = PHOTO_MAX - n;
  return `<form class="card photo-up" data-form="photo">
    <h2>懐かしの写真を送る</h2>
    <p class="muted">大画面で上映します。司会が選んで映すので、送った写真がすぐ全部出るわけではないよ。</p>
    ${upBusy ? `<p class="big">${esc(upBusy)}</p>` : left > 0 ? `
    <label class="btn primary big filebtn">写真を選ぶ<input type="file" name="f" accept="image/*" multiple hidden></label>
    <input name="cap" maxlength="30" placeholder="ひとこと（任意・例: 修学旅行の夜）" autocomplete="off">
    <p class="hint">あと ${left}枚 送れます（送った: ${n}枚）</p>` : `<p>送れるのは ${PHOTO_MAX}枚まで。ありがとう！</p>`}
  </form>`;
}
async function uploadPhotos(pid, files, cap) {
  const list = [...files].slice(0, PHOTO_MAX - Object.keys(mine.ids).length);
  if (!list.length) return;
  let ok = 0;
  for (const [i, f] of list.entries()) {
    upBusy = `送信中… ${i + 1} / ${list.length}`; show.reset(); render();
    try {
      const big = await shrinkImage(f, 1920, 0.85); const th = await shrinkImage(f, 360, 0.7, 100000);
      const id = db.key();
      await db.update('', { [`photos/${id}`]: big, [`photoThumbs/${id}`]: th, [`photoMeta/${id}`]: { pid, at: db.TS, cap: cap || null }, [`photoMine/${pid}/${id}`]: true });
      ok++;
    } catch (e) { console.warn(e); toast(`送れなかった写真があります（${e.message}）`); }
  }
  upBusy = ''; show.reset(); render();
  if (ok) { toast(`${ok}枚 送りました！`); vib(30); }
}

// ---------- 問題の写真 ----------
const qimg = qimgLoader(db, () => render());
function drawQimg(g) {
  const el = $('#qimg'); const q = g.q;
  const on = g.mode === 'quiz' && q?.img && q.phase !== 'ready' && q.type !== 'relay' && showQ();
  const src = on ? qimg(q.qid) : null;
  if (!src) { if (!el.hidden) { el.hidden = true; el.removeAttribute('src'); } return; }
  if (el.getAttribute('src') !== src) el.src = src;
  el.hidden = false;
}

// ---------- 投票 ----------
// 締め切るまで入れ直せる。順位つき（v.rank>1）はタップした順に1位・2位…
const VP = { key: null, picks: [], edit: false };
const vName = (p) => esc(nameOf(p));
const myBallot = (v) => mem.get(`vote:${v.key}`);
const ballotText = (b) => (Array.isArray(b) ? b.map((p, i) => `${i + 1}位 <b>${vName(p)}</b>`).join('<br>') : `<b>${vName(b)}</b> さん`);
function renderVote(pid, v) {
  if (!v.key || v.phase === 'done') return show('vote:none', () => `<div class="card center"><p class="big">投票</p><p class="muted">まもなくお題が出るよ</p></div>`);
  if (VP.key !== v.key) { VP.key = v.key; VP.picks = []; VP.edit = false; }
  const R = Math.max(1, v.rank || 1); const unit = R > 1 ? '点' : '票';
  const mine = myBallot(v);
  const title = `<p class="muted">投票${R > 1 ? `（1〜${R}位を選ぶ）` : ''}</p><p class="big">${esc(v.title)}</p>`;
  if (v.phase === 'reveal') {
    const top = arr(v.result?.top); const rk = (i) => top.findIndex((x) => x[1] === top[i][1]) + 1;
    return show(`vote:${v.key}:reveal:${top.length}`, () => `<div class="card center">${title}
      ${top.length ? `<ol class="vres">${top.slice(0, 3).map(([p, c], i) => `<li class="${p === pid ? 'me' : ''}"><span class="rk">${rk(i)}位</span><span class="nm">${vName(p)}</span><b>${c}${unit}</b></li>`).join('')}</ol>` : '<p class="muted">票がありませんでした</p>'}
      ${mine ? `<p class="muted">あなたの投票: ${ballotText(mine).replace(/<br>/g, '　')}</p>` : ''}</div>`);
  }
  if (v.phase === 'closed' || (mine && !VP.edit)) {
    return show(`vote:${v.key}:${v.phase}:${JSON.stringify(mine)}`, () => `<div class="card center">${title}
      ${mine ? `<p>あなたの投票</p><p class="vmine">${ballotText(mine)}</p>` : '<p class="muted">（投票なし）</p>'}
      ${v.phase === 'closed' ? '<p>締め切り！ 発表を待ってね</p>' : `<p class="muted">締め切りまでは入れ直せるよ</p><button class="btn" data-act="vote-edit">入れ直す</button>`}</div>`);
  }
  const cands = rosterList(S.roster).filter((r) => !r.noVote && !(v.noSelf && r.pid === pid));
  const html = show(`vote:${v.key}:open:${cands.length}:${R}`, () => `<div class="card">${title.replace('class="muted"', 'class="muted center"')}
    ${R > 1 ? `<p class="hint center">タップした順に1位・2位${R > 2 ? '・3位' : ''}。もう一度タップで外せる</p>` : ''}<input class="vsearch" type="search" placeholder="名前でしぼりこむ" autocomplete="off" data-vsearch>
    <div class="vcands">${cands.map((r) => `<button class="vc" data-act="vote" data-pid="${r.pid}" data-k="${esc((r.name + (r.nick || '') + r.pid).toLowerCase())}"><i class="vrk"></i>${esc(dispName(r))}${r.nick ? `<small>${esc(r.name)}</small>` : ''}</button>`).join('')}</div>
    ${R > 1 ? `<div class="vpick"><p class="vpicks"></p><button class="btn primary" data-act="vote-send" disabled>この順位で投票</button></div>
    <p class="hint">締め切りまで入れ直せるよ。</p>` : '<p class="hint">1人1票。締め切りまでは入れ直せるよ。</p>'}
    ${mine ? '<button class="btn sm ghost" data-act="vote-keep">やっぱりそのまま</button>' : ''}</div>`);
  if (R > 1) paintPicks(R);
  return html;
}
function paintPicks(R) {
  for (const b of main.querySelectorAll('.vc')) { const i = VP.picks.indexOf(b.dataset.pid); b.classList.toggle('vpk', i >= 0); const t = b.querySelector('.vrk'); if (t) t.textContent = i >= 0 ? `${i + 1}位` : ''; }
  const p = main.querySelector('.vpicks'); if (p) p.innerHTML = Array.from({ length: R }, (_, i) => `<span>${i + 1}位 ${VP.picks[i] ? vName(VP.picks[i]) : '<em>未選択</em>'}</span>`).join('');
  const s = main.querySelector('[data-act="vote-send"]'); if (s) s.disabled = VP.picks.length < Math.min(R, main.querySelectorAll('.vc').length);
}
function pickVote(target) {
  const R = Math.max(1, S.game?.vote?.rank || 1);
  const i = VP.picks.indexOf(target);
  if (i >= 0) VP.picks.splice(i, 1); else if (VP.picks.length < R) VP.picks.push(target); else { VP.picks[R - 1] = target; }
  vib(15); paintPicks(R);
}
async function sendVote(pid, target) {
  const v = S.game?.vote; if (!v?.key || v.phase !== 'open') return;
  const ranked = Array.isArray(target);
  if (!confirm(ranked ? `${target.map((p, i) => `${i + 1}位 ${nameOf(p)}`).join('\n')}\nで投票しますか？` : `${nameOf(target)} さんに投票しますか？`)) return;
  try { await db.set(`ballots/${v.key}/${pid}`, target); mem.set(`vote:${v.key}`, target); VP.edit = false; VP.picks = []; vib(30); } catch { toast('投票できませんでした（締め切られたかも）'); }
  show.reset(); render();
}

// ---------- ワード人狼・数字ならべ ----------
// お題・数字（本人だけが読める）と、自分の投票・回答を読む。押してめくるまで札は伏せたまま
const WN = { id: null, offs: [], sec: undefined, act: null, shown: new Set(), flipN: {}, flipSeen: {} };
const WNP = { word: ['ww', 'wwSec', 'wwAct'], num: ['nm', 'nmSec', 'nmAct'] };
startWnTicker(() => db.now());
function watchWN(pid) {
  const k = pid ? phoneMode(S.game, pid) : null; const p = WNP[k];
  const key = p ? S.game?.[p[0]]?.key : null;
  const id = key ? `${k}:${key}:${pid}` : null;
  if (id === WN.id) return;
  WN.offs.forEach((u) => u()); WN.offs = []; WN.id = id; WN.sec = undefined; WN.act = null;
  if (!id) return;
  WN.offs.push(db.sub(`${p[1]}/${key}/${pid}`, (v) => { WN.sec = v; show.reset(); render(); }));
  WN.offs.push(db.sub(`${p[2]}/${key}/${pid}`, (v) => { WN.act = v; show.reset(); render(); }));
}
function renderWN(pid, k) {
  const g = S.game?.[WNP[k][0]];
  if (!g?.key) return show(`${k}:none`, () => `<div class="card center"><p class="big">${k === 'word' ? 'ワード人狼' : '数字ならべ'}</p><p class="muted">まもなく始まるよ</p></div>`);
  // 数字ならべ：新しい回が始まったら、自分の札をもう一度伏せる
  const sid = `${g.key}:${k === 'num' ? g.round || 1 : 1}`;
  const myAct = WN.act && WN.act.k === g.actKey ? WN.act.v : null;
  // 順位表：ほかの人の分は司会が書き写した board から。自分の分は、押した段がまだ空いていればすぐ出す
  const board = {}; for (const [u, v] of Object.entries(g.board || {})) if (+v > 0 && (!g.tm || g.tm.of?.[u] === g.tm.of?.[pid])) board[u] = +v; // チームごとの順位表
  if (k === 'num' && g.phase === 'rank' && g.actors?.[pid]) { delete board[pid]; const v = +myAct; if (v > 0 && !Object.values(board).includes(v)) board[pid] = v; }
  const fn = WN.flipN[sid] || 0; const flip = fn > 0 && WN.flipSeen[sid] !== fn;
  const html = phoneHTML(g, { me: pid, sec: WN.sec, myAct, board, shown: WN.shown.has(sid), flipN: fn, flip, name: nameOf, now: db.now() });
  const sig = `${k}:${sid}:${g.phase}:${g.actKey}:${g.step}:${JSON.stringify(g.done || {})}:${JSON.stringify(board)}:${JSON.stringify(WN.sec)}:${JSON.stringify(myAct)}:${WN.shown.has(sid)}:${fn}:${g.topic}:${g.endsAt}:${g.paused}`;
  if (show(sig, html)) WN.flipSeen[sid] = fn;
}
async function wnSend(v) {
  const pid = myPid(); const k = phoneMode(S.game, pid); const p = WNP[k]; const g = p && S.game?.[p[0]];
  if (!g?.key || !g.actKey || !g.actors?.[pid]) return;
  try { await db.set(`${p[2]}/${g.key}/${pid}`, { k: g.actKey, v, at: db.TS }); vib(20); } catch { toast('送れませんでした（締め切られたかも）'); }
}
function wnFlip(show1) {
  const pid = myPid(); const k = phoneMode(S.game, pid); const g = S.game?.[WNP[k]?.[0]]; if (!g?.key) return;
  const sid = `${g.key}:${k === 'num' ? g.round || 1 : 1}`;
  if (show1) WN.shown.add(sid); else WN.shown.delete(sid);
  WN.flipN[sid] = (WN.flipN[sid] || 0) + 1; render();
}

// ログイン前：開催概要があればそれを1画面で出して、ログインは右上のボタンから
let loginOpen = false;
function renderLogin() {
  const inf = infoOn();
  const lb = $('#loginBtn'); lb.hidden = !inf || PEEK; lb.textContent = loginOpen ? '戻る' : 'ログイン';
  if (inf && !loginOpen) return show(`info:${JSON.stringify(inf)}:${paidSig()}:${JSON.stringify(S.roster)}`, () => infoHTML(inf, S.roster, PAID, { compact: true, edit: 's', due: due() }));
  show(`login:${Object.keys(S.roster || {}).length > 0}`, () => `<form class="card login" data-form="login">
    <h2>ログイン</h2>
    <label class="field">ID（06＋出席番号）<input name="id" autocomplete="username" inputmode="numeric" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="例: 0603（3番の人）" required></label>
    <label class="field">パスワード（出席番号を2回）<input name="pw" type="password" autocomplete="current-password" inputmode="numeric" placeholder="例: 0303（3番の人）" required></label>
    <button class="btn primary big">入る</button>
    <p class="hint">わからないときは司会に聞いてね。</p></form>`);
}
$('#loginBtn').addEventListener('click', () => { loginOpen = !loginOpen; render(); if (loginOpen) setTimeout(() => main.querySelector('input[name=id]')?.focus(), 50); });

function renderNick(pid) {
  const r = S.roster[pid];
  show(`nick:${pid}:${r.nick}:${menu}`, () => `<form class="card" data-form="nick">
    <h2>ニックネーム</h2>
    <p>${esc(r.name)} さん、ようこそ！<br>大画面やランキングに出る名前を決めてね（12文字まで）。</p>
    <input name="nick" maxlength="12" value="${esc(r.nick || '')}" placeholder="${esc(r.name)}" autocomplete="off">
    <button class="btn primary big">決定</button>
    <button class="btn" type="button" data-act="nick-skip">${r.nick ? 'やめる' : '本名のままでいい'}</button>
    <hr><p class="hint center">${menu ? '' : '自分の名前じゃない？ IDを打ち間違えたときは↓'}</p><button class="btn ghost" type="button" data-act="logout">ログアウト（入り直す）</button>
  </form>`);
}

// リレーの休憩中だけ出す（.rl-rest に文字が入っている間は CSS で .rl-live と入れ替わる）
const rlHold = (mine, p) => `<div class="rl-hold"><p class="big">${mine ? '再開したら、あなたの番' : `次は ${esc(nameOf(p))} さん`}</p></div>`;
function renderQuiz(pid, q) {
  const head = `<div class="qhead"><span class="qno">${q.set ? `<span data-qset>${esc(q.set)}</span>　` : ''}第${q.index + 1}問</span><span class="tag t-${q.type}">${typeName(q)}</span>${relayTeamHTML(q, S.game?.teams)}</div>`; const rts = relayTeamSig(q, S.game?.teams);
  const qtext = (cls = '') => (showQ() && q.text && q.type !== 'relay' ? /* リレーは大画面だけ */ (q.type === 'buzzer' && q.readStart && q.phase === 'open' ? `<p class="qtext mh ${cls}"><span data-minhaya></span>${q.paused ? '' : '<i class="caret"></i>'}</p>` : `<p class="qtext ${cls}">${esc(shownText(q))}</p>`) + '<div data-hints></div>' : '');
  const mine = myAns(aKey(q));
  if (q.phase === 'ready') {
    const ri = q.type === 'relay' ? arr(q.order).indexOf(pid) : -1;
    const hg = q.type === 'hint' && q.guessers?.[pid] != null;
    return show(`ready:${q.key}:${rts}:${ri}:${hg}:${!!onlyOf(q)}:${q.rep || ''}${teamSubs(S.game?.teams).includes(pid)}:${ri >= 0 ? `${relaySeq(q).length}:${q.limit}:${!!q.fill}:${q.slotN}` : ''}:${!!q.aloud}`, () => `<div class="card center">${head}<p class="huge">第${q.index + 1}問</p>${q.aloud ? '<p class="big">いま問題を読み上げています</p><p class="muted">読み終わると、答える欄が出ます</p>' : `<p>${esc(typeName(q))}　まもなく出題</p>`}${q.tk ? `<p class="big">${tkRule(q)}</p>` : ''}${onlyOf(q) ? `<p class="big">${q.rep ? `チームの${teamSubs(S.game?.teams).includes(pid) ? 'サブリーダー' : '代表'}として答える問題です` : 'あなたが答える問題です'}</p>` : ''}${ri >= 0 ? `<p class="big">あなたは ${relayNth(q, pid)}</p><p class="muted">${q.fill ? `答えは${q.slotN || 0}個。全部出るまで順番に　` : q.back ? `往復で${relaySeq(q).length}回答　` : ''}制限時間 ${limText(q.limit)}</p>` : ''}${hg ? '<p class="big">あなたが当てる人！</p>' : ''}</div>`);
  }
  if (q.phase === 'reveal') return renderReveal(pid, q, head, mine);
  if (q.phase === 'closed' || q.phase === 'judging') {
    return show(`closed:${q.key}:${q.phase}:${JSON.stringify(mine)}`, () => `<div class="card center">${head}<p class="big">締め切り！</p>
      ${mine?.v != null ? `<p>あなたの答え: ${ansHTML(q, mine.v)}</p>` : mine ? '<p class="muted">回答は受け付け済み</p>' : '<p class="muted">（回答なし）</p>'}
      <p>${q.phase === 'judging' ? '司会が判定中…' : '結果発表を待ってね'}</p></div>`);
  }
  // open
  const timer = q.deadline ? `<div class="timer"><div class="bar"><i ${barAttrs(q)}></i></div><span class="sec"><b ${secAttrs(q)}></b>${secUnit(q)}</span></div>` : '';
  switch (q.type) {
    case 'choice': case 'majority': {
      if (mine) return show(`done:${q.key}:${mine.v}:${showQ()}`, () => `<div class="card center">${head}<p>${mine.v == null ? '回答は受け付け済みです' : '回答しました'}</p>${SHAPES[mine.v] ? `<div class="picked ${SHAPES[mine.v].cls}">${choiceHTML(mine.v, showQ() ? arr(q.choices)[mine.v] : null)}</div>` : ''}${timer}<p class="muted">締め切りまで待ってね</p></div>`);
      const ch = arr(q.choices);
      return show(`open:${q.key}:${showQ()}`, () => `${head}${qtext()}${timer}
        <div class="choices n${ch.length}">${ch.map((t, i) => `<button class="choice ${SHAPES[i]?.cls || ''}" data-act="answer" data-v="${i}">${choiceHTML(i, showQ() ? t : null)}</button>`).join('')}</div>
        ${q.type === 'majority' ? '<p class="hint center">みんなが一番選びそうなものを選ぼう！</p>' : ''}`);
    }
    case 'free': {
      if (q.tk) return renderTk(pid, q, head, qtext, mine, timer);
      const jd = q.goal ? q.fj?.[pid] : null; const nh = arr(q.hints).length < (q.hn || 0);
      if (mine) return show(`done:${aKey(q)}:${mine.v}:${jd}:${nh}`, () => `<div class="card center">${head}<p>${jd === true ? '正解！' : jd === false ? `残念… ${nh ? '次のヒントが出たら、もう1回答えられます' : 'もう1回答えられるようになるまで待ってね'}` : mine.v == null ? '回答は受け付け済みです' : '送信しました'}</p><p class="big">${esc(mine.v ?? '')}</p>${timer}${q.goal && showQ() ? '<div data-hints></div>' : ''}</div>`);
      return show(`open:${aKey(q)}:${showQ()}`, () => `${head}${q.fw ? `<p class="center big">解答権ゲット！ ${arr(q.queue).indexOf(pid) + 1}番目</p>` : ''}${qtext()}${timer}${aKey(q) !== q.key ? '<p class="center big">もう1回答えられます</p>' : ''}
        <form class="card answer-form" data-form="free"><input name="v" maxlength="60" autocomplete="off" placeholder="${q.own ? '自分の答えを入力' : '答えを入力'}" enterkeyhint="send"><button class="btn primary big">送信</button></form>`);
    }
    case 'buzzer': {
      const queue = arr(q.queue); const pos = queue.indexOf(pid); const locked = q.locked?.[pid];
      const pressed = myBuzz(q.key) || pos >= 0;
      let body;
      if (q.answerer === pid) body = `<div class="yourturn">あなたの番！<br>声で答えてね</div>`;
      else if (locked) body = `<p class="big">残念…</p><p class="muted">ほかの人の回答を待ってね</p>`;
      else if (q.first && q.fj?.[pid] != null) body = `<p class="big">${q.fj[pid] && !q.fb ? '正解！' : '解答済み'}</p><p class="muted">${q.fb ? '判定' : '発表'}を待ってね</p>`;
      else if (!pressed && q.first && !q.acceptBuzz) body = `<p class="big">いまは押せません</p><p class="muted">${q.answerer ? `${esc(nameOf(q.answerer))} さんが回答中。` : ''}正解が${q.first}人になるまで、また押せます</p>`;
      else if (pressed && pos < 0 && q.first && !q.acceptBuzz) body = `<p class="big">押した！</p><p class="muted">今回は少し遅かった。次の回に答えられます</p>`;
      else if (pressed) body = `<p class="big">押した！</p><p>${pos >= 0 ? `${pos + 1}番目${q.first ? '　解答権ゲット' : ''}` : '受付中…'}</p>${q.answerer ? `<p class="muted">${esc(nameOf(q.answerer))} さんが回答中</p>` : ''}`;
      else body = `${q.aloud && !q.answerer && !q.winUntil ? '<p class="muted">司会が読み上げ中。途中でも押せます</p>' : ''}<button class="buzz" data-act="buzz">押す！</button>${q.first ? `<p class="muted center">${q.first}人が正解するまで続きます（いま${Object.values(q.fj || {}).filter(Boolean).length}人）</p>` : ''}${q.winUntil ? `<p class="big center">あと <b data-deadline="${q.winUntil}">3</b> 秒 押せる！</p>` : ''}${q.answerer ? `<p class="muted center">${esc(nameOf(q.answerer))} さんが回答中</p>` : ''}`;
      return show(`bz:${q.key}:${showQ()}:${q.answerer}:${locked}:${pressed ? 1 : 0}:${pos}:${!!q.paused}:${q.first ? `${arr(q.queue).length}${!!q.acceptBuzz}${q.winUntil || ''}${q.fj?.[pid]}${!!q.fb}${Object.values(q.fj || {}).filter(Boolean).length}` : ''}:${!!q.aloud}`, () => `${head}${qtext()}<div class="center">${body}</div>`);
    }
    case 'minhaya': {
      const locked = q.locked?.[pid]; const pressed = myBuzz(q.key) || arr(q.queue).includes(pid);
      const lw = q.lastWrong ? `<p class="lastwrong">× ${esc(nameOf(q.lastWrong.pid))}「${esc(q.lastWrong.v)}」</p>` : '';
      const text = showQ() ? `<p class="qtext mh"><span data-minhaya></span><i class="caret"></i></p>` : '<p class="muted center">問題は大画面を見てね</p>';
      let body;
      if (q.answerer === pid && !mine) {
        body = `<form class="card answer-form yourturn-form" data-form="minhaya"><p class="big">あなたの番！ 残り<b data-deadline="${q.answerDeadline}"></b>秒</p>
          <input name="v" maxlength="60" autocomplete="off" placeholder="ここをタップして答えを入力" enterkeyhint="send" autofocus><button class="btn primary big">回答</button></form>`;
      } else if (q.answerer === pid && mine) body = `<p class="big">「${esc(mine.v)}」で回答…</p><p>判定中</p>`;
      else if (locked) body = `<p class="big">お手つき</p><p class="muted">この問題はもう押せません</p>`;
      else if (q.answerer) body = `<p class="big">${esc(nameOf(q.answerer))} さんが回答中…</p>`;
      else if (pressed) body = `<p class="big">押した！</p><p class="muted">判定を待ってね</p>`;
      else body = `<button class="buzz" data-act="buzz" ${q.acceptBuzz ? '' : 'disabled'}>押す！</button>`;
      return show(`mh:${q.key}:${showQ()}:${q.answerer}:${locked}:${pressed ? 1 : 0}:${mine ? 1 : 0}:${q.acceptBuzz}:${q.lastWrong?.pid}`, () => `${head}${text}${lw}<div class="center">${body}</div>`);
    }
    case 'relay': {
      const order = relaySeq(q); const t = q.turn || 0; const i = order.indexOf(pid, t); const past = order.indexOf(pid); // i＝次に自分が答える番（往復なら2回ある）
      if (q.fill) { // 穴埋め：答えが全部出るまで何周でも回る
        const o = arr(q.order); const n = o.length || 1; const nw = relayNow(q); const me = o.indexOf(pid); const dist = me < 0 ? -1 : Array.from({ length: 2 * n }, (_, k) => foldAt(o, t + k)).indexOf(pid); const hit = arr(q.steps).filter((x) => x.pid === pid).length;
        const fb = dist === 0 ? `<div class="yourturn">${t && foldAt(o, t - 1) === pid ? 'もう1回あなたの番' : 'あなたの番'}<small>大画面を見て、声で答えてね。正解するまであなたの番</small></div>` : dist === 1 ? `<p class="big">次はあなた</p><p class="muted">${esc(nameOf(nw))} さんが回答中</p>` : `<p class="big">${esc(nameOf(nw))} さんが回答中</p>${dist > 0 ? `<p class="muted">あなたは あと${dist}人</p>` : ''}`;
        return show(`fl:${q.key}:${rts}:${t}:${arr(q.steps).length}:${showQ()}`, () => `${head}${qtext()}${timer}<p class="rl-rest" data-rlrest></p><div class="card center"><div class="rl-live">${fb}</div>${rlHold(dist === 0, nw)}<p class="muted">${arr(q.steps).length} / ${q.slotN || 0}個 正解${me >= 0 ? `　あなたは ○${hit}${q.miss?.[pid] ? ` ×${q.miss[pid]}` : ''}` : ''}</p></div>`);
      }
      let body;
      if (t >= order.length) body = '<p class="big">結果発表を待ってね</p>';
      else if (i === t) body = `<div class="yourturn">${order[t - 1] === pid ? 'もう1回あなたの番' : 'あなたの番'}<small>${isNums(q) ? '大画面を見て、「①番 〇〇」と好きな番号を声で答えてね' : '大画面を見て、声で答えてね'}${order[t + 1] === pid ? '。続けて2回答えるよ' : ''}</small></div>`;
      else if (i === t + 1) body = `<p class="big">次はあなた</p><p class="muted">${esc(nameOf(order[t]))} さんが回答中</p>`;
      else if (i < 0 && past >= 0) body = `<p class="big okc">正解</p><p class="muted">${esc(nameOf(order[t]))} さんが回答中</p>`;
      else body = `<p class="big">${esc(nameOf(order[t]))} さんが回答中</p>${i > t ? `<p class="muted">あなたは${past < t ? 'もう1回、' : ''} ${i + 1}番目</p>` : ''}`;
      return show(`rl:${q.key}:${rts}:${t}:${arr(q.steps).map((x) => x.i).join()}:${showQ()}`, () => `${head}${qtext()}${timer}<p class="rl-rest" data-rlrest></p><div class="card center"><div class="rl-live">${body}</div>${t < order.length ? rlHold(i === t, order[t]) : ''}<p class="muted">${t} / ${order.length}${q.back ? '回' : '人'} 正解</p></div>`);
    }
    case 'hint': {
      const hgs = arr(q.hg); const k = hgs.findIndex((x) => arr(x.m).includes(pid)); const grp = hgs[k];
      const done = k >= 0 && q.done?.[k];
      if (q.guessers?.[pid] != null) {
        return show(`hn:${q.key}:g:${done}:${showQ()}`, () => `${head}${qtext()}${timer}<div class="card center">${done ? '<p class="big okc">正解！</p>' : `<div class="yourturn">あなたが当てる番<small>${hgs.length > 1 ? 'チームの' : 'みんなの'}ヒントを聞いて、声で答えてね</small></div>`}</div>`);
      }
      const word = hintWord(q.key);
      return show(`hn:${q.key}:${k}:${done}:${word}`, () => `${head}${timer}<div class="card center hintword">
        <p class="muted">お題（${grp ? `${esc(nameOf(grp.g))} さん` : '当てる人'}には見せないでね）</p>
        <p class="huge">${word == null ? '…' : esc(word)}</p>
        ${done ? '<p class="big okc">正解！</p>' : `<p>答えそのものを言わずに、ヒントを出して当ててもらおう</p>`}</div>`);
    }
    case 'points':
      return show(`pt:${q.key}:${showQ()}`, () => `<div class="card center">${head}${showQ() ? `<p class="qtext">${esc(q.text)}</p>` : '<p class="muted">お題は大画面を見てね</p>'}<p>司会の指示に従ってね！</p></div>`);
  }
  return show(`unk:${q.key}`, '');
}

// ヒント当てのお題（当てる人はルールで読めない）
const hintCache = new Map();
function hintWord(rk) {
  if (hintCache.has(rk)) return hintCache.get(rk);
  hintCache.set(rk, null);
  db.get(`hintWord/${rk}`).then((v) => { hintCache.set(rk, v ?? null); if (v == null) setTimeout(() => hintCache.delete(rk), 1500); render(); })
    .catch(() => setTimeout(() => { hintCache.delete(rk); render(); }, 2000));
  return null;
}

function ansHTML(q, v) {
  if (typeof v === 'number') return `<span class="inline-choice ${SHAPES[v]?.cls}">${SHAPES[v]?.mark} ${esc(arr(q.choices)[v] ?? '')}</span>`;
  return `<b>${esc(v)}</b>`;
}

// チームで答える問題
const mojiHTML = (L) => `<div class="mojis">${L.map((x) => `<div class="moji"><b>${esc(x.c)}</b><small>カード${x.n}</small></div>`).join('')}</div>`;
function renderTk(pid, q, head, qtext, mine, timer) {
  const cs = arr(q.moji?.[pid]); const rk = q.tk === 'moji' || q.one ? q.ts?.[`t${teamAt(S.game?.teams, pid) ?? 0}`] : 0; const jd = q.tk === 'moji' ? q.fj?.[pid] : null;
  const mj = q.tk === 'moji' ? (cs.length ? `<p class="center">あなたの文字（全部で${q.mojiN}文字）</p>${mojiHTML(cs)}` : '<p class="center muted">文字は配り終わっています。チームの人と一緒に考えてね</p>') : '';
  const tm = teamAt(S.game?.teams, pid); const sn = Object.keys(q.snd || {}).filter((p) => S.roster?.[p] && (teamAt(S.game?.teams, p) ?? 0) === (tm ?? 0)); const miss = q.snd ? q.miss?.[pid] || 0 : 0;
  const k = `${aKey(q)}:${sn.join()}:${showQ()}:${cs.map((x) => x.n + x.c).join()}`;
  if (rk) return show(`tkok:${k}:${rk}`, () => `<div class="card center">${head}${q.one ? `<p class="big">チームの答えを受け付けました</p>${mine?.v != null ? `<p class="big">${esc(mine.v)}</p>` : ''}` : `<p class="big okc">チーム正解！</p><p class="big">${rk}番目</p>`}<p class="muted">ほかのチームを待ってね</p></div>`);
  if (q.snd && !q.snd[pid]) return show(`wait:${k}`, () => `${head}${qtext()}<p class="center">${tkRule(q)}</p>${mj}${timer}<div class="card center"><p>答えを送るのは</p><p class="big">${sn.map((p) => esc(nameOf(p))).join('・') || 'チームの代表者'}</p><p class="muted">わかったら伝えてね</p></div>`);
  if (mine) return show(`done:${k}:${mine.v}:${jd}`, () => `<div class="card center">${head}<p>${jd === false && !q.snd ? '残念… チームのほかの人はまだ答えられます' : mine.v == null ? '回答は受け付け済みです' : '送信しました'}</p><p class="big">${esc(mine.v ?? '')}</p>${mj}${timer}${q.tk === 'same' ? '<p class="muted">発表まで、チームの人には内緒にしてね</p>' : ''}</div>`);
  return show(`open:${k}`, () => `${head}${qtext()}<p class="center">${tkRule(q)}</p>${mj}${timer}${miss ? '<p class="center big ngc">ちがいました。もう1回送れます</p>' : ''}
    <form class="card answer-form" data-form="free"><input name="v" maxlength="60" autocomplete="off" placeholder="${q.tk === 'moji' ? 'できた言葉を入力' : q.one ? 'チームの答えを入力' : '自分の答えを入力'}" enterkeyhint="send"><button class="btn primary big">送信</button>${q.snd ? `<p class="hint center">${sn.length === 1 ? 'あなたが代表して送ります。' : ''}正解するまで何回でも送れます</p>` : q.tk === 'moji' ? '<p class="hint center">送れるのは1人1回。チームのだれか1人が正解すればOK</p>' : q.one ? '<p class="hint center">送るのはチームで1人だけ。最初に届いた答えがチームの答えになります</p>' : ''}</form>`);
}
// 「3番目」、往復なら「3番目と8番目」
const relayNth = (q, pid) => relaySeq(q).flatMap((p, i) => (p === pid ? [`${i + 1}番目`] : [])).join('と');
function renderReveal(pid, q, head, mine) {
  const r = q.result || {}; const gain = r.gains?.[pid];
  const total = S.scores?.[pid] || 0;
  return show(`rv:${q.key}:${gain}:${total}`, () => {
    let main = '';
    // この問題に参加したか（答えた・押した・リレーの順番にいた・ヒント当てのグループにいた）
    const took = !!mine || !!myBuzz(q.key) || arr(q.queue).includes(pid) || !!q.locked?.[pid] || ((q.tk === 'moji' || q.one) && teamAt(S.game?.teams, pid) != null) || (q.type === 'relay' && arr(q.order).includes(pid)) || (q.type === 'hint' && arr(q.hg).some((x) => arr(x.m).includes(pid)));
    if (q.type === 'choice') main = `<p>正解は</p><div class="picked ${SHAPES[r.correct]?.cls}">${choiceHTML(r.correct, arr(q.choices)[r.correct])}</div>`;
    else if (q.type === 'majority') main = `<p>多数派は</p>${arr(r.correct).map((i) => `<div class="picked ${SHAPES[i]?.cls || ''}">${choiceHTML(i, arr(q.choices)[i], `<small>${arr(r.counts)[i]}人</small>`)}</div>`).join('') || '<p>なし</p>'}`;
    else if (q.own) main = r.own?.[pid] ? `<p>あなたの正解は</p><p class="big">${esc(r.own[pid])}</p>` : '<p>人ごとに正解が違う問題でした</p>';
    else if (q.tk) main = `${q.tk === 'moji' ? `<p>正解は</p><p class="big">${esc(r.answerText || '')}</p>` : ''}${r.dup?.[pid] ? `<p class="big ngc">${q.one || q.vs ? 'ほかのチームとかぶった' : 'チームの中でかぶった'}</p>` : ''}${tkCards(q, nameOf, teamAt(S.game?.teams, pid) ?? 0)}`;
    else if (q.type === 'free') main = `<p>正解は</p><p class="big">${senHTML(r.answerText || '')}</p>`;
    else if (q.type === 'buzzer' || q.type === 'minhaya') main = `${r.winner ? `<p>${(r.winners || [r.winner]).map((p) => esc(nameOf(p))).join('・')} さんが正解！</p>` : '<p>正解者なし</p>'}<p>答えは</p><p class="big">${senHTML(r.answerText || '')}</p>`;
    else if (q.type === 'points') main = `<p>結果発表</p>`;
    else if (q.type === 'hint') { const k = arr(q.hg).findIndex((x) => arr(x.m).includes(pid)); main = `<p>お題は</p><p class="big">${senHTML(r.answerText || '')}</p>${k >= 0 ? `<p class="big ${arr(r.ok)[k] ? 'okc' : 'ngc'}">${arr(r.ok)[k] ? '当たり！' : '時間切れ'}</p>` : ''}`; }
    else if (q.type === 'relay') main = `<p class="big ${r.cleared ? 'okc' : 'ngc'}">${r.cleared ? 'クリア' : '時間切れ'}</p><p class="muted">${arr(r.steps).length} / ${r.total || 0}${q.fill ? '個' : q.back ? '回' : '人'} 正解</p>`;
    const res = gain > 0 ? `<div class="gain plus">+${gain}点</div>` : gain < 0 ? `<div class="gain minus">${gain}点</div>` : `<div class="gain zero">${took ? '残念…' : onlyOut(q, pid) ? '—' : ['choice', 'majority', 'free'].includes(q.type) ? '回答なし' : '—'}</div>`;
    const fx = gain > 0 ? 'res-ok' : gain < 0 || took ? 'res-ng' : '';
    return `<div class="card center ${fx}">${head}${main}
      ${mine?.v != null && !['buzzer', 'points', 'relay', 'hint'].includes(q.type) ? `<p class="muted">あなたの答え: ${ansHTML(q, mine.v)}</p>` : ''}
      ${res}<p>合計 <b>${total}</b>点</p></div>`;
  });
}

// 自分で押したマーク（この端末に保存）。0 = FREE
const marksKey = (seed, pid) => `bingoMarks:${seed}:${pid}`;
function getMarks(seed, pid) { try { return new Set(JSON.parse(localStorage.getItem(marksKey(seed, pid)) || '[]')); } catch { return new Set(); } }
function setMarks(seed, pid, m) { try { localStorage.setItem(marksKey(seed, pid), JSON.stringify([...m])); } catch { /* 保存できなくても続ける */ } }

let bingoAnimated = ''; let justMarked = null; // いまタップしたマス（ぐるっと回す）
function renderBingo(pid) {
  const b = S.bingo || {};
  if (!b.seed) return show('bingo-wait', '<div class="card center"><p class="big">ビンゴ準備中…</p></div>');
  const now = db.now();
  const { list, pending } = visibleDrawn(b, now);
  const set = new Set(list); const card = bingoCard(b.seed, pid);
  const marks = getMarks(b.seed, pid);
  // マークは出た番号（と FREE）のときだけ有効
  const ok = new Set([...marks].filter((n) => (n === 0 ? true : set.has(n))));
  const st = bingoStatus(card.map((row) => row.map((n) => (n === 0 ? (ok.has(0) ? 0 : -1) : n))), ok);
  const last = list.at(-1);
  const sig = `bingo:${b.seed}:${list.length}:${pending}:${[...ok].sort((x, y) => x - y).join(',')}`;
  return show(sig, () => {
    const won = st.lines > 0;
    const anim = pending ? null : `${b.seed}:${last}`; const fresh = anim && anim !== bingoAnimated; if (anim) bingoAnimated = anim;
    const cells = card.map((row) => row.map((n) => {
      const hit = ok.has(n); const drawn = n === 0 || set.has(n);
      return `<button class="cell ${hit ? 'hit' : drawn ? 'lit' : ''} ${fresh && n === last ? 'new' : ''} ${n === justMarked ? 'spin' : ''}" data-act="mark" data-n="${n}">${n === 0 ? 'FREE' : n}</button>`;
    }).join('')).join('');
    return `<div class="bingo-top">
        <div class="lastnum">${pending ? '<span class="spin">抽選中…</span>' : last ? `<small>${bingoLetter(last)}</small>${last}` : ''}</div>
        <div class="bstat">${won ? `<span class="badge bingo">BINGO!</span>` : st.reach ? `<span class="badge reach">リーチ${st.reach > 1 ? '×' + st.reach : ''}！</span>` : ''}${list.length ? `<small>${list.length}個目</small>` : ''}</div></div>
      <div class="card bingo-card ${won ? 'won' : ''}"><div class="bhead">${'BINGO'.split('').map((c) => `<div>${c}</div>`).join('')}</div><div class="grid">${cells}</div></div>
      ${won ? '<p class="center big">ビンゴ！</p><p class="hint center">司会に知らせてね</p>' : '<p class="hint center">出た番号は枠が光るよ。タップしてあけてね</p>'}`;
  });
}

// ---------- ババ抜き ----------
const BP = { id: null, handObj: undefined, acts: {}, unsubs: [], sel: null, seenN: {}, seenH: undefined, fromRect: null };
function sepSeat(pid) {
  const b = S.game?.baba; if (!b?.sep) return null;
  return Object.values(b.tables || {}).find((t) => arr(t.seats).includes(pid) && (t.turn || db.now() - (t.endAt || 0) < 20000)) || null;
}
function watchBaba(pid) {
  const k = pid && (phoneMode(S.game, pid) === 'baba' || S.game?.baba?.sep) ? S.game?.baba?.key : null;
  const id = k && pid ? `${k}:${pid}` : null;
  if (id === BP.id) return;
  BP.unsubs.forEach((u) => u()); BP.unsubs = []; BP.id = id; BP.handObj = undefined; BP.acts = {}; BP.sel = null; BP.seenN = {}; BP.seenH = undefined; BP.shufSeen = undefined;
  if (!id) return;
  BP.unsubs.push(db.sub(`babaHands/${k}/${pid}`, (v) => { BP.handObj = v; render(); }));
  BP.unsubs.push(db.sub(`babaAct/${k}`, (v) => { BP.acts = v || {}; render(); }));
}
const initial = (pid) => [...(nameOf(pid) || '?')][0];
// 席の配置：自分は下。ほかの人は左→上→右の順（引く向きと同じ時計回り）
function babaSeatPos(k, n) {
  if (n > 3) { const d = (2 * k) / (n - 1) - 1; return { x: 50 + d * 43, y: 58 - Math.sqrt(1 - d * d * 0.72) * 46 }; } // 横は等間隔（席の幅＝CSS の .crowd と合わせて、名前と札が隣にかぶらない）
  const a = Math.PI * (1 + (k + 1) / (n + 1)); // π〜2π（左→上→右）
  return { x: 50 + Math.cos(a) * 44, y: 58 + Math.sin(a) * 46 };
}
function miniBacks(n) { const m = Math.min(n, 7); return `<span class="bb-mini">${Array.from({ length: m }, () => '<i></i>').join('')}</span>`; }
function renderBaba(pid) {
  const b = S.game?.baba || {};
  if (!b.tables) return show('baba-wait', '<div class="card center"><p class="big">ババ抜き 準備中…</p></div>');
  const tk = Object.keys(b.tables).find((k) => arr(b.tables[k].seats).includes(pid));
  if (!tk) return show(`baba-none:${b.key}`, '<div class="card center"><p class="big">ババ抜き</p><p class="muted">今回はお休み。大画面を見てね</p></div>');
  const t = b.tables[tk]; const seats = arr(t.seats);
  if (BP.handObj === undefined) return show('baba-load', '<div class="card center"><p class="muted">カードを配っています…</p></div>');
  const hand = arr(BP.handObj?.c);
  const me = seats.indexOf(pid); const others = [...seats.slice(me + 1), ...seats.slice(0, me)];
  const myTurn = t.turn === pid; const victim = t.from === pid; const out = t.out?.[pid]; const lose = t.loser === pid;
  const aim = victim ? BP.acts[t.turn]?.i : null;
  const vCount = myTurn ? t.counts?.[t.from] || 0 : 0;
  if (!myTurn || BP.sel >= vCount) BP.sel = null;
  // 動き：直前の手札を覚えておいて、引いた・引かれたカードを飛ばす
  // 動き：自分が関わる動き（引いた／引かれた）は手札のノードに入ってくる。ほかの人どうしは game の last で
  const hn = BP.handObj?.n ?? 0; let mine = null;
  if (BP.seenH === undefined) BP.seenH = hn; else if (hn > BP.seenH) { BP.seenH = hn; mine = BP.handObj; }
  const lastN = BP.seenN[tk]; BP.seenN[tk] = t.last?.n ?? 0;
  const other = lastN !== undefined && t.last && t.last.n > lastN && t.last.by !== pid && t.last.from !== pid ? t.last : null;
  const mv = mine ? (mine.lost ? { by: mine.by, from: pid, lost: mine.lost } : { by: pid, from: mine.from, pair: mine.pair, got: mine.got }) : other;
  const lostCard = mine?.lost || null;
  const lostRect = lostCard ? main.querySelector(`.bb-me [data-c="${lostCard}"]`)?.getBoundingClientRect() : null;
  const gotCard = mine?.got || null;
  const ended = !t.turn;
  let msg;
  if (lose) msg = '<b class="ngc">ババが残った…</b>';
  else if (out) msg = `<b class="okc">あがり！ ${out}位</b>${ended ? '' : '<small>ほかの人を応援してね</small>'}`;
  else if (ended) msg = 'おしまい';
  else if (myTurn) msg = `<b>あなたの番</b><small>${esc(nameOf(t.from))} さんから1枚引いてね${S.game?.babaOpt?.auto !== false && t.turnAt ? `（あと<b data-deadline="${t.turnAt + 30000}">${Math.max(0, Math.ceil((t.turnAt + 30000 - db.now()) / 1000))}</b>秒で自動）` : ''}</small>`;
  else if (victim) msg = `<b>${esc(nameOf(t.turn))} さんが選んでる…</b><small>ジョーカーを引かせよう</small>`;
  else msg = `${esc(nameOf(t.turn))} さん → ${esc(nameOf(t.from))} さん`;
  const sig = `baba:${b.key}:${tk}:${t.n}:${hand.join()}:${aim}:${BP.sel}:${t.turn}:${lose}:${out}`;
  show(sig, () => {
    // 大人数のときは、残っている人のうち自分の近く（引く相手側3人・引かれる側3人）だけ席に出す
    let ring = others;
    if (others.length > 6) {
      const act = others.filter((p) => !t.out?.[p]);
      ring = act.length > 6 ? [...act.slice(0, 3), '…', ...act.slice(-3)] : act;
    }
    const restN = others.length - ring.filter((p) => p !== '…').length;
    const seatHTML = ring.map((p, k) => {
      const pos = babaSeatPos(k, ring.length);
      if (p === '…') return `<div class="bb-seat more" style="left:${pos.x}%;top:${pos.y}%"><span class="bb-av">…</span><span class="bb-ct">ほか${restN}人</span></div>`;
      const c = t.counts?.[p] || 0;
      const cls = [t.turn === p ? 'turn' : '', t.from === p ? 'from' : '', t.out?.[p] ? 'out' : '', t.loser === p ? 'lose' : ''].join(' ');
      const tag = t.loser === p ? '<em class="ng">ババ</em>' : t.out?.[p] ? `<em class="ok">${t.out[p]}位</em>` : t.turn === p ? '<em class="acc">引く番</em>' : t.from === p ? '<em>引かれる</em>' : '';
      return `<div class="bb-seat ${cls}" data-seat="${p}" style="left:${pos.x}%;top:${pos.y}%"><span class="bb-av">${esc(initial(p))}</span><span class="bb-nm">${esc(nameOf(p))}</span>${miniBacks(c)}<span class="bb-ct">${c}枚</span>${tag}</div>`;
    }).join('');
    const discard = (t.total || 53) - Object.values(t.counts || {}).reduce((a, x) => a + x, 0);
    const pick = myTurn ? `<div class="bb-pick"><div class="bb-pick-fan" style="--n:${vCount}">${Array.from({ length: vCount }, (_, i) => {
      const r = (i - (vCount - 1) / 2); return `<button class="bb-pc ${BP.sel === i ? 'on' : ''}" data-act="baba-sel" data-i="${i}" style="--r:${r * Math.min(7, 50 / vCount)}deg;--dy:${Math.abs(r) * Math.abs(r) * Math.min(2.2, 20 / vCount)}px">${cardHTML(null)}</button>`;
    }).join('')}</div>
      <button class="btn primary big bb-go" data-act="baba-draw" ${BP.sel == null ? 'disabled' : ''}>${BP.sel == null ? 'カードをタップして選ぶ' : 'このカードを引く'}</button></div>` : '';
    const mine = hand.length ? `<div class="bb-hand" style="--n:${hand.length}">${hand.map((c, i) => {
      const r = (i - (hand.length - 1) / 2);
      return `<span class="bb-hc ${aim === i ? 'aimed' : ''} ${c === gotCard ? 'got' : ''}" data-c="${c}" style="--r:${r * Math.min(6, 44 / hand.length)}deg;--dy:${Math.abs(r) * Math.abs(r) * Math.min(1.6, 16 / hand.length)}px">${cardHTML(c)}</span>`;
    }).join('')}</div>` : '<p class="bb-empty">手札なし</p>';
    return `<div class="bb ${myTurn ? 'myturn' : ''} ${victim ? 'victim' : ''}">
      <div class="bb-msg">${msg}</div>
      <div class="bb-round ${ring.length > 4 ? 'crowd' : ''}" style="--sw:${(84 / (ring.length - 1 || 1)).toFixed(2)}%"><div class="bb-oval"></div>${seatHTML}
        <div class="bb-center"><div class="bb-pile" data-pile>${discard > 0 ? '<span class="pc back"></span><span class="pc back"></span>' : ''}</div><small>捨て札 ${discard}枚</small></div></div>
      ${pick}
      <div class="bb-me" data-seat="${pid}"><div class="bb-mehead"><span class="bb-av">${esc(initial(pid))}</span>${esc(nameOf(pid))}<small>${hand.length}枚</small>${hand.length > 1 && !myTurn ? (aim != null && aim >= 0 ? '<button class="btn sm ghost" disabled>狙われ中はシャッフルでけへん</button>' : '<button class="btn sm ghost" data-act="baba-shuf">シャッフル</button>') : ''}</div>${mine}</div>
    </div>`;
  });
  // 動き
  if (mv) requestAnimationFrame(() => babaMotion(mv, pid, { lostCard, lostRect, gotCard }));
  // だれかがシャッフルした：引く人の画面では相手の扇、本人の画面では自分の手札が混ざる動き
  const sh = t.shuf; const shKey = sh ? `${tk}:${sh.at}` : '';
  if (BP.shufSeen === undefined) BP.shufSeen = shKey;
  else if (shKey && shKey !== BP.shufSeen) {
    BP.shufSeen = shKey;
    const sel = sh.pid === pid ? '.bb-me .bb-hc' : myTurn && sh.pid === t.from ? '.bb-pick-fan .bb-pc' : null;
    if (sel) requestAnimationFrame(() => shuffleMotion(sel));
    else { const seat = main.querySelector(`.bb-seat[data-seat="${sh.pid}"]`); if (seat) { seat.classList.remove('shuf'); void seat.offsetWidth; seat.classList.add('shuf'); setTimeout(() => seat.classList.remove('shuf'), 1000); } }
    if (myTurn && sh.pid === t.from) { BP.sel = null; toast(`${nameOf(sh.pid)} さんがシャッフルした`); }
  }
}
function shuffleMotion(sel) {
  const els = [...main.querySelectorAll(sel)]; if (els.length < 2) return;
  els.forEach((e) => { e.style.setProperty('--sx', `${Math.round((Math.random() - 0.5) * 160)}px`); e.style.setProperty('--sy', `${Math.round(-10 - Math.random() * 22)}px`); e.classList.remove('shuffling'); void e.offsetWidth; e.classList.add('shuffling'); });
  navigator.vibrate?.(30);
  setTimeout(() => els.forEach((e) => e.classList.remove('shuffling')), 950);
}
// カードを飛ばす（3Dで裏返しながら）。from/to は DOMRect
function flyCard(from, to, { face = null, flip = false, delay = 0, dur = 750 } = {}) {
  if (!from || !to) return;
  const el = document.createElement('div'); el.className = 'bb-fly';
  el.innerHTML = `<div class="bb-fly-in"><div class="f back">${cardHTML(null)}</div>${face ? `<div class="f front">${cardHTML(face)}</div>` : ''}</div>`;
  document.body.append(el);
  const w = 54; const h = 76;
  const x0 = from.left + from.width / 2 - w / 2; const y0 = from.top + from.height / 2 - h / 2;
  const x1 = to.left + to.width / 2 - w / 2; const y1 = to.top + to.height / 2 - h / 2;
  const mx = (x0 + x1) / 2; const my = Math.min(y0, y1) - 60;
  const r0 = flip ? 0 : face ? 180 : 0; const r1 = flip ? 180 : r0;
  el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0 },
    { transform: `translate(${x0}px, ${y0 - 14}px) scale(1.08)`, opacity: 1, offset: 0.12 },
    { transform: `translate(${mx}px, ${my}px) scale(1.35)`, offset: 0.55 },
    { transform: `translate(${x1}px, ${y1}px) scale(1)`, opacity: 1 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
  el.firstChild.animate([{ transform: `rotateY(${r0}deg) rotateZ(-8deg)` }, { transform: `rotateY(${r1}deg) rotateZ(0deg)` }], { duration: dur, delay, easing: 'ease-in-out', fill: 'both' });
  setTimeout(() => el.remove(), dur + delay + 120);
}
const rectOf = (sel) => main.querySelector(sel)?.getBoundingClientRect();
function babaMotion(mv, pid, { lostCard, lostRect, gotCard }) {
  const seat = (p) => (p === pid ? rectOf('.bb-me .bb-mehead') : rectOf(`.bb-seat[data-seat="${p}"]`));
  const pile = rectOf('[data-pile]');
  if (mv.by === pid) {
    // 自分が引いた：選んだカードの位置から手札へ、表に返す
    const to = gotCard ? rectOf(`.bb-me [data-c="${gotCard}"]`) : seat(pid);
    const from = BP.fromRect || seat(mv.from); BP.fromRect = null;
    flyCard(from, to, { face: gotCard || (mv.pair ? mv.pair[1] : null), flip: true });
    if (gotCard) { const el = main.querySelector(`.bb-me [data-c="${gotCard}"]`); el?.classList.add('arrive'); }
    vib([20, 30, 20]);
  } else if (mv.from === pid) {
    // 自分が引かれた：そのカードが引いた人のほうへ飛んでいく
    flyCard(lostRect || seat(pid), seat(mv.by), { face: lostCard, flip: false });
    vib(30);
    if (lostCard) toast(`${nameOf(mv.by)} さんに ${lostCard === 'JK' ? 'ジョーカー' : `${SUITS[lostCard[0]]}${rankLabel(lostCard)}`} を引かれた`, 1800);
  } else {
    flyCard(seat(mv.from), seat(mv.by), {});
  }
  if (mv.pair) {
    const at = mv.by === pid ? rectOf('.bb-me .bb-mehead') : seat(mv.by);
    setTimeout(() => {
      mv.pair.forEach((c, k) => flyCard(at, pile, { face: c, delay: k * 120, dur: 650 }));
      const p = main.querySelector('.bb-center'); if (p) { const s = document.createElement('div'); s.className = 'bb-pairmsg'; s.textContent = `${nameOf(mv.by)} さん ペア！`; p.append(s); setTimeout(() => s.remove(), 1600); }
    }, 700);
  }
}

// ---------- 大富豪 ----------
const DP = { id: null, handObj: undefined, unsubs: [], sel: new Set(), seenN: {}, myRects: null, flashN: null, dealSeen: null };
function watchDfg(pid) {
  const k = pid && (phoneMode(S.game, pid) === 'dfg' || S.game?.dfg?.sep) ? S.game?.dfg?.key : null;
  const id = k && pid ? `${k}:${pid}` : null;
  if (id === DP.id) return;
  DP.unsubs.forEach((u) => u()); DP.unsubs = []; DP.id = id; DP.handObj = undefined; DP.sel = new Set(); DP.seenN = {};
  if (!id) return;
  DP.unsubs.push(db.sub(`dfgHands/${k}/${pid}`, (v) => { DP.handObj = v; render(); }));
}
function dfgSepSeat(pid) {
  const g = S.game?.dfg; if (!g?.sep) return null;
  return Object.values(g.tables || {}).find((t) => arr(t.seats).includes(pid) && (t.turn || db.now() - (t.endAt || 0) < 20000)) || null;
}
function renderDfg(pid) {
  const g = S.game?.dfg || {};
  if (!g.tables) return show('dfg-wait', '<div class="card center"><p class="big">大富豪 準備中…</p></div>');
  const tk = Object.keys(g.tables).find((k) => arr(g.tables[k].seats).includes(pid));
  if (!tk) return show(`dfg-none:${g.key}`, '<div class="card center"><p class="big">大富豪</p><p class="muted">今回はお休み。大画面を見てね</p></div>');
  const t = g.tables[tk]; const seats = arr(t.seats);
  if (DP.handObj === undefined) return show('dfg-load', '<div class="card center"><p class="muted">カードを配っています…</p></div>');
  const hand = arr(DP.handObj?.c); const field = arr(t.field);
  for (const c of [...DP.sel]) if (!hand.includes(c)) DP.sel.delete(c);
  const myTurn = t.turn === pid; if (!myTurn) DP.sel.clear();
  const sel = hand.filter((c) => DP.sel.has(c));
  const err = myTurn && sel.length ? check(sel, field, !!t.rev) : null;
  const can = myTurn ? canPlay(hand, field, !!t.rev) : false;
  const me = seats.indexOf(pid); const others = [...seats.slice(me + 1), ...seats.slice(0, me)];
  const titles = TITLES(seats.length); const myTitle = t.out?.[pid] ? titles[t.out[pid] - 1] : '';
  // 動き
  const lastN = DP.seenN[tk]; DP.seenN[tk] = t.last?.n ?? 0;
  const mv = lastN !== undefined && t.last && t.last.n > lastN ? t.last : null;
  const myRects = mv && mv.by === pid && mv.t === 'play' ? DP.myRects : null; if (mv) DP.myRects = null;
  let msg;
  if (!t.turn) msg = `<b>${myTitle ? `あなたは${myTitle}` : 'おしまい'}</b><small>${t.round || 1}回目 終了</small>`;
  else if (myTitle) msg = `<b class="okc">あがり！ ${myTitle}</b><small>ほかの人を応援してね</small>`;
  else if (myTurn) msg = `<b>あなたの番</b><small>${field.length ? (can ? '場より強いカードを出すか、パス' : '出せるカードがない… パスしよう') : '好きなカードを出してね（親）'}${S.game?.dfgOpt?.auto !== false && t.turnAt ? `（あと<b data-deadline="${t.turnAt + 45000 + (t.exAt ? 8000 : 0)}">${Math.max(0, Math.ceil((t.turnAt + 45000 + (t.exAt ? 8000 : 0) - db.now()) / 1000))}</b>秒）` : ''}</small>`;
  else msg = `${esc(nameOf(t.turn))} さんの番`;
  const ex = DP.handObj?.ex && t.exAt && db.now() - t.exAt < 15000 ? DP.handObj.ex : null;
  const sig = `dfg:${g.key}:${tk}:${t.n}:${t.round}:${hand.join()}:${sel.join()}:${t.turn}:${!!ex}`;
  show(sig, () => {
    const ring = others.length > 6 ? [...others.slice(0, 3), '…', ...others.slice(-3)] : others;
    const seatHTML = ring.map((p, k) => {
      const pos = babaSeatPos(k, ring.length);
      if (p === '…') return `<div class="bb-seat more" style="left:${pos.x}%;top:${pos.y}%"><span class="bb-av">…</span><span class="bb-ct">ほか${others.length - 6}人</span></div>`;
      const c = t.counts?.[p] || 0; const r = t.out?.[p];
      const cls = [t.turn === p ? 'turn' : '', r ? 'out' : '', t.passes?.[p] ? 'passed' : ''].join(' ');
      const tag = r ? `<em class="${r === 1 ? 'ok' : r === seats.length ? 'ng' : ''}">${titles[r - 1]}</em>` : t.turn === p ? '<em class="acc">番</em>' : t.passes?.[p] ? '<em>パス</em>' : '';
      return `<div class="bb-seat ${cls}" data-seat="${p}" style="left:${pos.x}%;top:${pos.y}%"><span class="bb-av">${esc(initial(p))}</span><span class="bb-nm">${esc(nameOf(p))}</span>${miniBacks(c)}<span class="bb-ct">${c}枚</span>${tag}</div>`;
    }).join('');
    const fieldHTML = field.length ? `<div class="dfg-field-fan">${field.map((c) => cardHTML(c, 'lg')).join('')}</div><small>${esc(nameOf(t.by))}</small>` : '<div class="dfg-field-blank"></div><small>場は空</small>';
    // 10枚以上は2段に分ける（重なりすぎてタップしにくいので）
    const rows = hand.length > 9 ? [hand.slice(0, Math.ceil(hand.length / 2)), hand.slice(Math.ceil(hand.length / 2))] : [hand];
    const mine = hand.length ? `<div class="dfg-hand ${rows.length > 1 ? 'two' : ''}">${rows.map((row) => `<div class="bb-hand" style="--n:${row.length}">${row.map((c, i) => {
      const r = (i - (row.length - 1) / 2);
      return `<button class="bb-hc ${DP.sel.has(c) ? 'on' : ''}" data-act="dfg-sel" data-c="${c}" ${myTurn ? '' : 'tabindex="-1"'} style="--r:${r * Math.min(5, 40 / row.length)}deg;--dy:${Math.abs(r) * Math.abs(r) * Math.min(1.2, 12 / row.length)}px">${cardHTML(c)}</button>`;
    }).join('')}</div>`).join('')}</div>` : '<p class="bb-empty">手札なし</p>';
    const btns = myTurn ? `<div class="dfg-btns"><button class="btn primary big" data-act="dfg-play" ${sel.length && !err ? '' : 'disabled'}>${sel.length ? (err ? esc(err) : `${sel.length}枚 出す`) : 'カードを選んでね'}</button>${field.length ? '<button class="btn big" data-act="dfg-pass">パス</button>' : ''}</div>` : '';
    const exHTML = ex ? `<div class="dfg-ex">カード交換：<span>渡した ${arr(ex.gave).map((c) => cardHTML(c, 'sm')).join('')}</span><span>もらった ${arr(ex.got).map((c) => cardHTML(c, 'sm')).join('')}</span></div>` : '';
    return `<div class="bb dfg ${myTurn ? 'myturn' : ''}">
      <div class="bb-msg">${msg}</div>
      <div class="dfg-flags">${t.rev ? '<span class="hot">革命中</span>' : ''}<span>${t.round || 1}回目</span></div>
      <div class="bb-round ${ring.length > 4 ? 'crowd' : ''}" style="--sw:${(84 / (ring.length - 1 || 1)).toFixed(2)}%"><div class="bb-oval"></div>${seatHTML}
        <div class="bb-center dfg-center" data-pile>${fieldHTML}</div></div>
      ${exHTML}
      <div class="bb-me" data-seat="${pid}"><div class="bb-mehead"><span class="bb-av">${esc(initial(pid))}</span>${esc(nameOf(pid))}<small>${hand.length}枚</small>${myTitle ? `<em class="dfg-title">${myTitle}</em>` : ''}</div>${btns}${mine}</div>
    </div>`;
  });
  if (mv) requestAnimationFrame(() => dfgMotion(mv, pid, myRects));
  // 配った直後：手札が真ん中から配られてくる。身分の交換があれば、渡したカードが出ていき、もらったカードが入ってくる
  const dk = `${g.key}:${tk}:${t.round || 1}`;
  if (DP.dealSeen !== dk && hand.length && !t.n) {
    DP.dealSeen = dk;
    requestAnimationFrame(() => {
      const pile = rectOf('[data-pile]');
      main.querySelectorAll('.dfg-hand .bb-hc').forEach((e, i) => { e.style.setProperty('--k', i); e.classList.remove('dealing'); void e.offsetWidth; e.classList.add('dealing'); });
      main.querySelectorAll('.bb-seat .bb-mini').forEach((e, i) => { e.style.setProperty('--k', i); e.classList.remove('dealing'); void e.offsetWidth; e.classList.add('dealing'); });
      setTimeout(() => main.querySelectorAll('.dealing').forEach((e) => e.classList.remove('dealing')), 1800);
      if (ex && pile) {
        const me = rectOf('.bb-me .bb-mehead');
        arr(ex.gave).forEach((c, k) => flyCard(me, pile, { face: c, delay: 900 + k * 120, dur: 700 }));
        arr(ex.got).forEach((c, k) => flyCard(pile, rectOf(`.dfg-hand [data-c="${c}"]`) || me, { face: c, delay: 1500 + k * 120, dur: 700 }));
      }
      vib(15);
    });
  } else if (t.n) DP.dealSeen = dk;
}
function dfgMotion(mv, pid, myRects) {
  const seat = (p) => (p === pid ? rectOf('.bb-me .bb-mehead') : rectOf(`.bb-seat[data-seat="${p}"]`));
  const pile = rectOf('[data-pile]');
  if (mv.t === 'play') {
    arr(mv.cs).forEach((c, k) => flyCard(myRects?.[k] || seat(mv.by), pile, { face: c, flip: mv.by !== pid, delay: k * 90, dur: 600 }));
    if (mv.eight) dfgFlash('8切り！');
    else if (mv.rev) dfgFlash('革命！');
    if (mv.by === pid) vib(20);
  } else {
    const el = main.querySelector(`.bb-seat[data-seat="${mv.by}"]`);
    if (el) { const s = document.createElement('div'); s.className = 'dfg-bubble'; s.textContent = 'パス'; el.append(s); setTimeout(() => s.remove(), 1400); }
    if (mv.clear) dfgFlash('流れた');
  }
}
function dfgFlash(text) {
  const c = main.querySelector('.bb-round'); if (!c) return;
  const s = document.createElement('div'); s.className = 'dfg-flash'; s.textContent = text; c.append(s); setTimeout(() => s.remove(), 1600);
}

function renderRanking(pid) {
  const list = ranking(S.roster, S.claims, S.scores);
  const me = list.find((r) => r.pid === pid);
  if (!me && S.roster[pid]?.noQuiz) return show(`rank:watch:${list.length}`, () => `<div class="card center"><p class="big">ランキング発表</p><p class="muted">大画面を見てね（${list.length}人が参加）</p></div>`);
  const ts = teamScores(S.game?.teams, S.scores); const tm = S.game?.teams?.members?.[pid];
  const myTeam = ts.find((t) => t.i === tm);
  return show(`rank:${me?.rank}:${me?.score}:${list.length}:${myTeam?.rank}:${myTeam?.score}:${isBench(S.game?.teams, pid)}`, () => `<div class="card center"><p class="muted">あなたの順位</p>
    <p class="huge">${me ? me.rank : '-'}<small>位</small></p><p class="big">${me?.score ?? 0}点</p><p class="muted">${list.length}人中</p></div>
    ${myTeam ? `<div class="card center"><p class="muted"><span class="tdot" style="--tc:${myTeam.color}"></span>${esc(myTeam.name)}</p><p class="huge">${myTeam.rank}<small>位</small></p><p class="big">${myTeam.score}点</p><p class="muted">${ts.length}チーム中</p>${isBench(S.game?.teams, pid) ? '<p class="muted">人数をそろえるため、あなたの点はチームの点に入っていません</p>' : ''}</div>` : ''}`);
}

function tickMinhaya(now) {
  const q = S.game?.q;
  if (q?.type !== 'minhaya' && q?.type !== 'buzzer') return;
  const t = (q.text || '').slice(0, minhayaShown(q, now));
  for (const el of document.querySelectorAll('[data-minhaya]')) if (el.textContent !== t) el.textContent = t;
}

// ---------- 操作 ----------
const isLive = (q, pid) => { const g = S.game?.q; return !!g && g.key === q.key && g.phase === 'open' && (g.acceptAnswers === true || g.answerer === pid) && (!g.deadline || db.now() < g.deadline) && (g.answerer !== pid || !g.answerDeadline || db.now() < g.answerDeadline); };
async function sendAnswer(v, retry) {
  const pid = myPid(); const q = S.game?.q; if (!pid || !q || PEEK || onlyOut(q, pid)) return;
  const ak = aKey(q); const k = `ans:${ak}`; if (sending.has(k) || (!retry && myAns(ak))) return;
  sending.add(k); mem.set(`pend:${ak}`, { v, pid }); // 送っている最中の印
  try {
    await db.set(`answers/${q.key}/${pid}`, { v, at: db.TS });
    mem.set(k, { v }); if (!retry) vib();
  } catch {
    if (retry) mem.set(k, { v }); // 読み込み直す前に送った分が届いていた（2回目は受け付けられない）
    else if (isLive(q, pid)) { mem.set(k, { v: null }); toast('この問題はもう回答を受け付け済みです', 4000); } // 受付中なのに断られた＝別の端末などで回答済み
    else toast('締め切りに間に合わなかった…', 4000);
    show.reset();
  } finally { mem.set(`pend:${ak}`, null); sending.delete(k); render(); }
}
// 送っている最中に読み込み直した・アプリを切り替えた人：開き直したら同じ答えを送り直す
function resumeSend(pid, q) {
  const ak = aKey(q); const pd = mem.get(`pend:${ak}`); if (!pd || pd.pid !== pid || sending.has(`ans:${ak}`)) return;
  if (myAns(ak)) return mem.set(`pend:${ak}`, null);
  if (isLive(q, pid)) return sendAnswer(pd.v, true);
  if (q.phase !== 'open') { mem.set(`ans:${ak}`, { v: pd.v }); mem.set(`pend:${ak}`, null); show.reset(); } // 締め切り後に開き直した：届いていた可能性が高いので答えは出しておく（点は発表で確定）
}
async function buzz() {
  const pid = myPid(); const q = S.game?.q; if (!pid || !q || onlyOut(q, pid)) return;
  const k = `buzz:${q.key}`; if (sending.has(k) || myBuzz(q.key)) return;
  if (q.readStart && db.now() < q.readStart) { toast('問題が出てから押してね'); show.reset(); return render(); }
  sending.add(k); vib(80);
  try { await db.set(`buzz/${q.key}/${pid}`, { at: db.TS }); mem.set(k, 1); } catch { const g = S.game?.q; if (g?.key === q.key && g.phase === 'open' && g.acceptBuzz && !g.locked?.[pid]) mem.set(k, 1); else toast(g?.first && !g.acceptBuzz ? '受付が止まってた…また押せるようになるまで待ってね' : g?.answerer ? 'ほかの人が先に押しました' : '押せなかった…'); } // 受付中なのに断られた＝もう押してある
  finally { sending.delete(k); show.reset(); render(); }
}

function holdKeyboard() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const t = document.createElement('input'); t.setAttribute('aria-hidden', 'true'); t.tabIndex = -1;
  t.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
  document.body.append(t); t.focus({ preventScroll: true });
  // 入力欄が出たらそちらへ移る（view() の autofocus）。自分の番にならなかったら閉じる
  const end = Date.now() + 2500; const iv = setInterval(() => { const f = main.querySelector('form[data-form=minhaya] input'); if (f) f.focus(); if (f || Date.now() > end) { clearInterval(iv); t.remove(); } }, 100);
}
// 見るだけモードでは押しても何もしない
if (PEEK) for (const t of ['click', 'submit', 'change']) document.addEventListener(t, (e) => { if (e.target.closest?.('.reload')) return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
main.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const d = b.dataset; const pid = myPid();
  if (d.act === 'pay-tap') return openPayDlg(d.pid);
  if (d.act === 'pay-check' && pid && !PEEK) { await db.update(`paid/${pid}`, { s: true }).then(() => toast('チェックしました')).catch(() => toast('保存できませんでした')); return; }
  if (d.act === 'pay-uncheck' && pid && !PEEK) { if (!confirm('本人確認のチェックを外しますか？（添付した写真も消えます）')) return; await db.update('', { [`paid/${pid}/s`]: null, [`paid/${pid}/img`]: null, [`paidImg/${pid}`]: null }).catch(() => toast('保存できませんでした')); return; }
  if (d.act === 'nick-skip') { if (pid) setAsked(pid); menu = false; render(); }
  else if (d.act === 'logout') {
    if (pid && confirm(`${S.roster[pid].name} さんの画面からログアウトしますか？\n（IDとパスワードを入れ直せば、また入れます）`)) { await db.remove(`claims/${pid}`).catch(() => toast('ログアウトできませんでした')); menu = false; }
  } else if (d.act === 'answer') { for (const x of main.querySelectorAll('.choice')) x.disabled = true; b.classList.add('chosen'); sendAnswer(+d.v); }
  else if (d.act === 'buzz') { b.disabled = true; if (S.game?.q?.type === 'minhaya') holdKeyboard(); buzz(); }
  else if (d.act === 'vote' && pid) { if ((S.game?.vote?.rank || 1) > 1) pickVote(d.pid); else sendVote(pid, d.pid); }
  else if (d.act === 'vote-send' && pid) sendVote(pid, [...VP.picks]);
  else if (d.act === 'wn-show') wnFlip(true);
  else if (d.act === 'wn-hide') wnFlip(false);
  else if (d.act === 'wn-vote' && pid) wnSend(d.pid);
  else if (d.act === 'wn-slot' && pid) wnSend(+d.v);
  else if (d.act === 'vote-edit') { const m = myBallot(S.game?.vote || {}); VP.edit = true; VP.picks = Array.isArray(m) ? [...m] : []; show.reset(); render(); }
  else if (d.act === 'vote-keep') { VP.edit = false; VP.picks = []; show.reset(); render(); }
  else if (d.act === 'baba-sel' && pid) {
    const i = +d.i; BP.sel = BP.sel === i ? null : i; render();
    const k = S.game?.baba?.key; if (k) db.set(`babaAct/${k}/${pid}`, { t: 'aim', i: BP.sel ?? -1, at: db.TS }).catch((e) => { if (/permission/i.test(String(e?.message || e))) toast('カードを選べませんでした（司会に「Firebaseのルールを更新して」と伝えてね）', 6000); });
  } else if (d.act === 'baba-draw' && pid && BP.sel != null) {
    const k = S.game?.baba?.key; if (!k) return;
    BP.fromRect = main.querySelector(`.bb-pc[data-i="${BP.sel}"]`)?.getBoundingClientRect() || null;
    b.disabled = true; b.textContent = '引いています…';
    main.querySelector(`.bb-pc[data-i="${BP.sel}"]`)?.classList.add('pulling');
    const n0 = BP.handObj?.n;
    db.set(`babaAct/${k}/${pid}`, { t: 'draw', i: BP.sel, at: db.TS }).then(() => {
      // 書けたのに8秒たっても手札が変わらんときは、司会の画面が止まってる
      setTimeout(() => { if (S.game?.baba?.key === k && BP.handObj?.n === n0 && S.game?.baba?.turns?.[pid]) toast('司会の画面が止まってるかも。司会に「ババ抜きの画面を開いて」と伝えてね', 6000); }, 8000);
    }).catch((e) => { toast(/permission/i.test(String(e?.message || e)) ? '引けませんでした（司会に「ルールを更新して」と伝えてね）' : `引けませんでした（${String(e?.message || e).slice(0, 40)}）`, 6000); b.disabled = false; b.textContent = 'このカードを引く'; });
  } else if (d.act === 'dfg-sel' && pid) {
    if (S.game?.dfg?.tables && Object.values(S.game.dfg.tables).some((t) => t.turn === pid)) { if (DP.sel.has(d.c)) DP.sel.delete(d.c); else DP.sel.add(d.c); render(); }
  } else if ((d.act === 'dfg-play' || d.act === 'dfg-pass') && pid) {
    const k = S.game?.dfg?.key; if (!k) return;
    const cs = d.act === 'dfg-play' ? [...main.querySelectorAll('.dfg-hand .bb-hc.on')].map((e) => e.dataset.c) : null;
    if (cs) DP.myRects = cs.map((c) => main.querySelector(`.dfg-hand [data-c="${c}"]`)?.getBoundingClientRect());
    b.disabled = true;
    db.set(`dfgAct/${k}/${pid}`, cs ? { t: 'play', cs, at: db.TS } : { t: 'pass', at: db.TS }).catch((e) => { toast(/permission/i.test(String(e?.message || e)) ? '送れませんでした（司会に「ルールを更新して」と伝えてね）' : '送れませんでした'); b.disabled = false; });
  } else if (d.act === 'baba-shuf' && pid) {
    const k = S.game?.baba?.key; if (k) db.set(`babaAct/${k}/${pid}`, { t: 'shuffle', at: db.TS }).then(() => toast('シャッフルしました')).catch((e) => toast(/permission/i.test(String(e?.message || e)) ? 'シャッフルできませんでした（司会に「Firebaseのルールを更新して」と伝えてね）' : 'シャッフルできませんでした', 6000));
  }
  else if (d.act === 'mark' && pid && S.bingo?.seed) {
    const n = +d.n; const seed = S.bingo.seed;
    const { list } = visibleDrawn(S.bingo, db.now());
    if (n !== 0 && !list.includes(n)) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
    const m = getMarks(seed, pid); if (m.has(n)) m.delete(n); else { m.add(n); navigator.vibrate?.(15); }
    justMarked = n; setMarks(seed, pid, m); render(); setTimeout(() => { if (justMarked === n) justMarked = null; }, 700);
  }
});
main.addEventListener('input', (e) => {
  if (!e.target.matches('[data-vsearch]')) return;
  const k = e.target.value.trim().toLowerCase();
  for (const b of main.querySelectorAll('.vc')) b.hidden = !!k && !b.dataset.k.includes(k) && !b.textContent.toLowerCase().includes(k);
});
main.addEventListener('change', (e) => {
  if (e.target.matches('[data-pay-file]') && e.target.files?.[0]) { const pid = myPid(); if (pid && !PEEK) payUpload(pid, e.target.files[0]); return; }
  if (e.target.name !== 'f' || !e.target.files?.length) return;
  const f = e.target.form; const pid = myPid(); if (!pid) return;
  uploadPhotos(pid, e.target.files, f.cap.value.trim().slice(0, 30));
});
main.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const kind = f.dataset.form;
  if (kind === 'login') return login(f);
  if (kind === 'photo') return;
  if (kind === 'wn-guess') { const t = f.t.value.trim().slice(0, 30); if (!t) return toast('言葉を入れてね'); f.t.value = ''; return wnSend(t); }
  if (kind === 'nick') {
    const pid = myPid(); if (!pid) return;
    const nick = f.nick.value.trim().slice(0, 12);
    try { await db.set(`roster/${pid}/nick`, nick || null); setAsked(pid); menu = false; render(); } catch { toast('保存できませんでした'); }
    return;
  }
  const v = f.v.value.trim().slice(0, 60);
  if (!v) return;
  f.querySelector('button').disabled = true;
  sendAnswer(v);
});
async function login(f) {
  const pid = loginKey(f.id.value); const pw = normPass(f.pw.value);
  if (!S.roster?.[pid]) return toast('そのIDは名簿にないみたい。06＋出席番号（例: 0603）で入れてね');
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    // パスワードの照合はサーバーのルールで行う（proofs と claims を同時に書く）
    await db.update('', { [`proofs/${db.uid}`]: pw, [`claims/${pid}`]: db.uid });
  } catch {
    toast('パスワードが違うみたい');
  } finally { btn.disabled = false; }
}
$('#me').addEventListener('click', () => { if (!myPid()) return; menu = !menu; show.reset(); render(); });
