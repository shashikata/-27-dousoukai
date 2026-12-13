// 参加者画面（スマホ）。answers / buzz に書くだけで、判定は司会画面が行う。
import { initDB } from './db.js?v=mxl6ww4z';
import { $, esc, arr, loginKey, normPass, bingoCard, bingoStatus, bingoLetter, keepAwake } from './common.js?v=mxl6ww4z';
import { SHAPES, TYPE_SHORT, connBanner, toast, minhayaShown, startTicker, view, ranking, rosterList, visibleDrawn, choiceHTML, dispName, stateKey, drawTimer, drawEnd, teamScores, teamName, TEAM_COLORS, shrinkImage, qimgLoader } from './ui.js?v=mxl6ww4z';

const S = { roster: undefined, claims: undefined, game: undefined, settings: undefined, scores: undefined, bingo: undefined };
const main = $('#main');
const show = view(main);
let db;
try {
  db = await initDB();
} catch (e) {
  main.innerHTML = `<div class="card error">接続できませんでした。電波のいい所で読み込み直してね。<br><small>${esc(e.message)}</small></div>`;
  throw e;
}
connBanner(db);
keepAwake();
for (const k of Object.keys(S)) db.sub(k, (v) => { S[k] = v; if (k === 'game') { onGame(); onFlash(); } render(); });
startTicker(db, (now) => { tickMinhaya(now); drawTimer($('#tmr'), S.game?.timer, now); drawEnd($('#endc'), S.settings, now); render(); });

// 司会画面の「参加者の画面を見る」から開かれたとき（?as=pid）。見るだけで何も書かない
const PEEK = new URLSearchParams(location.search).get('as');
if (PEEK) document.body.classList.add('peek');
const myPid = () => { if (PEEK) return S.roster?.[PEEK] ? PEEK : null; for (const [p, u] of Object.entries(S.claims || {})) if (u === db.uid && S.roster?.[p]) return p; return null; };
const nameOf = (pid) => dispName(S.roster?.[pid]);
const showQ = () => S.settings?.showQuestionOnPhone !== false;
const vib = (ms = 40) => navigator.vibrate?.(ms);

// この端末で何を答えたかの記録（answers は司会しか読めないので手元に持つ）
const mem = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const myAns = (rk) => mem.get(`ans:${rk}`);
const myBuzz = (rk) => mem.get(`buzz:${rk}`);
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
  const tm = S.game?.teams?.on ? S.game.teams.members?.[pid] : undefined;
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
  if (Object.values(S).some((v) => v === undefined)) return;
  $('#brand').textContent = S.settings?.title || '同窓会ゲーム';
  document.title = S.settings?.title || '同窓会ゲーム';
  main.dataset.state = stateKey(S.game);
  const pid = myPid();
  const me = $('#me');
  me.hidden = !pid;
  if (pid) drawMe(pid);
  watchMine(pid);
  if (!pid) { menu = false; return renderLogin(); }
  if (!PEEK && (menu || (!S.roster[pid].nick && !localStorage.getItem(`nickAsked:${pid}`)))) return renderNick(pid);
  const g = S.game || {};
  drawQimg(g);
  if (g.mode === 'quiz' && g.q && S.roster[pid].noQuiz) {
    return show(`watch:${g.q.key}:${g.q.phase}:${showQ()}`, () => `<div class="card center"><div class="qhead"><span class="qno">第${g.q.index + 1}問</span><span class="tag t-${g.q.type}">${TYPE_SHORT[g.q.type]}</span></div>
      <p class="big">クイズは見学中</p>${showQ() && g.q.text && g.q.phase !== 'ready' && g.q.type !== 'minhaya' ? `<p class="qtext">${esc(g.q.text)}</p>` : ''}<p class="muted">大画面を見て楽しんでね</p></div>`);
  }
  if (g.mode === 'quiz' && g.q) return renderQuiz(pid, g.q);
  if (g.mode === 'vote') return renderVote(pid, g.vote || {});
  if (g.mode === 'bingo') return renderBingo(pid);
  if (g.mode === 'ranking') return renderRanking(pid);
  if (g.mode === 'photos') return show(`photos:${photoSig(pid)}`, () => `<div class="card center"><p class="big">写真を上映中</p><p class="muted">大画面を見てね</p></div>${photoCard(pid)}`);
  return show(`lobby:${pid}:${nameOf(pid)}:${photoSig(pid)}`, () => `<div class="card center hello">
    <p class="big">${esc(nameOf(pid))} さん</p><p>ようこそ。<br>始まるまで少し待っててね。</p>
    <p class="hint">この画面を開いたままにしておいてね。</p>
    <button class="btn ghost sm" data-act="logout">${esc(S.roster[pid].name)} さんじゃない？ ログアウト</button></div>${photoCard(pid)}`);
}

