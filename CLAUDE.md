# 同窓会ゲームアプリ — 開発メモ（Claude Code 向け）

高校のクラス同窓会（約30人）で使う、クイズ大会とビンゴ大会のWebアプリ。各自のスマホからアクセスする。
オーナーは「はし」。返答はカジュアルな関西弁でOK。

## 構成（決定済み）

- **ホスティング**: GitHub Pages（このリポジトリ、Public、`main` ブランチのルートから配信）。ビルドなしの静的ファイルのみ。
- **リアルタイム同期**: Firebase Realtime Database（Sparkプラン＝無料、同時接続上限100）＋ Firebase Auth の**匿名認証**。
- **SDK**: `vendor/lib.js` に Firebase v13.5.0 と QRコード生成（`qrToDataURL`）を esbuild で同梱済み。CDNは使わない。再生成は `npm run build:vendor`（元は `dev/vendor-entry.js`）。
- **フレームワークなし**: 素のHTML/CSS/ES Modules。ページは3つ。
  - `index.html` 参加者用（スマホ）
  - `host.html` 司会用（スマホでもPCでも使える）
  - `screen.html` プロジェクター用の大画面（読み取り専用、ログイン不要）

## 済んでいるもの（土台）

| ファイル | 中身 |
|---|---|
| `js/config.js` | `firebaseConfig`（まだ仮の値。はしから本物を受け取ったら差し替える） |
| `js/db.js` | DBラッパー。`initDB()` → `{uid, TS, now(), sub(path,cb)→unsub, get, set, update(base,obj), remove, key(), setIfAbsent(path,v)→bool, onConnected}`。**アプリのコードはFirebaseを直接呼ばず、必ずこれを通す** |
| `js/fakedb.js` + `dev/fake-server.mjs` + `dev/rules.mjs` | テスト用の簡易DB（WebSocket）。URLに `?fake=localhost:8787` を付けるとこちらにつながる。**本番と同じ `database.rules.json` を効かせる**（読み・書き・.validate。はじいたら書き込みは PERMISSION_DENIED で失敗、読みは何も返さない。サーバーの標準出力に `DENIED` と出る。`NORULES=1` で切れる） |
| `js/common.js` | `esc`, `arr`（Firebaseの配列/オブジェクトの揺れ吸収）, `QTYPES`, `normalizeAnswer`/`isCorrectText`（表記ゆれ吸収）, `speedScore`, `bingoCard(seed,pid)`（決定的に生成）, `bingoStatus(card, drawnSet)`, `bingoLetter`, `keepAwake` |
| `database.rules.json` | セキュリティルール（下記のデータ設計に対応）。Firebaseコンソールに貼る |

## 画面（実装済み）

| ファイル | 中身 |
|---|---|
| `index.html` + `js/player.js` | 参加者。ログイン → ニックネーム → ロビー/クイズ/ビンゴ/順位 |
| `host.html` + `js/host.js` | 司会。タブ「進行・問題・名簿・設定」。判定と得点計算はすべてここ |
| `screen.html` + `js/screen.js` | 大画面。読むだけ |
| `links.html` | はし用のリンク集（司会・参加者・大画面へのリンク、URLコピー、参加者用QR）。`?fake=` も引き継ぐ |
| `js/ui.js` | 3画面共通（接続バナー、カウントダウン、`view()` 差分描画、`minhayaShown`、`ranking`、`dispName` など） |
| `css/style.css` | 共通スタイル。大画面は `body.screen` 以下で vw/vh 指定 |

## はしの要望（必ず満たす）

1. **クイズは8形式**（ヒント当て `hint` を追加: チーム戦なら司会が答えるチームを選び（`game/q/hteams/{i}`、いくつでも）、そのチームから当てる人を1人ずつ選ぶ（チーム戦でなければ全員で1グループ） → 出題で `hintWord/{rk}` にお題を書き、当てる人以外のスマホにだけ表示 → 口頭で当てたら司会がグループごとに○ → 当てたチームの全員（クイズ見学以外のメンバー全員）に配点。リレー `relay` を追加: 順番に口頭で答え、司会が○で次の人へ。制限時間あり。正解ごとの点＋全部言えたらクリアボーナス）: ポイント付与（司会が名前を選んで点を配る。ゲーム用）を追加。ほかは 4択（早いほど高得点）、早押し（口頭回答）、自由記述（司会が判定）、多数派が正解、**みんはや風**（問題文が1文字ずつ表示→早押し→押した人が答えを入力→自動判定）。
2. **ビンゴ**: カードは各自のスマホに自動で配る。出た番号は枠が光るだけで、マークは本人がタップ（FREEも。この端末の localStorage に保存。出ていない番号は押せない）。スマホのリーチ/ビンゴ表示は自分のマーク基準。大画面と司会の勝者判定は抽選番号から自動。
3. **参加方法**: ID＝06＋出席番号2桁（3番→0603）、パスワード＝出席番号2桁を2回（0303）でログインし、入ったらニックネームを決められる（名簿は司会画面で「番号, 名前」を貼って登録。スプレッドシートの列をそのまま貼ってもよい）。IDの入力ゆれ（3 / 603 / 全角）は `loginKey()`、パスワードは `normPass()` で吸収。ID/PWの生成は `idOf()` / `passOf()`。
4. **大画面あり**。ただし**問題文を各自のスマホにも表示するかどうかを、司会の設定でオン/オフ**できること（`settings/showQuestionOnPhone`）。
5. 名簿や答えなどの個人情報・ネタバレは**リポジトリに入れない**（Publicなので）。すべてFirebaseに置き、答えは司会しか読めない。

