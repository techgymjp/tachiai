import * as THREE from '../vendor/three.min.js';
import { CFG } from './config.js';
import { seeded, makeBreaths, breathAt, judge, resolve, tooWide, feintBreaths, makeFoe, ANSWER } from './judge.js';
import { Rikishi, POSES as P, loadRikishi } from './rikishi.js';
import { makeStage } from './stage.js';
import { Sound } from './audio.js';
import { LANGS, RTL, detect, texts } from './i18n.js';

const $ = (id) => document.getElementById(id);
const SHARE_URL = 'https://techgym.jp/column/claude-code-game-tachiai/'; // ゲームを紹介する記事
const store = {
  get(k) { try { return localStorage.getItem('tachiai.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('tachiai.' + k, v); } catch { /* 保存できなくても遊べる */ } },
};
const native = !!window.Capacitor?.isNativePlatform?.(); // Android アプリの中か
const touch = native || matchMedia('(hover: none) and (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('touch', touch);
const secs = () => performance.now() / 1000;

// アプリ版だけの機能（広告、戻るボタンなど）。Web 版では null のまま
const app = native ? (await import('./app.js')).startApp({
  quiet: () => snd.pause(), sound: () => snd.unlock(),
  playing: () => document.body.dataset.screen === 'play' && !['result', 'offer'].includes(S.mode),
  pause() { owner.clear(); if (S.mode === 'clash' && S.waiting) { S.waiting = false; resetPlaces(); toReady(T.hint); } abort(); snd.pause(); screens(); },
  resume() { screens(); snd.unlock(); }, top: () => goTitle(), again: () => nextBout(),
}) : null;
const breakThen = app ? app.breakThen : (next) => next(); // 画面の変わり目。アプリでは広告をはさむ
function screens() { app?.banner(document.body.dataset.screen === 'title' || !$('help').hidden || app.paused || S.mode === 'result'); }

// ---------- 言葉 ----------
let lang = store.get('lang'), T;
if (!LANGS[lang]) lang = detect(navigator.languages ?? [navigator.language ?? 'en']);
const ver = (p) => `${p}?v=${document.documentElement.dataset.v}`; // 古いファイルを使わせない
let loaded = false, want = false; // want: 読み込み中に「土俵へ」が押された
function setLang(l) {
  lang = l; T = app ? { ...texts(l), ...app.texts(l) } : texts(l);
  document.documentElement.lang = l;
  document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  document.title = T.title;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  document.querySelectorAll('[data-beats]').forEach(e => { e.textContent = T.beats.replace('{m}', T[e.dataset.beats]); });
  $('startText').textContent = want ? T.loading : T.start;
}
for (const [k, [name]] of Object.entries(LANGS)) $('lang').add(new Option(name, k));
setLang(lang); $('lang').value = lang;
$('lang').onchange = (e) => { setLang(e.target.value); store.set('lang', lang); };

// ---------- 舞台 ----------
const st = makeStage($('view'), touch);
const me = new Rikishi({ tone: 0xf0dccb, mawashi: 0xa32a1e, sagari: 0xd8573f, lite: touch });
const op = new Rikishi({ tone: 0xffffff, mawashi: 0x1f3f78, sagari: 0x4f7cc4, lite: touch });
me.root.rotation.y = Math.PI;
op.lift = CFG.breath.lift; me.lift = 0.03;
st.scene.add(me.root, op.root);
const snd = new Sound(CFG.sound);

// ---------- 進行 ----------
// mode: title / ready / set（両手をついた）/ matta / clash / result
const S = { mode: 'title', breaths: [], up: {}, slow: 1, slowUntil: 0, shake: 0, mood: 'calm', moodAt: 0, t: 0 };
const held = { left: false, right: false };
let retries = 0; // 今の連勝の中で、広告を見てやり直した回数（アプリだけ）
let streak = 0, topStreak = +store.get('streak') || 0;
let best = parseFloat(store.get('best')); if (!(best >= 0)) best = null;

function mode(m) { S.mode = m; S.t = 0; document.body.dataset.mode = m; screens(); }
function word(w) { const e = $('word'); e.textContent = w; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function resetBodies() {
  resetPlaces(); S.foe = makeFoe(streak, CFG.read); S.mattas = 0; S.foul = false; S.seed = Math.random() * 2 ** 32; S.sets = 0;
}
function nextBout() { $('result').hidden = true; snd.hushVoices(); resetBodies(); toReady(T.hint); }
function sameBout() { snd.hushVoices(); resetPlaces(); S.mattas = S.sets = 0; S.foul = false; toReady(T.hint); } // 同じ相手、同じ呼吸で
function resetPlaces() {
  for (const r of [me, op]) { r.snap('ready'); r.breath = 0; }
  me.root.position.set(0, 0, CFG.move.start); op.root.position.set(0, 0, -CFG.move.start);
  me.root.rotation.y = Math.PI; op.root.rotation.y = 0;
  S.z0 = 0; S.cam = null;
}
function mood(m) { S.mood = m; S.moodAt = secs(); } // 客席の気分
function buzz(ms) { if (ms && touch) navigator.vibrate?.(ms); }
function toReady(msg) {
  mode('ready'); S.up = {}; S.kind = null; S.fin = null; me.fp = true; me.root.position.x = 0; S.cam = null;
  $('hint').textContent = msg;
  snd.crowd(1, 0.8); mood('calm');
}

function press(side) {
  if (S.mode === 'title' || S.mode === 'offer' || held[side]) return;
  if (S.mode === 'review') { ended(); return; } // 癖の見直しは、押せば飛ばせる
  if (S.mode === 'result') { if (app) return; nextBout(); } // 片手をついたら、すぐ次の1番へ
  held[side] = true; pad(side);
  const both = held.left && held.right, p = CFG.press;
  buzz(both ? p.vibrateBoth : p.vibrate);
  if (S.mode === 'ready') { // 拳が土俵につく：砂、音、揺れを、押した側から返す
    snd.place(side, both);
    st.burst((side === 'left' ? -1 : 1) * P.fpDown.hx * me.narrow, 0.05, me.root.position.z - P.fpDown.hz, p.sand, 1.15, 0);
    S.shake = Math.max(S.shake, calm ? 0 : both ? p.shakeBoth : p.shake);
  }
  if (held.left && held.right) trySet(); else if (S.mode === 'ready') snd.crowd(CFG.sound.hushOneHand, 0.4);
}
function rearm() { if (held.left && held.right) trySet(); } // やり直しの間に、もう置いていた時
function trySet() {
  if (S.mode !== 'ready') return;
  snd.hushVoices(); snd.crowd(0, CFG.sound.hushTime); mood('hush');
  mode('set'); S.up = {}; S.kind = null; S.note = ''; S.err = null; S.me = null; S.side = 1;
  S.breaths = makeBreaths(secs(), CFG.breath, seeded(S.seed + S.sets++), S.foe.feint ? 2 : 1); // だます相手は、必ず2つ以上息をする
}

// 離した瞬間。時刻は画面の更新ではなく、指のイベントの時刻を使う
function release(side, time) {
  if (!held[side]) return;
  held[side] = false; pad(side); buzz(CFG.press.vibrateLift);
  if (S.mode === 'ready') { snd.lift(side); if (!held.left && !held.right) snd.crowd(1, 0.5); return; }
  if (S.mode === 'set') {
    S.up[side] = time;
    if (S.up.left !== undefined && S.up.right !== undefined) stand();
  } else if (S.mode === 'clash' && S.waiting) { // 相手が先に立った：「受ける」しか間に合わない
    S.up[side] = time;
    const { left, right } = S.up;
    if (left !== undefined && right !== undefined) receive((left + right) / 2, Math.abs(left - right));
  }
}

// 両方そろって離した：当たる
function stand() {
  const { left, right } = S.up;
  if (Math.abs(left - right) > CFG.judge.sync) return sidestep(left < right ? 'left' : 'right');
  go('atari', judge((left + right) / 2, S.breaths, CFG.judge));
}
// 片方だけ先に離した：離した側へ変わる
function sidestep(side) { S.side = side === 'left' ? -1 : 1; go('henka', judge(S.up[side], S.breaths, CFG.judge)); }

function go(move, j) {
  S.err = j.err;
  if (j.kind === 'early') {
    S.mattas++; S.foul = S.mattas >= CFG.read.mattaMax;
    mode('matta'); me.fp = false; S.cam = null; me.root.position.x = 0; snd.kick(); snd.breath(null); snd.crowd(0.9, 0.5); snd.voice('gasp', 0.7, { at: 0.12 }); mood('lean');
    S.stop = false; return;
  }
  // 息に遅れたら、立ち方によらず相手に当たられて負け
  if (j.kind === 'late') return begin(move, 'atari', false, 'late', CFG.move.oppChargeTime);
  const f = S.foe;
  if (move === ANSWER[f.move] && tooWide(j.err, f.need)) S.note = T.tight.replace('{n}', f.need.toFixed(2)); // 読みは合っていたのに、ずれが大きい
  begin(move, f.move, resolve(move, f.move, j.err, f.err, f.need), j.kind, move === 'atari' && S.foe.move === 'atari' ? CFG.move.chargeTime : 0.27);
}
// 相手が先に立つ。離すまで（または間に合わなくなるまで）待つ
function foeGoes() {
  begin(null, S.foe.move, false, 'froze', CFG.read.windows[S.foe.move]);
  S.waiting = true; S.err = null; S.foeAt = secs();
}
function receive(t, gap) {
  const foe = S.foe.move; S.waiting = false; S.me = 'uke'; S.err = t - (S.foeAt + CFG.read.ukeWait);
  const together = gap <= CFG.read.ukeSync, f = S.foe;
  S.win = together && resolve('uke', foe, S.err, f.err + 0.05, f.needUke);
  if (foe === 'henka' && !S.win) S.note = together ? T.tight.replace('{n}', f.needUke.toFixed(2)) : T.sync;
  S.kind = S.win ? 'good' : 'beaten'; S.fin = S.win ? 'push' : 'pushed';
  if (foe !== 'atari') { S.t = 0; S.dur = 0.3; S.from = [me.root.position.clone(), op.root.position.clone()]; aim(); }
  snd.kick();
}
function begin(move, foe, win, kind, dur) {
  mode('clash'); Object.assign(S, { me: move, op: foe, win, kind, dur, hit: false, done: false, waiting: false });
  if (move === 'atari' && kind === 'aun' && win) S.kind = 'aun'; else S.kind = win ? 'good' : kind === 'late' || kind === 'froze' ? kind : 'beaten';
  // 決まり方：押し出す / 押し出される / 相手が前へ落ちる / 自分が前へ落ちる
  S.fin = win ? (move === 'henka' && foe === 'atari' ? 'foeFalls' : 'push') : (foe === 'henka' && move === 'atari' ? 'iFall' : 'pushed');
  S.from = [me.root.position.clone(), op.root.position.clone()];
  aim(); snd.breath(null); snd.kick();
}
// ぶつかる時の、両者の行き先
function aim() {
  const c = CFG.move.contact, st = CFG.move.start, gap = c * 2, m = S.me, f = S.op, a = new THREE.Vector3(0, 0, c), b = new THREE.Vector3(0, 0, -c), fx = S.foe.side * 0.72;
  if (m === 'atari' && f === 'uke') { b.z = -st * 0.9; a.z = b.z + gap; }
  if ((m === 'uke' || m === null) && f === 'atari') { a.z = st * 0.95; b.z = a.z - gap; }
  if (m === 'atari' && f === 'henka') { a.z = 0.1; b.set(fx, 0, -0.35); }
  if (m === 'henka' && f === 'atari') { b.z = -0.1; a.set(S.side * 0.72, 0, 0.35); }
  if (m === 'henka' && f === 'uke') { a.set(S.side * 0.62, 0, 0.4); b.set(a.x, 0, a.z - gap); }
  if (m === 'henka' && f === 'henka') { a.set(S.side * 0.4, 0, c); b.set(a.x, 0, -c); }
  if (m === 'uke' && f === 'henka') { b.set(fx, 0, -0.5); a.set(fx, 0, b.z + gap); }
  if (m === null && f === 'henka') { a.z = st; b.set(fx, 0, -0.1); }
  if (m === null && f === 'uke') { a.z = st; b.z = -st * 0.8; }
  S.to = [a, b];
}
function abort() { // 電話や通知などで指が切れた時は、負けにしない
  held.left = held.right = false; pad('left'); pad('right');
  if (S.mode === 'set') { snd.breath(null); toReady(T.hint); }
}

function impact() {
  const c = CFG.impact, k = S.kind, fall = S.fin === 'iFall' || S.fin === 'foeFalls', x = (me.root.position.x + op.root.position.x) / 2, z = (me.root.position.z + op.root.position.z) / 2;
  S.hit = true; S.t = 0; me.fp = false; S.cam = null; S.waiting = false;
  const [slow, time, shake, sand] = k === 'aun' ? [c.aunSlow, c.aunSlowTime, c.aunShake, c.aunSand]
    : fall ? [0.28, 0.5, 0.03, 50] : S.win ? [c.goodSlow, c.goodSlowTime, c.goodShake, c.goodSand] : [c.lateSlow, c.lateSlowTime, c.lateShake, 70];
  S.slow = slow; S.slowUntil = secs() + time; S.shake = calm ? shake * 0.2 : shake;
  if (fall) snd.play('fist_r', 0.7); else snd.impact(k === 'aun');
  st.burst(x, 0.95, z, sand, k === 'aun' ? 3.4 : fall ? 1.4 : 2.4, 0.2);
  S.ring = { z, t: 0, on: S.win && !fall };
  if (k === 'aun') { word(T.aun); snd.voice('burst', 0.45); }
  else if (S.win && !fall) snd.voice('burst', 0.8);
  else { snd.voice('gasp', 0.9); if (!S.win) snd.voice('burst', 0.4, { at: 0.1 }); }
  mood('lean');
  if (S.fin === 'push') { const [b, u] = k === 'aun' ? CFG.move.aunFly : CFG.move.goodFly; S.fly = { vz: -b, vy: u, y: 0, down: false }; }
  if (fall) S.drop = { v: 3.2, down: false, t: 0 };
}

// 負けた後、見落とした癖をもう一度見せる
function review() {
  mode('review'); resetPlaces(); me.root.visible = false; S.cam = null;
  op.snap('set'); op.heel = 0.22; mood('hush'); snd.hushVoices(); snd.crowd(0.35, 0.5);
  $('tipSaw').textContent = T['tell' + { atari: 'A', henka: 'H', uke: 'U' }[S.foe.move]];
  $('tipAns').textContent = T.answer.replace('{m}', T[ANSWER[S.foe.move]]); $('tip').hidden = false;
}
function finish() { // 立ち方を読み違えた負けだけ、癖を見直す
  const misread = !S.win && !S.foul && S.kind !== 'late' && !S.note && S.me !== S.op;
  if (misread) review(); else ended();
}

function ended() { // 連勝が止まった時だけ、アプリではやり直しをすすめる
  if (!app?.canOffer || S.win && !S.foul || !streak || retries >= CFG.app.retryMax) return showResult();
  keepTime('offer'); $('tip').hidden = true;
  app.offer(streak, CFG.app.offerTime).then(redo => { if (redo) { retries++; sameBout(); } else showResult(); });
}
function keepTime(m) { const t = S.mode === 'clash' || S.mode === 'offer' ? S.t : 0; mode(m); S.t = t; } // 決着の動きを、続きから見せる

function showResult() {
  keepTime('result'); $('tip').hidden = true;
  const win = S.win && !S.foul, n = S.err === null ? null : Math.abs(S.err).toFixed(2);
  if (win) { streak++; if (streak > topStreak) { topStreak = streak; store.set('streak', streak); } }
  const run = streak, redo = retries ? T.app_redo.replace('{n}', retries) : ''; if (!win) streak = retries = 0;
  $('rWin').textContent = win ? T.win : T.lose;
  $('rHow').textContent = S.foul ? T.foul : win ? (S.kind === 'aun' ? T.aun : S.fin === 'foeFalls' ? T.hataki : T.good) : S.kind === 'froze' && S.op !== 'atari' ? T.froze : S.fin === 'iFall' ? T.hatakare : T.beaten;
  $('rMoves').hidden = S.foul || S.kind === 'late' || !S.me;
  $('rMoves').textContent = `${T.you} ${T[S.me] ?? ''} × ${T.foe} ${T[S.op] ?? ''}`;
  $('rNote').textContent = S.note ?? ''; $('rNote').hidden = !S.note || S.foul;
  $('rGap').hidden = n === null;
  if (n !== null) {
    $('rNum').textContent = `${n} ${T.sec}`;
    $('rSide').textContent = +n === 0 ? '' : S.err < 0 ? T.early : T.late;
    if (win && S.me === 'atari' && (best === null || +n < best)) { best = +n; store.set('best', n); }
  }
  $('rBest').textContent = [run ? T.streak.replace('{n}', run) : '', best === null ? '' : `${T.best} ${best.toFixed(2)} ${T.sec}`, redo].filter(Boolean).join('　');
  $('share').textContent = T.share;
  S.share = [$('rHow').textContent, run ? T.streak.replace('{n}', run) : '', n !== null && win ? T.shareText.replace('{n}', n) : '', redo].filter(Boolean).join('｜').replaceAll('\u200b', '');
  $('result').hidden = false; $('hint').textContent = T.again;
  snd.crowd(1, 2);
}
function settled() { // 勝負が決まった瞬間。客席がいちばん沸く
  if (S.done) return; S.done = true;
  if (S.fin === 'foeFalls') { snd.hushVoices(); snd.crowd(0.12, 0.3); mood('hush'); return; } // 変わって勝つと、会場は静まり返る
  snd.voice('cheer', S.kind === 'aun' ? 1 : S.win ? 0.75 : 0.45); mood(S.win ? 'cheer' : 'polite');
}

// ---------- 毎コマ ----------
let prev = secs();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3();
const lerp = (a, b, u) => a + (b - a) * u;

function frame() {
  requestAnimationFrame(frame);
  if (!$('help').hidden || document.hidden || app?.paused) { prev = secs(); return; } // 遊び方を読む間は描かない
  const now = secs(), real = Math.min(0.05, now - prev); prev = now;
  st.watch(real);
  if (now > S.slowUntil) S.slow = Math.min(1, S.slow + real * 3);
  const dt = real * S.slow;
  S.t += dt;
  step(now, dt);
  me.apply(); op.apply();
  st.particles(dt);
  st.crowd(now, S.mood, now - S.moodAt);
  camera(now, real);
  st.renderer.render(st.scene, st.camera);
}

function step(now, dt) {
  app?.tick(dt);
  const M = CFG.move, mz = me.root.position, oz = op.root.position;
  const idle = 0.5 - 0.5 * Math.cos(now * 1.7);
  if (S.mode === 'title' || S.mode === 'ready') {
    op.breath = idle; me.breath = idle * 0.6;
    op.toward('ready', 9, dt); op.wear({ heel: 0.1, eye: 0, turn: 0 }, 0.15);
    const up = CFG.press.lift + idle * 0.02;
    me.toward({ ...P.fpDown, hyL: held.left ? P.fpDown.hyL : up, hyR: held.right ? P.fpDown.hyR : up }, CFG.press.slam, dt);
    return;
  }
  if (S.mode === 'set') {
    const b = breathAt(S.breaths, now - CFG.judge.offset, CFG.breath);
    op.breath = b.v; me.breath += (0.15 - me.breath) * 0.05;
    snd.breath(b);
    // 癖。だます相手は、しばらく別の癖を見せ、途中で本物に変わる
    const f = S.foe, n = feintBreaths(f, S.breaths.length), fake = n > 0 && now < S.breaths[n - 1].end, a = op.tell(fake ? f.feint : f.move, f.side, f.tell, now);
    op.toward(a.p, 5, dt); op.wear(a, 1 - Math.exp(-7 * dt));
    // 先に離した側の手は、判定を待たずすぐに上げ、体もそちらへ寄せる
    const { left, right } = S.up, first = left ?? right;
    me.toward({ ...P.fpDown, ...(left !== undefined && { hyL: 0.6 }), ...(right !== undefined && { hyR: 0.6 }) }, CFG.press.slam, dt);
    if (first !== undefined) {
      mz.x += ((left !== undefined ? -0.3 : 0.3) - mz.x) * (1 - Math.exp(-6 * dt));
      if (now - first > CFG.judge.sync + 0.02) sidestep(left !== undefined ? 'left' : 'right');
      return;
    }
    if (now - CFG.judge.offset > S.breaths.at(-1).end + CFG.judge.goodLate) foeGoes(); // 相手が立つ
    return;
  }
  if (S.mode === 'review') {
    op.breath = 0.5 - 0.5 * Math.cos(S.t * 2.2);
    const a = op.tell(S.foe.move, S.foe.side, 1.25, S.t); op.toward(a.p, 6, dt); op.wear(a, 1 - Math.exp(-8 * dt));
    if (S.t > CFG.read.reviewTime) ended();
    return;
  }
  if (S.mode === 'matta') {
    const lunge = Math.min(1, S.t / 0.16);
    if (S.t < 0.2) { me.toward('charge', 20, dt); op.toward('halt', 12, dt); mz.z = lerp(M.start, M.start - 0.28, lunge); }
    else if (S.t < 0.75) { me.toward('halt', 10, dt); op.toward('halt', 10, dt); }
    else if (S.t < 1.9) { const p = S.t < 1.05 ? 'stand' : 'bow'; me.toward(p, 9, dt); op.toward(p, 9, dt); mz.z += (M.start - mz.z) * Math.min(1, dt * 4); }
    if (!S.stop && S.t > 0.14) { S.stop = true; word(T.matta); }
    op.breath = me.breath = 0.2;
    if (S.t > 2.1) { mz.z = M.start; toReady(`${T.gap} ${Math.abs(S.err).toFixed(2)} ${T.sec}（${T.early}）`.replace(/[（）]/g, c => lang === 'ja' || lang === 'zh-Hant' ? c : c === '（' ? ' (' : ')')); if (S.foul) { me.fp = false; S.win = false; S.err = null; ended(); } else rearm(); }
    return;
  }
  if (S.foul) { me.toward('stand', 6, dt); op.toward('stand', 6, dt); return; }
  // ぶつかり合いと、そのあと
  if (!S.hit) {
    const u = Math.min(1, S.t / S.dur), pose = { atari: 'charge', henka: 'dodge', uke: 'uke' };
    if (S.me) me.toward(pose[S.me], S.me === 'uke' ? 12 : 24, dt);
    op.toward(pose[S.op], S.op === 'atari' ? 19 : 11, dt); op.wear({ heel: 0.1, eye: 0, turn: 0 }, 0.2);
    const uo = S.op === 'atari' && S.me === 'atari' ? u * u : S.op === 'henka' && S.waiting ? Math.min(1, u * 1.7) : u;
    mz.lerpVectors(S.from[0], S.to[0], u); oz.lerpVectors(S.from[1], S.to[1], uo);
    if (u >= 1) impact();
    return;
  }
  const t = S.t;
  if (S.fin === 'push') {
    if (t < 0.55) { me.toward('push', 13, dt); mz.z += (oz.z > mz.z - 1.1 ? 0 : -0.45) * dt; }
    else me.toward(t > 2.3 && t < 3.2 ? 'bow' : 'stand', 5, dt);
    flight(dt);
  } else if (S.fin === 'pushed') {
    if (!S.z0) S.z0 = mz.z;
    const u = Math.min(1, t / M.pushedTime), e = u * (2 - u), base = lerp(S.z0, 3.05, e);
    mz.z = base; oz.x += (mz.x - oz.x) * Math.min(1, dt * 9); oz.z += (base - M.contact * 2 - oz.z) * Math.min(1, dt * 16);
    if (u < 1) {
      const w = Math.sin(t * 17) * 0.13 * (1 - u * 0.5); // すり足
      me.toward({ ...P.pushed, fzL: 0.1 + w, fzR: -0.1 - w }, 14, dt); op.toward({ ...P.push, fzL: 0.05 - w, fzR: -0.25 + w }, 14, dt);
      if (S.t % 0.12 < dt) st.burst(mz.x, 0.1, base + 0.1, 5, 0.9, 0);
    } else { settled(); const p = t > 1.9 && t < 2.9 ? 'bow' : 'stand'; me.toward(p, 6, dt); op.toward(p, 6, dt); }
  } else { // 変わられた（変わった）側が、前へ落ちる
    const down = S.fin === 'iFall' ? me : op, up = down === me ? op : me, dir = down === me ? -1 : 1, d = S.drop;
    if (!d.down) {
      down.toward('dive', 12, dt); down.body.rotation.x = Math.min(1.2, down.body.rotation.x + dt * 3.4); down.body.position.y = 0.12;
      if (down.body.rotation.x >= 1.2) { d.down = true; snd.thud(); settled(); st.burst(0, 0.1, down.root.position.z + dir * 1.1, 90, 1.7, 0); S.shake = Math.max(S.shake, calm ? 0 : 0.05); }
    } else {
      d.t += dt; if (d.t > 0.45) { down.body.rotation.x *= Math.exp(-4.5 * dt); down.body.position.y *= Math.exp(-5 * dt); }
      down.toward(d.t < 0.45 ? 'dive' : d.t < 1.5 ? 'stand' : d.t < 2.4 ? 'bow' : 'stand', 5.5, dt);
    }
    down.root.position.z += dir * d.v * dt; d.v *= Math.exp(-(d.down ? 7 : 1.6) * dt);
    const want = Math.atan2(down.root.position.x - up.root.position.x, down.root.position.z - up.root.position.z); // よけた側は相手へ向き直る
    let diff = want - up.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); up.root.rotation.y += diff * Math.min(1, dt * 5);
    up.toward(t < 0.5 ? 'slap' : 'stand', t < 0.5 ? 14 : 5, dt);
  }
  if (S.mode === 'clash' && t > (S.fin === 'push' ? 1.9 : 1.75)) finish();
}

function flight(dt) { // 飛ばされた相手。すぐ起き上がって礼をする
  const f = S.fly, r = op.root.position, b = op.body;
  if (!f.down) {
    op.toward('fly', 10, dt);
    f.vy -= CFG.move.gravity * dt; f.y += f.vy * dt; r.z += f.vz * dt;
    b.position.y = Math.max(0, f.y);
    b.rotation.x = Math.max(-0.75, b.rotation.x - dt * 1.7);
    if (f.y <= 0 && f.vy < 0) { f.down = true; f.t = 0; snd.thud(); settled(); st.burst(0, 0.1, r.z, 60, 1.6, 0); S.shake = Math.max(S.shake, calm ? 0 : 0.04); }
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
  const cam = st.camera, tall = cam.aspect < 1, set = S.mode === 'set', z = me.root.position.z, over = S.mode === 'result' || S.mode === 'offer', after = over || (S.mode === 'clash' && S.hit);
  let fov = me.fp ? (tall ? 70 : 64) : tall ? 47 : 40;
  const push = set ? Math.min(1, (now - (S.breaths[0]?.t0 ?? now) + 1) / 9) : 0;
  const M0 = CFG.move.start;
  me.root.visible = S.mode !== 'title' && S.mode !== 'review';
  const mx = me.root.position.x, lose = S.fin === 'pushed';
  // 仕切りの間は自分の目線。左右の拳が、左右の丸のすぐ上に見える
  me.narrow = tall ? 0.66 : 1; // 縦の画面では、両手を内側に寄せる
  wantP.set(mx, 0.74, M0 + 0.16);
  wantL.set(mx * 0.6, 0.74 - 1.16 * Math.tan(tall ? 0.31 : 0.265), 0);
  if (S.mode === 'title') { wantP.set(Math.sin(now * 0.25) * 0.25, 0.75, 1.75); wantL.set(0, tall ? 0.86 : 1.0, -1); }
  if (set) fov -= push * 5;
  // ぶつかった瞬間に横へ切り替え、両者の体と客席を見せる
  const oz = op.root.position.z;
  if (after && !lose) { wantP.set(mx + 2.5, 1.2, 1.75); wantL.set(mx, over ? (tall ? 1.35 : 1.2) : 0.9, Math.min(-0.05, oz * 0.92 + 0.25)); }
  if (after && lose) { wantP.set(2.7, 1.3, z + 0.9); wantL.set(0, over ? (tall ? 1.45 : 1.2) : 0.95, z - (tall ? 0.45 : 0.65)); }
  if (S.mode === 'matta') { wantP.set(2.3, 1.3, 1.9); wantL.set(0, 1.0, -0.15); }
  if (after && (S.fin === 'iFall' || S.fin === 'foeFalls')) { const away = (S.fin === 'iFall' ? op : me).root.position.x > 0 ? -1 : 1; // よけた力士の反対側から見る
    wantP.set(3.1 * away, 1.4, 1.6); wantL.set(0, over ? (tall ? 1.35 : 1.1) : 0.6, -0.8);
    if (S.fin === 'foeFalls') { wantP.set(2.2 * away, 1.55, tall ? 4.8 : 3.9); wantL.set(-0.1 * away, over ? (tall ? 1.3 : 1.05) : 0.7, tall ? 1.15 : 0.8); } } // 手前へ倒れてくる相手を、斜め前から見る
  if (S.mode === 'review') { // 癖の出ているところへ寄る
    const f = S.foe.move, h = -CFG.move.start;
    if (f === 'henka') { wantP.set(0.1, 0.95, h + 1.55); wantL.set(0, tall ? 0.95 : 0.82, h + 0.1); }
    else { wantP.set(tall ? 2.55 : 2.1, 0.66, h + 1.6); wantL.set(0, tall ? 0.66 : 0.42, h + 0.08); }
  }
  if (!S.cam) { S.cam = true; camPos.copy(wantP); camLook.copy(wantL); S.fov = fov; }
  const a = 1 - Math.exp(-(after ? 4 : S.mode === 'clash' || S.up.left || S.up.right ? 16 : 5) * real * (after ? Math.max(0.35, S.slow) : 1));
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { owner.clear(); abort(); snd.pause(); } else if (S.mode !== 'title' && !app?.paused) snd.unlock(); });
for (const ev of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart']) document.addEventListener(ev, e => e.preventDefault());

// ---------- ボタン ----------
$('start').onclick = () => {
  snd.unlock();
  if (!store.get('read3')) { $('helpClose').textContent = T.start; S.first = true; $('help').hidden = false; $('help').scrollTop = 0; screens(); return; } // 初めての人には、先に遊び方を見せる
  breakThen(enter);
};
function enter() {
  if (!loaded) { want = true; document.body.dataset.wait = 1; $('startText').textContent = T.loading; return; } // 残りの読み込みが済みしだい始める
  document.body.dataset.screen = 'play';
  resetBodies(); toReady(T.hint);
  snd.ki(1); snd.ki(1, 0.62); // 拍子木は土俵に上がる時だけ。立ち合いの合図にはしない
}
function goTitle() {
  $('result').hidden = true; document.body.dataset.screen = 'title';
  snd.hushVoices(); snd.crowd(0, 0.4); mood('calm'); resetBodies(); mode('title');
}
$('home').onclick = () => breakThen(goTitle);
$('helpBtn').onclick = () => { $('help').hidden = false; $('help').scrollTop = 0; $('helpClose').focus({ preventScroll: true }); screens(); };
$('helpClose').onclick = () => breakThen(() => { $('help').hidden = true; screens(); store.set('read3', 1); if (S.first) { S.first = false; snd.unlock(); $('helpClose').textContent = T.back; enter(); } else $('helpBtn').focus(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('help').hidden) $('helpClose').click(); });
function setMute(m) { snd.mute(m); $('mute').setAttribute('aria-pressed', m); }
$('mute').onclick = () => { const m = snd.on; setMute(m); store.set('mute', m ? 1 : 0); };
setMute(store.get('mute') === '1');
$('share').onclick = async () => {
  const data = { title: T.title, text: `${T.title}｜${S.share}`, url: SHARE_URL };
  if (app) return app.share({ ...data, dialogTitle: T.share });
  if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${data.text}\n${SHARE_URL}`); $('share').textContent = T.copied; setTimeout(() => { $('share').textContent = T.share; }, 1600); }
  catch { open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(data.text)}&url=${encodeURIComponent(SHARE_URL)}`, '_blank', 'noopener'); }
};

// ---------- 始まる前の準備（音、描画、文字） ----------
resetBodies(); mode('title');
requestAnimationFrame(frame);
const part = { snd: 0, body: 0 }, progress = (k, v) => { part[k] = v; $('bar').style.transform = `scaleX(${part.snd * 0.6 + part.body * 0.4})`; };
const body = () => loadRikishi(ver('models/rikishi.bin'), ver(touch ? 'img/skin_s.webp' : 'img/skin.webp'));
await Promise.all([
  body().catch(body).then(() => { me.dress(); op.dress(); progress('body', 1); }), // 通信が切れたら、1回だけやり直す
  st.loadCrowd(ver('img/crowd.webp')),
  snd.prepare(ver, p => progress('snd', p)).catch(e => console.warn('音の準備に失敗', e)),
  document.fonts.load('20px Boku', '待').catch(() => {}),
]);
st.burst(0, -4, 0, 1, 0, 0); // 砂の描画も先に済ませ、衝撃の瞬間に引っかからないようにする
loaded = true; delete document.body.dataset.wait; document.body.dataset.ready = 1; $('startText').textContent = T.start;
if (want) { want = false; enter(); }
window.tachiai = { S, CFG, snd }; // 調整と確認用 @web-only