// ---------- 懐かしの写真（送るだけ。見るのは大画面） ----------
const PHOTO_MAX = 10;
let mine = { pid: null, ids: {}, off: null }; let upBusy = '';
function watchMine(pid) {
  if (mine.pid === pid) return;
  mine.off?.(); mine = { pid, ids: {}, off: null };
  if (pid) mine.off = db.sub(`photoMine/${pid}`, (v) => { mine.ids = v || {}; show.reset(); render(); });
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
  const on = g.mode === 'quiz' && q?.img && q.phase !== 'ready' && showQ();
  const src = on ? qimg(q.qid) : null;
  if (!src) { if (!el.hidden) { el.hidden = true; el.removeAttribute('src'); } return; }
  if (el.getAttribute('src') !== src) el.src = src;
  el.hidden = false;
}

// ---------- 投票 ----------
function renderVote(pid, v) {
  if (!v.key || v.phase === 'done') return show('vote:none', () => `<div class="card center"><p class="big">投票</p><p class="muted">まもなくお題が出るよ</p></div>`);
  const mine = mem.get(`vote:${v.key}`);
  const title = `<p class="muted">投票</p><p class="big">${esc(v.title)}</p>`;
  if (v.phase === 'reveal') {
    const top = arr(v.result?.top);
    return show(`vote:${v.key}:reveal:${top.length}`, () => `<div class="card center">${title}
      ${top.length ? `<ol class="vres">${top.slice(0, 3).map(([p, c], i) => `<li class="${p === pid ? 'me' : ''}"><span class="rk">${i + 1}位</span><span class="nm">${esc(nameOf(p))}</span><b>${c}票</b></li>`).join('')}</ol>` : '<p class="muted">票がありませんでした</p>'}
      ${mine ? `<p class="muted">あなたは ${esc(nameOf(mine))} さんに投票</p>` : ''}</div>`);
  }
  if (v.phase === 'closed' || mine) {
    return show(`vote:${v.key}:${v.phase}:${mine}`, () => `<div class="card center">${title}
      ${mine ? `<p>あなたの投票: <b>${esc(nameOf(mine))}</b> さん</p>` : '<p class="muted">（投票なし）</p>'}<p>${v.phase === 'closed' ? '締め切り！ 発表を待ってね' : '締め切りまで待ってね'}</p></div>`);
  }
  const cands = rosterList(S.roster).filter((r) => !r.noVote && !(v.noSelf && r.pid === pid));
  return show(`vote:${v.key}:open:${cands.length}`, () => `<div class="card">${title.replace('class="muted"', 'class="muted center"')}
    <input class="vsearch" type="search" placeholder="名前でしぼりこむ" autocomplete="off" data-vsearch>
    <div class="vcands">${cands.map((r) => `<button class="vc" data-act="vote" data-pid="${r.pid}" data-k="${esc((r.name + (r.nick || '') + r.pid).toLowerCase())}">${esc(dispName(r))}${r.nick ? `<small>${esc(r.name)}</small>` : ''}</button>`).join('')}</div>
    <p class="hint">1人1票。投票したら変えられないよ。</p></div>`);
}
async function sendVote(pid, target) {
  const v = S.game?.vote; if (!v?.key || v.phase !== 'open') return;
  if (!confirm(`${nameOf(target)} さんに投票しますか？`)) return;
  try { await db.set(`ballots/${v.key}/${pid}`, target); mem.set(`vote:${v.key}`, target); vib(30); } catch { toast('投票できませんでした（締め切られたかも）'); }
  show.reset(); render();
}

function renderLogin() {
  show(`login:${Object.keys(S.roster || {}).length > 0}`, () => `<form class="card login" data-form="login">
    <h2>ログイン</h2>
    <label class="field">ID（06＋出席番号）<input name="id" autocomplete="username" inputmode="numeric" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="例: 0603（3番の人）" required></label>
    <label class="field">パスワード（出席番号を2回）<input name="pw" type="password" autocomplete="current-password" inputmode="numeric" placeholder="例: 0303（3番の人）" required></label>
    <button class="btn primary big">入る</button>
    <p class="hint">わからないときは司会に聞いてね。</p></form>`);
}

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

