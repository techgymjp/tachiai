// 撮った画面に見出しを付け、docs/store/play/ と listings.json を作る。見出しと掲載文は docs/store/listings/src/<言語コード>.txt
// 1行目=アプリ名 2行目=簡単な説明 3行目=フィーチャーグラフィックのひとこと 4〜9行目=見出し6つ、--- の後=詳しい説明
// 使い方: NODE_PATH=$(npm root -g) node tools/store/compose.cjs <撮影の出力先> [ja,en,...]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../../'), SRC = R + 'docs/store/listings/src/', PLAY = R + 'docs/store/play/';
const CODE = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
const NAME = ['1-clash', '2-breath', '3-tell', '4-dodge', '5-result', '6-moves'];
const [shots, only] = process.argv.slice(2), uri = f => `data:image/${f.endsWith('jpg') ? 'jpeg' : 'png'};base64,` + fs.readFileSync(f).toString('base64');
const read = l => { const [h, b] = fs.readFileSync(SRC + CODE[l] + '.txt', 'utf8').split('\n---\n'), x = h.split('\n'); return { title: x[0], short: x[1], tag: x[2], heads: x.slice(3), full: b.trim() }; };
const css = '*{margin:0;box-sizing:border-box}@font-face{font-family:Boku;src:url(' + 'data:font/woff2;base64,' + fs.readFileSync(R + 'fonts/yuji-boku-subset.woff2').toString('base64') + ')}body{overflow:hidden;background:#0b0708;color:#fbf0dd;font-family:"Noto Sans",sans-serif;font-weight:900}:lang(ja) body{font-family:"Noto Sans JP"}:lang(zh) body{font-family:"Noto Sans TC"}:lang(ko) body{font-family:"Noto Sans KR"}:lang(ja) body,:lang(ko) body{word-break:keep-all}';
const fit = (id, min) => { const e = document.getElementById(id); let s = parseFloat(getComputedStyle(e).fontSize); while ((e.scrollWidth > e.clientWidth || (id === 'h' && e.scrollHeight > e.clientHeight)) && s > min) e.style.fontSize = (s -= 2) + 'px'; return s; };
(async () => {
  const json = {}; for (const l in CODE) { const t = read(l); json[CODE[l]] = { title: t.title, short: t.short, full: t.full }; }
  fs.writeFileSync(R + 'docs/store/listings/listings.json', JSON.stringify(json, null, 1) + '\n');
  const b = await chromium.launch();
  for (const l of only ? only.split(',') : Object.keys(CODE)) {
    const t = read(l), dir = PLAY + CODE[l], html = `<html lang="${l}" dir="${['ar', 'ur'].includes(l) ? 'rtl' : 'ltr'}"><style>${css}`;
    fs.mkdirSync(dir + '/screenshots', { recursive: true });
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    for (let i = 0; i < 6; i++) {
      await p.setContent(`${html}#h{position:absolute;inset:36px 50px auto;height:236px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:88px;line-height:1.2;text-wrap:balance}
        body{background:linear-gradient(#a32a1e,#4a120d)}img{position:absolute;left:92px;top:304px;width:896px;height:1593px;border-radius:44px;box-shadow:0 0 0 8px #1a0c0a,0 20px 60px #000a}</style><body><div id="h"><span>${t.heads[i]}</span></div><img src="${uri(`${shots}/${l}/${i + 1}.png`)}"></body></html>`);
      await p.evaluate(() => document.fonts.ready); await p.evaluate('const fit = ' + fit.toString() + ';fit("h",40)');
      await p.screenshot({ path: `${dir}/screenshots/${NAME[i]}.jpg`, type: 'jpeg', quality: 88 });
    }
    await p.setViewportSize({ width: 1024, height: 500 });
    const name = t.title.split(/[:：〜]/)[0].trim();
    await p.setContent(`${html}img{position:absolute;inset:0;width:1024px;height:500px}#s{position:absolute;inset:0;background:linear-gradient(#0b0708b3,#0b070880 38%,transparent 48%)}
      div{position:absolute;inset-inline:90px;text-align:center;white-space:nowrap}#t{top:26px;font-size:86px;line-height:1.35;text-shadow:0 4px 24px #000}:lang(ja) #t{font-family:Boku;font-weight:400}#g{top:140px;font-size:36px;font-weight:700;color:#ffcf8a;text-shadow:0 2px 12px #000}</style><body><img src="${uri(R + 'assets/feature-bg.jpg')}"><p id="s"></p><div id="t">${name}</div><div id="g">${t.tag}</div></body></html>`);
    await p.evaluate(() => document.fonts.ready); await p.evaluate('const fit = ' + fit.toString() + ';fit("t",40);fit("g",20)');
    await p.screenshot({ path: `${dir}/feature-graphic.png` }); await p.close(); console.log(l, 'ok');
  }
  await b.close();
})();
