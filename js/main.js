import * as THREE from '../vendor/three.min.js';
import { CFG } from './config.js';
import { makeBreaths, breathAt, judge } from './judge.js';
import { Rikishi, POSES as P } from './rikishi.js';
import { makeStage } from './stage.js';
import { Sound } from './audio.js';
import { LANGS, RTL, detect, texts } from './i18n.js';

const $ = (id) => document.getElementById(id);
const SHARE_URL = 'https://techgymjp.github.io/tachiai/';
const store = {
  get(k) { try { return localStorage.getItem('tachiai.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('tachiai.' + k, v); } catch { /* 保存できなくても遊べる */ } },
};
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('touch', touch);
const secs = () => performance.now() / 1000;

// ---------- 言葉 ----------
let lang = store.get('lang'), T;
if (!LANGS[lang]) lang = detect(navigator.languages ?? [navigator.language ?? 'en']);
let loaded = false;
function setLang(l) {
  lang = l; T = texts(l);
  document.documentElement.lang = l;
  document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  document.title = T.title;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  $('startText').textContent = loaded ? T.start : T.loading;
}
for (const [k, [name]] of Object.entries(LANGS)) $('lang').add(new Option(name, k));
setLang(lang); $('lang').value = lang;
$('lang').onchange = (e) => { setLang(e.target.value); store.set('lang', lang); };

// ---------- 舞台 ----------
const st = makeStage($('view'), touch);
const me = new Rikishi({ skin: 0xdc9c6c, mawashi: 0xa32a1e, sagari: 0xd8573f, lite: touch });
const op = new Rikishi({ skin: 0xe2a878, mawashi: 0x1f3f78, sagari: 0x4f7cc4, lite: touch });
me.root.rotation.y = Math.PI;
op.lift = CFG.breath.lift; me.lift = 0.03;
st.scene.add(me.root, op.root);
const snd = new Sound(CFG.sound);

// ---------- 進行 ----------
// mode: title / ready / set（両手をついた）/ matta / clash / result
const S = { mode: 'title', breaths: [], up: {}, slow: 1, slowUntil: 0, shake: 0, hype: 0, t: 0 };
const held = { left: false, right: false };
let best = parseFloat(store.get('best')); if (!(best >= 0)) best = null;

function mode(m) { S.mode = m; S.t = 0; document.body.dataset.mode = m; }
function word(w) { const e = $('word'); e.textContent = w; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function resetBodies() {
  for (const r of [me, op]) { r.snap('ready'); r.breath = 0; }
  me.root.position.set(0, 0, CFG.move.start); op.root.position.set(0, 0, -CFG.move.start);
  S.hype = 0; S.cam = null;
}
function toReady(msg) {
  mode('ready'); S.up = {}; S.kind = null;
  $('hint').textContent = msg;
  snd.crowd(1, 0.8);
}

function press(side) {
  if (S.mode === 'title' || held[side]) return;
  held[side] = true; pad(side);
  if (S.mode === 'ready' || S.mode === 'result') snd.place();
  if (held.left && held.right) trySet(); else if (S.mode === 'ready') snd.crowd(CFG.sound.hushOneHand, 0.4);
}
function rearm() { if (held.left && held.right) trySet(); } // やり直しの間に、もう置いていた時
function trySet() {
  if (S.mode !== 'ready' && S.mode !== 'result') return;
  if (S.mode === 'result') resetBodies();
  $('result').hidden = true;
  snd.hushCheer(); snd.crowd(0, CFG.sound.hushTime);
  mode('set'); S.up = {}; S.kind = null; S.err = null;
  S.breaths = makeBreaths(secs(), CFG.breath);
}

// 離した瞬間。時刻は画面の更新ではなく、指のイベントの時刻を使う
function release(side, time) {
  if (!held[side]) return;
  held[side] = false; pad(side);
  if (S.mode === 'ready') { if (!held.left && !held.right) snd.crowd(1, 0.5); return; }
  if (S.mode === 'set') {
    S.up[side] = time;
    if (S.up.left !== undefined && S.up.right !== undefined) stand();
  } else if (S.mode === 'clash' && S.kind === 'late' && !S.hit && S.err === null) {
    S.up[side] = time; // 相手が先に立ったあとで離した
    if (S.up.left !== undefined && S.up.right !== undefined) S.err = judge((S.up.left + S.up.right) / 2, S.breaths, CFG.judge).err;
  }
}
function stand() {
  const { left, right } = S.up;
  if (Math.abs(left - right) > CFG.judge.sync) return misfire();
  const r = judge((left + right) / 2, S.breaths, CFG.judge);
  if (r.kind === 'early') {
    mode('matta'); snd.kick(); snd.breath(null); snd.crowd(0.9, 0.5);
    S.err = r.err; S.stop = false;
    return;
  }
  launch(r.kind, r.err);
}
function launch(kind, err) {
  mode('clash'); S.kind = kind; S.err = err; S.hit = false; S.done = false;
  S.dur = kind === 'late' ? CFG.move.oppChargeTime : CFG.move.chargeTime;
  snd.breath(null); snd.kick();
}
function misfire() { snd.breath(null); toReady(T.sync); }
function abort() { // 電話や通知などで指が切れた時は、負けにしない
  held.left = held.right = false; pad('left'); pad('right');
  if (S.mode === 'set') { snd.breath(null); toReady(T.hint); }
}

function impact() {
  const c = CFG.impact, k = S.kind, z = (me.root.position.z + op.root.position.z) / 2;
  S.hit = true; S.t = 0;
  const [slow, time, shake, sand] = k === 'aun' ? [c.aunSlow, c.aunSlowTime, c.aunShake, c.aunSand]
    : k === 'good' ? [c.goodSlow, c.goodSlowTime, c.goodShake, c.goodSand] : [c.lateSlow, c.lateSlowTime, c.lateShake, 70];
  S.slow = slow; S.slowUntil = secs() + time; S.shake = calm ? shake * 0.2 : shake;
  snd.impact(k === 'aun' ? 1 : k === 'good' ? 0.75 : 0.65);
  st.burst(0, 0.95, z, sand, k === 'aun' ? 3.4 : 2.4, 0.2);
  S.ring = { z, t: 0, on: k !== 'late' };
  if (k === 'aun') { word(T.aun); setTimeout(() => { if (S.kind === 'aun') { snd.cheer(1, 4); S.hype = 1; } }, time * 1000 - 120); }
  else if (k === 'good') { snd.cheer(0.6, 3); S.hype = 0.5; }
  else snd.crowd(1, 0.4);
  if (k !== 'late') { const [b, u] = k === 'aun' ? CFG.move.aunFly : CFG.move.goodFly; S.fly = { vz: -b, vy: u, y: 0, down: false }; }
}

function showResult() {
  mode('result');
  const win = S.kind !== 'late', n = S.err === null ? null : Math.abs(S.err).toFixed(2);
  $('rWin').textContent = win ? T.win : T.lose;
  $('rHow').textContent = win ? (S.kind === 'aun' ? T.aun : T.good) : n === null ? T.froze : T.beaten;
  $('rGap').hidden = n === null;
  if (n !== null) {
    $('rNum').textContent = `${n} ${T.sec}`;
    $('rSide').textContent = +n === 0 ? '' : S.err < 0 ? T.early : T.late;
    if (win && (best === null || +n < best)) { best = +n; store.set('best', n); }
  }
  $('rBest').textContent = best === null ? '' : `${T.best} ${best.toFixed(2)} ${T.sec}`;
  $('share').textContent = T.share;
  S.share = n === null ? `${T.froze}` : `${$('rHow').textContent}｜${T.shareText.replace('{n}', n)}`;
  if (!win && n !== null) S.share = `${T.beaten}｜${T.gap} ${n} ${T.sec}`;
  $('result').hidden = false; $('hint').textContent = T.again;
  snd.crowd(1, 2);
}

// ---------- 毎コマ ----------
let prev = secs();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3();
const lerp = (a, b, u) => a + (b - a) * u;

function frame() {
  requestAnimationFrame(frame);
  if (!$('help').hidden || document.hidden) { prev = secs(); return; } // 遊び方を読む間は描かない
  const now = secs(), real = Math.min(0.05, now - prev); prev = now;
  st.watch(real);
  if (now > S.slowUntil) S.slow = Math.min(1, S.slow + real * 3);
  const dt = real * S.slow;
  S.t += dt;
  step(now, dt);
  me.apply(); op.apply();
  st.particles(dt);
  S.hype = Math.max(0, S.hype - real * 0.2); st.crowd(now, S.hype);
  camera(now, real);
  st.renderer.render(st.scene, st.camera);
}

function step(now, dt) {
  const M = CFG.move, mz = me.root.position, oz = op.root.position;
  const idle = 0.5 - 0.5 * Math.cos(now * 1.7);
  if (S.mode === 'title' || S.mode === 'ready') {
    op.breath = idle; me.breath = idle * 0.6;
    op.toward('ready', 9, dt);
    me.toward({ ...P.ready, ...(held.left && { hyL: P.set.hyL }), ...(held.right && { hyR: P.set.hyR }) }, 14, dt);
    return;
  }
  if (S.mode === 'set') {
    const b = breathAt(S.breaths, now - CFG.judge.offset, CFG.breath);
    op.breath = b.v; me.breath += (0.15 - me.breath) * 0.05;
    snd.breath(b);
    op.toward('set', 6, dt);
    // 先に離した側の手は、判定を待たずすぐに上げる
    const { left, right } = S.up;
    me.toward({ ...P.set, ...(left !== undefined && { hyL: 0.6, pitch: 1.0 }), ...(right !== undefined && { hyR: 0.6, pitch: 1.0 }) }, (left ?? right) !== undefined ? 22 : 16, dt);
    const first = left ?? right;
    if (first !== undefined) { if (now - first > CFG.judge.sync + 0.03) misfire(); return; }
    if (now - CFG.judge.offset > S.breaths.at(-1).end + CFG.judge.goodLate) launch('late', null); // 相手が立つ
    return;
  }
  if (S.mode === 'matta') {
    const lunge = Math.min(1, S.t / 0.16);
    if (S.t < 0.2) { me.toward('charge', 20, dt); op.toward('halt', 12, dt); mz.z = lerp(M.start, M.start - 0.28, lunge); }
    else if (S.t < 0.75) { me.toward('halt', 10, dt); op.toward('halt', 10, dt); }
    else if (S.t < 1.9) { const p = S.t < 1.05 ? 'stand' : 'bow'; me.toward(p, 9, dt); op.toward(p, 9, dt); mz.z += (M.start - mz.z) * Math.min(1, dt * 4); }
    if (!S.stop && S.t > 0.14) { S.stop = true; word(T.matta); }
    op.breath = me.breath = 0.2;
    if (S.t > 2.1) { mz.z = M.start; toReady(`${T.gap} ${Math.abs(S.err).toFixed(2)} ${T.sec}（${T.early}）`.replace(/[（）]/g, c => lang === 'ja' || lang === 'zh-Hant' ? c : c === '（' ? ' (' : ')')); rearm(); }
    return;
  }
  // ぶつかり合いと、そのあと
  const win = S.kind !== 'late';
  if (!S.hit) {
    const u = Math.min(1, S.t / S.dur);
    if (win) {
      me.toward('charge', 24, dt); op.toward('charge', 15, dt);
      mz.z = lerp(M.start, M.contact, u); oz.z = lerp(-M.start, -M.contact, u * u);
    } else {
      op.toward('charge', 20, dt); if (S.up.left !== undefined && S.up.right !== undefined) me.toward('halt', 9, dt);
      mz.z = M.start; oz.z = lerp(-M.start, M.start - M.contact * 2, u);
    }
    if (u >= 1) impact();
    return;
  }
  const t = S.t;
  if (win) {
    if (t < 0.55) { me.toward('push', 13, dt); mz.z += (0.12 - mz.z) * (1 - Math.exp(-5 * dt)); }
    else me.toward(t > 2.3 && t < 3.2 ? 'bow' : 'stand', 5, dt);
    flight(dt);
  } else {
    const u = Math.min(1, t / M.pushedTime), e = u * (2 - u), base = lerp(M.start, 3.05, e);
    mz.z = base; oz.z = base - M.contact * 2;
    if (u < 1) {
      const w = Math.sin(t * 17) * 0.13 * (1 - u * 0.5); // すり足
      me.toward({ ...P.pushed, fzL: 0.1 + w, fzR: -0.1 - w }, 14, dt); op.toward({ ...P.push, fzL: 0.05 - w, fzR: -0.25 + w }, 14, dt);
      if (S.t % 0.12 < dt) st.burst(0, 0.1, base + 0.1, 5, 0.9, 0);
    } else { const p = t > 1.9 && t < 2.9 ? 'bow' : 'stand'; me.toward(p, 6, dt); op.toward(p, 6, dt); }
  }
  if (S.mode === 'clash' && t > (win ? 1.9 : 1.75)) showResult();
}

function flight(dt) { // 飛ばされた相手。すぐ起き上がって礼をする
  const f = S.fly, r = op.root.position, b = op.body;
  if (!f.down) {
    op.toward('fly', 10, dt);
    f.vy -= CFG.move.gravity * dt; f.y += f.vy * dt; r.z += f.vz * dt;
    b.position.y = Math.max(0, f.y);
    b.rotation.x = Math.max(-0.75, b.rotation.x - dt * 1.7);
    if (f.y <= 0 && f.vy < 0) { f.down = true; f.t = 0; snd.thud(); st.burst(0, 0.1, r.z, 60, 1.6, 0); S.shake = Math.max(S.shake, calm ? 0 : 0.04); }
    return;
  }
  f.t += dt;
  r.z = Math.max(-3.75, r.z + f.vz * dt); f.vz *= Math.exp(-6 * dt);
  b.position.y *= Math.exp(-14 * dt);
  b.rotation.x *= Math.exp(-7 * dt);
  op.breath = 0.5 - 0.5 * Math.cos(f.t * 4);
  op.toward(f.t < 0.4 ? 'sit' : f.t < 1.4 ? 'stand' : f.t < 2.3 ? 'bow' : 'stand', f.t < 0.4 ? 13 : 5.5, dt);
}

function camera(now, real) {
  const cam = st.camera, tall = cam.aspect < 1, set = S.mode === 'set', z = me.root.position.z, after = S.mode === 'result' || (S.mode === 'clash' && S.hit);
  let fov = tall ? 47 : 40;
  // 自分の肩越し。両手をつくと、ゆっくり相手へ寄っていく
  const push = set ? Math.min(1, (now - (S.breaths[0]?.t0 ?? now) + 1) / 9) : 0;
  const up = tall ? 0 : 0.12;
  me.root.visible = S.mode !== 'title';
  wantP.set(0.76 - push * 0.14, 1.2 - push * 0.16, z + 0.78 - push * 0.2);
  wantL.set(0.1 - push * 0.06, (tall ? 0.36 : 0.5) + up, -1);
  if (S.mode === 'title') { wantP.set(Math.sin(now * 0.25) * 0.25, 0.75, 1.75); wantL.set(0, tall ? 0.86 : 1.0, -1); }
  if (set) fov -= push * 5;
  if (after && S.kind !== 'late') { wantP.set(1.0, 1.4, 1.35); wantL.set(0.12, tall ? 1.3 : 1.2, op.root.position.z * 0.75 - 0.5); }
  if (after && S.kind === 'late') { wantP.set(1.5, 1.4, z + 1.3); wantL.set(-0.12, 1.1, z - 1.0); }
  if (S.mode === 'matta') { wantP.set(1.05, 1.35, z + 1.0); wantL.set(0.1, 0.75, -1); }
  if (!S.cam) { S.cam = true; camPos.copy(wantP); camLook.copy(wantL); S.fov = fov; }
  const a = 1 - Math.exp(-(after ? 4 : 5) * real * (after ? Math.max(0.35, S.slow) : 1));
  camPos.lerp(wantP, a); camLook.lerp(wantL, a); S.fov = lerp(S.fov, fov, a);
  S.shake *= Math.exp(-CFG.impact.shakeDecay * real);
  const s = S.shake;
  cam.position.set(camPos.x + (Math.random() - 0.5) * s, camPos.y + (Math.random() - 0.5) * s, camPos.z);
  cam.lookAt(camLook);
  if (Math.abs(cam.fov - S.fov) > 0.01) { cam.fov = S.fov; cam.updateProjectionMatrix(); }
  const shade = set ? 0.45 + push * 0.55 : 0;
  S.shade = lerp(S.shade ?? 0, shade, 1 - Math.exp(-(set ? 2.5 : 14) * real));
  $('shade').style.opacity = S.shade.toFixed(2);
  if (S.ring) {
    const r = S.ring; r.t += real * Math.max(S.slow, 0.3); const u = r.t / 0.6;
    st.ring.material.opacity = r.on && u < 1 ? 0.5 * (1 - u) : 0; st.ring.scale.setScalar(0.3 + u * 2.2); st.ring.position.z = r.z;
    if (u > 1) S.ring = null;
  }
}

// ---------- 指とキー ----------
const pads = {}, owner = new Map();
function pad(side) { pads[side].classList.toggle('down', held[side]); }
const at = (e) => { const t = e.timeStamp / 1000, n = secs(); return t > n - 0.4 && t <= n + 0.002 ? t : n; };
document.querySelectorAll('.pad').forEach(el => {
  const side = el.dataset.side; pads[side] = el;
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); if ([...owner.values()].includes(side)) return;
    owner.set(e.pointerId, side); snd.unlock(); press(side);
  });
  el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
});
addEventListener('pointerup', e => { const s = owner.get(e.pointerId); if (s) { owner.delete(e.pointerId); release(s, at(e)); } });
addEventListener('pointercancel', e => { if (owner.delete(e.pointerId)) { owner.clear(); abort(); } });
const keySide = { [CFG.keys.left]: 'left', [CFG.keys.right]: 'right' };
addEventListener('keydown', e => { const s = keySide[e.code]; if (s && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { snd.unlock(); press(s); } });
addEventListener('keyup', e => { const s = keySide[e.code]; if (s) release(s, at(e)); });
addEventListener('blur', () => { owner.clear(); abort(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { owner.clear(); abort(); snd.pause(); } else if (S.mode !== 'title') snd.unlock(); });
for (const ev of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart']) document.addEventListener(ev, e => e.preventDefault());

// ---------- ボタン ----------
$('start').onclick = () => {
  snd.unlock(); document.body.dataset.screen = 'play';
  resetBodies(); toReady(T.hint);
};
$('home').onclick = () => {
  $('result').hidden = true; document.body.dataset.screen = 'title';
  snd.hushCheer(); snd.crowd(0, 0.4); resetBodies(); mode('title');
};
$('helpBtn').onclick = () => { $('help').hidden = false; $('help').scrollTop = 0; $('helpClose').focus({ preventScroll: true }); };
$('helpClose').onclick = () => { $('help').hidden = true; $('helpBtn').focus(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('help').hidden) $('helpClose').click(); });
function setMute(m) { snd.mute(m); $('mute').setAttribute('aria-pressed', m); }
$('mute').onclick = () => { const m = snd.on; setMute(m); store.set('mute', m ? 1 : 0); };
setMute(store.get('mute') === '1');
$('share').onclick = async () => {
  const data = { title: T.title, text: `${T.title}｜${S.share}`, url: SHARE_URL };
  if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${data.text}\n${SHARE_URL}`); $('share').textContent = T.copied; setTimeout(() => { $('share').textContent = T.share; }, 1600); }
  catch { open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(data.text)}&url=${encodeURIComponent(SHARE_URL)}`, '_blank', 'noopener'); }
};

// ---------- 始まる前の準備（音、描画、文字） ----------
resetBodies(); mode('title');
requestAnimationFrame(frame);
await Promise.all([
  snd.prepare(p => { $('bar').style.transform = `scaleX(${p})`; }).catch(e => console.warn('音の準備に失敗', e)),
  document.fonts.load('20px Boku', '待').catch(() => {}),
]);
st.burst(0, -4, 0, 1, 0, 0); // 砂の描画も先に済ませ、衝撃の瞬間に引っかからないようにする
loaded = true; $('start').disabled = false; $('startText').textContent = T.start; $('bar').style.transform = 'scaleX(1)';
window.tachiai = { S, CFG }; // 調整と確認用