## データ設計（`database.rules.json` と一致させること）

```
admins/{uid}: true | "<招待コード>"   最初の1人は空のとき true で自分を登録。2人目以降は adminInvites のコードで登録
adminInvites/{code}: true            司会のみ読み書き
settings: { title, showQuestionOnPhone: bool, photoUpload: bool, endTime: "21:00", showEnd: bool }   全員読み・司会書き
settings/info: { on, title, text, list }   ログイン前のスマホに出す開催概要（text は1行に「項目 | 内容 | リンク」。区切りなしの行は前の項目の続き）。on のときログイン前は概要を1画面で出し、ログインは右上のボタン
paid/{pid}: { s: 本人確認, a: 管理者確認, img: 写真あり }   全員読み。s/img は誰でも書ける（ログイン前の表の「本人」をタップ。名簿にある pid だけ）、a は司会だけ
paidImg/{pid}: 振込画面の写真（dataURL、長辺1600px）   誰でも書ける（ログイン不要）・司会だけ読める
roster/{pid}: { name, login, no, order, nick, noQuiz, noVote }   全員読み・司会書き。pid = loginKey(ID)（例: 0603）。nick だけは本人（claims/{pid}===uid）も書ける（12字以内）
secrets/{pid}: "0303"                パスワード（normPass 済み）。司会のみ読み書き
proofs/{uid}: "0303"                 ログイン時に本人が書く。司会のみ読める
claims/{pid}: uid                    ログイン＝ update('', {proofs/uid: pw, claims/pid: uid}) を1回で書く。ルールが proofs と secrets の一致を確認。
                                     パスワードが合えば上書きできる（スマホを替えた人は再ログインで引き継ぎ）。本人は解除可、司会はいつでも変更可
qbank/{qid}: { order, type, text, choices[], answer(番号), accept[](正解表記の候補), limit(秒), points, penalty, set: セット名 }   司会のみ（ネタバレ防止）
memos/{id}: { title, body, at, files/{fid}: { name, type, size, at } }   運営メモ。司会のみ（js/memo.js）
memoFiles/{fid}: dataURL（画像は長辺2400pxに縮小、ほかは7MBまでそのまま）   memoThumbs/{fid}: 画像の360pxサムネ。どちらも司会のみ
game: 全員読み・司会書き
  mode: 'lobby' | 'quiz' | 'bingo' | 'photos' | 'vote' | 'ranking'
  driver: uid       自動進行（締切・みんはや）をする司会端末＝最後に操作した司会端末
  rankAt            ランキングのアニメを流し直す合図
  award: { key, at, pts, note, pids/{pid}: true }   いつでもポイント付与。スクリーンとスマホにお知らせが出る
  q: { key(ラウンドキー), qid, index, total, type, text,   // text/choices は出題(open)時に入れる choices, limit, points,
       phase: 'ready' | 'open' | 'closed' | 'judging' | 'reveal',
       openedAt, deadline,              // サーバー時刻ミリ秒
       acceptAnswers: bool, acceptBuzz: bool,
       answeredCount,
       // 早押し・みんはや
       only/{pid}: true,                // この問題に答える人（無ければ全員）
       queue[], answerer: pid, answerDeadline, locked/{pid}: true, lastWrong: {pid, v},
       readStart, readOffset, cps, paused,   // みんはやの表示文字数 = paused ? readOffset : readOffset + floor((now - readStart)/1000*cps)
       result: { correct, counts[], gains/{pid}: 点, answerText, winner, groups[{t,n,ok}] } }
answers/{rk}/{pid}: { v: 番号 or 文字列(60字以内), at: サーバー時刻 }   1回だけ書ける。読めるのは司会のみ
buzz/{rk}/{pid}: { at: サーバー時刻 }                                   1回だけ。locked の人は不可
results/{rk}: { i, t, p, title, g/{pid}: 点, a/{pid}: 答え, at }   司会のみ読み書き。回答履歴（司会画面の表）。doReveal の update に一緒に入るので、ルール未反映だと発表が失敗する
photos/{id}: "data:image/jpeg;base64,..."   長辺1920px・0.9MB以内にスマホで縮小。司会と、game/photo/id が一致するとき（＝大画面で今映す1枚）だけ読める
photoThumbs/{id}: 360pxのサムネ          司会のみ読める
photoMeta/{id}: { pid, at, cap }         司会のみ読める。送信は settings/photoUpload が true のときだけ
songs/{pid}/{id}: { t: 200字以内, at, st: 'ok'|'ng' }   曲のリクエスト。本人は追加と取り消しだけ、st（通した・拒否した）は司会だけ。本人と司会が読める
photoMine/{pid}/{id}: true               本人と司会が読める（送った枚数。1人10枚はスマホ側で制限）
babaHands/{bk}/{pid}: { c: [カード], n, got|lost, from|by, pair }   ババ抜きの手札。本人と司会だけ読める。n/got/lost はスマホの動き用
babaAct/{bk}/{pid}: { t: 'aim'|'draw'|'shuffle', i, at }   本人が書く（aim/draw は game/baba/turns/{pid} のときだけ）。全員読める（狙われてるカードの表示に使う）。司会が処理して消す
game/baba: { key, tables/{tk}: { seats[], counts/{pid}, turn: 引く人, from: 引かれる人, out/{pid}: 上がり順, loser, n, last: {by, from, i, n, at, pair} }, turns/{pid}: true }   game/babaOpt: { size: 1テーブルの人数 }
dfgHands/{dk}/{pid}: { c: [カード（弱い順）], n, ex: {gave, got} }   大富豪の手札。本人と司会だけ読める
dfgAct/{dk}/{pid}: { t: 'play'|'pass', cs[], at }   本人が自分の番（game/dfg/turns/{pid}）のときだけ書ける。司会だけ読める。司会が判定して消す
game/dfg: { key, sep, tables/{tk}: { seats[], counts, turn, field[], by, passes/{pid}, out/{pid}: 順位, rev, round, n, turnAt, last: {by, t, cs, eight, rev, clear} }, turns/{pid} }   game/dfgOpt: { size, auto, pick/{pid} }
game/assign/{pid}: 'quiz'|'bingo'|… その人のスマホに出す画面（司会が人を選んで「始める」で配信。未設定はロビー）。game/phoneFollow: true なら全員が game/mode に合わせる（テストはこれをオン）。スマホの画面は ui.js の phoneMode()。全員でババ抜き/大富豪を配ると座った人の assign も切り替わる
game/q の tPause / tFull / barStart: クイズのタイマー一時停止（止めている間は deadline を6時間先にして残りを tPause に。再開で deadline = now + tPause、バーは barStart から）。残り表示は data-qt の要素を ticker が game/q から計算
game/screen: { show: ['quiz','bingo',…], follow: bool, pos: 'br'|'bl'|'tr'|'tl'|'off', layout/{個数}: 分け方, ratio/{個数}: 0.25〜0.75 }   大画面に出すもの（司会が選ぶ。モードには連動しない。既定 lobby。1〜4個、2=左右・3=上2つ下1つ・4=4分割で、各マスは screen.html?panel=xx の iframe を16:9のまま収める）。follow=true ならモードに合わせる（テストは screen.html?follow=1）。pos は大画面に出していない別進行のゲームを出す隅（既定 右下）
game/seatOrder: [pid…]   ババ抜き・大富豪の席順（司会が決める。空ならランダム）
game/baba.sep / game/dfg.sep: true   別進行（選んだ人だけ。モードと大画面は変えない。座っている人のスマホはカードゲームを優先して出し、終わって20秒で元に戻る。クイズの人数から外す）
hintWord/{rk}: "お題"                     ヒント当てのお題。司会と、game/q/key が一致・ready 以外・game/q/guesserUids/{uid} に入っていない人が読める
game/q（hint）: guessers/{pid}: グループ番号, guesserUids/{uid}: true, hg: [{n: グループ名, g: 当てる人pid, m: [メンバーpid]}], done/{k}: 正解時刻
game/photo: { id, at, cap, by, i, n }    大画面に映す写真。game/photoOpt: { by: 名前を出すか, auto: 自動送り秒 }
game/ww: ワード人狼の進行（全員読み・司会書き）{ key, kind:'word', players[], phase: talk|vote|guess|ended, step, actKey: v1|v1b|g, actors/{pid}: true, cands[], endsAt, paused（止めている間の残りms）, topic, topicCat, voted, done/{pid}（済ませた人。中身は出さない）, result{winner: major|minor, text, voted}, reveal/{pid}: お題, minors[], settled/{pid}: 点, log[], opts }
game/nm: 数字ならべの進行 { key, kind:'num', players[], phase: play|rank|result|ended, round, theme, endsAt, paused, actKey: p{回}, actors, board/{pid}: 段（司会が書き写す）, done, reveal/{pid}: 数字, judge/{pid}: {pos, guess}, hist[], result{text}, log[], opts }
wwSec|nmSec/{key}/{pid}: { word } | { number, round }   本人と司会だけ読める（司会は親で読める）
wwAct|nmAct/{key}/{pid}: { k: actKey, v: 投票先pid・お題の答え | 段(0=外す), at }   本人が書く（game/xx/key 一致・actors に入っている・k が今の actKey）。締め切りまで入れ直せる。本人と司会だけ読める
wnUndo/{word|num}: [ { at, g: game の JSON, rem, sec? } ]   1つ前の場面に戻す記録（最大5）。司会だけ
wnWords/word/{id}: { a, b }   司会が足した言葉の組。司会だけ
game/flash: { ok, pid, at }        早押し・みんはや・リレーの ○/× 演出の合図
game/timer: { end, total, label }  みんなで見るタイマー（サーバー時刻）
game/teams: { on, n, names[], members/{pid}: チーム番号 }   チーム戦。チームの点はメンバーの合計
scores/{pid}: 合計点          全員読み・司会書き
bingo: { seed, drawn{0..n}: 番号, winners/{pid}: 何番目の抽選で揃ったか, reachCount, lastAt }   全員読み・司会書き。lastAt から2.6秒は演出中で、最新番号を伏せる
```

