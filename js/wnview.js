// ワード人狼・数字ならべの表示（スマホ・大画面・司会で共通の部品）。27旅行のアプリの画面に合わせている
import { esc } from './common.js?v=myce1vt4';
import { TEAM_COLORS } from './ui.js?v=myce1vt4';
import { nmBest, unitG, unitOf, unitName, wnTeams, subG, gArr, numRounds, numMax, gPhaseText, gPrompt, gPhaseShort, G_EN, G_LABEL } from './wn.js?v=myce1vt4';

// 残り時間（data-wn-ends をティッカーが書き換える）。止めている間は「停止中」
export function timeHTML(g, now) {
  if (g.paused != null) return `<b class="wx-time paused">停止中 ${fmt(g.paused)}</b>`;
  if (!g.endsAt) return '';
  return `<b class="wx-time ${g.endsAt - now <= 5000 ? 'urgent' : ''}" data-wn-ends="${g.endsAt}">${fmt(g.endsAt - now)}</b>`;
}
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function startWnTicker(nowFn) {
  setInterval(() => { const now = nowFn(); for (const el of document.querySelectorAll('[data-wn-ends]')) { const e = +el.dataset.wnEnds; el.textContent = fmt(e - now); el.classList.toggle('urgent', e - now <= 5000); } }, 250);
}
// 席は左 → 上 → 右に並べる（自分は下の札の場所）
export function seatPos(k, n) {
  if (n > 5) { const d = (2 * k) / (n - 1) - 1; return { x: 50 + d * 43, y: 58 - Math.sqrt(1 - d * d * 0.72) * 46 }; } // 人数が多いときは横を等間隔に（席の幅 --sw と合わせて重ならないように）
  const a = Math.PI * (1 + (k + 1) / (n + 1));
  return { x: 50 + Math.cos(a) * 44, y: 58 + Math.sin(a) * 46 };
}
// 大画面の席：13人からは円だと左右で重なるので、机を囲む四角に並べる（上・右・下・左の順に時計回り）
export function ringPos(k, n) {
  if (n <= 12) { const a = (Math.PI * 2 * k) / n - Math.PI / 2; return { x: 50 + Math.cos(a) * 42, y: 50 + Math.sin(a) * 40 }; }
  const side = n <= 22 ? 2 : 3; const top = Math.ceil((n - side * 2) / 2); const bot = n - side * 2 - top;
  const sy = (i) => 50 + (i - (side - 1) / 2) * (side === 2 ? 27 : 21);
  if (k < top) return { x: 6 + (88 * k) / (top - 1), y: 8 };
  if (k < top + side) return { x: 94, y: sy(k - top) };
  if (k < top + side + bot) return { x: 94 - (88 * (k - top - side)) / (bot - 1), y: 91 };
  return { x: 6, y: sy(side - 1 - (k - top - side - bot)) };
}
export const after = (list, me) => { const i = list.indexOf(me); return i < 0 ? [...list] : [...list.slice(i + 1), ...list.slice(0, i)]; };
const ox = (j) => (j ? `<i class="num-ox ${j.guess === j.pos ? 'ok' : 'ng'}">${j.guess === j.pos ? '○' : '×'}</i>` : '');

