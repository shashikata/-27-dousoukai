// 参加者画面（スマホ）。answers / buzz に書くだけで、判定は司会画面が行う。
import { initDB } from './db.js';
import { $, esc, arr, romajiKey, normPass, bingoCard, bingoStatus, bingoLetter, keepAwake } from './common.js';
import { SHAPES, TYPE_SHORT, connBanner, toast, minhayaShown, startTicker, view, ranking, rosterList, visibleDrawn, choiceHTML, dispName } from './ui.js';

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
for (const k of Object.keys(S)) db.sub(k, (v) => { S[k] = v; if (k === 'game') onGame(); render(); });
startTicker(db, (now) => { tickMinhaya(now); render(); });

const myPid = () => { for (const [p, u] of Object.entries(S.claims || {})) if (u === db.uid && S.roster?.[p]) return p; return null; };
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

// ---------- 描画 ----------
let menu = false; // ニックネーム変更・ログアウトの画面
function render() {
  if (Object.values(S).some((v) => v === undefined)) return;
  $('#brand').textContent = S.settings?.title || '同窓会ゲーム';
  document.title = S.settings?.title || '同窓会ゲーム';
  const pid = myPid();
  const me = $('#me');
  me.hidden = !pid;
  if (pid) { const t = `${nameOf(pid)}｜${S.scores?.[pid] || 0}点 ▾`; if (me.textContent !== t) me.textContent = t; }
  if (!pid) { menu = false; return renderLogin(); }
  if (menu || (!S.roster[pid].nick && !localStorage.getItem(`nickAsked:${pid}`))) return renderNick(pid);
  const g = S.game || {};
  if (g.mode === 'quiz' && g.q) return renderQuiz(pid, g.q);
  if (g.mode === 'bingo') return renderBingo(pid);
  if (g.mode === 'ranking') return renderRanking(pid);
  return show(`lobby:${pid}:${nameOf(pid)}`, () => `<div class="card center hello">
    <p class="big">${esc(nameOf(pid))} さん</p><p>ようこそ。<br>始まるまで少し待っててね。</p>
    <p class="hint">この画面を開いたままにしておいてね。</p></div>`);
}

function renderLogin() {
  show(`login:${Object.keys(S.roster || {}).length > 0}`, () => `<form class="card login" data-form="login">
    <h2>ログイン</h2>
    <label class="field">ID（下の名前のローマ字）<input name="id" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="例: shota" required></label>
    <label class="field">パスワード（6J＋出席番号）<input name="pw" autocomplete="current-password" autocapitalize="characters" placeholder="例: 6J26" required></label>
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
    ${menu ? `<hr><button class="btn ghost" type="button" data-act="logout">ログアウト</button>` : ''}
  </form>`);
}

function renderQuiz(pid, q) {
  const head = `<div class="qhead"><span class="qno">第${q.index + 1}問</span><span class="tag t-${q.type}">${TYPE_SHORT[q.type]}</span></div>`;
  const qtext = (cls = '') => (showQ() && q.text ? `<p class="qtext ${cls}">${esc(q.text)}</p>` : '');
  const mine = myAns(q.key);
  if (q.phase === 'ready') {
    return show(`ready:${q.key}`, () => `<div class="card center">${head}<p class="huge">第${q.index + 1}問</p><p>${esc(TYPE_SHORT[q.type])}　まもなく出題！</p></div>`);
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
    case 'points':
      return show(`pt:${q.key}:${showQ()}`, () => `<div class="card center">${head}${showQ() ? `<p class="qtext">${esc(q.text)}</p>` : '<p class="muted">お題は大画面を見てね</p>'}<p>司会の指示に従ってね！</p></div>`);
  }
  return show(`unk:${q.key}`, '');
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
    const res = gain > 0 ? `<div class="gain plus">+${gain}点</div>` : gain < 0 ? `<div class="gain minus">${gain}点</div>` : `<div class="gain zero">${mine || q.type !== 'choice' ? '残念…' : '回答なし'}</div>`;
    return `<div class="card center">${head}${main}
      ${mine && !['buzzer', 'points'].includes(q.type) ? `<p class="muted">あなたの答え: ${ansHTML(q, mine.v)}</p>` : ''}
      ${res}<p>合計 <b>${total}</b>点</p></div>`;
  });
}