ルールの要点: 回答は `game/q/key` が一致し、`acceptAnswers` かつ締切前、または自分が `answerer` で `answerDeadline` 前のときだけ書ける。`at` は `now` と一致必須（`db.TS` を入れる）。

## 進行ロジックの方針

- **判定・集計・得点計算はすべて司会画面（host.js）が行う**。参加者は answers/buzz に書くだけ。スクリーンは `game` / `scores` / `roster` / `claims` / `bingo` / `settings` を読むだけ。司会画面は開きっぱなし前提なので `keepAwake()` を使う。
- 得点はデフォルトで1問100点。4択・多数派・自由記述は正解した人を答えた順に並べて `orderGains()`：1番が満点、順位ごとに 0.5×配点÷(参加人数−1) ずつ減り、最低は半分（24人なら1人あたり約2%）。早押しとみんはやの誤答は `penalty`（デフォルト0）。
- 結果を出すときは、`game/q/result` と `scores/*` を**1回の `update` でまとめて**書く。
- **4択・多数派・自由記述**: ready（「第N問」表示）→ 出題で open（制限時間のカウントダウン、回答数をライブ表示）→ 締切 → 自由記述だけ judging（正規化した答えごとにまとめて、accept に一致するものは最初から○。司会がタップで○×を切り替え）→ reveal（正解、選択肢ごとの人数、自分の獲得点）。
  - 多数派: 一番多く選ばれた選択肢（同数なら全部）を選んだ人が得点。
