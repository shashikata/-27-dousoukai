// ワード人狼・数字ならべ（27旅行のアプリから移植）。言葉・お題のデータと、判定の計算（司会の端末で使う）
// 言葉の組・お題は一般的なものなので、リポジトリに置いてよい

// 乱数は暗号用の乱数（配り方を予想されないように）
export const gRand = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
export const gShuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = gRand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const gPick = (arr) => arr[gRand(arr.length)];

export const WORD_PAIRS = [
  ["うどん", "そば"], ["海", "プール"], ["コーヒー", "紅茶"], ["犬", "猫"], ["カレー", "シチュー"], ["温泉", "サウナ"],
  ["夏", "冬"], ["焼肉", "しゃぶしゃぶ"], ["ラーメン", "つけ麺"], ["遊園地", "動物園"], ["新幹線", "飛行機"], ["ギター", "ピアノ"],
  ["サッカー", "バスケ"], ["おにぎり", "サンドイッチ"], ["映画館", "カラオケ"], ["花火", "お祭り"], ["スマホ", "パソコン"], ["ケーキ", "アイス"],
  ["山", "川"], ["パン", "ごはん"], ["朝", "夜"], ["メガネ", "コンタクト"], ["図書館", "本屋"], ["キャンプ", "バーベキュー"],
  ["雪", "雨"], ["寿司", "刺身"], ["お化け屋敷", "ジェットコースター"], ["ハンバーガー", "ピザ"], ["コンビニ", "スーパー"], ["歯ブラシ", "くし"],
  ["リュック", "スーツケース"], ["枕", "布団"], ["バス", "電車"], ["たこ焼き", "お好み焼き"], ["シャワー", "お風呂"], ["チョコ", "クッキー"],
  ["ビーチ", "砂浜"], ["自転車", "バイク"], ["先生", "先輩"], ["誕生日", "クリスマス"],
  // v98 追加
  ["牛丼", "親子丼"], ["ハンバーグ", "ステーキ"], ["唐揚げ", "とんかつ"], ["餃子", "シュウマイ"], ["オムライス", "チャーハン"], ["スパゲッティ", "グラタン"],
  ["天ぷら", "フライ"], ["味噌汁", "豚汁"], ["すき焼き", "おでん"], ["鍋", "バーベキュー"], ["目玉焼き", "卵焼き"], ["納豆", "豆腐"],
  ["ポテトチップス", "ポップコーン"], ["せんべい", "クラッカー"], ["グミ", "キャラメル"], ["プリン", "ゼリー"], ["ドーナツ", "マフィン"], ["パンケーキ", "ワッフル"],
  ["クレープ", "たい焼き"], ["かき氷", "ソフトクリーム"], ["みかん", "オレンジ"], ["いちご", "さくらんぼ"], ["りんご", "なし"], ["ぶどう", "ブルーベリー"],
  ["すいか", "メロン"], ["バナナ", "マンゴー"], ["トマト", "パプリカ"], ["キャベツ", "レタス"], ["にんじん", "だいこん"], ["じゃがいも", "さつまいも"],
  ["きゅうり", "ズッキーニ"], ["マヨネーズ", "ケチャップ"], ["しょうゆ", "ソース"], ["塩", "砂糖"], ["わさび", "からし"], ["カップ麺", "インスタント焼きそば"],
  ["焼きそば", "焼きうどん"], ["回転寿司", "ファミレス"], ["駅弁", "コンビニ弁当"], ["お弁当", "給食"], ["朝ごはん", "夜食"], ["ピクニック", "お花見"],
  ["緑茶", "ウーロン茶"], ["牛乳", "豆乳"], ["オレンジジュース", "りんごジュース"], ["コーラ", "サイダー"], ["タピオカ", "スムージー"], ["ココア", "ホットミルク"],
  ["ビール", "ハイボール"], ["スポーツドリンク", "エナジードリンク"], ["水", "炭酸水"], ["カフェラテ", "カプチーノ"], ["水族館", "動物園"], ["美術館", "博物館"],
  ["神社", "お寺"], ["ホテル", "旅館"], ["空港", "駅"], ["島", "半島"], ["湖", "池"], ["滝", "噴水"],
  ["砂漠", "草原"], ["ジャングル", "森"], ["公園", "広場"], ["ショッピングモール", "デパート"], ["商店街", "アウトレット"], ["観覧車", "メリーゴーランド"],
  ["温泉旅館", "スパ"], ["海水浴", "川遊び"], ["登山", "ハイキング"], ["スキー", "スノーボード"], ["ダイビング", "シュノーケリング"], ["サーフィン", "ボディボード"],
  ["釣り", "潮干狩り"], ["修学旅行", "社員旅行"], ["日帰り旅行", "一泊旅行"], ["お土産", "記念品"], ["地図", "パンフレット"], ["パスポート", "免許証"],
  ["ゲストハウス", "民宿"], ["灯台", "展望台"], ["港", "桟橋"], ["フェリー", "クルーズ船"], ["ライオン", "トラ"], ["ゾウ", "キリン"],
  ["パンダ", "コアラ"], ["ペンギン", "アザラシ"], ["イルカ", "クジラ"], ["サメ", "シャチ"], ["ウサギ", "ハムスター"], ["カメ", "カエル"],
  ["カラス", "ハト"], ["ニワトリ", "アヒル"], ["チョウ", "トンボ"], ["セミ", "カブトムシ"], ["金魚", "メダカ"], ["クマ", "オオカミ"],
  ["サル", "ゴリラ"], ["ヘビ", "トカゲ"], ["ウマ", "シカ"], ["フクロウ", "ワシ"], ["春", "秋"], ["お正月", "お盆"],
  ["ハロウィン", "クリスマス"], ["バレンタイン", "ホワイトデー"], ["七夕", "節分"], ["運動会", "文化祭"], ["卒業式", "入学式"], ["結婚式", "成人式"],
  ["台風", "雷"], ["虹", "オーロラ"], ["夕焼け", "朝焼け"], ["満月", "星空"], ["桜", "梅"], ["ひまわり", "チューリップ"],
  ["紅葉", "イチョウ"], ["こたつ", "ストーブ"], ["扇風機", "エアコン"], ["浴衣", "着物"], ["テスト", "レポート"], ["宿題", "課題"],
  ["部活", "サークル"], ["授業", "ゼミ"], ["教科書", "参考書"], ["黒板", "ホワイトボード"], ["体育館", "グラウンド"], ["食堂", "カフェテリア"],
  ["アルバイト", "インターン"], ["面接", "説明会"], ["会議", "打ち合わせ"], ["出張", "転勤"], ["数学", "物理"], ["化学", "生物"],
  ["英語", "国語"], ["音楽", "美術"], ["理系", "文系"], ["寮", "ひとり暮らし"], ["タクシー", "レンタカー"], ["ヘリコプター", "気球"],
  ["船", "ボート"], ["地下鉄", "モノレール"], ["トラック", "バス"], ["スケートボード", "キックボード"], ["傘", "レインコート"], ["帽子", "サングラス"],
  ["腕時計", "目覚まし時計"], ["財布", "カードケース"], ["イヤホン", "ヘッドホン"], ["テレビ", "プロジェクター"], ["冷蔵庫", "冷凍庫"], ["電子レンジ", "オーブン"],
  ["掃除機", "ほうき"], ["洗濯機", "乾燥機"], ["ソファ", "ベッド"], ["カーテン", "ブラインド"], ["ハサミ", "カッター"], ["鉛筆", "シャーペン"],
  ["消しゴム", "修正テープ"], ["ノート", "手帳"], ["シャンプー", "ボディソープ"], ["タオル", "ハンカチ"], ["スニーカー", "サンダル"], ["Tシャツ", "パーカー"],
  ["マフラー", "手袋"], ["ネクタイ", "リボン"], ["指輪", "ネックレス"], ["香水", "制汗スプレー"], ["野球", "ソフトボール"], ["テニス", "バドミントン"],
  ["卓球", "ビリヤード"], ["バレーボール", "ドッジボール"], ["ボウリング", "ダーツ"], ["水泳", "マラソン"], ["柔道", "剣道"], ["ゴルフ", "ゲートボール"],
  ["将棋", "チェス"], ["トランプ", "UNO"], ["かくれんぼ", "鬼ごっこ"], ["ジグソーパズル", "ルービックキューブ"], ["マンガ", "アニメ"], ["ドラマ", "映画"],
  ["YouTube", "TikTok"], ["ゲームセンター", "ボウリング場"], ["ライブ", "フェス"], ["ディズニー", "USJ"], ["アイドル", "バンド"], ["ダンス", "ヨガ"],
  ["写真", "動画"], ["自撮り", "プリクラ"], ["ラジオ", "ポッドキャスト"], ["絵本", "小説"], ["友だち", "親友"], ["兄", "弟"],
  ["おじいちゃん", "おばあちゃん"], ["店長", "社長"], ["医者", "看護師"], ["警察官", "消防士"], ["パイロット", "客室乗務員"], ["料理人", "パティシエ"],
  ["歌手", "俳優"], ["サンタクロース", "トナカイ"], ["忍者", "侍"], ["王様", "お姫様"], ["初恋", "片思い"], ["寝坊", "遅刻"],
  ["昼寝", "二度寝"], ["筋トレ", "ストレッチ"], ["ダイエット", "断食"], ["早起き", "夜ふかし"],
];
export const NUM_THEMES = [
  "人気の食べ物（1＝不人気 → 100＝大人気）", "旅行に持っていきたい物（1＝いらない → 100＝絶対いる）", "強そうな動物（1＝弱い → 100＝最強）",
  "怖いもの（1＝平気 → 100＝めちゃくちゃ怖い）", "テンションが上がるもの（1＝上がらない → 100＝最高に上がる）", "もらってうれしい物（1＝いらない → 100＝最高）",
  "朝ごはんに食べたい物（1＝食べたくない → 100＝毎朝食べたい）", "大きいもの（1＝小さい → 100＝巨大）", "有名な人・キャラ（1＝無名 → 100＝だれでも知ってる）",
  "合宿の夜にしたいこと（1＝したくない → 100＝絶対したい）", "重いもの（1＝軽い → 100＝重い）", "高いもの・値段（1＝安い → 100＝高い）",
  "速いもの（1＝遅い → 100＝速い）", "モテそうな特技（1＝モテない → 100＝モテる）", "生まれ変わりたいもの（1＝なりたくない → 100＝なりたい）",
  "夏っぽいもの（1＝夏っぽくない → 100＝夏そのもの）", "辛い食べ物（1＝甘い → 100＝激辛）", "便利な道具（1＝不便 → 100＝便利）",
];
// v108 ワード人狼：お題の組の種類（組の左の言葉で分ける）と、その種類の2つの言葉のどちらにも当てはまる「話す話題」
// 話題はどちらの言葉を持っていても答えられるものだけにする（話題から少数派が分からないように）
export const WORD_CATS = {
  food: "うどん カレー 焼肉 ラーメン おにぎり ケーキ パン 寿司 ハンバーガー たこ焼き チョコ 牛丼 ハンバーグ 唐揚げ 餃子 オムライス スパゲッティ 天ぷら 味噌汁 すき焼き 鍋 目玉焼き 納豆 ポテトチップス せんべい グミ プリン ドーナツ パンケーキ クレープ かき氷 みかん いちご りんご ぶどう すいか バナナ トマト キャベツ にんじん じゃがいも きゅうり マヨネーズ しょうゆ 塩 わさび カップ麺 焼きそば 駅弁 お弁当 朝ごはん",
  drink: "コーヒー 緑茶 牛乳 オレンジジュース コーラ タピオカ ココア ビール スポーツドリンク 水 カフェラテ",
  place: "海 温泉 遊園地 映画館 図書館 回転寿司 コンビニ ビーチ 水族館 美術館 神社 ホテル 空港 島 湖 滝 砂漠 ジャングル 公園 ショッピングモール 商店街 観覧車 温泉旅館 ゲストハウス 灯台 港 ゲームセンター ディズニー お化け屋敷",
  outing: "キャンプ ピクニック 海水浴 登山 スキー ダイビング サーフィン 釣り 修学旅行 日帰り旅行 花火 ライブ",
  animal: "犬 ライオン ゾウ パンダ ペンギン イルカ サメ ウサギ カメ カラス ニワトリ チョウ セミ 金魚 クマ サル ヘビ ウマ フクロウ",
  event: "夏 朝 誕生日 春 お正月 ハロウィン バレンタイン 七夕 運動会 卒業式 結婚式",
  nature: "山 雪 台風 虹 夕焼け 満月 桜 ひまわり 紅葉",
  school: "テスト 宿題 部活 授業 教科書 黒板 体育館 食堂 アルバイト 面接 会議 出張 数学 化学 英語 音楽 理系 寮",
  ride: "新幹線 バス 自転車 タクシー ヘリコプター 船 地下鉄 トラック スケートボード フェリー",
  thing: "スマホ メガネ 歯ブラシ リュック 枕 お土産 地図 パスポート こたつ 扇風機 浴衣 傘 帽子 腕時計 財布 イヤホン テレビ 冷蔵庫 電子レンジ 掃除機 洗濯機 ソファ カーテン ハサミ 鉛筆 消しゴム ノート シャンプー タオル スニーカー Tシャツ マフラー ネクタイ 指輪 香水 ギター",
  play: "サッカー 野球 テニス 卓球 バレーボール ボウリング 水泳 柔道 ゴルフ 将棋 トランプ かくれんぼ ジグソーパズル ダンス",
  media: "マンガ ドラマ YouTube アイドル 写真 自撮り ラジオ 絵本",
  person: "先生 友だち 兄 おじいちゃん 店長 医者 警察官 パイロット 料理人 歌手 サンタクロース 忍者 王様",
  habit: "寝坊 昼寝 筋トレ ダイエット 早起き シャワー",
  feel: "初恋",
};
export const WORD_TOPICS = {
  food: ["いつ食べたくなる？", "どこで食べるのがいちばんおいしい？", "最後に食べたのはいつ？", "いっしょに食べたいもの・合わせたいもの", "好きな食べ方・こだわり", "旅行先で食べるなら？", "だれと食べたい？", "子どものころの思い出"],
  drink: ["いつ飲みたくなる？", "どこで飲むのが好き？", "最後に飲んだのはいつ？", "いっしょに合わせたいもの", "好きな飲み方・こだわり", "1日にどれくらい飲む？", "旅行中に飲むなら？"],
  place: ["最後に行ったのはいつ？", "だれと行きたい？", "そこでいちばんしたいこと", "行くときの持ち物", "行くならどの季節？", "思い出に残っていること", "近くにある？どれくらい遠い？"],
  outing: ["やったことがある？いつ？", "だれとやりたい？", "持っていくもの・準備", "行くならどの季節？", "いちばん楽しい瞬間", "思い出・失敗談", "初めての人へのアドバイス"],
  animal: ["どこで見たことがある？", "飼うとしたら名前は？", "どんなところがかわいい・かっこいい？", "大きさ・色のイメージ", "生まれ変わるならなりたい？", "鳴き声・動きのイメージ", "会えたらしたいこと"],
  event: ["そのときにすること", "いちばん思い出に残っていること", "そのときに食べたいもの", "だれと過ごしたい？", "準備すること・必要なもの", "好き？苦手？その理由", "子どものころの思い出"],
  nature: ["見たときの思い出", "どこで見られる？", "見ると気分はどうなる？", "写真に撮りたくなる？", "季節や時間のイメージ", "好き？苦手？その理由"],
  school: ["思い出・あるある", "うまくいくコツ", "好き？苦手？その理由", "前の日・直前にすること", "終わったあとにしたいこと", "いちばん大変だったこと"],
  ride: ["最後に乗ったのはいつ？", "乗っているあいだにすること", "どこへ行くときに使う？", "乗り心地のイメージ", "旅行で使うなら？", "思い出・ハプニング"],
  thing: ["どこに置いている？", "どれくらい使う？", "選ぶときのこだわり", "なくしたら困る度", "いくらくらい？", "旅行に持っていく？", "色・形のイメージ"],
  play: ["やったことがある？いつ？", "上手になるコツ", "だれとやりたい？", "見る派？やる派？", "必要な道具", "思い出・名場面"],
  media: ["最近見た・聞いたもの", "だれと楽しみたい？", "おすすめの楽しみ方", "1日にどれくらい時間を使う？", "好きになったきっかけ", "思い出に残っているもの"],
  person: ["身近にいる？", "どんなイメージ？", "なれるとしたらなりたい？", "会ったときの思い出", "いちばん大変そうなこと", "かっこいいと思うところ"],
  habit: ["最後にしたのはいつ？", "どんなときにする？", "したあとの気分", "得意？苦手？", "旅行中にもする？", "コツ・こだわり"],
  feel: ["いつごろの話？", "どんな気持ち？", "人に話したことがある？", "思い出の場所", "ドラマ・マンガで見るなら"],
  // 種類が分からない組（管理者が足した組・自分で決めた言葉）
  any: ["それとの思い出", "好きなところ・苦手なところ", "最後に見た・使ったのはいつ？", "ひとことで言うと？", "色・形・大きさのイメージ", "旅行先にあったらうれしい？"],
};
let WORD_CAT_MAP = null;
export function wordTopicCat(a, b) {
  if (!WORD_CAT_MAP) {
    WORD_CAT_MAP = new Map();
    const first = new Map(Object.entries(WORD_CATS).flatMap(([k, v]) => v.split(" ").map((w) => [w, k])));
    for (const [x, y] of WORD_PAIRS) { const k = first.get(x); if (k) { WORD_CAT_MAP.set(x, k); if (!WORD_CAT_MAP.has(y)) WORD_CAT_MAP.set(y, k); } }
  }
  return WORD_CAT_MAP.get(a) ?? WORD_CAT_MAP.get(b) ?? "any";
}
export const wordTopicPick = (cat, now = null) => { const L = WORD_TOPICS[cat] ?? WORD_TOPICS.any, c = L.filter((x) => x !== now); return gPick(c.length ? c : L); };