// 答え（終わったあとに全員へ公開）
export function revealHTML(g, name, me = null) {
  if (g.tu) return revealHTML(unitG(g), unitName(g, name), unitOf(g, me));
  if (!g.reveal) return '';
  if (g.kind === 'num' && g.judge) return compareHTML(g, g.judge, g.reveal, g.round, name, me);
  const minors = new Set(gArr(g.minors)); const ps = gArr(g.players);
  const order = g.kind === 'num' ? [...ps].sort((a, b) => (g.reveal[a] ?? 0) - (g.reveal[b] ?? 0)) : ps;
  return `<div class="wx-card"><div class="wx-label">${g.kind === 'num' ? 'みんなの数字（小さい順）' : 'みんなのお題'}</div><div class="wx-rv">${order.map((u) => `<div class="wx-rv-row ${minors.has(u) ? 'hl' : ''} ${u === me ? 'me' : ''}"><span>${esc(name(u))}</span><b>${esc(String(g.reveal[u] ?? '?'))}${minors.has(u) ? '（少数派）' : ''}</b></div>`).join('')}</div></div>`;
}
// 数字ならべの答え合わせ：左に「みんなの答え（順位表）」、右に「正解（数字の小さい順）」を同じ段で並べる
export function compareHTML(g, judge, nums, round, name, me = null) {
  const us = Object.keys(judge || {}); const n = us.length; const ansAt = {}; const truthAt = {};
  for (const u of us) { truthAt[judge[u].pos] = u; if (judge[u].guess) ansAt[judge[u].guess] = u; }
  const okN = us.filter((u) => judge[u].guess === judge[u].pos).length; const none = us.filter((u) => !judge[u].guess);
  const nm = (u) => `<span class="num-cmp-nm ${u === me ? 'me' : ''}">${esc(name(u))}</span>`;
  return `<div class="wx-card num-cmp-card"><div class="wx-label">答え合わせ${round && numRounds(g) > 1 ? `（${round}/${numRounds(g)}）` : ''} <small>正解 ${okN} / ${n}人</small></div>
    <div class="num-cmp"><div class="num-cmp-row head"><span>順</span><span>みんなの答え</span><span>正解</span><span></span></div>
    ${Array.from({ length: n }, (_, i) => { const pos = i + 1; const a = ansAt[pos]; const t = truthAt[pos]; const ok = !!a && a === t;
    return `<div class="num-cmp-row ${ok ? 'ok' : ''}"><b>${pos}</b><span class="num-cmp-a">${a ? nm(a) : '<small>—</small>'}</span><span class="num-cmp-t">${t ? `${nm(t)}<em>${nums?.[t] ?? '?'}</em>` : '?'}</span><i class="num-ox ${ok ? 'ok' : 'ng'}">${ok ? '○' : '×'}</i></div>`; }).join('')}</div>
    ${none.length ? `<p class="num-cmp-none">回答なし：${none.map((u) => esc(name(u))).join('・')}</p>` : ''}</div>`;
}
// これまでの回（いま答え合わせ中の回は上に出るので除く）
export function histHTML(g, name) {
  if (g.kind !== 'num' || numRounds(g) < 2) return '';
  const past = gArr(g.hist).slice(0, g.reveal ? -1 : undefined);
  if (!past.length) return '';
  return `<div class="wx-card num-hist"><div class="wx-label">これまでの回</div><ol class="num-hist-list">${past.map((x) => `<li><div class="num-hist-h"><b>第${x.round}回</b><span>${esc(x.theme)}</span></div>
    <div class="num-hist-line">${Object.entries(x.nums || {}).sort((a, b) => a[1] - b[1]).map(([u, v]) => `<span><em>${v}</em>${esc(name(u))}${ox(x.judge?.[u])}</span>`).join('')}</div></li>`).join('')}</ol></div>`;
}
// 順位表。me があれば、空いている段を押すとその段に入る・自分の段をもう一度押すと外れる。なければ見るだけ
export function boardHTML(g, b, name, me = null, myPick = 0) {
  const ps = gArr(g.players); const n = ps.length;
  const rows = Array.from({ length: n }, (_, i) => {
    const pos = i + 1; const who = ps.filter((u) => b[u] === pos); const mine = !!me && b[me] === pos; const taken = who.length > 0 && !mine;
    const inner = `<b class="num-slot-n">${pos}</b><span class="num-slot-who">${who.length ? who.map((u) => `<i class="${u === me ? 'me' : ''}">${esc(name(u))}</i>`).join('') : `<small>${i === 0 ? 'いちばん小さい' : i === n - 1 ? 'いちばん大きい' : 'あき'}</small>`}</span>${mine ? '<small class="num-slot-x">外す</small>' : ''}`;
    return me ? `<button type="button" class="num-slot ${mine ? 'on' : ''} ${taken ? 'taken' : ''}" ${taken ? 'disabled' : ''} aria-pressed="${mine}" data-act="wn-slot" data-v="${mine ? 0 : pos}">${inner}</button>`
      : `<div class="num-slot ${who.length ? 'taken' : ''}">${inner}</div>`;
  }).join('');
  const lost = me && myPick > 0 && b[me] !== myPick ? ps.find((u) => u !== me && b[u] === myPick) : null;
  const left = ps.filter((u) => !b[u]);
  return `<div class="num-board"><div class="num-board-grid">${rows}</div>${lost ? `<p class="num-board-lost">${myPick}番目は${esc(name(lost))}さんが先に入りました</p>` : ''}
    <p class="num-board-left ${left.length ? '' : 'done'}">${left.length ? `まだ：${left.map((u) => esc(name(u))).join('・')}` : '全員OK'}</p></div>`;
}
// 真ん中（アイコンとお題・話題）
function hubHTML(g, shown, numCheck) {
  const ic = g.phase === 'ended' ? '★' : numCheck ? '✓' : g.kind === 'num' && g.phase === 'rank' ? '?' : g.kind === 'word' ? (g.phase === 'talk' ? '…' : g.phase === 'guess' ? '?' : '✋') : '#';
  let t;
  if (g.kind === 'num' && g.theme) { const m = /^(.+?)（(.+)）$/.exec(g.theme); t = `<div class="wx-hub-t"><small>THEME</small>${esc(m ? m[1] : g.theme)}${m && !shown ? `<span class="wx-hub-scale">${esc(m[2])}</span>` : ''}</div>`; }
  else if (g.kind === 'word' && g.phase === 'talk' && g.topic) t = `<div class="wx-hub-t wx-topic"><small>TALK ABOUT</small>${esc(g.topic)}</div>`;
  else t = `<div class="wx-hub-t">${esc(gPhaseShort(g).split(' · ').slice(1).join(' · '))}</div>`;
  return `<div class="wx-hub ph-${g.phase}"><div class="wx-hub-ic">${ic}</div>${t}</div>`;
}
const initial = (s) => [...(s || '?')][0];
const av = (g, u, name) => { const n = name(u) || '?'; return g.unit && /[A-Za-z0-9０-９Ａ-Ｚ]$/.test(n) ? n.at(-1) : initial(n); }; // 「チームA」は最後の文字で見分ける

