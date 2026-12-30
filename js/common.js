// 画面共通のヘルパー

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Firebaseは連番キーのオブジェクトを配列で返すことがあるので、どちらでも値の配列にする
export const arr = (v) => (v == null ? [] : Array.isArray(v) ? v.filter((x) => x != null) : Object.values(v));

export const QTYPES = {
  choice: '4択（早いほど高得点）',
  own: '人ごとに正解が違う（自分の出席番号など。自動で○×）',
  buzzer: '早押し（口頭で回答）',
  free: '自由記述',
  majority: '多数派が正解',
  minhaya: 'みんはや風（1文字ずつ表示・入力して自動判定）',
  relay: 'リレー（順番に口頭で答えて、○で次の人へ。制限時間あり）',
  points: 'ポイント付与（ゲームなど。司会が点を配る）',
  hint: 'ヒント当て（1人以外にお題が見える。ヒントを聞いて当てる）',
  moji: 'チーム：文字を持ち寄る（1人ずつ届く文字を並べて言葉にする）',
  uniq: 'チーム：かぶったらアウト（相談して、全員ちがう答えを書く）',
  same: 'チーム：心を1つに（相談なしで、同じ答えをそろえる）',
};

// 解答の表記ゆれを吸収：全角半角・カタカナ→ひらがな・大文字小文字・空白や記号
export function normalizeAnswer(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s・、。,.!！?？「」『』（）()〜~ー－-]/g, '');
}
export function isCorrectText(input, acceptList) {
  const n = normalizeAnswer(input);
  return n !== '' && arr(acceptList).some((a) => normalizeAnswer(a) === n);
}

// 人ごとの正解（own）との照合。数字は「12」「12番」「０１２」を同じとみなす。正解は「／」区切りで何通りか書ける
export function isOwnRight(input, right) {
  const num = (s) => { const m = /^(\d+)(?:番|ばん)?$/.exec(normalizeAnswer(s)); return m ? +m[1] : null; }; const n = num(input);
  return String(right ?? '').split(/[／|｜\n]/).some((r) => isCorrectText(input, [r]) || (n != null && num(r) === n));
}

// 4択の得点：正解なら 満点×(1 − 0.5×経過/制限) 、最低でも満点の半分
export function speedScore(points, elapsedMs, limitSec) {
  const r = Math.min(1, Math.max(0, elapsedMs / (limitSec * 1000)));
  return Math.round(points * (1 - 0.5 * r));
}

// ---- ビンゴ ----
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// seed と参加者ID から決まるカード（5×5、列ごとに B1-15 I16-30 N31-45 G46-60 O61-75、中央は FREE=0）
// cells[row][col]
export function bingoCard(seed, pid) {
  const rnd = mulberry32(hashStr(`${seed}:${pid}`));
  const cols = [];
  for (let c = 0; c < 5; c++) {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    cols.push(pool.slice(0, 5));
  }
  cols[2][2] = 0;
  return Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => cols[c][r]));
}
const LINES = (() => {
  const L = [];
  for (let i = 0; i < 5; i++) { L.push([0, 1, 2, 3, 4].map((j) => [i, j])); L.push([0, 1, 2, 3, 4].map((j) => [j, i])); }
  L.push([0, 1, 2, 3, 4].map((j) => [j, j])); L.push([0, 1, 2, 3, 4].map((j) => [j, 4 - j]));
  return L;
})();
// drawnSet: Set<number>。戻り値 { lines: 完成ライン数, reach: あと1つのライン数 }
export function bingoStatus(card, drawnSet) {
  let lines = 0; let reach = 0;
  for (const line of LINES) {
    const miss = line.filter(([r, c]) => card[r][c] !== 0 && !drawnSet.has(card[r][c])).length;
    if (miss === 0) lines++; else if (miss === 1) reach++;
  }
  return { lines, reach };
}
export const bingoLetter = (n) => 'BINGO'[Math.floor((n - 1) / 15)];

// 画面スリープ防止（対応ブラウザのみ）
export async function keepAwake() {
  try {
    let lock = await navigator.wakeLock?.request('screen');
    document.addEventListener('visibilitychange', async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* 断られても何もしない */ } });
  } catch { /* 非対応なら何もしない */ }
}

// ---- ログイン ----
// ローマ字IDの表記ゆれを吸収（tarou / taro / tarō、yuuki / yuki など）。これがそのまま pid になる
export function romajiKey(s) {
  return String(s ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '') // ō → o
    .toLowerCase().replace(/[^a-z0-9]/g, '')
    .replace(/sy/g, 'sh').replace(/zy|jy/g, 'j').replace(/ty|cy/g, 'ch')
    .replace(/si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/(?<![sc])hu/g, 'fu').replace(/zi/g, 'ji')
    .replace(/shh/g, 'sh').replace(/chh/g, 'ch')
    .replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/oh(?![aiueo])/g, 'o')
    .replace(/([a-z])\1+/g, '$1');
}
// 番号のID: 06＋出席番号2桁（例: 3番 → 0603）。パスワード: 出席番号2桁を2回（例: 0303）
export const ID_PREFIX = '06';
export const pad2 = (n) => String(n).padStart(2, '0');
export const idOf = (no) => ID_PREFIX + pad2(no);
export const passOf = (no) => pad2(no) + pad2(no);
// 入力されたIDを pid にする。全角・空白・ハイフンは無視。数字だけなら「3」「603」も 0603 として扱う。文字ならローマ字として扱う
export function loginKey(s) {
  const t = String(s ?? '').normalize('NFKC').replace(/[\s\-ー－_.]/g, '');
  if (/^\d+$/.test(t)) return t.length <= 2 ? idOf(t) : t.length === 3 && t[0] === '6' ? '0' + t : t;
  return romajiKey(t);
}
// パスワード（全角・空白を無視、英字は大文字に）
export function normPass(s) {
  return String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