function renderBingo(pid) {
  const b = S.bingo || {};
  if (!b.seed) return show('bingo-wait', '<div class="card center"><p class="big">ビンゴ準備中…</p></div>');
  const now = db.now();
  const { list, pending } = visibleDrawn(b, now);
  const set = new Set(list); const card = bingoCard(b.seed, pid);
  const st = bingoStatus(card, set);
  const last = list.at(-1);
  const sig = `bingo:${b.seed}:${list.length}:${pending}`;
  return show(sig, () => {
    const won = st.lines > 0;
    const cells = card.map((row) => row.map((n) => {
      const hit = n === 0 || set.has(n);
      return `<div class="cell ${hit ? 'hit' : ''} ${n === last ? 'new' : ''}">${n === 0 ? 'FREE' : n}</div>`;
    }).join('')).join('');
    return `<div class="bingo-top">
        <div class="lastnum">${pending ? '<span class="spin">抽選中…</span>' : last ? `<small>${bingoLetter(last)}</small>${last}` : '<span class="muted">まだ</span>'}</div>
        <div class="bstat">${won ? `<span class="badge bingo">BINGO!</span>` : st.reach ? `<span class="badge reach">リーチ${st.reach > 1 ? '×' + st.reach : ''}！</span>` : ''}<small>${list.length}個目</small></div></div>
      <div class="card bingo-card ${won ? 'won' : ''}"><div class="bhead">${'BINGO'.split('').map((c) => `<div>${c}</div>`).join('')}</div><div class="grid">${cells}</div></div>
      ${won ? '<p class="center big">ビンゴ！</p><p class="hint center">司会に知らせてね</p>' : '<p class="hint center">出た番号は自動でマークされるよ</p>'}`;
  });
}

function renderRanking(pid) {
  const list = ranking(S.roster, S.claims, S.scores);
  const me = list.find((r) => r.pid === pid);
  return show(`rank:${me?.rank}:${me?.score}:${list.length}`, () => `<div class="card center"><p>あなたの順位</p>
    <p class="huge">${me ? me.rank : '-'}<small>位</small></p><p class="big">${me?.score ?? 0}点</p><p class="muted">${list.length}人中</p></div>`);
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

main.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const d = b.dataset; const pid = myPid();
  if (d.act === 'nick-skip') { if (pid) localStorage.setItem(`nickAsked:${pid}`, '1'); menu = false; render(); }
  else if (d.act === 'logout') {
    if (pid && confirm('ログアウトしますか？')) { await db.remove(`claims/${pid}`).catch(() => toast('ログアウトできませんでした')); menu = false; }
  } else if (d.act === 'answer') { for (const x of main.querySelectorAll('.choice')) x.disabled = true; b.classList.add('chosen'); sendAnswer(+d.v); }
  else if (d.act === 'buzz') { b.disabled = true; buzz(); }
});
main.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const kind = f.dataset.form;
  if (kind === 'login') return login(f);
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
  const pid = romajiKey(f.id.value); const pw = normPass(f.pw.value);
  if (!S.roster?.[pid]) return toast('そのIDは名簿にないみたい。ローマ字を確認してね');
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    // パスワードの照合はサーバーのルールで行う（proofs と claims を同時に書く）
    await db.update('', { [`proofs/${db.uid}`]: pw, [`claims/${pid}`]: db.uid });
  } catch {
    toast('パスワードが違うみたい');
  } finally { btn.disabled = false; }
}
$('#me').addEventListener('click', () => { if (!myPid()) return; menu = !menu; show.reset(); render(); });
