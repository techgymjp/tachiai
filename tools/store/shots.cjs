// ストア用の画面を撮る。npm run build のあと、www/ を http://localhost:8130 で配信しておく。
// 使い方: NODE_PATH=$(npm root -g) node tools/store/shots.cjs <出力先> ja,en,... [6]（6 を付けると遊び方の画面だけ）
const { chromium } = require('playwright'), fs = require('fs');
const [out, langs, helpOnly] = process.argv.slice(2);
const mock = () => { // 広告を出さないニセの Capacitor。画面はアプリ版と同じになる
  const ok = async () => ({});
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { App: { addListener() {}, exitApp() {} }, Share: { share: ok }, AdMob: new Proxy({}, { get: (_, k) => k === 'then' ? undefined : k === 'initialize' ? async () => { throw 1; } : ok }) } };
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const L of langs.split(',')) {
    fs.mkdirSync(`${out}/${L}`, { recursive: true });
    const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: L }), p = await c.newPage();
    p.on('pageerror', e => console.log(L, 'ERR', e.message));
    await p.route('**/js/main.js*', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: await x.text() + '\nwindow.T={S,CFG,streak:n=>{streak=n}};' }); });
    await p.addInitScript(mock); await p.addInitScript(l => { localStorage.setItem('tachiai.lang', l); localStorage.setItem('tachiai.read3', 1); }, L);
    await p.goto('http://localhost:8130/'); await p.waitForFunction(() => window.T);
    const shot = n => p.screenshot({ path: `${out}/${L}/${n}.png` }), wait = t => p.waitForTimeout(t);
    const M = m => p.waitForFunction(m => document.body.dataset.mode === m, m, { timeout: 40000 });
    await p.tap('#helpBtn'); await p.evaluate(() => { document.querySelector('#help').scrollTop = 0; help.scrollTop += document.querySelector('.moves').getBoundingClientRect().top - 72; }); await wait(200); await shot('6'); if (helpOnly) { console.log(L, 'ok'); await c.close(); continue; } await p.tap('#helpClose');
    await p.tap('#start'); await M('ready');
    await p.evaluate(() => { window.F = (s, t, i) => document.querySelector(`[data-side=${s}]`).dispatchEvent(new PointerEvent(t, { pointerId: i, bubbles: true })); Object.assign(T.CFG.breath, { count: [1, 1], longHold: 0, settle: 0.2 }); T.CFG.impact.aunSlowTime = 5; });
    // 息の終わりを今に合わせて離す
    const bout = async (foe, me, set) => { await p.evaluate(([foe, set]) => { const { S } = T; S.foe.move = foe; S.foe.feint = null; S.foe.side = 1; F('left', 'pointerdown', 1); F('right', 'pointerdown', 2); }, [foe]); if (set) { await wait(1300); await shot(set); }
      await p.evaluate(me => { T.S.breaths[0].end = performance.now() / 1000 - 0.02; F('left', 'pointerup', 1); if (me === 'atari') F('right', 'pointerup', 2); }, me); };
    await p.evaluate(() => T.streak(4));
    await bout('uke', 'atari', '2'); await p.waitForFunction(() => T.S.hit); await wait(450); await p.evaluate(() => word.getAnimations().forEach(a => { a.pause(); a.currentTime = 500; })); await shot('1'); await p.evaluate(() => word.getAnimations().forEach(a => a.finish())); await p.evaluate(() => { T.S.slowUntil = 0; });
    await M('result'); await wait(500); await shot('5'); await p.tap('#again'); await M('ready');
    await bout('atari', 'henka'); await p.waitForFunction(() => { const { S } = T; if (!S.hit || !S.drop?.down) return false; S.slow = 0.001; S.slowUntil = 1e9; return true; }, null, { polling: 30 }); await wait(1200); await shot('4'); await p.evaluate(() => { T.S.slowUntil = 0; }); await M('result'); await p.tap('#again'); await M('ready');
    await p.evaluate(() => { T.CFG.read.reviewTime = 60; T.streak(0); }); await bout('henka', 'atari'); await M('review'); await wait(1500); await shot('3');
    console.log(L, 'ok'); await c.close();
  }
  await b.close();
})();
