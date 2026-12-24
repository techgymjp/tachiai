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