// ---- スマホ。o = { me, sec, myAct（いまの回の自分の答え）, board, shown, name, now, player }
export function phoneHTML(raw, o) {
  const u0 = raw.tu ? unitOf(raw, o.me) : null; const g = raw.tu ? { ...unitG(raw), actors: raw.actors, team: raw.tu.n?.[u0], teamNo: raw.tu.of?.[o.me] } : raw; // 1チーム＝1人：席も投票先もチーム
  if (g.tm) return phoneHTML(subG(g, g.tm.of?.[o.me] ?? wnTeams(g)[0]?.t), o); // 自分のチームだけを出す
  const { me, sec, now } = o; const name = unitName(raw, o.name); const ps = gArr(g.players); const self = raw.tu ? u0 : me; // self＝席の上の自分（チームで1人なら自分のチーム）
  const live = g.phase !== 'ended';
  const numCheck = g.kind === 'num' && g.phase === 'result';
  const shown = o.shown || g.phase === 'ended' || numCheck;
  const player = gArr(raw.players).includes(me);
  const canPick = player && g.kind === 'word' && g.phase === 'vote' && !!g.actors?.[me];
  const mine = canPick ? o.myAct : null;
  const cands = canPick ? gArr(g.cands).filter((u) => u !== self) : [];
  const minors = new Set(gArr(g.minors));
  const seats = after(ps, self); const flat = seats.length > 8; // 9人以上は円に並べると名前が重なって押せないので、名前の表にする
  const seatHTML = seats.map((u, k) => {
    const pos = seatPos(k, seats.length); const jd = g.judge?.[u];
    const rv = (g.phase === 'ended' || numCheck) && g.reveal?.[u] != null ? `<em class="wx-rv-tag">${esc(String(g.reveal[u]))}${minors.has(u) ? ' ★' : ''}${jd ? ` ${jd.guess === jd.pos ? '○' : '×'}` : ''}</em>` : '';
    const done = live && g.done?.[u] ? '<span class="wx-done">✓</span>' : '';
    const st = flat ? '' : `left:${pos.x}%;top:${pos.y}%`;
    if (canPick && cands.includes(u)) return `<button class="bb-seat wx-seat pick ${mine === u ? 'on' : ''}" style="${st}" data-act="wn-vote" data-pid="${u}" aria-pressed="${mine === u}"><span class="bb-av">${mine === u ? '✓' : esc(av(g, u, name))}</span><span class="bb-nm">${esc(name(u))}</span>${rv}</button>`;
    return `<div class="bb-seat wx-seat ${g.result?.voted === u && g.phase === 'ended' ? 'voted' : ''}" style="${st}"><span class="bb-av">${esc(av(g, u, name))}${done}</span><span class="bb-nm">${esc(name(u))}</span>${rv}</div>`;
  }).join('');
  // 自分の札（押すまで隠す）
  let card = '';
  if (player) {
    let body = '<p class="muted">…</p>';
    if (sec && g.kind === 'word') body = `<div class="wx-sc-en">YOUR WORD</div><div class="wx-big">${esc(sec.word)}</div><p class="wx-desc">${g.unit ? 'チーム全員が同じお題。少数派のチームかどうかはわからない' : '少数派かどうかは自分ではわからない'}</p>`;
    if (sec && g.kind === 'num') body = `<div class="wx-sc-en">YOUR NUMBER ・ 1–${numMax(g)}</div><div class="wx-big">${sec.number}</div>${g.theme ? `<p class="wx-desc">THEME ・ ${esc(g.theme)}</p>` : ''}`;
    const need = !shown && live && !o.flipN && !(canPick && g.kind === 'word');
    card = `<div class="wx-secret ${shown ? 'open' : 'covered'} ${o.flip ? (shown ? 'flip' : 'flip-back') : ''} ${need ? 'need' : ''}">
      ${shown ? body : `<button class="wx-reveal-btn" data-act="wn-show"><span class="wx-lock">●</span><span>${g.kind === 'word' ? 'タップでお題を見る' : 'タップで自分の数字を見る'}</span><small>周りに見られないように</small></button>`}
      ${shown && live && !numCheck ? '<button class="wx-hide" data-act="wn-hide">隠す</button>' : ''}</div>`;
  }
  // 操作
  let ops = '';
  if (player && g.kind === 'word' && g.phase === 'guess') {
    if (g.wait) ops += ''; else if (g.actors?.[me]) {
      const ans = o.myAct;
      ops += `<div class="wx-label2 ${ans ? '' : 'need'}">GUESS <small>多数派のお題を当てれば逆転</small></div><form class="wx-guess ${ans ? '' : 'need'}" data-form="wn-guess"><input name="t" maxlength="30" placeholder="多数派のお題" aria-label="多数派のお題" autocomplete="off"><button class="btn primary">GUESS</button></form>
        <p class="wx-note">${ans ? `✓「${esc(ans)}」 ・ 締切まで変更可` : g.unit ? 'あなたのチームは少数派でした' : 'あなたは少数派でした'}</p>`;
    } else ops += '<p class="wx-note">少数派がお題を当てています…</p>';
  }
  if (g.kind === 'num' && g.phase === 'rank') {
    const can = player && !!g.actors?.[me]; const at = o.board[me];
    ops += `<div class="wx-label2 ${can && !at ? 'need' : ''}">RANKING <small>小さい順</small></div>${boardHTML(g, o.board, name, can ? me : null, +o.myAct || 0)}
      ${can ? `<p class="wx-note ${at ? '' : 'need'}">${at ? `✓ ${at}番目 ・ 締切まで変更可` : '▲ 空いている段をタップ'}</p>` : ''}`;
  }
  if (numCheck && g.judge?.[me]) { const j = g.judge[me]; const ok = j.guess === j.pos;
    ops += `<div class="num-judge ${ok ? 'ok' : 'ng'}"><b>${ok ? '○ 正解' : '× 不正解'}</b><small>あなたは ${j.pos}番目（回答 ${j.guess ? `${j.guess}番目` : 'なし'}）</small></div>`; }
  if (canPick) ops += `<div class="wx-label2 ${mine ? '' : 'need'}">VOTE ▸ 少数派だと思う${g.unit ? 'チーム</div><p class="wx-note">チームの中でいちばん多い票が、チームの1票になる</p>' : '人</div>'}<p class="wx-note ${mine ? '' : 'need'}">${mine ? `✓ ${esc(name(mine))} ・ 締切まで変更可` : flat ? '▲ 上の表から名前をタップ' : g.unit ? '▲ 薄紫のチームをタップ' : '▲ 薄紫の人をタップ'}</p>`;
  if (!player) ops += '<p class="wx-note">観戦中（あなたは遊ぶ人に入っていません）</p>';
  // 終わったら GAME SET
  let set = '';
  if (g.phase === 'ended') {
    const wl = g.kind === 'word' && g.result?.winner && player ? (minors.has(self) === (g.result.winner === 'minor') ? 'WIN' : 'LOSE') : '';
    set = `<div class="wx-set ${wl === 'WIN' ? 'win' : wl === 'LOSE' ? 'lose' : ''}"><small>GAME SET</small>${wl ? `<b>${wl}</b>` : ''}<p>${esc(g.result?.text || '')}</p></div>${revealHTML(g, name, self)}${histHTML(g, name)}`;
  } else if (numCheck) set = revealHTML(g, name, me) + histHTML(g, name);
  return `<div class="bb wx wx-${g.kind}" data-phase="${g.phase}">
    <div class="wx-top"><b>${G_LABEL[g.kind]}</b><small>${g.team ? `<span class="tdot" style="--tc:${TEAM_COLORS[g.teamNo % 6]}"></span>${esc(g.team)}` : G_EN[g.kind]}</small><span class="wx-ph">${esc(gPhaseText(g))} ${timeHTML(g, now)}</span></div>
    <p class="wx-prompt">${esc(gPrompt(g, name))}</p>
    ${set}
    ${flat ? `<div class="wx-flat ${canPick && !mine ? 'need' : ''}">${hubHTML(g, shown, numCheck)}${g.kind === 'num' && g.phase === 'rank' ? '' : `<div class="wx-names">${seatHTML}</div>`}</div>` : `<div class="bb-round wx-round ${seats.length > 7 ? 'crowd' : ''} ${canPick && !mine ? 'need' : ''}" style="--sw:${(84 / (seats.length - 1 || 1)).toFixed(2)}%"><div class="bb-oval"></div>${seatHTML}${hubHTML(g, shown, numCheck)}</div>`}
    <div class="bb-me wx-me">${card}${ops}</div></div>`;
}