- **早押し**: 出題の1.5秒後から問題文を1文字ずつ表示（みんはやと同じ readStart/readOffset/cps/paused）。誰かが押したら司会側が `paused` にして止める。× で回答者がいなくなったら続きから表示。open で buzz を受け付ける。司会は `at` 順の行列を見て ○ / ×。× なら次の人へ。○ か「スルー」で reveal。
- **みんはや**: 出題の3秒後に `readStart` から1文字ずつ表示（cps のデフォルトは6）。buzz を受けたら司会側は300msほど待ってから最も早い `at` を選び、`paused`・`readOffset`・`answerer`・`answerDeadline`（15秒）を設定。押した人のスマホに入力欄を出す。`isCorrectText` で自動判定。正解なら reveal。誤答か時間切れなら `locked` に入れて、表示を再開する。全文が出てから5秒たっても誰も押さなければ reveal（得点なし）。
- **ビンゴ**: 司会が抽選ボタンを押すと、まだ出ていない番号を1つ `drawn` に追加する。スクリーンでは大きな番号（ルーレット演出）と1〜75の履歴を表示。各スマホは自分のカードを `bingoCard(seed, pid)` で作り、自動でマークしてリーチ/ビンゴを表示。勝者は司会画面が全員分を計算して `winners` に書く（同じ回に揃った人は同着）。名前を確保した人だけが対象。
- **ポイント付与（形式）**: open でお題を表示 → 司会が名前をタップして点を決める（±10調整可）→ 確定で reveal。
- **ランキング**: `mode='ranking'` でスクリーンに上位10人をアニメ付きで表示。スマホには自分の順位と点数を表示。司会は点数を手動で±調整できる。
- **ロビー**: スクリーンにタイトル、参加用QRコード（`qrToDataURL(location.origin + パス + 'index.html')`）、参加者数と名前。
- **問題の編集**: 司会画面にフォーム式のエディタ（並べ替え・形式選択・選択肢・正解・accept・制限時間・配点）。加えて、スプレッドシートからTSVを貼り付けて一括登録、JSONでのエクスポート/インポート（バックアップ用）。
- **名簿の編集**: 名簿タブの表（`#rosterTable`。1人1行で番号と名前を打つ、Enter で次の人へ、保存は「名簿を保存」）。番号を変えた人は点数・ログイン・ニックネームを新しい pid に移す。スプレッドシートからの貼り付けは下の折りたたみ（`#rosterText`）か表に直接。**入力例に実在の人の名前を書かない**（リポジトリは公開）。名簿一覧から claim の解除もできる（スマホを替えた人用）。
- **司会者の追加**: 司会画面で招待コード（6文字）を発行し、別の端末の host.html でコードを入力すると登録される。

## 追加済みの機能（はしの追加要望）

