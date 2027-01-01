// 司会画面：ワード人狼・数字ならべ（27旅行のアプリから移植）。進行・判定はこの端末（driver）が行う
//   game/ww | game/nm             : 進行（全員が読める）
//   wwSec|nmSec/{key}/{pid}        : 本人だけに配る内容（お題・数字）。本人と司会だけが読める
//   wwAct|nmAct/{key}/{pid}        : { k: 回（actKey）, v: 投票先・お題の答え・順位, at }。本人と司会だけが読める。締め切りまで入れ直せる
//   wnUndo/{kind}                  : 1つ前の場面に戻すための記録（司会だけ。秘密も入るので game には置かない）
//   wnWords/word/{id}: { a, b }    : 司会が足した言葉の組（司会だけ）
import { esc } from './common.js?v=myce1vt4';
import { teamOn, teamName } from './ui.js?v=myce1vt4';
import { UNIT_MIN, unitList, unitOf, unitName, unitVotes, wnTeams, subG, nmBest, WORD_PAIRS, WORD_MIN, NUM_MIN, gArr, wList, gTop, wwStart, nmStart, numPicks, gForwardFn, gAutoFn, gForceEnd, wwGuessEnd, wwWinLose, numRankOn, numRounds, gPhaseText, gPrompt, G_LABEL, G_DESC, wordTopicPick, gPick, NUM_THEMES } from './wn.js?v=myce1vt4';
import { timeHTML, revealHTML, histHTML, boardHTML, startWnTicker } from './wnview.js?v=myce1vt4';

const P = { word: { g: 'ww', sec: 'wwSec', act: 'wwAct' }, num: { g: 'nm', sec: 'nmSec', act: 'nmAct' } };
const UNDO_MAX = 5;
// 設定（この端末に覚える）。初期値は27旅行のアプリと同じ
const DEF = {
  word: { auto: true, minority: 1, talkMin: 3, voteSec: 60, runoff: true, tie: 'minor', guess: false, guessSec: 45, mode: 'random', pairFlip: false, topicOn: true, win: 50, lose: 0, tmode: 'unit', minorT: 1 },
  num: { auto: true, limitMin: 3, max: 100, rounds: 1, rank: true, rankSec: 60, gapSec: 15, team: true, win: 50 },
};