// 大画面（チームごと）：チームの枠を横に並べる。話し合い・投票は名前、順位表は段、終わったら答え
function teamScreenHTML(g, name, now) {
  const live = g.phase !== 'ended'; const T = wnTeams(g); const big = Math.max(...T.map((x) => x.ps.length));
  const best = !live && g.kind === 'num' && g.opts?.rank !== false ? nmBest(g).best.map((x) => x.name) : []; // 勝ちの点が0だと g.best は残らないので、ここでも計算する
  const box = (x) => {
    const s = subG(g, x.t); const act = live && g.actKey ? x.ps.filter((u) => g.actors?.[u]) : []; const dn = act.filter((u) => g.done?.[u]).length; const mi = new Set(gArr(s.minors));
    let body;
    if (g.kind === 'num' && g.phase === 'rank') body = boardHTML(s, g.board || {}, name);
    else if (g.kind === 'num' && g.reveal) body = revealHTML(s, name);
    else body = `<div class="sx-tn">${x.ps.map((u) => `<span class="${live && g.done?.[u] ? 'done' : ''} ${!live && mi.has(u) ? 'minor' : ''}">${esc(name(u))}${!live && g.reveal?.[u] != null ? `<em>${esc(String(g.reveal[u]))}${mi.has(u) ? ' ★' : ''}</em>` : ''}</span>`).join('')}</div>`;
    const won = !live && best.includes(x.name);
    return `<div class="sx-tb ${won ? 'won' : ''}" style="--tc:${TEAM_COLORS[x.t % 6]}"><h2><span class="tdot"></span>${esc(x.name)}${act.length ? `<small><b>${dn}</b> / ${act.length}人</small>` : won ? '<small>勝ち</small>' : ''}</h2>${s.wait ? `<p class="sx-tr">${g.phase === 'guess' ? '投票が終わりました' : '開票が終わりました'}</p>` : !live && s.result?.text && g.kind === 'word' ? `<p class="sx-tr">${esc(s.result.text)}</p>` : ''}${body}</div>`;
  };
  const topic = g.kind === 'word' && g.phase === 'talk' && g.topic ? `<p class="sx-topic">${esc(g.topic)}</p>` : '';
  return `<div class="sx teams ph-${g.phase}"><div class="sx-head"><span class="s-sub">${G_LABEL[g.kind]}${g.tname ? `　${esc(g.tname)}` : ''}　${esc(gPhaseText(g))}</span>${timeHTML(g, now)}</div>
    <p class="sx-prompt">${esc(g.kind === 'num' && !live ? (best.length ? `${best.join('・')}の勝ち！` : '答え合わせ') : gPrompt(g, name))}</p>${topic}
    <div class="sx-tg" style="--n:${T.length};--m:${big}">${T.map(box).join('')}</div></div>`;
}
// ---- 大画面（秘密は出さない）
export function screenHTML(raw, name0, now) {
  const g = unitG(raw); const name = unitName(raw, name0);
  if (g.tm) return teamScreenHTML(g, name, now);
  const ps = gArr(g.players); const live = g.phase !== 'ended'; const numCheck = g.kind === 'num' && g.phase === 'result';
  const minors = new Set(gArr(g.minors));
  const doneN = live && g.actKey ? ps.filter((u) => g.done?.[u]).length : null;
  const actN = live && g.actKey ? ps.filter((u) => g.actors?.[u]).length : null;
  const seats = ps.map((u, k) => {
    const { x, y } = ringPos(k, ps.length); const jd = g.judge?.[u];
    const rv = (g.phase === 'ended' || numCheck) && g.reveal?.[u] != null ? `<em>${esc(String(g.reveal[u]))}${minors.has(u) ? ' ★' : ''}${jd ? ` ${jd.guess === jd.pos ? '○' : '×'}` : ''}</em>` : '';
    return `<div class="sx-seat ${g.done?.[u] && live ? 'done' : ''} ${minors.has(u) && g.phase === 'ended' ? 'minor' : ''} ${g.result?.voted === u && g.phase === 'ended' ? 'voted' : ''}" style="left:${x}%;top:${y}%"><span class="sx-av">${esc(av(g, u, name))}</span><b>${esc(name(u))}</b>${g.unit && !rv ? `<em class="sx-un">${g.nOf[u]}人</em>` : ''}${rv}</div>`;
  }).join('');
  let hub;
  if (g.kind === 'num' && g.theme) hub = `<small>THEME</small><p>${esc(g.theme)}</p>`;
  else if (g.kind === 'word' && g.phase === 'talk' && g.topic) hub = `<small>TALK ABOUT</small><p>${esc(g.topic)}</p>`;
  else hub = `<p>${esc(gPhaseText(g))}</p>`;
  const side = g.phase === 'ended' || numCheck ? `<div class="sx-side">${g.phase === 'ended' ? `<div class="sx-set"><small>GAME SET</small><p>${esc(g.result?.text || '')}</p></div>` : ''}${revealHTML(g, name)}${histHTML(g, name)}</div>`
    : g.kind === 'num' && g.phase === 'rank' ? `<div class="sx-side">${boardHTML(g, g.board || {}, name)}</div>` : '';
  return `<div class="sx ${g.unit ? 'unit' : ''} ${side ? 'has-side' : ''} ${ps.length > 12 ? (side ? 'full' : 'ring') : ''}"><div class="sx-head"><span class="s-sub">${G_LABEL[g.kind]}${g.tname ? `　${esc(g.tname)}` : ''}　${esc(gPhaseText(g))}</span>${timeHTML(g, now)}</div>
    <p class="sx-prompt">${esc(gPrompt(g, name))}${doneN != null ? `　<b>${doneN}</b> / ${actN}${g.unit ? 'チーム' : '人'}` : ''}</p>
    <div class="sx-body">${side && ps.length > 12 ? '' : `<div class="sx-table"><div class="sx-oval"></div>${seats}<div class="sx-hub">${hub}</div></div>`}${side}</div></div>`;
}
