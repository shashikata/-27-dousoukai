# 27 同窓会ゲーム

同窓会で使うクイズ大会＆ビンゴ大会のアプリ。みんなのスマホからアクセスして遊ぶ。
GitHub Pages（画面）＋ Firebase Realtime Database（リアルタイム同期、無料枠）で動く。

> 🚧 制作中：いまは土台だけ（Firebaseとの接続部分、セキュリティルール、共通の処理）。画面はこれから作る。設計の詳細は `CLAUDE.md` に書いてある。

## 画面

- `index.html` … 参加者用（名簿から自分を選んで参加）
- `host.html` … 司会用（名簿・問題の登録、ゲームの進行）
- `screen.html` … プロジェクターに映す大画面用

## 準備

1. Firebaseで Realtime Database を作り、Authentication の「匿名」を有効にする
2. `database.rules.json` の中身を、Realtime Database の「ルール」に貼って公開する
3. `js/config.js` に firebaseConfig を貼る
4. GitHub の Settings → Pages で `main` ブランチの `/ (root)` を公開する