function renderQuiz(pid, q) {
  const head = `<div class="qhead"><span class="qno">第${q.index + 1}問</span><span class="tag t-${q.type}">${TYPE_SHORT[q.type]}</span></div>`;
  const qtext = (cls = '') => (showQ() && q.text ? `<p class="qtext ${cls}">${esc(q.text)}</p>` : '');
  const mine = myAns(q.key);
  if (q.phase === 'ready') {
    const ri = q.type === 'relay' ? arr(q.order).indexOf(pid) : -1;
    const hg = q.type === 'hint' && q.guessers?.[pid] != null;
    return show(`ready:${q.key}:${ri}:${hg}`, () => `<div class="card center">${head}<p class="huge">第${q.index + 1}問</p><p>${esc(TYPE_SHORT[q.type])}　まもなく出題</p>${ri >= 0 ? `<p class="big">あなたは ${ri + 1}番目</p>` : ''}${hg ? '<p class="big">あなたが当てる人！</p>' : ''}</div>`);
  }
  if (q.phase === 'reveal') return renderReveal(pid, q, head, mine);
  if (q.phase === 'closed' || q.phase === 'judging') {
    return show(`closed:${q.key}:${q.phase}:${JSON.stringify(mine)}`, () => `<div class="card center">${head}<p class="big">締め切り！</p>
      ${mine ? `<p>あなたの答え: ${ansHTML(q, mine.v)}</p>` : '<p class="muted">（回答なし）</p>'}
      <p>${q.phase === 'judging' ? '司会が判定中…' : '結果発表を待ってね'}</p></div>`);
  }
  // open
  const timer = q.deadline ? `<div class="timer"><div class="bar"><i data-bar-start="${q.openedAt}" data-bar-end="${q.deadline}"></i></div><span class="sec"><b data-deadline="${q.deadline}"></b>秒</span></div>` : '';
  switch (q.type) {
    case 'choice': case 'majority': {
      if (mine) return show(`done:${q.key}`, () => `<div class="card center">${head}<p>回答しました</p><div class="picked ${SHAPES[mine.v].cls}">${choiceHTML(mine.v, showQ() ? arr(q.choices)[mine.v] : null)}</div>${timer}<p class="muted">締め切りまで待ってね</p></div>`);
      const ch = arr(q.choices);
      return show(`open:${q.key}:${showQ()}`, () => `${head}${qtext()}${timer}
        <div class="choices n${ch.length}">${ch.map((t, i) => `<button class="choice ${SHAPES[i].cls}" data-act="answer" data-v="${i}">${choiceHTML(i, showQ() ? t : null)}</button>`).join('')}</div>
        ${q.type === 'majority' ? '<p class="hint center">みんなが一番選びそうなものを選ぼう！</p>' : ''}`);
    }
    case 'free': {
      if (mine) return show(`done:${q.key}`, () => `<div class="card center">${head}<p>送信しました</p><p class="big">${esc(mine.v)}</p>${timer}</div>`);
      return show(`open:${q.key}:${showQ()}`, () => `${head}${qtext()}${timer}
        <form class="card answer-form" data-form="free"><input name="v" maxlength="60" autocomplete="off" placeholder="答えを入力" enterkeyhint="send"><button class="btn primary big">送信</button></form>`);
    }
    case 'buzzer': {
      const queue = arr(q.queue); const pos = queue.indexOf(pid); const locked = q.locked?.[pid];
      const pressed = myBuzz(q.key);
      let body;
      if (q.answerer === pid) body = `<div class="yourturn">あなたの番！<br>声で答えてね</div>`;
      else if (locked) body = `<p class="big">残念…</p><p class="muted">ほかの人の回答を待ってね</p>`;
      else if (pressed) body = `<p class="big">押した！</p><p>${pos >= 0 ? `${pos + 1}番目` : '受付中…'}</p>${q.answerer ? `<p class="muted">${esc(nameOf(q.answerer))} さんが回答中</p>` : ''}`;
      else body = `<button class="buzz" data-act="buzz">押す！</button>${q.answerer ? `<p class="muted center">${esc(nameOf(q.answerer))} さんが回答中</p>` : ''}`;
      return show(`bz:${q.key}:${showQ()}:${q.answerer}:${locked}:${pressed ? 1 : 0}:${pos}`, () => `${head}${qtext()}<div class="center">${body}</div>`);
    }
    case 'minhaya': {
      const locked = q.locked?.[pid]; const pressed = myBuzz(q.key);
      const lw = q.lastWrong ? `<p class="lastwrong">× ${esc(nameOf(q.lastWrong.pid))}「${esc(q.lastWrong.v)}」</p>` : '';
      const text = showQ() ? `<p class="qtext mh"><span data-minhaya></span><i class="caret"></i></p>` : '<p class="muted center">問題は大画面を見てね</p>';
      let body;
      if (q.answerer === pid && !mine) {
        body = `<form class="card answer-form yourturn-form" data-form="minhaya"><p class="big">あなたの番！ 残り<b data-deadline="${q.answerDeadline}"></b>秒</p>
          <input name="v" maxlength="60" autocomplete="off" placeholder="答えを入力" enterkeyhint="send" autofocus><button class="btn primary big">回答</button></form>`;
      } else if (q.answerer === pid && mine) body = `<p class="big">「${esc(mine.v)}」で回答…</p><p>判定中</p>`;
      else if (locked) body = `<p class="big">お手つき</p><p class="muted">この問題はもう押せません</p>`;
      else if (q.answerer) body = `<p class="big">${esc(nameOf(q.answerer))} さんが回答中…</p>`;
      else if (pressed) body = `<p class="big">押した！</p><p class="muted">判定を待ってね</p>`;
      else body = `<button class="buzz" data-act="buzz" ${q.acceptBuzz ? '' : 'disabled'}>押す！</button>`;
      return show(`mh:${q.key}:${showQ()}:${q.answerer}:${locked}:${pressed ? 1 : 0}:${mine ? 1 : 0}:${q.acceptBuzz}:${q.lastWrong?.pid}`, () => `${head}${text}${lw}<div class="center">${body}</div>`);
    }
    case 'relay': {
      const order = arr(q.order); const t = q.turn || 0; const i = order.indexOf(pid);
      let body;
      if (i === t) body = `<div class="yourturn">あなたの番<small>声で答えてね</small></div>`;
      else if (i === t + 1) body = `<p class="big">次はあなた</p><p class="muted">${esc(nameOf(order[t]))} さんが回答中</p>`;
      else if (i >= 0 && i < t) body = `<p class="big okc">正解</p><p class="muted">${esc(nameOf(order[t]))} さんが回答中</p>`;
      else body = `<p class="big">${esc(nameOf(order[t]))} さんが回答中</p>${i > t ? `<p class="muted">あなたは ${i + 1}番目</p>` : ''}`;
      return show(`rl:${q.key}:${t}:${showQ()}`, () => `${head}${qtext()}${timer}<div class="card center">${body}<p class="muted">${t} / ${order.length}人 正解</p></div>`);
    }
    case 'hint': {
      const hgs = arr(q.hg); const k = hgs.findIndex((x) => arr(x.m).includes(pid)); const grp = hgs[k];
      const done = k >= 0 && q.done?.[k];
      if (q.guessers?.[pid] != null) {
        return show(`hn:${q.key}:g:${done}`, () => `${head}${qtext()}${timer}<div class="card center">${done ? '<p class="big okc">正解！</p>' : `<div class="yourturn">あなたが当てる番<small>${hgs.length > 1 ? 'チームの' : 'みんなの'}ヒントを聞いて、声で答えてね</small></div>`}</div>`);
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

function renderReveal(pid, q, head, mine) {
  const r = q.result || {}; const gain = r.gains?.[pid];
  const total = S.scores?.[pid] || 0;
  return show(`rv:${q.key}:${gain}:${total}`, () => {
    let main = '';
    if (q.type === 'choice') main = `<p>正解は</p><div class="picked ${SHAPES[r.correct]?.cls}">${choiceHTML(r.correct, arr(q.choices)[r.correct])}</div>`;
    else if (q.type === 'majority') main = `<p>多数派は</p>${arr(r.correct).map((i) => `<div class="picked ${SHAPES[i].cls}">${choiceHTML(i, arr(q.choices)[i], `<small>${arr(r.counts)[i]}人</small>`)}</div>`).join('') || '<p>なし</p>'}`;
    else if (q.type === 'free') main = `<p>正解は</p><p class="big">${esc(r.answerText || '')}</p>`;
    else if (q.type === 'buzzer' || q.type === 'minhaya') main = `${r.winner ? `<p>${esc(nameOf(r.winner))} さんが正解！</p>` : '<p>正解者なし</p>'}<p>答えは</p><p class="big">${esc(r.answerText || '')}</p>`;
    else if (q.type === 'points') main = `<p>結果発表</p>`;
    else if (q.type === 'hint') { const k = arr(q.hg).findIndex((x) => arr(x.m).includes(pid)); main = `<p>お題は</p><p class="big">${esc(r.answerText || '')}</p>${k >= 0 ? `<p class="big ${arr(r.ok)[k] ? 'okc' : 'ngc'}">${arr(r.ok)[k] ? '当たり！' : '時間切れ'}</p>` : ''}`; }
    else if (q.type === 'relay') main = `<p class="big ${r.cleared ? 'okc' : 'ngc'}">${r.cleared ? 'クリア' : '時間切れ'}</p><p class="muted">${arr(r.steps).length} / ${r.total || 0}人 正解</p>`;
    const res = gain > 0 ? `<div class="gain plus">+${gain}点</div>` : gain < 0 ? `<div class="gain minus">${gain}点</div>` : `<div class="gain zero">${mine || q.type !== 'choice' ? '残念…' : '回答なし'}</div>`;
    const fx = gain > 0 ? 'res-ok' : gain < 0 || mine ? 'res-ng' : '';
    return `<div class="card center ${fx}">${head}${main}
      ${mine && !['buzzer', 'points', 'relay', 'hint'].includes(q.type) ? `<p class="muted">あなたの答え: ${ansHTML(q, mine.v)}</p>` : ''}
      ${res}<p>合計 <b>${total}</b>点</p></div>`;
  });
}

// 自分で押したマーク（この端末に保存）。0 = FREE
const marksKey = (seed, pid) => `bingoMarks:${seed}:${pid}`;
function getMarks(seed, pid) { try { return new Set(JSON.parse(localStorage.getItem(marksKey(seed, pid)) || '[]')); } catch { return new Set(); } }
function setMarks(seed, pid, m) { try { localStorage.setItem(marksKey(seed, pid), JSON.stringify([...m])); } catch { /* 保存できなくても続ける */ } }

let bingoAnimated = '';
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
      return `<button class="cell ${hit ? 'hit' : drawn ? 'lit' : ''} ${fresh && n === last ? 'new' : ''}" data-act="mark" data-n="${n}">${n === 0 ? 'FREE' : n}</button>`;
    }).join('')).join('');
    return `<div class="bingo-top">
        <div class="lastnum">${pending ? '<span class="spin">抽選中…</span>' : last ? `<small>${bingoLetter(last)}</small>${last}` : ''}</div>
        <div class="bstat">${won ? `<span class="badge bingo">BINGO!</span>` : st.reach ? `<span class="badge reach">リーチ${st.reach > 1 ? '×' + st.reach : ''}！</span>` : ''}${list.length ? `<small>${list.length}個目</small>` : ''}</div></div>
      <div class="card bingo-card ${won ? 'won' : ''}"><div class="bhead">${'BINGO'.split('').map((c) => `<div>${c}</div>`).join('')}</div><div class="grid">${cells}</div></div>
      ${won ? '<p class="center big">ビンゴ！</p><p class="hint center">司会に知らせてね</p>' : '<p class="hint center">出た番号は枠が光るよ。タップしてあけてね</p>'}`;
  });
}