// ---------------------------------------------------------------- 進行の計算（27旅行の app.js と同じ流れ）
// g = game/ww か game/nm。X = { sec(pid) 秘密, act(pid) いまの回（actKey）の答え, at(pid) 答えた時刻, name(pid), now }
// それぞれ { up: 新しい game の中身（差分）, sec?: { pid: 秘密 } } を返す。進めないときは null
export const wList = (g) => arr0(g?.players).filter((u) => g.actors?.[u]);
const arr0 = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).sort((a, b) => a - b).map((k) => v[k]) : []);
export const gArr = arr0;
const mkLog = (X, text, detail = null) => ({ t: X.now, text, ...(detail ? { detail } : {}) });
const names = (X, us) => us.map(X.name).join('・');
const amap = (us) => (us.length ? Object.fromEntries(us.map((u) => [u, true])) : null);
// 一番多く選ばれた人（同数なら全員）
export function gTop(targets) {
  const n = new Map();
  for (const t of targets) n.set(t, (n.get(t) ?? 0) + 1);
  const max = Math.max(0, ...n.values());
  return { counts: n, top: [...n].filter(([, c]) => c === max && max > 0).map(([t]) => t) };
}

// ---- チームごとに分かれて遊ぶ（g.tm = { of: { pid: チーム番号 }, n: { t番号: チーム名 } }）
// 場面と時間は全チーム共通で、席・投票・順位表・勝ち負けだけがチームごと。tr = { t番号: チームの結果 }（ワード人狼）
export const wnTeams = (g) => (g?.tm ? Object.keys(g.tm.n || {}).map((k) => +k.slice(1)).sort((a, b) => a - b).map((t) => ({ t, name: g.tm.n[`t${t}`], ps: arr0(g.players).filter((u) => g.tm.of?.[u] === t) })).filter((x) => x.ps.length) : []);
const groups = (g) => (g?.tm ? wnTeams(g) : [{ t: null, name: '', ps: arr0(g?.players) }]);
const pickBy = (o, ps) => (o ? Object.fromEntries(Object.entries(o).filter(([u]) => ps.includes(u))) : o);
// そのチームだけのゲームに見せる
export function subG(g, t) {
  if (!g?.tm) return g;
  const ps = arr0(g.players).filter((u) => g.tm.of?.[u] === t); const { tm, tr, ...r } = g; const my = tr?.[`t${t}`];
  const s = { ...r, players: ps, team: tm.n?.[`t${t}`], teamNo: t, cands: g.cands ? arr0(g.cands).filter((u) => ps.includes(u)) : g.cands, minors: arr0(g.minors).filter((u) => ps.includes(u)), reveal: pickBy(g.reveal, ps), judge: pickBy(g.judge, ps),
    hist: g.hist ? arr0(g.hist).map((h) => ({ ...h, nums: pickBy(h.nums, ps), ...(h.judge ? { judge: pickBy(h.judge, ps) } : {}) })) : g.hist };
  if (my) { s.voted = my.voted ?? null; if (g.phase === 'ended') s.result = my; else if (!(g.phase === 'guess' && my.guess)) s.wait = `投票が終わりました。ほかのチームの${g.phase === 'guess' ? 'お題当て' : '決選投票'}を待っています`; }
  if (g.kind === 'num' && g.phase === 'ended' && s.judge) { const j = Object.values(s.judge); const n = j.filter((x) => x.guess === x.pos).length; s.result = { text: `答え合わせ ・ 正解 ${n} / ${j.length}人${n === j.length ? '（全員正解！）' : ''}` }; }
  return s;
}
// 数字ならべ：全部の回を合わせて、いちばん正解の割合が高いチーム（同じなら全部。1人も当たっていなければなし）
export function nmBest(g) {
  const L = wnTeams(g).map((x) => { let ok = 0; let n = 0; for (const h of arr0(g.hist)) for (const [u, j] of Object.entries(h.judge || {})) if (x.ps.includes(u)) { n++; if (j.guess === j.pos) ok++; } return { ...x, ok, n, r: n ? ok / n : 0 }; });
  const max = Math.max(0, ...L.map((x) => x.r)); return { list: L, best: max > 0 ? L.filter((x) => x.r === max) : [] };
}
const teamLog = (x, L) => L.map((l) => ({ ...l, text: `【${x.name}】${l.text}` }));
const wwSummary = (g, tr) => wnTeams(g).map((x) => `${x.name}：${tr[`t${x.t}`]?.winner === 'major' ? '多数派の勝ち' : '少数派の勝ち'}`).join('　');
function wwTeamEnd(g, X, tr, log) {
  const w = wordReveal(g, X); return { up: { ...wordEndUpdate(g, w, null, wwSummary(g, tr), null, log, X), tr } };
}
function wwTallyT(g, X) {
  const o = g.opts || {}; const tr = { ...(g.tr || {}) }; const log = [...arr0(g.log)]; const run = [];
  for (const x of wnTeams(g)) {
    const k = `t${x.t}`; if (tr[k]) continue;
    const u = wwTally({ ...subG(g, x.t), log: [] }, X).up; log.push(...teamLog(x, u.log));
    if (u.actKey === 'v1b') run.push({ ps: x.ps, cands: u.cands }); else tr[k] = u.phase === 'guess' ? { guess: true, voted: u.voted } : u.result;
  }
  if (run.length) return { up: { actKey: 'v1b', actors: amap(run.flatMap((x) => x.ps)), cands: run.flatMap((x) => x.cands), endsAt: X.now + (o.voteSec ?? 60) * 1000, paused: null, tr, log } };
  const mi = wordReveal(g, X).minors.filter((u) => tr[`t${g.tm.of[u]}`]?.guess);
  if (mi.length) return { up: { phase: 'guess', actKey: 'g', actors: amap(mi), cands: null, endsAt: X.now + (o.guessSec ?? 45) * 1000, paused: null, tr, log } };
  return wwTeamEnd(g, X, tr, log);
}
// お題当て。only があれば、そのチームだけ判定する（ほかのチームは続ける）
function wwGuessEndT(g, X, judge, only) {
  const tr = { ...(g.tr || {}) }; const log = [...arr0(g.log)];
  for (const x of wnTeams(g)) { const k = `t${x.t}`; if (!tr[k]?.guess || (only != null && x.t !== only)) continue; const u = wwGuessEnd({ ...subG(g, x.t), log: [] }, X, judge).up; log.push(...teamLog(x, u.log)); tr[k] = u.result; }
  const left = Object.keys(g.actors || {}).filter((u) => tr[`t${g.tm.of[u]}`]?.guess);
  return left.length ? { up: { actors: amap(left), tr, log } } : wwTeamEnd(g, X, tr, log);
}