- 正解/不正解のモーション（スマホは画面の縁が光る＋振動、大画面は ○/× を描く＋効果音）
- 司会の進行: 大きな「次へ」ボタン、‹前の問題／次の問題›、キーボード（→/Space=次へ、←=前の問題）、出し直し（得点を巻き戻す）
- 配点: 問題ごとに 50/100/200/300 を出題前に切り替え
- 最終判定は司会: 発表後に「参加者の状況」のカードや履歴表のマスをタップで○×を切り替え（得点も連動）。みんはやは「やっぱり正解」
- 各画面の data-state（`stateKey()`）で、司会・参加者・大画面の表示がずれていないかを e2e で確認
- PC（幅1200px以上）の司会画面は3列で全部見える
- 懐かしの写真: モード「写真」。スマホのトップ画面から送信（受付オン時）→ 司会がサムネをタップで大画面に表示、→キー/自動送り（5/8/12秒）、削除
- クイズ参加/見学: 名簿タブ（またはロビーの状況カードをタップ）で `roster/{pid}/noQuiz`。見学の人は回答できず（ルールでも拒否）、締切の人数・ランキング・チーム分けから外れる。投票やビンゴはできる
- 投票: モード「投票」。`game/vote: { key, title, phase: open|closed|reveal|done, noSelf, rank, count, result: { top: [[pid, 票or点, 1位票]], total } }`、`ballots/{key}/{pid}: 投票先pid` または順位つきなら `[1位pid, 2位pid, 3位pid]`（司会のみ読める。受付中は何度でも入れ直せる）、`voteLog/{key}`（過去の結果、司会のみ）。候補は名簿全員から `roster/{pid}/noVote` を除く。投票のしかたは「1人に1票／1位・2位／1〜3位」（rank。順位つきは1位=rank点…で集計、同点は1位の票が多い方が上、表示の順位は同点なら同じ）。締め切り後「受付に戻す」も可。発表後は1位・2位・3位それぞれに点を配れる
- 写真クイズ: 問題の編集画面で写真を付ける（ファイル or 送られた写真から）。`qimg/{qid}` に保存、`qbank/{qid}/img: true`。出題中（ready 以外）だけ読める。大画面は左に写真・右に問題、スマホは問題の上に写真
- チーム戦の大画面: ロビーはチームごとのメンバー一覧（チーム分け発表）、クイズ・ビンゴ・投票中は上にチームの点数バー
- 終わりの時刻までの残り: 3画面の隅に「21:00まで あと1時間23分」（設定タブで時刻とオン/オフ。既定は21:00でオン。当日以外は出さない）
- 全員のスマホ上部に持ち点（増減で +N が出る）とチーム
- ババ抜き: モード「ババ抜き」。ログイン中の人を1テーブル size 人前後に分けて配る（カード=`js/baba.js`）。引く人のスマホに相手の手札が立体の扇で出て、タップで選ぶ（相手のスマホに「狙われてる」）→「このカードを引く」。司会（driver）が処理してペアを自動で捨てる。カードが席から席へ3Dで飛ぶ。大画面はテーブルごとの丸テーブル。終わったら「ババ以外に+50点」
- 大富豪: モード「大富豪」（`js/dfg.js` が判定）。8切り・革命（4枚以上）・階段（同じマーク3枚以上）・ジョーカー（1枚ならスペ3返し）。2回目から身分で自動交換。45秒で自動パス。身分で点（大富豪+100・富豪+50・平民+20）
- ババ抜き・大富豪は「全員で」か「選んだ人だけ別進行」。人数が多いとババ抜きはトランプを複数組混ぜる（1人8枚くらい）。30秒で自動で引く。司会画面には全員の手札が見える
- 例題: 問題タブの「例題を追加」で全形式1問ずつ（`js/samples.js`。一般常識なのでリポジトリに置いてよい）
- スマホに配信: 司会のモードを切り替えてもスマホは変わらない。進行タブ左上の「スマホに配信」に画面ごとの箱（ロビー・クイズ・ビンゴ…）があり、名前をドラッグして箱に入れるとその人のスマホが切り替わる（`game/assign`）。名前をタップで複数選んでからドラッグすると一緒に動く（箱の右上の矢印でも可）。クイズの人数・ビンゴの勝者判定はその画面の人だけ。状況カードに「スマホ: 〇〇」
- ドラッグ: host.js の `DRAGS`（pointer events。6px 未満ならタップ扱い）。チーム戦の名前もチームの箱へドラッグできる（タップで次のチームへ、も残す）
- 司会の2つ目の進行パネル: モードの下に「もう1つ」のモード選択（この端末の localStorage `hostMode2`）。クイズとビンゴなどを同時に操作できる。自動進行（締切・みんはや・カードゲーム・投票）はモードに関係なく driver が回す
- クイズのタイマーを止める/再開（4択・多数派・自由記述・リレー・ヒント当て）
- 大画面は司会が選んだものを出す（モードとは連動しない）: 進行タブ右「大画面」で出すものをタップした順に最大4つ。2つは左右、3つは上2つ＋下1つ、4つは4分割。いまのモードが出ていなければ「これだけ出す／追加して分割」。出していない別進行のババ抜き・大富豪は隅に小さく（位置は右下/左下/右上/左上/出さない）
- 大画面の配置: 分け方を選べる（2つ=左右/上下、3つ=上2下1/上1下2/左1右2/左2右1/横3、4つ=4分割/左1右3/上1下3/横4。ui.js の `SCR_LAYOUTS`/`scrLayout()`）。左の幅・上の高さはスライダーで25〜75%。司会画面の配置図で名前をドラッグすると場所を入れ替え
- クイズのセット（分野）: `qbank/{qid}/set`。問題タブはセットごとに見出し（名前を変える）、チェックで選んで「このセットに」。進行で「出題するセット」を選ぶと `game/qset` に入り、第N問/全M問・次の問題はそのセットの中だけ（切り替えると game/q を消して第1問から）。game/q/set に名前が入り、大画面とスマホに「セットA 第1問」
- 運営メモ: 司会のタブ「メモ」。文字は自動保存、画像・PDF・Excel などを添付（ボタン・ドロップ・貼り付け）。画像はその場で大きく、PDF は画面内で表示＋新しいタブ／保存
- カードの処理の引き取り: driver の司会端末が止まっていて、引く・出す操作が4秒以上残っている（または自動で引く時間を大きく過ぎている）と、開いているほかの司会端末が自動で `game/driver` を引き取る（host.js の `cardStalled()`）。busy が20秒以上返ってこなければ解除。スマホは引いて8秒たっても変わらなければ「司会の画面が止まってるかも」
- ババ抜きのシャッフル: 狙われている（引く人がカードを選んでいる）間はできない。シャッフルするとテーブルに `shuf: {pid, at}` が入り、引く人の画面では相手の扇、本人の画面では自分の手札が混ざる動き
- 大富豪の動き: 出したカードが場へ飛ぶ・8切り/革命/流れた・配ったときに手札が真ん中から配られる・身分の交換で渡したカードが出ていき、もらったカードが入ってくる
- 回答履歴の削除: 履歴表の問題番号の×で1問ずつ（点も取り消すか選べる）、「回答履歴を全部消す」（点数はそのまま）
- 投票結果の削除: 投票の発表後に「この結果を消す」、これまでの投票の一覧で1件ずつ「消す」と「全部消す」（game/vote・ballots・voteLog を消す。配った点はそのまま）
- ワード人狼・数字ならべ（27旅行のアプリ from27trip-portal から移植。データ・判定・文言はそちらの app.js と同じ）: `js/wn.js`（言葉の組248・話題・数字のお題18・進行の計算）、`js/wnhost.js`（司会：設定・進行・場面の操作・言葉集）、`js/wnview.js`（スマホ・大画面・司会で共通の表示）。モード「ワード人狼」「数字ならべ」。遊ぶ人（ログイン中から外せる）を選んで「配って始める」と、その人のスマホがその画面になる。司会の自動進行（全員そろって3秒・時間切れ）は driver が回す。場面の操作＝1つ前に戻す（最大5回。点を配ったあとは不可）・進める・+10秒/+30秒/+1分・止める/再開・ここで終える。ワード人狼は勝った人・負けた人に点（設定）。移植していないもの：デモ（CPU）、参加の申請（受付）、ログの参加者への公開設定（ログは司会だけ＝元の初期値）、読み上げ、管理者も遊ぶ、チームのポイント
- 開催概要・費用徴収: 設定タブの「開催概要（ログイン前のページ）」で内容を入れてオンにすると、ログイン前のスマホに概要と参加者の表（番号・名前・本人確認・管理者確認）が文字小さめの1画面で出る。ログインは右上のボタン。ログイン後はトップに「会費の振込」（振込画面の写真を添えてチェック／写真なしでチェック）。司会は設定タブの「費用徴収」で管理者の欄をタップ、写真は「写真」で見る。中身（口座など）はリポジトリに入れず Firebase にだけ置く
- 司会の右列: 「大画面・ポイント付与・チーム戦・タイマー・回答履歴・点数調整」（別進行中はババ抜き・大富豪も）を上のボタンで切り替え、下だけ書き換わる（この端末の localStorage `hostSide`）
- iPhone画面（大画面のパネル `mirror`）: iPhone の画面ミラーリング（AirPlay）で大画面のPCの受信アプリ（Windows は AirServer など）に映し、大画面で「映す窓を選ぶ」→ その窓をブラウザの画面共有（getDisplayMedia）で取り込んで出す。取り込みは一番外の screen.html が持ち（`window.__mirror`）、分割の iframe はそれを借りて映すので、分け方を変えても切れない。司会のプレビューでは選べない。DB には何も書かない
- 総点検での手直し: クイズの大きいボタンは問題のすぐ下に1つだけ（`data-act=step`。出題する／締め切る／正解を発表／確定して発表。パネル内の同じボタンは置かない）。「もう1つ」は使うまで1行（`mode2-open` で開く）。スマホはログイン後に上のバーのタイトルを隠す。幅520px以下は残り時間の「21:00まで」を省く。PC の設定タブは2列
- ガラスの画面切り替え: `js/glass.js`（はしの共通部品 glass_kit v1。中身の出方だけ、はしの指定で左上から右下へ順に変えてある。枠の濃さも1つの動きにまとめてある（WebKit で消えた枠がまた出て曇るため）。ほかは変えない）。押した所（無ければ見出し）からすりガラスの枠が広がって中身が出る。画面を描き替える直前に `go()` を呼ぶ。司会＝タブ・モード・右の列（`#tabBody` で全タブを包んでいる）、スマホと大画面＝`view(el, nav)` の nav で判断。操作のあとの描き替えと、クイズの答える場面（中身が遅れると不利）・大画面の順位と写真には使わない。司会は場面（`sceneOf()`。クイズの段階・投票・ワード人狼・数字ならべ・大富豪の回）が変わったパネルだけも動かす（`glassScene`）。ワード人狼・数字ならべは、配ったとき・場面（phase・round）が変わったときも動かす（数字ならべの順位表のスマホだけは早い者勝ちなので、ふわっとだけ）。大画面の大富豪は次の回も。カードゲームのテーブルと手元（`.bb-round` `.bb-me` `.sx-table` `.sb-table`）は light の枠。切り替えで出る部品を足したら pane か text に入れる（入れないと先に出てしまう）。プレビューの iframe でも使わない。スマホ・タブレット（`LITE`＝pointer: coarse）は iPhone で全面が曇って見えるので、枠も中身もぼかしなし（CSS の html.lite）。開いた直後の円の動きの間（`openAt` から1.4秒）に遅れて届いた描き替えでは、動きをやり直さない。各 HTML の `g-pre` は JS が動く前の中身を隠すもの。最初に描いた直後（失敗の表示も）に `gReady()` で外す
- リレーの往復: `game/q/back: true`（`qbank/{qid}/back` が初期値。出題前に司会が人数 `game/q/runners`（4〜7人）と「1周／往復」と合計の制限時間を変えられる）。順番は `relaySeq(q)`（order＋逆順。5人なら10回答で、最後の人は続けて2回）。`order` は人の並びのまま、`turn`・`steps` は通し番号。1回答ごとに配点、クリアのボーナスは1人1回。1分以上は「1:45」表示。大画面は `relayHTML()` で人数ぶんの列に分け、上の段が行き・下の段が帰り。TSV の形式は「往復リレー」
- リレーの運営メモ: `qbank/{qid}/memo`（4000字以内。qbank なので司会しか読めない）。問題の編集画面と、進行中の「運営メモ（解答例）」で見る・直す。`accept` は発表のとき大画面に出るが、メモはどこにも出さない
- クイズの進行パネル: 上から「第N問 → 段階の帯 `stepsBar()` → 問題と正解 → 配信できてないときの案内 `destBar()`（1タップで全員のスマホ・大画面に出す） → いますることと大きいボタン `actBox()` → 中身」。早押しとリレーの○×も `actBox` の中
- 司会の操作の取りこぼし対策: `busyWrap` は裏の書き込み中に押されたら捨てずに待って実行。押している間（`pressing`）は描き替えを待つ。`setHTML()` は中身が同じなら触らない。場面が変わった直後の連打は `tapOK()` で無視。早押しの○×は `data-pid`、リレーの○は `data-t` で「押した時に見えていた人」だけに効かせる。クイズの処理役の端末が止まったときも `quizStalled()` でほかの司会端末が引き取る。司会の操作を足すときもこの形に合わせる
- 出題する順番: 問題タブの右の箱に、一覧からドラッグ（スマホは左の点々か「順番に入れる」）で並べる。`game/qline`（問題IDの配列）と `game/qset: '*'` で、`runQs()` がその順になる。進行タブのセット選びで「並べた順／全部／セット」を切り替え
- 消した問題: 出している問題が `qbank` から消えたら `dropStale()` が `game/q` を消す。「クイズを初期化」（`resetQuiz()`）は game/q・answers・buzz・results・hintWord（選べば scores も）を消す
- 全員の○×: 司会の「参加者の状況」に、正解・不正解・未回答の人数と名前（`marksBar()`）、各カードに○×（`quizMarks()`）。4択・自由記述は発表前から司会にだけ出る。多数派は発表後。履歴表のマスには答えも出す
- クイズの精査で決めたこと: 司会が2台でも同じ結果になるよう、自由記述の○×の切り替えは `results/{rk}/j/{答え}`（`t` が無い results は下書きなので履歴に出さない）、ポイント形式で選んだ人は `game/q/award/{pid}` に置く（端末の変数に持たない）。採点（`doReveal`・`drive()`）は `quizReady()`（点数・問題・履歴・その問題の回答を読み終えた）まで動かさない。やり直し `redoQ` は点の取り消しと出し直しを1回の update で書き、問題は qid で探す（`newRound()`）。スマホは送る前に `pend:{rk}` を残し、送信中に読み込み直しても開き直したときに送り直す（`resumeSend`）。受付中なのに断られたら「受け付け済み」（`mine.v == null`）として出す。壊しにいくテストは 遅い回線＋司会2台＋途中の読み込み直し＋点数の検算（scores＝results の合計）
- 問題ごとの回答者の指定: `game/q/only/{pid}: true`（無ければ全員。効くのは 4択・多数派・自由記述・早押し・みんはや＝ui.js の `ONLY_TYPES`/`onlyOf()`）。出題前（ready）の進行パネル「答える人」で名前かチームをタップ（`onlyPicker()`/`setOnly()`）。`qbank/{qid}/only` にも保存し、次に出すとき `newRound()` が引き継ぐ（名簿にいない人・見学は外す）。指定外の人のスマホは「この問題は見るだけ」、大画面は準備中に答える人の名前。司会の人数・自動の締め切り・全員お手つきの判定は `quizPids()`（指定の人だけ）。ルールでも answers/buzz を断り、司会側でも指定外の回答は数えない（`onlyPick()`）
- クイズの司会ボード（進行パネルの作り）: 上から「第N問・形式・配点｜右上に残り時間と時間調整 `qClock()`（−10秒・＋10秒・止める。出題前は制限時間 `game/q/limit` を変える。`data-act=q-time`） → 段階の帯 → 問題と正解（例） `answerLine()` → 人数の帯 `qStats()`（答える人・回答・正解・不正解・まだ。形式ごと） → 配信の案内 → いますることと大きいボタン `actBox()` → 中身 → 次の問題の予告と前後のボタン」。残り時間と回答数は中身に重ねて出さない
- 司会が複数端末のときの押し間違い止め: 自分が押していないのに場面（問題・段階）が変わったら、その端末の進行パネルと状況の操作を約1.2秒受け付けない（`holdOps()`・`held()`・body.held。回答者が替わっただけなら処理役でない端末だけ0.7秒）。`myOpAt` はこの端末で最後に操作した時刻
- 穴埋めリレー: `qbank/{qid}/fill: true`（出題前の「回り方」で 1周／往復／穴埋め）。答え（accept）が番号つきの枠になり（1個目が①。写真の穴の番号と合わせる）、答えが全部出るまで何周でも回る。`game/q`: fill, slotN（答えの数）, turn（○×の通し回数。いまの人は ui.js の `relayNow()`＝order[turn % 人数]）, steps[{pid, a, i: 枠の番号}], miss/{pid}: ×の数。司会は全部の答えを見ながら言われた枠の ○（`relay-ok` に data-i）、間違い・パスは ×（次の人へ）、押し間違いは「取り消す」（`fill-undo`）。大画面は `fillHTML()`：上に写真と番号つきの枠、下に座っている順の人（○×の数、いまの人が薄紫）。発表で残りの答えも開く。1個ごとに配点、全部出たら全員にボーナス。TSV の形式は「穴埋めリレー」
- 曲のリクエスト: スマホ右上の「曲」（ログイン後はどの画面でも出る）→ 書いて送る。送った分の取り消しと結果（通りました／見送り／確認待ち）もそこで見える。司会は右の列「曲リクエスト」（未対応の数が付く。届いたら下に知らせ）で ○（通す）×（拒否）を押す（もう一回押すと戻る）・消す。大画面とほかの参加者には出さない
- いまの画面: 参加者の状況の下に、大画面のプレビューと参加者のスマホ（`index.html?as=pid` の見るだけモード、390px幅で描いて縮小）を並べる。「大画面を大きく」「テーブルを大きく見る」で司会端末に16:9で開ける