function renderRanking(pid) {
  const list = ranking(S.roster, S.claims, S.scores);
  const me = list.find((r) => r.pid === pid);
  if (!me && S.roster[pid]?.noQuiz) return show(`rank:watch:${list.length}`, () => `<div class="card center"><p class="big">ランキング発表</p><p class="muted">大画面を見てね（${list.length}人が参加）</p></div>`);
  const ts = teamScores(S.game?.teams, S.scores); const tm = S.game?.teams?.members?.[pid];
  const myTeam = ts.find((t) => t.i === tm);
  return show(`rank:${me?.rank}:${me?.score}:${list.length}:${myTeam?.rank}:${myTeam?.score}`, () => `<div class="card center"><p class="muted">あなたの順位</p>
    <p class="huge">${me ? me.rank : '-'}<small>位</small></p><p class="big">${me?.score ?? 0}点</p><p class="muted">${list.length}人中</p></div>
    ${myTeam ? `<div class="card center"><p class="muted"><span class="tdot" style="--tc:${myTeam.color}"></span>${esc(myTeam.name)}</p><p class="huge">${myTeam.rank}<small>位</small></p><p class="big">${myTeam.score}点</p><p class="muted">${ts.length}チーム中</p></div>` : ''}`);
}

function tickMinhaya(now) {
  const q = S.game?.q;
  if (q?.type !== 'minhaya') return;
  const t = (q.text || '').slice(0, minhayaShown(q, now));
  for (const el of document.querySelectorAll('[data-minhaya]')) if (el.textContent !== t) el.textContent = t;
}