// ---- ワード人狼を「1チーム＝1人」で遊ぶ（g.tu = { of: { pid: チーム番号 }, n: { t番号: チーム名 } }）
// 同じチームは同じお題。話し合いは全体で、投票先も少数派もチーム（'t番号'）。チームの1票は、中でいちばん多かった票（同じ数なら、最後に入れた人の票）
export const unitList = (g) => Object.keys(g.tu.n).map((k) => +k.slice(1)).sort((a, b) => a - b).map((t) => ({ k: `t${t}`, t, ps: arr0(g.players).filter((u) => g.tu.of?.[u] === t) })).filter((x) => x.ps.length);
export const unitOf = (g, u) => (g.tu ? (g.tu.of?.[u] != null ? `t${g.tu.of[u]}` : null) : u);
export const unitName = (g, name) => (g?.tu ? (u) => g.tu.n?.[u] ?? name(u) : name);
export function unitVotes(g, X) {
  const cands = arr0(g.cands);
  return unitList(g).map((x) => {
    const V = x.ps.filter((u) => g.actors?.[u]).map((u) => ({ v: X.act(u), at: X.at(u) || 0 })).filter((z) => z.v && z.v !== x.k && cands.includes(z.v)); const { top } = gTop(V.map((z) => z.v));
    return [x.k, V.filter((z) => top.includes(z.v)).sort((a, b) => b.at - a.at)[0]?.v ?? null];
  });
}
// 表示用：チームを1人の遊ぶ人に見せる（席・済み・答え・少数派がチームになる）
export function unitG(g) {
  if (!g?.tu) return g;
  const L = unitList(g); const { tu, ...r } = g; const has = (o, x) => x.ps.some((u) => o?.[u]); const mi = arr0(g.minors);
  return { ...r, unit: true, players: L.map((x) => x.k), nOf: Object.fromEntries(L.map((x) => [x.k, x.ps.length])), actors: g.actors ? Object.fromEntries(L.filter((x) => has(g.actors, x)).map((x) => [x.k, true])) : null,
    done: g.done ? Object.fromEntries(L.filter((x) => has(g.actors, x) && x.ps.every((u) => !g.actors[u] || g.done[u])).map((x) => [x.k, true])) : null,
    reveal: g.reveal ? Object.fromEntries(L.map((x) => [x.k, g.reveal[x.ps[0]]])) : null, minors: L.filter((x) => x.ps.some((u) => mi.includes(u))).map((x) => x.k) };
}
const san = (g) => (g.tu ? '' : 'さん');

