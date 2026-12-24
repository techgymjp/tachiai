# 立ち合い一瞬

両手をついて、離した瞬間が勝負。相手の呼吸を読んでぶつかる3D相撲ゲーム（試作・段階1）。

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
| `js/judge.js` | 呼吸の時刻表と判定 |
| `js/main.js` | 進行、指とキー、カメラ、結果画面 |
| `js/rikishi.js` | 力士の体と姿勢 |
| `js/stage.js` | 土俵、照明、客席、砂 |
| `js/audio.js` | 音（すべてその場で合成） |
| `js/i18n.js` | 20言語の文言 |

組み立て作業は不要で、`main` に置いたものがそのまま公開される。

## 同梱しているもの

- three.js 0.187.0（MIT）。使う部品だけを esbuild でまとめたもの
- Yuji Boku（SIL OFL 1.1）。題名と結果に使う文字だけを抜き出したもの。日本語の `title` `aun` `good` `beaten` `froze` `matta` に新しい文字を足す時は、作り直しが必要