## デザイン

- **色は黒と薄紫**（はしの指定）。背景は黒、アクセントは薄紫 `--accent: #c4b5fd`（上の文字は `--on-accent` の濃い紫）。全画面ダーク固定。4択の色とチーム色はそのまま。
- **Appleのデザインが見本**。すりガラス（backdrop-filter）の素材、細い区切り線、太さは600まで。
  グラデーション文字・絵文字・発光・派手な影などの「AIっぽい」装飾は使わない。
- 大画面のロビーには参加者の名前を出さない（人数だけ）。
- 司会の「進行」タブは、左に進行操作、右に「参加者の状況」（全員の回答・早押し順・ビンゴのリーチ/あと何個・点数）を並べる。ポイント形式はこの一覧をタップしても配れる。
- スマホ優先。日本語はシステムフォント（Hiragino / Noto Sans JP 系）。外部フォントは使わない。
- 4択の色と形はモノクロでも区別できるように: 赤▲ 青◆ 黄● 緑■。
- 大画面は16:9を前提に、遠くからでも読める文字サイズで。
- 通信が切れたら、各画面に「再接続中…」を表示する（`onConnected`）。

## テスト方法

`?fake=` のときは uid をタブごとに sessionStorage に保つ（リロードしても同じ人のまま）。簡易DBは本番のルールを効かせるので、テストのあとは fake サーバーの出力に `DENIED` が無いかを必ず確かめる（以前、司会が手札をまとめて読む書き方が本番ルールで拒否されてババ抜きが止まったが、ルールを見ない簡易DBでは見つからなかった）。
司会画面は本番では起動時にルールが古くないかを確かめ、古ければ上に赤い帯で張り替えのリンクを出す。

