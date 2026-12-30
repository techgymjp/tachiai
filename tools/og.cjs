// シェア用の画像 og.jpg を撮る。文字や画面表示のない、立ち合いで向き合う場面（1200x630）。
// 使い方: python3 -m http.server 8123 を動かしておき、NODE_PATH=$(npm root -g) node tools/og.cjs <出力.png>
// 出力は2倍の大きさなので、1200x630 の JPEG に縮めて og.jpg にする。
const { chromium } = require('playwright');
const [out, v] = process.argv.slice(2);
const o = { gap: 0.76, cam: [3.15, 0.66, 0.62], look: [0, 0.55, 0.04], fov: 26, pose: 'set', ...JSON.parse(v || '{}') };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route('**/js/main.js*', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: await x.text() + `
window.shoot = o => { // 毎コマの描画を止めてから、決めた姿勢とカメラで描く
  $('help').hidden = false; me.fp = false; me.root.visible = true; me.narrow = 1;
  for (const [r, z] of [[me, o.gap], [op, -o.gap]]) { r.snap(o.pose); r.breath = 0; r.root.position.set(0, 0, z); r.apply(); }
  const c = st.camera; c.position.set(...o.cam); c.fov = o.fov; c.updateProjectionMatrix(); c.lookAt(...o.look);
  st.crowd(secs(), 'lean', 2);
  (function draw() { st.renderer.render(st.scene, c); requestAnimationFrame(draw); })();
};` }); });
  await p.goto('http://localhost:8123/'); await p.waitForFunction(() => window.shoot, null, { timeout: 40000 });
  await p.addStyleTag({ content: 'body>:not(#view){visibility:hidden!important}body>:not(#view) *{visibility:hidden!important}' });
  await p.evaluate(o => shoot(o), o); await p.waitForTimeout(900); await p.screenshot({ path: out }); await b.close();
})();