export function initWN(c) {
  const { db, S, toast } = c;
  const K = { word: { key: null, sec: {}, acts: {}, off: [] }, num: { key: null, sec: {}, acts: {}, off: [] } };
  const DONE = new Map(); let busy = false; let lastBoard = 0;
  let showAns = false;
  const form = { word: { a: '', b: '', topic: '' }, num: { theme: '' } };
  const opt = (k) => ({ ...DEF[k], ...JSON.parse(localStorage.getItem(`wnOpt:${k}`) || '{}') });
  const setOpt = (k, v) => { localStorage.setItem(`wnOpt:${k}`, JSON.stringify({ ...opt(k), ...v })); };
  const offSet = () => new Set(JSON.parse(localStorage.getItem('wnOff') || '[]'));
  const gOf = (k) => S.game?.[P[k].g];
  const live = (g) => !!g?.key && g.phase !== 'ended';
  const name = (p) => c.pubName(p) || '?';
  const X = (k) => {
    const g = gOf(k) || {}; const A = K[k].acts;
    return { sec: (u) => K[k].sec[u], act: (u) => (A[u] && A[u].k === g.actKey ? A[u].v : null), at: (u) => (A[u] && A[u].k === g.actKey ? A[u].at : null), name: unitName(g, name), now: db.now() };
  };
  startWnTicker(() => db.now());

  // ---- 読む（秘密・答えは司会だけが読める。まとめて読めるようにルールを書いてある）
  function watch() {
    subOnce();
    for (const k of ['word', 'num']) {
      const key = gOf(k)?.key || null; const s = K[k];
      if (key === s.key) continue;
      s.off.forEach((f) => f()); s.off = []; s.key = key; s.sec = {}; s.acts = {};
      if (!key) continue;
      s.off.push(db.sub(`${P[k].sec}/${key}`, (v) => { if (s.key !== key) return; s.sec = v || {}; c.render(); }));
      s.off.push(db.sub(`${P[k].act}/${key}`, (v) => { if (s.key !== key) return; s.acts = v || {}; c.render(); setTimeout(drive, 0); }));
    }
  }
  // 司会だけが読める場所は、司会になってから読む（watch の最初で）
  let undo = {}; let custom = {}; let subbed = false;
  function subOnce() {
    if (subbed) return; subbed = true;
    db.sub('wnUndo', (v) => { undo = v || {}; });
    db.sub('wnWords/word', (v) => { custom = v || {}; c.render(); });
  }
  const customPairs = () => Object.values(custom).filter((x) => x?.a && x?.b).map((x) => [x.a, x.b]);

  // ---- 1つ進める（fn は wn.js の計算）。戻すための記録も残す
  async function step(k, fn, ...args) {
    const g = gOf(k); if (!g?.key || busy) return false;
    const r = fn(g, X(k), ...args); if (!r) return false;
    busy = true;
    try {
      const up = { ...r.up };
      if (g.paused != null && 'endsAt' in up) up.paused = null;
      const ng = { ...g, ...up, step: (g.step || 0) + 1 };
      const u = {};
      // 戻すための記録（場面の時刻・残り時間・その時点の秘密）
      const now = db.now();
      const snap = { at: now, g: JSON.stringify(g), rem: g.endsAt ? Math.max(0, g.endsAt - now) : g.paused ?? null, ...(r.sec ? { sec: JSON.stringify(K[k].sec) } : {}) };
      const list = [...gArr(undo[k]), snap].slice(-UNDO_MAX);
      u[`wnUndo/${k}`] = list;
      if (r.sec) for (const [p, v] of Object.entries(r.sec)) u[`${P[k].sec}/${g.key}/${p}`] = v;
      // 終わったら、ワード人狼は勝った人・負けた人に点（1回だけ）
      if (k === 'word' && ng.phase === 'ended' && !g.settled) {
        const wl = wwWinLose(ng); const o = g.opts || {}; const pts = {};
        if (wl && +o.win) for (const p of wl.win) pts[p] = +o.win;
        if (wl && +o.lose) for (const p of wl.lose) pts[p] = -Math.abs(+o.lose);
        if (Object.keys(pts).length) {
          for (const [p, v] of Object.entries(pts)) u[`scores/${p}`] = (S.scores?.[p] || 0) + v;
          ng.settled = pts;
          if (+o.win && wl.win.length) u['game/award'] = { key: db.key(), at: db.TS, pts: +o.win, note: g.tm ? 'ワード人狼 勝った人' : `ワード人狼 ${ng.result.winner === 'minor' ? '少数派' : '多数派'}の勝ち`, pids: Object.fromEntries(wl.win.map((p) => [p, true])) };
        }
      }
      // 数字ならべをチームごとに遊んだら、いちばん当たったチームに点（1回だけ）
      if (k === 'num' && g.tm && ng.phase === 'ended' && !g.settled && +g.opts?.win) {
        const b = nmBest(ng).best; const ps = b.flatMap((x) => x.ps); const v = +g.opts.win;
        if (ps.length) {
          for (const p of ps) u[`scores/${p}`] = (S.scores?.[p] || 0) + v;
          ng.settled = Object.fromEntries(ps.map((p) => [p, v])); ng.best = b.map((x) => x.name).join('・');
          u['game/award'] = { key: db.key(), at: db.TS, pts: v, note: `数字ならべ ${ng.best}の勝ち`.slice(0, 40), pids: Object.fromEntries(ps.map((p) => [p, true])) };
        }
      }
      ng.done = null;
      u[`game/${P[k].g}`] = clean(ng);
      await db.update('', u);
      DONE.clear();
      return true;
    } catch (e) { console.error(e); toast('進められませんでした: ' + e.message); return false; } finally { busy = false; }
  }
  const clean = (o) => JSON.parse(JSON.stringify(o, (key, v) => (v === undefined ? null : v)));

  // ---- 自動の司会（driver の端末で。全員そろって3秒、または時間切れで次へ）
  function drive() {
    if (!c.isDriver() || busy) return;
    const now = db.now();
    for (const k of ['word', 'num']) {
      const g = gOf(k); if (!live(g) || K[k].key !== g.key) continue;
      const x = X(k); const actors = wList(g);
      // だれが済ませたか（中身は出さない）を、大画面とスマホのために書き写す
      const picks = k === 'num' && g.phase === 'rank' ? numPicks(g, x) : null;
      const done = g.actKey ? Object.fromEntries(actors.filter((u) => (picks ? picks[u] : x.act(u) != null && x.act(u) !== '')).map((u) => [u, true])) : {};
      if (JSON.stringify(sortObj(done)) !== JSON.stringify(sortObj(g.done || {})) && now - lastBoard > 600) { lastBoard = now; db.set(`game/${P[k].g}/done`, Object.keys(done).length ? done : null); return; }
      // 数字ならべの順位表：答え（本人しか読めない）を、みんなが見られる board に書き写す
      if (picks) {
        const want = picks;
        if (JSON.stringify(sortObj(want)) !== JSON.stringify(sortObj(g.board || {})) && now - lastBoard > 600) { lastBoard = now; db.set('game/nm/board', Object.keys(want).length ? want : null); return; }
      }
      if (!g.opts?.auto) continue;
      const sk = `${g.key}:${g.step || 0}`;
      const all = !!g.actKey && actors.length > 0 && actors.every((u) => done[u]);
      if (all && !DONE.has(sk)) DONE.set(sk, now);
      if (!all) DONE.delete(sk);
      const ready = all && now - DONE.get(sk) >= 3000;
      const timeUp = !!g.endsAt && now >= g.endsAt + 1000;
      const fn = gAutoFn(g, ready, timeUp);
      if (fn) { step(k, fn); return; }
    }
  }
  const sortObj = (o) => Object.keys(o).sort().map((x) => [x, o[x]]);

  // ---- 1つ前の場面に戻す（最大5回）。戻した場面のあいだに出た答えは消す（残すと、すぐ同じように進んでしまうため）
  async function undoStep(k) {
    const g = gOf(k); const L = gArr(undo[k]); const e = L[L.length - 1];
    if (!g?.key || !e) return toast('戻せる場面がありません');
    if (g.settled) return toast('点を配ったあとは戻せません');
    const prev = JSON.parse(e.g); if (prev.key !== g.key) return toast('戻せる場面がありません');
    const now = db.now();
    const ng = { ...prev, step: (g.step || 0) + 1, done: null, log: [...gArr(prev.log), { t: now, text: '司会が1つ前の場面に戻しました。' }] };
    if (e.rem != null) { ng.endsAt = now + Math.max(e.rem, 30000); ng.paused = null; } // 戻した直後に時間切れで進まないよう、少なくとも30秒
    const u = { [`game/${P[k].g}`]: clean(ng), [`wnUndo/${k}`]: L.slice(0, -1).length ? L.slice(0, -1) : null };
    if (e.sec) for (const [p, v] of Object.entries(JSON.parse(e.sec))) u[`${P[k].sec}/${g.key}/${p}`] = v;
    for (const [p, a] of Object.entries(K[k].acts)) if ((a?.at || 0) >= e.at - 500) u[`${P[k].act}/${g.key}/${p}`] = null;
    await db.update('', u); DONE.clear(); toast('1つ前の場面に戻しました');
  }
  // 残り時間を足す・止める・再開
  async function addTime(k, ms) {
    const g = gOf(k); if (!live(g)) return;
    if (g.paused != null) return db.set(`game/${P[k].g}/paused`, g.paused + ms);
    await db.set(`game/${P[k].g}/endsAt`, (g.endsAt && g.endsAt > db.now() ? g.endsAt : db.now()) + ms);
  }
  async function pause(k) {
    const g = gOf(k); if (!live(g)) return;
    if (g.paused != null) return db.update(`game/${P[k].g}`, { endsAt: db.now() + g.paused, paused: null });
    if (!g.endsAt) return;
    await db.update(`game/${P[k].g}`, { paused: Math.max(0, g.endsAt - db.now()), endsAt: null });
  }

  // ---- 始める
  const people = () => c.claimed();
  // チームごとに遊ぶとき。チームに入っていない人は遊ぶ人から外れる
  //   ワード人狼（opt の tmode）：unit＝1チームを1人として扱い、話し合いは全体（はしの指示。既定）／split＝チームの中だけで遊ぶ／solo＝チームに関係なく1人ずつ
  const wMode = () => { const m = opt('word').tmode; return teamOn(S.game?.teams) ? (['split', 'solo'].includes(m) ? m : 'unit') : 'solo'; };
  const byTeam = (k) => teamOn(S.game?.teams) && (k === 'word' ? wMode() === 'split' : opt(k).team !== false);
  const byUnit = (k) => k === 'word' && wMode() === 'unit';
  // 遊ぶチーム（opt の toff＝遊ばないチームの番号）。数字ならべだけ（ワード人狼はチームごとに少数派を振り分けて、同時に遊ぶ形だけにする。はしの指示）。null＝しぼっていない
  const playTeams = (k) => { const T = S.game?.teams; if (k !== 'num' || !teamOn(T)) return null; const all = Array.from({ length: T.n || 2 }, (_, i) => i); const on = all.filter((i) => !(opt(k).toff || []).includes(i)); return on.length < all.length ? on : null; };
  const players = (k) => { const off = offSet(); const pt = playTeams(k); const M = S.game?.teams?.members || {}; return people().filter((p) => !off.has(p) && (pt ? pt.includes(M[p]) : !(byTeam(k) || byUnit(k)) || M[p] != null)); };
  const teamMap = (k, ps) => { if (!byTeam(k) || playTeams(k)?.length === 1) return null; const T = S.game.teams; // 1チームだけなら、ふつうの（1つのテーブルの）ゲーム
    const of = Object.fromEntries(ps.map((p) => [p, T.members[p]])); return { of, n: Object.fromEntries([...new Set(Object.values(of))].sort().map((t) => [`t${t}`, teamName(T, t)])) }; };
  const mapOf = (ps) => { const T = S.game.teams; const of = Object.fromEntries(ps.map((p) => [p, T.members[p]])); return { of, n: Object.fromEntries([...new Set(Object.values(of))].sort().map((t) => [`t${t}`, teamName(T, t)])) }; };
  // 画面をチームごとに分けて並べる
  const each = (g, fn) => (g.tm ? wnTeams(g).map((x) => { const h = fn(subG(g, x.t)); return h ? `<div class="wn-team" data-t="${x.t}"><h3>${esc(x.name)}</h3>${h}</div>` : ''; }).join('') : fn(g));
  function startErr(k, o, n, ps = null) {
    const tm = ps && teamMap(k, ps); if (ps && playTeams(k)?.length === 0) return '遊ぶチームを選んでください';
    if (ps && byUnit(k)) { // 1チーム＝1人
      const u = ps.length ? unitList({ players: ps, tu: mapOf(ps) }).length : 0;
      if (u < UNIT_MIN) return `1チームを1人として遊ぶには、${UNIT_MIN}チーム以上いります（いま ${u}チーム）。チーム数を増やすか、上の「遊び方」を変えてください`;
      if (o.minorT * 2 >= u) return '少数派のチームは、全体の半分より少なくしてください'; n = WORD_MIN; o = { ...o, minority: 1 };
    }
    if (tm) { if (!ps.length) return 'ログインしている人が、まだどのチームにもいません'; for (const x of wnTeams({ tm, players: ps })) { const e = startErr(k, o, x.ps.length); if (e) return `${x.name}：${e}`; } return null; }
    const min = k === 'word' ? WORD_MIN : NUM_MIN;
    if (n < min) return `${G_LABEL[k]}は${min}人以上で遊べます（いま ${n}人）`;
    if (k === 'word' && o.minority * 2 >= n) return '少数派は、遊ぶ人の半分より少なくしてください';
    if (k === 'word' && o.mode === 'pick' && (!form.word.a.trim() || !form.word.b.trim() || form.word.a.trim() === form.word.b.trim())) return '多数派の言葉・少数派の言葉を、2つとも（違う言葉で）入れてください。決めない場合は「ランダム」を選んでください';
    return null;
  }
  async function start(k) {
    const ps = players(k); const o = opt(k); const tm = teamMap(k, ps);
    const e = startErr(k, o, ps.length, ps); if (e) return toast(e);
    const g = gOf(k); if (live(g) && !confirm(`いまの${G_LABEL[k]}をやめて配り直しますか？`)) return;
    const x = { now: db.now(), name };
    let r;
    if (k === 'word') {
      const pair = o.mode === 'pick' ? [form.word.a.trim().slice(0, 30), form.word.b.trim().slice(0, 30)] : null;
      const opts = { auto: o.auto, minority: byUnit(k) ? +o.minorT : +o.minority, talkMin: +o.talkMin, voteSec: +o.voteSec, runoff: o.runoff, tie: o.tie, guess: o.guess, guessSec: +o.guessSec, pairFlip: o.pairFlip, topicOn: o.topicOn, topic: form.word.topic.trim().slice(0, 80), win: +o.win, lose: +o.lose };
      r = wwStart(ps, opts, pair, x, customPairs(), tm, byUnit(k) ? mapOf(ps) : null); // 決めた言葉（pair）は game に残さない（参加者に読まれないように）
    } else {
      const opts = { auto: o.auto, limitMin: +o.limitMin, max: +o.max, theme: form.num.theme.trim().slice(0, 80), rounds: +o.rounds, gapSec: +o.gapSec, rank: o.rank, rankSec: +o.rankSec };
      opts.win = tm ? +o.win : 0; r = nmStart(ps, opts, x, tm);
    }
    const pt = playTeams(k); if (pt) r.up.tname = pt.map((i) => teamName(S.game.teams, i)).join('・'); // 大画面に「どのチームの番か」を出す
    const key = db.key();
    const u = { [`game/${P[k].g}`]: clean({ ...r.up, key, at: db.now() }), 'game/driver': db.uid, 'game/mode': k, [`wnUndo/${k}`]: null };
    if (g?.key) { u[`${P[k].sec}/${g.key}`] = null; u[`${P[k].act}/${g.key}`] = null; }
    for (const [p, v] of Object.entries(r.sec)) u[`${P[k].sec}/${key}/${p}`] = v;
    for (const p of ps) u[`game/assign/${p}`] = k;
    await db.update('', u);
    form.word = { a: '', b: '', topic: '' }; form.num = { theme: '' };
    toast('配りました');
  }
  async function clear(k) {
    const g = gOf(k); if (!g?.key) return;
    if (live(g) && !confirm(`${G_LABEL[k]}をここで片付けますか？（答えは出さずに終わる）`)) return;
    const u = { [`game/${P[k].g}`]: null, [`${P[k].sec}/${g.key}`]: null, [`${P[k].act}/${g.key}`]: null, [`wnUndo/${k}`]: null };
    for (const p of gArr(g.players)) if (S.game?.assign?.[p] === k) u[`game/assign/${p}`] = null;
    await db.update('', u);
  }

  // ---- 司会の画面
  const sel = (id, list, v, unit = '') => `<select data-wn-opt="${id}">${list.map((x) => { const [val, t] = Array.isArray(x) ? x : [x, `${x}${unit}`]; return `<option value="${val}" ${String(val) === String(v) ? 'selected' : ''}>${t}</option>`; }).join('')}</select>`;
  const tog = (id, v) => `<input type="checkbox" data-wn-opt="${id}" ${v ? 'checked' : ''}>`;
  const field = (label, ctl) => `<label class="wn-f"><span>${label}</span>${ctl}</label>`;
  function setupHTML(k) {
    const o = opt(k); const off = offSet(); const ppl = people(); const ps = players(k); const T = S.game?.teams; const bt = byTeam(k); const pt = playTeams(k); const inT = (i) => !pt || pt.includes(i); const one = pt?.length === 1; const un = byUnit(k); const list = pt || bt || un; // list＝チームごとに名前を並べる
    const err = startErr(k, o, ps.length, ps);
    const chip = (p) => `<button class="chip ${off.has(p) ? '' : 'on'}" data-act="wn-pp" data-pid="${p}">${esc(c.nameOf(p))}</button>`; const noT = list ? ppl.filter((p) => T.members?.[p] == null) : [];
    const teamBox = teamOn(T) ? `<div class="wn-grp">${k === 'num' ? `<div class="wn-gh">遊ぶチーム<small>タップで外す・入れる</small></div><div class="seg">${Array.from({ length: T.n || 2 }, (_, i) => `<button class="btn sm ${inT(i) ? 'on' : ''}" aria-pressed="${inT(i)}" data-act="wn-team" data-k="${k}" data-t="${i}">${esc(teamName(T, i))}</button>`).join('')}</div>` : ''}${pt ? `<p class="hint">${one ? `${esc(teamName(T, pt[0]))}だけで1つのテーブルで遊びます。` : ''}選んでいないチームの人のスマホは、今の画面のままです。</p>` : ''}${k === 'word' ? field('遊び方', sel('tmode', [['unit', '1チーム＝1人'], ['split', 'チームの中だけ'], ['solo', '1人ずつ']], wMode())) + (un ? '<p class="hint">チームごとに同じお題を配ります。少数派のチーム（人狼）だけ、ちがうお題です。話し合いは全体で、投票はチームで1票（チームの中でいちばん多かった票）。点は、勝ったチームの全員に入ります。</p>' : '') : one ? '' : field('チームごとに分かれて遊ぶ', tog('team', bt))}${bt && !one && k === 'num' ? field('いちばん当たったチームの全員に', sel('win', [[0, 'なし'], [30, '+30点'], [50, '+50点'], [100, '+100点'], [200, '+200点']], o.win)) : ''}
      ${bt && !one ? `<p class="hint">${k === 'word' ? 'チームの中だけで話して投票します。少数派の人数は1チームあたり。言葉は全チーム同じ組です。' : 'チームごとに数字を配り、チームの中だけで並びます。お題と時間は全チーム共通です。順位表を埋める設定のとき、正解の割合で勝ちを決めます。'}</p>` : ''}</div>` : '';
    const pick = `<div class="wn-grp"><div class="wn-gh"><small>タップで外す・入れる</small></div>${list ? Array.from({ length: T.n || 2 }, (_, i) => { if (!inT(i)) return ''; const m = ppl.filter((p) => T.members?.[p] === i); return `<h3 class="wn-th">${esc(teamName(T, i))}（${m.filter((p) => !off.has(p)).length}人）</h3><div class="chips">${m.map(chip).join('') || '<span class="muted">まだだれもログインしていません</span>'}</div>`; }).join('') + (noT.length ? `<p class="muted">チームなしで遊ばない人：${noT.map((p) => esc(c.nameOf(p))).join('・')}</p>` : '') : ''}<div class="chips">${list ? '' : ppl.map(chip).join('') || '<span class="muted">ログインしている人がまだいません</span>'}</div>
      <div class="row gap"><button class="btn sm ghost" data-act="wn-pp-all">全員を入れる</button></div></div>`;
    let body;
    if (k === 'word') {
      body = `<div class="wn-grp"><div class="wn-gh">設定</div>
        ${field('司会を自動で進行する', tog('auto', o.auto))}${un ? field('少数派のチーム数', sel('minorT', [1, 2], o.minorT, 'チーム')) : field('少数派の人数', sel('minority', [1, 2, 3], o.minority, '人'))}${field('話し合いの時間', sel('talkMin', [1, 2, 3, 4, 5, 7, 10], o.talkMin, '分'))}${field('投票の時間', sel('voteSec', [20, 30, 45, 60, 90, 120], o.voteSec, '秒'))}
        ${field('同じ票数なら決選投票をする', tog('runoff', o.runoff))}${field('それでも決まらないとき', sel('tie', [['minor', '少数派の勝ち'], ['lottery', 'くじで1人を選ぶ']], o.tie))}
        ${field('少数派が当てられたら、多数派のお題を当てて逆転できる', tog('guess', o.guess))}${field('お題を当てる時間', sel('guessSec', [20, 30, 45, 60, 90], o.guessSec, '秒'))}
        ${field('勝った人に', sel('win', [[0, 'なし'], [30, '+30点'], [50, '+50点'], [100, '+100点'], [200, '+200点']], o.win))}${field('負けた人から', sel('lose', [[0, 'なし'], [30, '−30点'], [50, '−50点'], [100, '−100点']], o.lose))}
        <p class="hint">逆転のお題当ては、ひらがな・カタカナ・大文字小文字の違いを区別せずに判定します。点は終わったときに1回だけ配ります。</p></div>
        <div class="wn-grp"><div class="wn-gh">配る言葉（お題）</div>
        <div class="seg"><button class="btn sm ${o.mode === 'random' ? 'on' : ''}" data-act="wn-wmode" data-v="random">ランダム（用意した組）</button><button class="btn sm ${o.mode === 'pick' ? 'on' : ''}" data-act="wn-wmode" data-v="pick">自分で決める</button></div>
        ${o.mode === 'pick' ? `${field('多数派の言葉', `<input data-wn-form="word.a" maxlength="30" placeholder="例：うどん" value="${esc(form.word.a)}">`)}${field('少数派の言葉', `<input data-wn-form="word.b" maxlength="30" placeholder="例：そば" value="${esc(form.word.b)}">`)}
          ${field('どちらが少数派かはくじで決める', tog('pairFlip', o.pairFlip))}<button class="btn sm ghost" data-act="wn-fill">↻ 用意した組から入れる</button>` : ''}
        <p class="hint">お題は似ている2つの言葉です（例：うどん／そば）。「ランダム」では、用意した組（下の「言葉集」）から選び、どちらが少数派になるかもくじで決めます。「自分で決める」では、入れたとおりに多数派・少数派へ配ります（「くじで決める」をオンにすると、どちらが少数派になるかだけくじにします）。言葉は参加者に見られないように保存します。</p></div>
        ${bookHTML()}
        <div class="wn-grp"><div class="wn-gh">話題のお題</div>${field('テーブルの真ん中に話題のお題を出す', tog('topicOn', o.topicOn))}<input data-wn-form="word.topic" maxlength="80" placeholder="話題のお題（空欄なら、お題に関係する話題を自動で選びます）" value="${esc(form.word.topic)}">
        <p class="hint">オンにすると、全員のスマホのテーブルの真ん中と大画面に、話す話題を出します。空欄なら、配る言葉の種類（食べ物・場所・動物など）に合わせて、どちらの言葉でも答えられる話題を選びます（例：うどん／そば →「いつ食べたくなる？」）。ゲーム中も変えられます。</p></div>`;
    } else {
      body = `<div class="wn-grp"><div class="wn-gh">設定</div>
        ${field('司会を自動で進行する', tog('auto', o.auto))}${field('制限時間', sel('limitMin', [[0, 'なし'], [1, '1分'], [2, '2分'], [3, '3分'], [5, '5分'], [10, '10分'], [15, '15分'], [20, '20分']], o.limitMin))}
        ${field('配る数字の範囲', sel('max', [[50, '1〜50'], [100, '1〜100'], [200, '1〜200'], [1000, '1〜1000']], o.max))}${field('遊ぶ回数', sel('rounds', [1, 2, 3, 4, 5, 6, 8, 10], o.rounds, '回'))}
        ${field('最後にみんなで順位表を埋める（正解・不正解を出す）', tog('rank', o.rank))}${field('順位表を埋める時間', sel('rankSec', [30, 45, 60, 90, 120, 180], o.rankSec, '秒'))}
        ${field('答え合わせのあと、次の回までの時間', sel('gapSec', [5, 10, 15, 20, 30, 60], o.gapSec, '秒'))}
        <input data-wn-form="num.theme" maxlength="80" placeholder="お題（空欄の場合は自動で選びます。例：人気の食べ物）" value="${esc(form.num.theme)}">
        <details class="qjump" data-keep="wnthemes"><summary>用意したお題（${NUM_THEMES.length}）</summary><div class="chips">${NUM_THEMES.map((t) => `<button class="chip" data-act="wn-theme" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></details>
        <p class="hint">数字を、重ならないように1人に1つずつ配ります。自動の司会がオンのときは、制限時間になると次へ進みます。「みんなで順位表を埋める」がオンのときは、話し合いのあと、全員のスマホに同じ順位表（1番目＝いちばん小さい）が出ます。一人ずつ自分が入る段をタップして埋め（ほかの人がどこに入ったかも見えます）、答え合わせで一人ずつ正解（○）・不正解（×）を出します。1つの段には1人しか入れません（自分の段をもう一度押すと外れるので、入れ替えもできます）。全員が入ったあとも、時間までは話し合って動かせます。時間になると答え合わせへ進みます（早く締め切るときは「締め切って答え合わせ」）。遊ぶ回数を2回以上にすると、答え合わせのあと新しい数字を配り直して続けます（2回目からのお題は、まだ使っていないものから自動で選びます。自動の司会がオフのときは「次の回へ」で進めます）。</p></div>`;
    }
    // 初期の設定のまま始められるので、始めるボタンを上に。遊ぶ人と設定は開いて直す
    const sum = k === 'word' ? `話し合い${o.talkMin}分・投票${o.voteSec}秒・言葉は${o.mode === 'pick' ? '自分で決める' : 'ランダム'}` : `${+o.limitMin ? `${o.limitMin}分` : '時間制限なし'}・1〜${o.max}・${o.rounds}回`;
    return `<p class="hint">${G_DESC[k]}</p>${teamBox}
      <p class="wn-err ${err ? 'bad' : ''}">${esc(err || `${ps.length}人で遊びます。`)}</p>
      <button class="btn primary big" data-act="wn-start" data-k="${k}" ${err ? 'disabled' : ''}>配って始める</button>
      <details class="qjump wn-fold" data-keep="wnppl-${k}"><summary>遊ぶ人（${ps.length}人）</summary>${pick}</details>
      <details class="qjump wn-fold" data-keep="wnset-${k}" ${k === 'word' && o.mode === 'pick' && err ? 'open' : ''}><summary>設定<small>${esc(sum)}</small></summary>${body}</details>`;
  }
  let bookQ = '';
  function bookHTML() {
    const cu = Object.entries(custom).filter(([, x]) => x?.a && x?.b);
    const all = [...WORD_PAIRS.map((p) => ({ p })), ...cu.map(([id, x]) => ({ p: [x.a, x.b], id }))];
    const q = bookQ.trim(); const L = q ? all.filter((x) => x.p.join('／').includes(q)) : all;
    return `<details class="qjump wn-book" data-keep="wnbook"><summary>ワード人狼の言葉集を見る・足す（${all.length}組${cu.length ? `・足した組 ${cu.length}` : ''}）</summary>
      <div class="row gap wrap"><input id="wnBookA" maxlength="30" placeholder="多数派の言葉"><input id="wnBookB" maxlength="30" placeholder="少数派の言葉"><button class="btn sm" data-act="wn-book-add">足す</button></div>
      <input id="wnBookQ" placeholder="絞り込み" value="${esc(bookQ)}">
      <div class="wn-pairs">${L.map((x) => `<span class="wn-pair ${x.id ? 'mine' : ''}">${esc(x.p[0])}／${esc(x.p[1])}${x.id ? `<button class="wn-x" data-act="wn-book-del" data-id="${x.id}" aria-label="消す">×</button>` : ''}</span>`).join('')}</div>
      <p class="hint">はじめからある組と、足した組から選びます。足した組は司会だけが読める場所に保存します。</p></details>`;
  }
  function progressHTML(k, g) {
    if (!live(g) || !g.actKey) return '';
    const x = X(k); const acts = wList(g); const picks = g.phase === 'rank' ? numPicks(g, x) : null;
    const label = g.phase === 'guess' ? 'お題当て' : g.phase === 'rank' ? '順位の回答' : String(g.actKey).endsWith('b') ? '決選投票' : '投票';
    const rows = acts.map((u) => { const t = picks ? picks[u] ?? null : x.act(u); const to = !t ? '' : g.phase === 'guess' ? `「${esc(t)}」` : g.phase === 'rank' ? `${t}番目` : `→ ${esc(x.name(t))}`;
      return `<span class="wn-pg ${t ? 'done' : ''}">${esc(name(u))}${t && (showAns || g.phase === 'rank') ? `<small>${to}</small>` : ''}</span>`; });
    const dn = acts.filter((u) => (picks ? picks[u] : x.act(u))); const yet = acts.filter((u) => !dn.includes(u));
    const uv = g.tu && g.phase === 'vote' && showAns ? `<p class="small">いまのチームの票：${unitVotes(g, x).map(([a, b]) => `${esc(x.name(a))} → ${b ? esc(x.name(b)) : '（まだ）'}`).join('　')}</p>` : '';
    return `<div class="wn-grp"><div class="wn-gh">${label}　<b>${dn.length}</b> / ${acts.length}人</div><div class="wn-pgs">${rows.join('')}</div>${uv}
      ${yet.length && yet.length <= 5 ? `<p class="muted small">まだの人：${yet.map((u) => esc(name(u))).join('・')}</p>` : ''}</div>`;
  }
  function secretsHTML(k, g) {
    if (!showAns || g.phase === 'ended') return '';
    if (g.tm) return each(g, (s) => secretsHTML(k, s));
    const ps = g.tu ? unitList(g).map((x) => x.ps[0]) : gArr(g.players); const nm = (u) => (g.tu ? unitName(g, name)(unitOf(g, u)) : name(u)); // チームで1人なら、チームごとに1行
    const v = (u) => (k === 'word' ? K[k].sec[u]?.word : K[k].sec[u]?.number) ?? '…';
    const order = k === 'num' ? [...ps].sort((a, b) => (K[k].sec[a]?.number ?? 0) - (K[k].sec[b]?.number ?? 0)) : ps;
    const cnt = k === 'word' ? gTop(ps.map(v)).counts : null; const minorW = cnt ? [...cnt].sort((a, b) => a[1] - b[1])[0]?.[0] : null;
    return `<div class="wx-card"><div class="wx-label">${k === 'word' ? 'みんなのお題（司会だけ）' : 'みんなの数字（小さい順・司会だけ）'}</div><div class="wx-rv">${order.map((u) => `<div class="wx-rv-row ${k === 'word' && v(u) === minorW ? 'hl' : ''}"><span>${esc(nm(u))}</span><b>${esc(String(v(u)))}${k === 'word' && v(u) === minorW ? '（少数派）' : ''}</b></div>`).join('')}</div></div>`;
  }
  // 進めるボタン：押したときに見えていた場面のままで、場面が変わって0.8秒たっているときだけ効かせる（2度押しで1つ余分に進むのを防ぐ）
  const seen = {};
  const sceneKey = (g) => `${g.key}:${g.step || 0}:${g.phase}:${g.round || 0}`;
  const canGo = (k, d) => { const g = gOf(k); return !!g?.key && (d.s == null || d.s === sceneKey(g)) && (seen[k]?.s !== sceneKey(g) || Date.now() - seen[k].at > 800); };
  function panel(k) {
    const g = gOf(k); if (g?.key && seen[k]?.s !== sceneKey(g)) seen[k] = { s: sceneKey(g), at: Date.now() };
    if (!g?.key) return `<div class="card"><h2>${G_LABEL[k]}</h2>${setupHTML(k)}</div>`;
    const btn = (label, act, cls = 'primary') => `<button class="btn ${cls}" data-act="${act}" data-k="${k}" data-s="${sceneKey(g)}">${label}</button>`;
    let next = '';
    if (k === 'word') next = g.phase === 'talk' ? btn('話し合いを終えて投票へ', 'wn-next') : g.phase === 'vote' ? btn('開票する', 'wn-next')
      : g.phase === 'guess' ? `${btn('締め切って判定する', 'wn-next')}${g.tm ? wnTeams(g).filter((x) => g.tr?.[`t${x.t}`]?.guess).map((x) => `<span class="wn-hm">${esc(x.name)} <button class="btn sm" data-act="wn-hit" data-k="word" data-t="${x.t}">当たり</button><button class="btn sm" data-act="wn-miss" data-k="word" data-t="${x.t}">はずれ</button></span>`).join('') : `${btn('当たりにする（逆転）', 'wn-hit', 'sm')}${btn('はずれにする', 'wn-miss', 'sm')}`}` : '';
    else next = g.phase === 'result' ? btn(`次の回へ（第${(g.round ?? 1) + 1}回）`, 'wn-next') : g.phase === 'play' && numRankOn(g) ? btn('順位表へ進む', 'wn-next') : g.phase === 'rank' ? btn('締め切って答え合わせ', 'wn-next')
      : live(g) ? btn(numRounds(g) > 1 ? `第${g.round ?? 1}回の答え合わせ` : '終了して答え合わせ', 'wn-next') : '';
    const L = gArr(undo[k]); const canUndo = L.length && !g.settled && JSON.parse(L[L.length - 1].g || '{}').key === g.key;
    const ctl = `<div class="wn-grp"><div class="wn-gh">場面の操作</div><div class="row wrap gap">
      <button class="btn sm" data-act="wn-undo" data-k="${k}" ${canUndo ? '' : 'disabled'}>◀ 1つ前の場面に戻す${canUndo ? `（${L.length}）` : ''}</button>
      ${live(g) ? `<button class="btn sm" data-act="wn-next" data-k="${k}" data-s="${sceneKey(g)}">進める ▶</button>` : ''}</div>
      ${live(g) && (g.endsAt || g.paused != null) ? `<div class="row wrap gap"><button class="btn sm" data-act="wn-time" data-k="${k}" data-ms="10000">+10秒</button><button class="btn sm" data-act="wn-time" data-k="${k}" data-ms="30000">+30秒</button><button class="btn sm" data-act="wn-time" data-k="${k}" data-ms="60000">+1分</button><button class="btn sm" data-act="wn-pause" data-k="${k}">${g.paused != null ? '再開' : 'タイマーを止める'}</button></div>` : ''}
      ${live(g) ? `<button class="btn sm ghost" data-act="wn-force" data-k="${k}">ここで終える（答えを公開）</button>` : ''}
      <p class="hint">戻すと、その場面の投票・回答はやり直し（最大5回。点を配ったあとは戻せない）。</p></div>`;
    const topic = k === 'word' && live(g) ? `<div class="wn-grp"><div class="wn-gh">話題のお題</div><p class="wn-topic">${g.topic ? esc(g.topic) : '<span class="muted">出していない</span>'}</p>
      <div class="row gap wrap"><button class="btn sm" data-act="wn-topic-rnd">↻ ランダムで変える</button><input id="wnTopicIn" maxlength="80" placeholder="入力して変える"><button class="btn sm" data-act="wn-topic-set">変える</button>${g.topic ? '<button class="btn sm ghost" data-act="wn-topic-off">消す</button>' : ''}</div></div>` : '';
    const nb = k === 'num' && g.phase === 'rank' ? `<div class="wn-grp"><div class="wn-gh">みんなの順位表（小さい順）</div>${each(g, (s) => boardHTML(s, numPicks(g, X(k)), name))}</div>` : '';
    const settled = g.settled ? `<p class="muted">点：${Object.entries(g.settled).map(([p, v]) => `${esc(name(p))} ${v > 0 ? '+' : ''}${v}`).join('・')}</p>` : '';
    const log = `<details class="qjump wn-log" data-keep="wnlog"><summary>進行のログ（${gArr(g.log).length}）</summary><ol>${gArr(g.log).map((l) => `<li>${esc(l.text)}${l.detail ? `<pre>${esc(l.detail)}</pre>` : ''}</li>`).join('')}</ol></details>`;
    return `<div class="card wn-panel"><div class="qhead"><span class="qno">${G_LABEL[k]}</span><span class="phase">${esc(gPhaseText(g))}</span>${timeHTML(g, db.now())}</div>
      <p class="qtext">${esc(gPrompt(g, name))}</p>${c.destBar(k)}${c.driverNote()}
      ${g.opts?.auto && live(g) ? '<p class="hint">自動の司会がオン：全員がそろうか時間切れで次へ進みます（この端末を開いたままにしてね）。</p>' : ''}
      <div class="row wrap gap">${live(g) ? `${next}<button class="btn sm ${showAns ? 'on' : ''}" data-act="wn-ans">${showAns ? '答えを隠す' : '答えを見る'}</button>` : btn('もう一度遊ぶ（設定へ）', 'wn-again')}</div>
      ${topic}${progressHTML(k, g)}${nb}${secretsHTML(k, g)}${each(g, (s) => (g.tm && s.result && g.phase === 'ended' ? `<p class="wn-tr">${esc(s.result.text)}</p>` : '') + revealHTML(s, name) + histHTML(s, name))}${settled}${ctl}${log}
      <div class="row wrap gap"><button class="btn sm ghost" data-act="wn-clear" data-k="${k}">${G_LABEL[k]}を片付ける（みんな元の画面へ）</button></div></div>`;
  }
  // 参加者の状況の一覧
  function status(k) {
    const g = gOf(k); if (!g?.key) return null;
    const ps = gArr(g.players); const x = X(k); const picks = k === 'num' && g.phase === 'rank' ? numPicks(g, x) : null; const mi = new Set(gArr(g.minors));
    return { title: `${G_LABEL[k]}の状況`, sum: `${esc(gPhaseText(g))}　遊ぶ人 <b>${ps.length}</b>`,
      cell: (r) => {
        if (!ps.includes(r.pid)) return { cls: 'off', v: '参加なし' };
        if (g.phase === 'ended' || g.phase === 'result') { const v = g.reveal?.[r.pid]; const j = g.judge?.[r.pid]; return { cls: mi.has(r.pid) ? 'now' : j ? (j.guess === j.pos ? 'good' : 'bad') : 'done', v: `${v ?? ''}${mi.has(r.pid) ? '（少数派）' : ''}${j ? ` ${j.guess === j.pos ? '○' : '×'}` : ''}` }; }
        if (!g.actKey || !g.actors?.[r.pid]) return { cls: 'done', v: showAns ? String((k === 'word' ? x.sec(r.pid)?.word : x.sec(r.pid)?.number) ?? '') : '参加中' };
        const t = picks ? picks[r.pid] : x.act(r.pid);
        return t ? { cls: 'good', v: g.phase === 'rank' ? `${t}番目` : '済み' } : { cls: '', v: 'まだ' };
      } };
  }
  // ボタン
  async function act(a, d) {
    const k = d.k || (S.game?.mode === 'num' ? 'num' : 'word');
    switch (a) {
      case 'wn-pp': { const s = offSet(); if (s.has(d.pid)) s.delete(d.pid); else s.add(d.pid); localStorage.setItem('wnOff', JSON.stringify([...s])); c.render(); return true; }
      case 'wn-team': { const T = S.game?.teams; const n = T?.n || 2; const i = +d.t; const off = new Set((opt(d.k).toff || []).filter((x) => x < n)); if (off.has(i)) off.delete(i); else off.add(i); setOpt(d.k, { toff: [...off] }); c.render(); return true; }
      case 'wn-pp-all': localStorage.setItem('wnOff', '[]'); c.render(); return true;
      case 'wn-wmode': setOpt('word', { mode: d.v }); c.render(); return true;
      case 'wn-fill': { const [x, y] = gPick([...WORD_PAIRS, ...customPairs()]); form.word.a = x; form.word.b = y; c.render(); return true; }
      case 'wn-theme': form.num.theme = d.t; c.render(); return true;
      case 'wn-book-add': { const x = document.getElementById('wnBookA')?.value.trim().slice(0, 30); const y = document.getElementById('wnBookB')?.value.trim().slice(0, 30); if (!x || !y || x === y) { toast('違う2つの言葉を入れてね'); return true; } await db.set(`wnWords/word/${db.key()}`, { a: x, b: y }); toast('足しました'); return true; }
      case 'wn-book-del': await db.set(`wnWords/word/${d.id}`, null); return true;
      case 'wn-start': await start(d.k); return true;
      case 'wn-next': { if (!canGo(k, d)) return true; const g = gOf(k); const fn = g && gForwardFn(g); if (fn) await step(k, fn); return true; }
      case 'wn-hit': if (!canGo('word', d)) return true; await step('word', wwGuessEnd, true, d.t != null ? +d.t : null); return true;
      case 'wn-miss': if (!canGo('word', d)) return true; await step('word', wwGuessEnd, false, d.t != null ? +d.t : null); return true;
      case 'wn-force': if (confirm('ここで終えて答えを公開しますか？')) await step(k, gForceEnd); return true;
      case 'wn-undo': await undoStep(k); return true;
      case 'wn-time': await addTime(k, +d.ms); return true;
      case 'wn-pause': await pause(k); return true;
      case 'wn-ans': showAns = !showAns; c.render(); return true;
      case 'wn-again': { const g = gOf(k); if (!g?.key || !canGo(k, d)) return true; await db.update('', { [`game/${P[k].g}`]: null, [`${P[k].sec}/${g.key}`]: null, [`${P[k].act}/${g.key}`]: null, [`wnUndo/${k}`]: null }); return true; }
      case 'wn-clear': await clear(k); return true;
      case 'wn-topic-rnd': { const g = gOf('word'); await db.set('game/ww/topic', wordTopicPick(g.topicCat ?? 'any', g.topic)); return true; }
      case 'wn-topic-set': { const t = document.getElementById('wnTopicIn')?.value.trim().slice(0, 80); if (t) await db.set('game/ww/topic', t); return true; }
      case 'wn-topic-off': await db.set('game/ww/topic', null); return true;
      default: return false;
    }
  }
  document.addEventListener('change', (e) => {
    const t = e.target; const id = t.dataset?.wnOpt; if (!id) return;
    const k = t.closest('[data-wn-kind]')?.dataset.wnKind; if (!k) return;
    setOpt(k, { [id]: t.type === 'checkbox' ? t.checked : t.value }); c.render();
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset?.wnForm) { const [a, b] = t.dataset.wnForm.split('.'); form[a][b] = t.value; const k = a; const el = document.querySelector(`[data-wn-kind="${k}"] .wn-err`); const err = startErr(k, opt(k), players().length); if (el) { el.textContent = err || `${players().length}人で遊びます。`; el.classList.toggle('bad', !!err); } const b2 = document.querySelector(`[data-wn-kind="${k}"] [data-act="wn-start"]`); if (b2) b2.disabled = !!err; }
    if (t.id === 'wnBookQ') { bookQ = t.value; const q = bookQ.trim(); for (const el of document.querySelectorAll('.wn-pair')) el.hidden = !!q && !el.textContent.includes(q); }
  });
  // 入力中は描き直さない（打っている文字が消えないように）
  const editing = () => { const a = document.activeElement; return !!a?.closest?.('.wn-panel, [data-wn-kind]') && (a.matches('input[type=text], input:not([type]), textarea')); };
  // 止まっている driver の代わりに、ほかの司会端末が引き取る目安（全員そろったのに進まない・時間切れを大きく過ぎた）
  function stalled() {
    const now = db.now();
    for (const k of ['word', 'num']) { const g = gOf(k); if (live(g) && g.opts?.auto && g.endsAt && now - g.endsAt > 8000) return true; }
    return false;
  }
  return { panel: (k) => `<div data-wn-kind="${k}">${panel(k)}</div>`, status, drive, watch, act, editing, stalled };
}