この開発環境では Firebase エミュレータのダウンロードがブロックされたため、簡易DBで動作を確認する。

```
npm i
npm run fake      # ws://localhost:8787
npm run serve     # http://localhost:8000
# http://localhost:8000/host.html?fake=localhost:8787 など
```

Playwright で参加者30人（コンテキストを分ける）＋司会＋スクリーンを同時に開き、全形式とビンゴを1周させる。本番のルールは、Firebaseコンソールの「ルール」→「ルールプレイグラウンド」で主要な書き込み（ログイン＝proofs+claims、パスワード違いの拒否、回答、締切後の回答拒否、他人名義の書き込み拒否）を確認する。

## 公開手順（はし側の作業）

1. Firebase: Realtime Database を作成し（リージョンはシンガポール asia-southeast1）、Authentication で「匿名」を有効化し、`database.rules.json` の中身をルールに貼って公開。
2. `js/config.js` に firebaseConfig を入れて push。
3. GitHub: Settings → Pages → Branch: `main` / `/ (root)`。URLは `https://shashikata.github.io/-27-dousoukai/`。
4. 本番前に、友達5〜10人で同時にリハーサルする。

## 公開・ルール変更のときの決まり（はしの指示）

- main に push する前に `npm run stamp` を実行する（js/css の参照に `?v=` を付けて、ブラウザに残った古いファイルと新しいファイルが混ざって「接続中…」で止まるのを防ぐ）。stamp は `version.json` も書き、開いている画面は1分ごとにそれを見て、版が変わっていたら上に「新しいバージョンがあります［更新する］」を出す（`?r=版` を付けて開き直すので HTML のキャッシュも避けられる）。
- `database.rules.json` を変えたら、はしに**必ず両方のリンク**を送る:
  - 張り替える内容: https://raw.githubusercontent.com/shashikata/-27-dousoukai/main/database.rules.json （全部コピーして貼る）
  - 張り替える場所: https://console.firebase.google.com/project/dousoukai-d748e/database/dousoukai-d748e-default-rtdb/rules （貼って「公開」）