// ---- ワード人狼
export const UNIT_MIN = 3;
export const WORD_MIN = 3; export const NUM_MIN = 2;
export function wwStart(players, o, pair, X, custom = [], tm = null, tu = null) {
  const [a, c] = pair ?? gPick([...WORD_PAIRS, ...custom]);
  // 決めた言葉は [多数派, 少数派] のとおりに配る（「くじで決める」がオンのときだけ入れ替えることがある）。ランダムの組は、どちらが少数派かもくじ
  const flip = pair && !o.pairFlip ? false : gRand(2) === 1;
  const major = flip ? c : a; const minor = flip ? a : c;
  const wolf = tu ? new Set(gShuffle(unitList({ players, tu })).slice(0, o.minority).map((x) => x.t)) : null;
  const minors = new Set(tu ? players.filter((u) => wolf.has(tu.of[u])) : groups({ players, tm }).flatMap((x) => gShuffle(x.ps).slice(0, o.minority))); // 少数派の人数はチームごと
  const sec = Object.fromEntries(players.map((u) => [u, { word: minors.has(u) ? minor : major }]));
  const topicCat = wordTopicCat(a, c);
  const up = { kind: 'word', players, tm, tu, tr: null, phase: 'talk', step: 0, endsAt: X.now + o.talkMin * 60000, topicCat, topic: o.topicOn ? String(o.topic || wordTopicPick(topicCat)).slice(0, 80) : null,
    log: [mkLog(X, 'お題を配りました。お題そのものは言わずに、お題について話し合いましょう。')], opts: o };
  return { up, sec };
}
export function wwToVote(g, X) {
  if (g.phase !== 'talk') return null;
  const ps = arr0(g.players);
  return { up: { phase: 'vote', actKey: 'v1', actors: amap(ps), cands: g.tu ? unitList(g).map((x) => x.k) : ps, endsAt: X.now + (g.opts?.voteSec ?? 60) * 1000, paused: null,
    log: [...arr0(g.log), mkLog(X, g.tu ? '投票の時間です。少数派だと思うチームを1つ選んでください（チームの中でいちばん多い票が、そのチームの1票）。' : '投票の時間です。少数派だと思う人を1人選んでください。')] } };
}
// 投票の集計。{ top, lines, sum, runoff }
export function gTally(g, X) {
  const cands = arr0(g.cands);
  const votes = g.tu ? unitVotes(g, X) : wList(g).map((u) => [u, X.act(u)]);
  const valid = votes.filter(([u, t]) => t && t !== u && cands.includes(t));
  const { counts, top } = gTop(valid.map(([, t]) => t));
  const lines = votes.map(([u, t]) => `${X.name(u)} → ${t && valid.some(([x]) => x === u) ? X.name(t) : '（投票なし）'}`).join('\n');
  const sum = [...counts].sort((a, b) => b[1] - a[1]).map(([t, c]) => `${X.name(t)} ${c}票`).join('・') || '投票なし';
  return { top: top.length ? top : [...cands], lines, sum, counts: Object.fromEntries(counts), runoff: String(g.actKey).endsWith('b') };
}
export function wordReveal(g, X) {
  const ps = arr0(g.players);
  const words = new Map(ps.map((u) => [u, X.sec(u)?.word ?? '?']));
  const cnt = gTop(g.tu ? unitList(g).map((x) => words.get(x.ps[0])) : [...words.values()]).counts; // チームの人数に差があっても、チームの数で少数派を決める
  const minorWord = [...cnt].sort((a, b) => a[1] - b[1])[0]?.[0];
  return { words, minorWord, minors: ps.filter((u) => words.get(u) === minorWord), majorWord: [...cnt].find(([w]) => w !== minorWord)?.[0] ?? '?' };
}
export function wwTally(g, X) {
  if (g.phase !== 'vote') return null;
  if (g.tm) return wwTallyT(g, X);
  const o = g.opts || {};
  const r = gTally(g, X);
  const log = [...arr0(g.log), mkLog(X, `開票結果：${r.sum}`, r.lines)];
  if (r.top.length > 1 && !r.runoff && o.runoff !== false) {
    log.push(mkLog(X, `同じ票数の${g.tu ? 'チーム' : '人'}がいるので、決選投票をします（候補：${names(X, r.top)}）。`));
    return { up: { actKey: 'v1b', cands: r.top, endsAt: X.now + (o.voteSec ?? 60) * 1000, paused: null, log } };
  }
  const w = wordReveal(g, X);
  let x = r.top.length === 1 ? r.top[0] : null;
  if (!x && o.tie === 'lottery') { x = gPick(r.top); log.push(mkLog(X, `同じ票数だったので、くじで ${X.name(x)}${san(g)}に決めました。`)); }
  const caught = x && (g.tu ? w.minors.some((u) => unitOf(g, u) === x) : w.minors.includes(x));
  // 少数派が当てられたら、多数派のお題を当てるチャンス
  if (caught && o.guess === true) {
    log.push(mkLog(X, `${X.name(x)}${san(g)}は少数派でした！ 少数派の${g.tu ? 'チーム' : '人'}は、多数派のお題を当てると逆転勝ちです（${o.guessSec ?? 45}秒）。`));
    return { up: { phase: 'guess', actKey: 'g', actors: amap(w.minors), cands: null, endsAt: X.now + (o.guessSec ?? 45) * 1000, paused: null, voted: x, log } };
  }
  const text = !x ? '決選投票でも決まらなかったので、少数派の勝ちです！'
    : caught ? `${X.name(x)}${san(g)}は少数派でした。多数派の勝ちです！${o.guess === true ? '' : `（少数派が多数派のお題「${w.majorWord}」を言い当てたら逆転）`}`
      : `${X.name(x)}${san(g)}は多数派でした。少数派の勝ちです！`;
  return { up: wordEndUpdate(g, w, caught ? 'major' : 'minor', text, x, log, X) };
}
const minorNames = (g, w, X) => names(X, g.tu ? [...new Set(w.minors.map((u) => unitOf(g, u)))] : w.minors);
function wordEndUpdate(g, w, winner, text, voted, log, X) {
  return { phase: 'ended', actKey: null, actors: null, endsAt: null, paused: null, result: { winner, text, voted: voted ?? null }, reveal: Object.fromEntries(w.words), minors: w.minors,
    log: [...log, mkLog(X, `答え：多数派「${w.majorWord}」、少数派「${w.minorWord}」（${minorNames(g, w, X)}）。${text}`)] };
}
// 言葉をくらべやすくする（ひらがな・カタカナ、全角・半角、大文字・小文字、空白の違いをなくす）
export const wordNorm = (t) => String(t ?? '').normalize('NFKC').toLowerCase().replace(/[\s・ー〜~-]/g, '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
// お題当ての判定（judge：司会が「当たり」「はずれ」を決めたとき true / false）
export function wwGuessEnd(g, X, judge = null, only = null) {
  if (g.phase !== 'guess') return null;
  if (g.tm) return wwGuessEndT(g, X, judge, only);
  const w = wordReveal(g, X);
  const answers = w.minors.map((u) => [u, X.act(u)]).filter(([, t]) => t);
  const hit = judge ?? answers.some(([, t]) => wordNorm(t) === wordNorm(w.majorWord));
  const log = [...arr0(g.log), mkLog(X, answers.length ? `お題の答え：${answers.map(([u, t]) => `${X.name(u)}「${t}」`).join('・')}` : 'お題の答えはありませんでした。')];
  const text = hit ? `少数派が多数派のお題「${w.majorWord}」を当てました。少数派の逆転勝ちです！` : `${X.name(g.voted)}${san(g)}は少数派でした。お題当てもはずれたので、多数派の勝ちです！`;
  return { up: wordEndUpdate(g, w, hit ? 'minor' : 'major', text, g.voted, log, X) };
}
// 勝った人・負けた人（決まらなかったときは null）
export function wwWinLose(g) {
  if (g.phase === 'ended' && g.tm) { const L = wnTeams(g).map((x) => wwWinLose(subG(g, x.t))).filter(Boolean); return L.length ? { win: L.flatMap((x) => x.win), lose: L.flatMap((x) => x.lose) } : null; }
  if (g.phase !== 'ended' || !g.result?.winner) return null;
  const mi = new Set(arr0(g.minors)); const ps = arr0(g.players);
  const minorWin = g.result.winner === 'minor';
  return { win: ps.filter((u) => mi.has(u) === minorWin), lose: ps.filter((u) => mi.has(u) !== minorWin) };
}

// ---- 数字ならべ
// 何回か続けて遊べる（opts.rounds）。回の終わりは phase "result"（答え合わせを見せる）→ 次の回で数字を配り直す。最後の回で ended
export const numRounds = (g) => Math.max(1, Number(g.opts?.rounds) || 1);
// 最後に「自分は小さいほうから何番目か」を一人ずつ答える（opts.rank）
export const numRankOn = (g) => g.opts?.rank === true;
export const numMax = (g) => Math.max(g.tm ? 0 : arr0(g.players).length, g.opts?.max ?? 100);
const dealNums = (g, max, round) => Object.fromEntries(groups(g).flatMap((x) => { const m = Math.max(x.ps.length, max); const nums = gShuffle(Array.from({ length: m }, (_, i) => i + 1)); return gShuffle(x.ps).map((u, i) => [u, { number: nums[i], round }]); }));
export function nmStart(players, o, X, tm = null) {
  const max = Math.max(tm ? 0 : players.length, o.max ?? 100);
  const sec = dealNums({ players, tm }, max, 1);
  const R = Math.max(1, Number(o.rounds) || 1);
  const up = { kind: 'num', players, tm, phase: 'play', step: 0, round: 1, hist: null, theme: o.theme || gPick(NUM_THEMES), endsAt: o.limitMin ? X.now + o.limitMin * 60000 : null,
    log: [mkLog(X, `${R > 1 ? `第1回（全${R}回）。` : ''}数字（1〜${max}）を配りました。お題に合わせて、自分の数字を例えで伝え合い、小さい順に並びましょう。${o.limitMin ? `（制限時間 ${o.limitMin}分）` : ''}`)], opts: o };
  return { up, sec };
}
export function nmToRank(g, X) {
  if (g.phase !== 'play' || !numRankOn(g)) return null;
  const r = g.round ?? 1; const sec = Math.max(10, Number(g.opts?.rankSec) || 60);
  return { up: { phase: 'rank', actKey: `p${r}`, actors: amap(arr0(g.players)), board: null, endsAt: g.opts?.auto ? X.now + sec * 1000 : null, paused: null,
    log: [...arr0(g.log), mkLog(X, `順位表${numRounds(g) > 1 ? `（${r}/${numRounds(g)}）` : ''}：自分の段をタップ（1＝いちばん小さい）`)] } };
}
// 順位表（pid → 何番目）。1つの段には1人だけ。ほぼ同時に同じ段を押したら、先に届いた人だけが入る。答え 0 は「段から外れる」
export function numPicks(g, X) {
  if (g.tm) return Object.assign({}, ...wnTeams(g).map((x) => numPicks(subG(g, x.t), X))); // 段はチームごと
  const n = arr0(g.players).length; const xs = [];
  for (const u of wList(g)) {
    const v = Number(X.act(u));
    if (Number.isInteger(v) && v > 0 && v <= n) xs.push({ u, v, t: X.at(u) ?? Infinity });
  }
  xs.sort((x, y) => x.t - y.t);
  const out = {}; const used = new Set();
  for (const x of xs) if (!used.has(x.v)) { used.add(x.v); out[x.u] = x.v; }
  return out;
}
export const nmEnd = (g, X) => nmJudgeEnd(g, X, false);
export function nmJudgeEnd(g, X, force) {
  if (g.phase === 'result') return nmFinish(g, X); // 回と回の間に「ゲームを終える」を押したとき
  if (g.phase === 'ended') return null;
  const ps = arr0(g.players);
  const nums = Object.fromEntries(ps.map((u) => [u, X.sec(u)?.number ?? 0]));
  const gs = groups(g).map((x) => ({ ...x, s: [...x.ps].sort((a, b) => nums[a] - nums[b]) })); const sorted = gs.flatMap((x) => x.s);
  const line = gs.map((x) => `${x.name ? `【${x.name}】` : ''}${x.s.map((u) => `${X.name(u)}（${nums[u]}）`).join(' → ')}`).join('　');
  const R = numRounds(g); const r = g.round ?? 1;
  // 順位の答え合わせ（答えた回だけ）
  const asked = numRankOn(g) && g.actKey === `p${r}`;
  const picks = asked ? numPicks(g, X) : {};
  const judge = asked ? Object.fromEntries(gs.flatMap((x) => x.s.map((u, i) => [u, { pos: i + 1, guess: picks[u] ?? 0 }]))) : null;
  const okN = judge ? Object.values(judge).filter((x) => x.guess === x.pos).length : 0;
  const score = judge && g.tm ? gs.map((x) => `${x.name} ${x.s.filter((u) => judge[u].guess === judge[u].pos).length} / ${x.s.length}人`).join('　') : judge ? `正解 ${okN} / ${ps.length}人${okN === ps.length ? '（全員正解！）' : ''}` : '';
  const detail = judge ? sorted.map((u) => `${judge[u].guess === judge[u].pos ? '○' : '×'} ${X.name(u)}：${judge[u].pos}番目（回答 ${judge[u].guess ? `${judge[u].guess}番目` : 'なし'}）`).join('\n') : null;
  const hist = [...arr0(g.hist), { round: r, theme: g.theme ?? '', nums, ...(judge ? { judge } : {}) }];
  const base = { reveal: nums, hist, judge, actKey: null, actors: null, board: null, paused: null };
  if (r < R && !force) {
    const gap = g.opts?.auto ? Math.max(5, Number(g.opts.gapSec) || 15) : 0;
    return { up: { ...base, phase: 'result', result: { text: `答え合わせ（${r}/${R}）${score ? ` ・ ${score}` : ''}` }, endsAt: gap ? X.now + gap * 1000 : null,
      log: [...arr0(g.log), mkLog(X, `答え合わせ（${r}/${R}）：${line}${score ? `。${score}` : ''}`, detail)] } };
  }
  const text = force && r < R ? `全${R}回のうち、第${r}回までで終わりました${score ? ` ・ ${score}` : ''}` : R > 1 ? `全${R}回が終わりました${score ? `（第${r}回 ${score}）` : ''}` : score ? `答え合わせ ・ ${score}` : '答え合わせ';
  return { up: { ...base, phase: 'ended', result: { text }, endsAt: null,
    log: [...arr0(g.log), mkLog(X, `答え合わせ${R > 1 ? `（${r}/${R}）` : ''}：${line}${score ? `。${score}` : ''}`, detail)] } };
}
function nmFinish(g, X) {
  const R = numRounds(g); const r = g.round ?? 1;
  return { up: { phase: 'ended', endsAt: null, paused: null, result: { text: `全${R}回のうち、第${r}回までで終わりました` }, log: [...arr0(g.log), mkLog(X, `ゲームが終了しました（第${r}回まで）。`)] } };
}
// 次の回：新しい数字を配り直す（お題は、まだ使っていないものからランダム）
export function nmNextRound(g, X) {
  if (g.phase !== 'result') return null;
  const R = numRounds(g); const r = (g.round ?? 1) + 1; const ps = arr0(g.players);
  const max = numMax(g);
  const used = new Set(arr0(g.hist).map((x) => x.theme));
  const pool = NUM_THEMES.filter((t) => !used.has(t));
  const theme = gPick(pool.length ? pool : NUM_THEMES);
  return { up: { phase: 'play', round: r, theme, reveal: null, result: null, judge: null, actKey: null, actors: null, paused: null, endsAt: g.opts?.limitMin ? X.now + g.opts.limitMin * 60000 : null,
    log: [...arr0(g.log), mkLog(X, `第${r}回（${r}/${R}）・お題：${theme}`)] },
  sec: dealNums(g, max, r) };
}
// どちらのゲームでも「ここで終える」（答えを公開）
export function gForceEnd(g, X) {
  if (g.phase === 'ended') return null;
  if (g.kind === 'word') {
    const w = wordReveal(g, X);
    return { up: { phase: 'ended', actKey: null, actors: null, endsAt: null, paused: null, result: { text: '司会がゲームを終了しました。' }, reveal: Object.fromEntries(w.words), minors: w.minors,
      log: [...arr0(g.log), mkLog(X, `ゲームが終了しました。答え：多数派「${w.majorWord}」、少数派「${w.minorWord}」（${minorNames(g, w, X)}）`)] } };
  }
  return nmJudgeEnd(g, X, true);
}
// 次の場面へ（「次へ」のボタンと自動の司会で使う）
export function gForwardFn(g) {
  if (g.kind === 'word') return g.phase === 'talk' ? wwToVote : g.phase === 'vote' ? wwTally : g.phase === 'guess' ? wwGuessEnd : null;
  if (g.kind === 'num') return g.phase === 'result' ? nmNextRound : g.phase === 'play' && numRankOn(g) ? nmToRank : g.phase === 'ended' ? null : nmEnd;
  return null;
}
// 自動の司会。done＝全員そろってから3秒たった、timeUp＝時間切れ
export function gAutoFn(g, ready, timeUp) {
  if (g.kind === 'word') return g.phase === 'talk' && timeUp ? wwToVote : g.phase === 'vote' && (ready || timeUp) ? wwTally : g.phase === 'guess' && (ready || timeUp) ? wwGuessEnd : null;
  if (g.kind === 'num') return g.phase === 'result' ? (timeUp ? nmNextRound : null) : g.phase === 'rank' ? (timeUp ? nmEnd : null) : g.phase === 'play' && timeUp ? (numRankOn(g) ? nmToRank : nmEnd) : null;
  return null;
}

// ---- 表示の文
export function gPhaseText(g) {
  if (g.phase === 'ended') return 'ゲーム終了';
  if (g.kind === 'word') return g.phase === 'talk' ? '話し合い' : g.phase === 'guess' ? 'お題当て（逆転のチャンス）' : String(g.actKey).endsWith('b') ? '決選投票' : '投票';
  return `${g.phase === 'result' ? '答え合わせ' : g.phase === 'rank' ? '順位表' : '話し合い'}${numRounds(g) > 1 ? `（${g.round ?? 1}/${numRounds(g)}）` : ''}`;
}
export function gPrompt(g, name0) {
  const name = unitName(g, name0); const un = g.tu || g.unit;
  if (g.phase === 'ended') return g.result?.text ?? '';
  if (g.wait) return g.wait;
  if (g.tm && (g.phase === 'guess' || (g.phase === 'vote' && String(g.actKey).endsWith('b')))) { const L = wnTeams(g).filter((x) => x.ps.some((u) => g.actors?.[u])).map((x) => x.name).join('・'); return g.phase === 'guess' ? `${L}：少数派が多数派のお題を当てれば逆転` : `決選投票（${L}）`; }
  if (g.kind === 'word') return g.phase === 'talk' ? 'お題は言わずに話す' : g.phase === 'guess' ? `${name(g.voted)}${un ? '' : 'さん'}は少数派 → 多数派のお題を当てれば逆転`
    : String(g.actKey).endsWith('b') ? `決選投票（${arr0(g.cands).map(name).join('・')}）` : un ? '投票：少数派だと思うチームを1つ' : '投票：少数派だと思う人を1人';
  if (g.phase === 'rank') return '自分の段をタップ（1＝いちばん小さい）';
  if (g.phase === 'result') return g.endsAt ? `まもなく次の回（${(g.round ?? 1) + 1}/${numRounds(g)}）` : '司会が次の回へ進めます';
  return `お題：${g.theme ?? ''}`;
}
export function gPhaseShort(g) {
  const K = g.kind === 'word' ? 'WORD' : 'NUM';
  if (g.phase === 'ended') return `${K} · END`;
  const rv = String(g.actKey).endsWith('b');
  const ph = g.kind === 'word' ? (g.phase === 'talk' ? 'TALK' : g.phase === 'guess' ? 'GUESS' : rv ? 'RUNOFF' : 'VOTE') : g.phase === 'result' ? 'CHECK' : g.phase === 'rank' ? 'RANK' : 'PLAY';
  return [K, g.kind === 'num' && numRounds(g) > 1 ? `R${g.round ?? 1}/${numRounds(g)}` : null, ph].filter(Boolean).join(' · ');
}
export const G_EN = { word: 'WORD WOLF', num: 'NUMBER' };
export const G_LABEL = { word: 'ワード人狼', num: '数字ならべ' };
export const G_DESC = {
  word: '全員にお題が配られますが、少数派の人だけ少し違うお題です（例：うどん／そば）。お題そのものは言わずに話して、少数派を投票で当てます。自分が少数派だと気づいたら、ばれないように話を合わせましょう。',
  num: '数字（はじめは1〜100。設定で範囲を変えられる）がこっそり配られます。お題（例：人気の食べ物）に合わせて、自分の数字の大きさを例えで伝え合い、話し合って小さい順に並びます。最後に答え合わせをします。',
};
