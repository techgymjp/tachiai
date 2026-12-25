# 立ち合い一瞬

両手をついて、離した瞬間が勝負。相手の呼吸を読んでぶつかる3D相撲ゲーム（試作・段階2：読み合い）。

公開先：https://techgymjp.github.io/tachiai/

## 手元で動かす

```bash
npm start
```

http://localhost:8080 を開く。パソコンでは F と J を押したまま待ち、同時に離す。

```bash
npm test
```

## ファイル

| ファイル | 中身 |
|---|---|
| `js/config.js` | **調整用の数値は全部ここ**（「同時」の幅、判定の幅、呼吸の速さ、揺れ、音量） |
| `js/judge.js` | 呼吸の時刻表、判定、三すくみ、相手の決め方 |
| `js/main.js` | 進行、指とキー、カメラ、結果画面 |
| `js/rikishi.js` | 力士の体と姿勢 |
| `js/stage.js` | 土俵、照明、客席、砂 |
| `js/audio.js`、`sounds/` | 音の再生と、音のファイル |
| `img/crowd.webp` | 観客12人×4姿勢の一覧画像 |
| `tools/` | 観客と音を作り直す道具（遊ぶだけなら不要） |
| `js/i18n.js`、`js/i18n_moves.js` | 20言語の文言 |
| `js/app.js`、`js/ads.js`、`js/i18n_app.js`、`js/build-info.js` | アプリ版だけの機能、広告、文言、版の表示（Web 版では読み込まない） |
| `android/`、`capacitor.config.json`、`scripts/build-web.js` | Android アプリのプロジェクトと、同梱するファイルを `www/` にまとめる道具 |
| `assets/` | アイコンと起動画面の元の絵、ストア用の背景 |
| `docs/store/`、`tools/store/` | Google Play の掲載文・画像（20言語）と、その作り方 |

組み立て作業は不要で、`main` に置いたものがそのまま公開される。

## 同梱しているもの

- three.js 0.187.0（MIT）。使う部品だけを esbuild でまとめたもの
- 観客：MakeHuman の人体データ（CC0）から描き起こしたもの
- 音：npm の game-sound-effects 0.2.5 に入っている録音（CC0）を重ねたもの。拍子木だけは計算で作成
- Yuji Boku（SIL OFL 1.1）。題名と結果に使う文字だけを抜き出したもの。日本語の `title` `aun` `good` `beaten` `froze` `matta` に新しい文字を足す時は、作り直しが必要

## 力士の形
`models/rikishi.bin` と `img/skin.webp` は `tools/build_rikishi.py` で作る。もとは [MakeHuman](https://github.com/makehumancommunity/makehuman) の人体データ（CC0）で、特定の人物はもとにしていない。姿勢は手元サーバーの `tools/pose.html` で確認できる。

## 公開の前に
`npm run stamp` で版番号を付け直す。これで、再読み込みすれば必ず新しい版になる（忘れると `npm test` が知らせる）。

## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームのファイルをアプリの中に入れているので、通信がなくても遊べる。パッケージ名は `jp.techgym.tachiai`（Google Play に一度出すと変えられない）。

- 動作確認用 APK の画面：https://github.com/techgymjp/tachiai/releases/tag/android-latest
- APK を直接：https://github.com/techgymjp/tachiai/releases/latest/download/tachiai.apk

<img src="docs/apk-qr.png" alt="リリース画面の QR コード" width="180">

- 縦画面に固定、全画面表示。遊んでいる間は画面が暗くならない
- 戻るボタン：取組中は一時停止、題名と結果の画面ではアプリを終了
- 「結果をシェア」は Android の共有メニューを開く
- プライバシーポリシー、広告の設定（必要な地域だけ）、版の番号は、遊び方のいちばん下

### 広告（Google AdMob。アプリ版だけ）

| 種類 | 出す場面 |
|---|---|
| バナー | 題名、遊び方、一時停止、結果の画面の下。取組の間とやり直しの案内では出さない |
| 全画面 | 取組を始める、もう一番、一時停止からの再開、題名へ戻る時に毎回（読み込めていなければ出さずに進む） |
| リワード | 連勝が止まった時に「広告を見て、やり直す」。同じ相手・同じ呼吸の一番をやり直せる（1つの連勝につき5回まで、8秒で自動的に結果へ）。回数は結果とシェア文に出る |

- 動作確認用 APK は、いつも Google のテスト広告。Google Play 用の .aab だけ `ADMOB_MODE=production` で本番の広告になる
- 本番の広告ユニット ID は `js/ads.js` の `production`（空の種類は出ない）、アプリ ID は `android/app/src/main/res/values/strings.xml` の `admob_app_id`

### ビルド

`main` にプッシュすると GitHub Actions（`.github/workflows/android.yml`）が APK を作り、上のリリース画面に載せる。
GitHub Secrets に `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` を登録すると、Google Play 用の署名付き .aab も作り、実行結果の Artifacts に `tachiai-release-aab` として置く。

`android/app/debug.keystore` は動作確認用の鍵（公開して問題ないもの）。Google Play 用の鍵は、絶対にこのリポジトリに入れない。

手元の Android Studio で開く時：

```bash
npm ci
npm run android:sync
npm run android:open
```

## ライセンス

著作権はテックジム株式会社にあり、許可のない複製、改変、再配布、アプリストアなどでの公開はできない。テックジムの受講生が学習のために複製、改変することは認める（公開、広告、販売は不可）。詳しくは `LICENSE`。同梱しているものは、それぞれのライセンスに従う。

## Google Play の掲載情報を作り直す

掲載文と画像の見出しは `docs/store/listings/src/<言語コード>.txt` に書く（1行目=アプリ名、2行目=簡単な説明、3行目=フィーチャーグラフィックのひとこと、4〜9行目=スクリーンショットの見出し、`---` の後=詳しい説明）。

1. `npm run build` をして、`www/` を `http://localhost:8130` で配信する
2. `NODE_PATH=$(npm root -g) node tools/store/shots.cjs <一時フォルダ> ja,en,…` で各言語の画面を撮る
3. `NODE_PATH=$(npm root -g) node tools/store/compose.cjs <一時フォルダ>` で `docs/store/play/` と `listings.json` を作る

登録と申請は `techgymjp/play-publisher` の Actions から行う。リリースノートは `docs/store/release-notes.json`。