// ---------- 操作 ----------
async function sendAnswer(v) {
  const pid = myPid(); const q = S.game?.q; if (!pid || !q) return;
  const k = `ans:${q.key}`; if (sending.has(k) || myAns(q.key)) return;
  sending.add(k);
  try {
    await db.set(`answers/${q.key}/${pid}`, { v, at: db.TS });
    mem.set(k, { v }); vib();
  } catch {
    toast('締め切りに間に合わなかった…');
  } finally { sending.delete(k); render(); }
}
async function buzz() {
  const pid = myPid(); const q = S.game?.q; if (!pid || !q) return;
  const k = `buzz:${q.key}`; if (sending.has(k) || myBuzz(q.key)) return;
  sending.add(k); vib(80);
  try { await db.set(`buzz/${q.key}/${pid}`, { at: db.TS }); mem.set(k, 1); } catch { toast('押せなかった…'); } finally { sending.delete(k); show.reset(); render(); }
}

// 見るだけモードでは押しても何もしない
if (PEEK) for (const t of ['click', 'submit', 'change']) document.addEventListener(t, (e) => { if (e.target.closest?.('.reload')) return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
main.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const d = b.dataset; const pid = myPid();
  if (d.act === 'nick-skip') { if (pid) localStorage.setItem(`nickAsked:${pid}`, '1'); menu = false; render(); }
  else if (d.act === 'logout') {
    if (pid && confirm(`${S.roster[pid].name} さんの画面からログアウトしますか？\n（IDとパスワードを入れ直せば、また入れます）`)) { await db.remove(`claims/${pid}`).catch(() => toast('ログアウトできませんでした')); menu = false; }
  } else if (d.act === 'answer') { for (const x of main.querySelectorAll('.choice')) x.disabled = true; b.classList.add('chosen'); sendAnswer(+d.v); }
  else if (d.act === 'buzz') { b.disabled = true; buzz(); }
  else if (d.act === 'vote' && pid) sendVote(pid, d.pid);
  else if (d.act === 'mark' && pid && S.bingo?.seed) {
    const n = +d.n; const seed = S.bingo.seed;
    const { list } = visibleDrawn(S.bingo, db.now());
    if (n !== 0 && !list.includes(n)) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
    const m = getMarks(seed, pid); if (m.has(n)) m.delete(n); else { m.add(n); navigator.vibrate?.(15); }
    setMarks(seed, pid, m); render();
  }
});
main.addEventListener('input', (e) => {
  if (!e.target.matches('[data-vsearch]')) return;
  const k = e.target.value.trim().toLowerCase();
  for (const b of main.querySelectorAll('.vc')) b.hidden = !!k && !b.dataset.k.includes(k) && !b.textContent.toLowerCase().includes(k);
});
main.addEventListener('change', (e) => {
  if (e.target.name !== 'f' || !e.target.files?.length) return;
  const f = e.target.form; const pid = myPid(); if (!pid) return;
  uploadPhotos(pid, e.target.files, f.cap.value.trim().slice(0, 30));
});
main.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const kind = f.dataset.form;
  if (kind === 'login') return login(f);
  if (kind === 'photo') return;
  if (kind === 'nick') {
    const pid = myPid(); if (!pid) return;
    const nick = f.nick.value.trim().slice(0, 12);
    try { await db.set(`roster/${pid}/nick`, nick || null); localStorage.setItem(`nickAsked:${pid}`, '1'); menu = false; render(); } catch { toast('保存できませんでした'); }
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
