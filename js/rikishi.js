// 力士の体と、姿勢づくり。姿勢は数値の組で、目標の姿勢へ滑らかに寄せる。
// 形は tools/build_rikishi.py が人体データから作った models/rikishi.bin。ここでは26本の骨を動かす。
import * as THREE from '../vendor/three.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const A = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// py/pz 腰の高さと前後、pitch 前傾、head 顔の向き、h* 手（こぶし）の位置、f* 足の位置、knee 膝の開き
// open 0 握る〜1 開く、palm 0 こぶしを土に向ける〜1 手のひらを前へ、hang 1 なら手は腕の向きに従う。前が +z。
const pose = (o) => ({ py: 0.98, pz: -0.05, pitch: 0.04, head: 0.05, hx: 0.40, hyL: 0.80, hyR: 0.80, hz: 0.14, fx: 0.24, fzL: 0, fzR: 0, fyL: 0, fyR: 0, knee: 0.4, open: 0.8, palm: 0, hang: 1, ...o });
export const POSES = {
  stand:  pose({}),
  bow:    pose({ py: 0.96, pz: -0.16, pitch: 0.62, head: 0.85, hx: 0.30, hyL: 0.62, hyR: 0.62, hz: 0.28 }),
  ready:  pose({ py: 0.56, pz: -0.26, pitch: 0.62, head: 0.0, hx: 0.42, hyL: 0.56, hyR: 0.56, hz: 0.24, fx: 0.36, fzL: -0.18, fzR: -0.18, knee: 1.0, open: 0.4 }),
  set:    pose({ py: 0.60, pz: -0.30, pitch: 1.12, head: 0.02, hx: 0.25, hyL: 0.055, hyR: 0.055, hz: 0.32, fx: 0.34, fzL: -0.30, fzR: -0.34, knee: 0.9, open: 0, hang: 0 }),
  fpDown: pose({ py: 0.60, pz: -0.30, pitch: 1.12, head: 0.02, hx: 0.27, hyL: 0.055, hyR: 0.055, hz: 0.56, fx: 0.34, fzL: -0.30, fzR: -0.34, knee: 0.9, open: 0, hang: 0 }), // 自分の目線での両手つき
  uke:    pose({ py: 0.66, pz: -0.22, pitch: 0.42, head: 0.0, hx: 0.34, hyL: 0.92, hyR: 0.92, hz: 0.40, fx: 0.42, fzL: 0.04, fzR: -0.22, knee: 1.0, open: 1, palm: 0.8, hang: 0 }),
  dodge:  pose({ py: 0.84, pz: -0.08, pitch: 0.42, head: 0.05, hx: 0.30, hyL: 1.16, hyR: 1.04, hz: 0.48, fx: 0.36, fzL: 0.16, fzR: -0.22, fyL: 0.02, knee: 0.6, open: 1, palm: 0.9, hang: 0 }),
  slap:   pose({ py: 0.80, pz: 0.0, pitch: 0.62, head: 0.2, hx: 0.20, hyL: 0.70, hyR: 0.78, hz: 0.66, fx: 0.38, fzL: 0.20, fzR: -0.30, knee: 0.7, open: 1, palm: 0.35, hang: 0 }),
  dive:   pose({ py: 0.74, pz: -0.05, pitch: 0.55, head: -0.1, hx: 0.42, hyL: 1.08, hyR: 1.08, hz: 0.58, fx: 0.28, fzL: -0.12, fzR: -0.34, fyL: 0.06, fyR: 0.02, open: 1, palm: 0.8, hang: 0 }),
  charge: pose({ py: 0.76, pz: -0.10, pitch: 0.92, head: 0.12, hx: 0.22, hyL: 0.94, hyR: 0.98, hz: 0.66, fx: 0.30, fzL: 0.16, fzR: -0.62, fyR: 0.03, knee: 0.5, open: 1, palm: 1, hang: 0 }),
  push:   pose({ py: 0.80, pz: 0.02, pitch: 0.58, head: 0.0, hx: 0.21, hyL: 1.10, hyR: 1.13, hz: 0.80, fx: 0.32, fzL: 0.28, fzR: -0.46, knee: 0.6, open: 1, palm: 1, hang: 0 }),
  pushed: pose({ py: 0.88, pz: -0.08, pitch: 0.0, head: 0.2, hx: 0.40, hyL: 1.02, hyR: 0.98, hz: 0.38, fx: 0.33, fzL: 0.22, fzR: -0.24, knee: 0.6, open: 1, palm: 0.5, hang: 0 }),
  halt:   pose({ py: 0.86, pz: -0.10, pitch: 0.32, head: 0.0, hx: 0.36, hyL: 0.98, hyR: 0.98, hz: 0.40, fx: 0.32, fzL: 0.08, fzR: -0.22, knee: 0.7, open: 1, palm: 0.7, hang: 0 }),
  fly:    pose({ py: 0.74, pz: -0.12, pitch: 0.26, head: 0.40, hx: 0.58, hyL: 1.24, hyR: 1.12, hz: 0.50, fx: 0.36, fzL: 0.62, fzR: 0.50, fyL: 0.42, fyR: 0.28, knee: 0.6, open: 1 }),
  sit:    pose({ py: 0.25, pz: -0.20, pitch: -0.16, head: 0.12, hx: 0.48, hyL: 0.07, hyR: 0.07, hz: -0.42, fx: 0.40, fzL: 0.56, fzR: 0.50, knee: 0.7, open: 1, palm: 0, hang: 0.6 }),
};

// ---- 形の読み込み
function unpack(raw, off, n, c, two, index) { // となりとの差で詰めた数値を戻す（詰め方は tools/build_rikishi.py）
  const o = new Int32Array(n), m = n / c; let top = 0;
  for (let k = 0; k < c; k++) for (let i = 0, v = 0; i < m; i++) {
    const p = off + k * m + i, z = raw[p] + (two ? raw[p + n] << 8 : 0), d = z & 1 ? -(z + 1) / 2 : z / 2;
    if (index) { v = top - d; if (v >= top) top = v + 1; } else v += d;
    o[i * c + k] = v;
  }
  return o;
}
let model = null;
export async function loadRikishi(url, skinUrl) {
  const [buf, im] = await Promise.all([fetch(url).then(r => r.arrayBuffer()), new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = skinUrl; })]);
  const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const raw = new Uint8Array(buf, base), d = {};
  for (const k in meta.data) d[k] = unpack(raw, ...meta.data[k]);
  const pos = (q) => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / 5000 + (i % 3 === 1 ? 0.95 : 0); return o; };
  const F = (a, c, norm) => new THREE.BufferAttribute(a, c, norm);
  const geo = (p, nn, uv, j, w, i) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', F(pos(p), 3)); g.setAttribute('normal', F(Float32Array.from(nn, v => v / 63), 3)); g.setAttribute('uv', F(Float32Array.from(uv, v => v / 8191), 2));
    g.setAttribute('skinIndex', F(Uint8Array.from(j), 4)); g.setAttribute('skinWeight', F(Uint8Array.from(w), 4, true)); g.setIndex(F(Uint16Array.from(i), 1)); return g;
  };
  const skin = geo(d.p, d.n, d.uv, d.j, d.w, d.i), rest = geo(d.p2, d.n2, d.uv2, d.j2, d.w2, d.i2);
  // 握りこぶしは、開いた手との差だけを持つ
  const mp = new Float32Array(d.p.length), mn = new Float32Array(d.p.length), sp = skin.attributes.position.array, sn = skin.attributes.normal.array, fp = pos(d.fp);
  d.fi.forEach((v, k) => { for (let c = 0; c < 3; c++) { mp[v * 3 + c] = fp[k * 3 + c] - sp[v * 3 + c]; mn[v * 3 + c] = d.fn[k * 3 + c] / 63 - sn[v * 3 + c]; } });
  skin.morphAttributes.position = [F(mp, 3)]; skin.morphAttributes.normal = [F(mn, 3)]; skin.morphTargetsRelative = true;
  const tex = new THREE.Texture(im); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  model = { meta, skin, rest, mark: d.c2, tex, pattern: pattern() };
}
function pattern() { // 左半分は梳いた髪の筋、右半分は布目
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 512; i++) { const v = 95 + Math.random() * 90 + 60 * Math.max(0, Math.sin(i * 0.31 + Math.sin(i * 0.07) * 2)); x.fillStyle = `rgb(${v},${v * 0.97},${v * 0.95})`; x.fillRect(i, 0, 1, 128); }
  x.fillStyle = '#eee'; x.fillRect(512, 0, 512, 128);
  for (let i = 0; i < 128; i += 2) { x.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.09})`; x.fillRect(512, i, 512, 1); }
  for (let i = 0; i < 512; i += 3) { x.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.05})`; x.fillRect(512 + i, 0, 1, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const X = V(1, 0, 0), M = () => new THREE.Matrix4();
// 骨の向き。y を骨の先へ、z を曲げの向き（肘・膝の出る側）へ
function frame(pos, dir, bend, out = M()) {
  const y = dir.clone().normalize(), z = bend.clone().addScaledVector(y, -bend.dot(y)).normalize(), x = y.clone().cross(z);
  return out.makeBasis(x, y, z).setPosition(pos);
}

export class Rikishi {
  constructor({ tone, mawashi, sagari, lite }) {
    this.root = new THREE.Group();    // 土俵の上での位置と向き
    this.body = new THREE.Group();    // 飛ぶ時の回転
    this.root.add(this.body);
    this.look = { tone, mawashi, sagari, lite };
    this.p = { ...POSES.ready };
    this.heel = 0.25; this.eye = 0; this.turn = 0; // かかとの浮き、目の向き、顔の向き（癖に使う）
    this.breath = 0; this.lift = 0.08;
    this.narrow = 1; this.fp = false; // 自分の目線（腕だけを見せる）
    this.sway = V(); this.swayV = V(); this.last = null; this.time = 0; // 腹の揺れ
  }

  dress() { // 読み込んだ形を着せる
    const { meta, skin, rest, mark, tex, pattern } = model, { tone, mawashi, sagari, lite } = this.look, J = {};
    for (const k in meta.joint) J[k] = A(meta.joint[k]);
    this.J = J; this.meta = meta;
    const R = this.rest = {};
    for (const n of ['hips', 'waist', 'chest', 'belly', 'neck', 'head', 'eyeL', 'eyeR']) R[n] = M().setPosition(J[n]);
    this.side = {};
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1, ua = J['fa' + s].clone().sub(J['ua' + s]), fa = J['hand' + s].clone().sub(J['fa' + s]), th = J['sh' + s].clone().sub(J['th' + s]), sh = J['foot' + s].clone().sub(J['sh' + s]);
      const elbow = ua.clone().normalize().sub(fa.clone().normalize()), h = meta.hand[s], back = A(h.palm).negate();
      R['clav' + s] = M().setPosition(J['clav' + s]);
      R['ua' + s] = frame(J['ua' + s], ua, elbow); R['fa' + s] = frame(J['fa' + s], fa, elbow); R['ft' + s] = frame(J['ft' + s], fa, elbow);
      R['hand' + s] = frame(J['hand' + s], A(h.f), back);
      R['th' + s] = frame(J['th' + s], th, V(k * 0.12, 0, 1)); R['sh' + s] = frame(J['sh' + s], sh, V(k * 0.12, 0, 1));
      R['foot' + s] = M().setPosition(J['foot' + s]); R['toe' + s] = M().setPosition(J['toe' + s]);
      this.side[s] = { k, ua: ua.length(), fa: fa.length(), th: th.length(), sh: sh.length(), hand: h.len, handRel: R['fa' + s].clone().invert().multiply(R['hand' + s]),
        ftY: J['ft' + s].distanceTo(J['fa' + s]), ball: V(J['toe' + s].x - J['foot' + s].x, -J['foot' + s].y, J['toe' + s].z - J['foot' + s].z), toe: J['toe' + s].clone().sub(J['foot' + s]), ankle: J['foot' + s].y };
    }
    this.bones = meta.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.body.add(b); return b; });
    this.at = Object.fromEntries(meta.bones.map((n, i) => [n, this.bones[i].matrix]));
    const skeleton = new THREE.Skeleton(this.bones, meta.bones.map(n => R[n].clone().invert()));
    // まわしとさがりの色（さがりは印が負）
    const g = rest.clone(), col = new Float32Array(mark.length), m = new THREE.Color(mawashi), sg = new THREE.Color(sagari), hips = meta.bones.indexOf('hips'), own = new THREE.Color();
    for (let i = 0; i < mark.length / 3; i++) {
      const cloth = rest.attributes.skinIndex.array[i * 4] === hips, c = mark[i * 3] < 0 ? sg : cloth ? m : null;
      if (c) for (let a = 0; a < 3; a++) col[i * 3 + a] = [c.r, c.g, c.b][a] * Math.abs(mark[i * 3 + a]) / 127;
      else { own.setRGB(mark[i * 3] / 127, mark[i * 3 + 1] / 127, mark[i * 3 + 2] / 127, THREE.SRGBColorSpace); col.set([own.r, own.g, own.b], i * 3); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.skin = new THREE.SkinnedMesh(skin.clone(), new THREE.MeshStandardMaterial({ map: tex, color: tone, roughness: 0.52 }));
    this.wear2 = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ map: pattern, vertexColors: true, roughness: 0.5 }));
    for (const x of [this.skin, this.wear2]) { x.bind(skeleton, new THREE.Matrix4()); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; this.body.add(x); }
    // 自分の目線用の腕。形と長さは本物のまま、画面の外になる肩先だけを少し足して、切り口を隠す
    const ag = skin.clone(), pos = ag.attributes.position, nor = ag.attributes.normal, sj = ag.attributes.skinIndex, v = V(), nv = V();
    ag.setIndex(new THREE.BufferAttribute(skin.index.array.slice(meta.armStart), 1));
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); const s = v.x > 0 ? 'L' : 'R', keep = ['fa' + s, 'ft' + s, 'hand' + s].map(n => meta.bones.indexOf(n)), u = meta.bones.indexOf('ua' + s);
      for (let c = 0; c < 4; c++) if (!keep.includes(sj.getComponent(i, c))) sj.setComponent(i, c, u);
      const ax = J['ua' + s].clone().sub(J['fa' + s]).normalize(), t = v.clone().sub(J['fa' + s]).dot(ax) - 0.12;
      if (t > 0) {
        v.addScaledVector(ax, t * 3.5); pos.setXYZ(i, v.x, v.y, v.z);
        nv.fromBufferAttribute(nor, i); nv.addScaledVector(ax, -nv.dot(ax) * 0.9).normalize(); nor.setXYZ(i, nv.x, nv.y, nv.z);
      }
    }
    this.arms = new THREE.SkinnedMesh(ag, this.skin.material); this.arms.bind(skeleton, new THREE.Matrix4()); this.arms.castShadow = this.arms.receiveShadow = true; this.arms.frustumCulled = false; this.arms.visible = false;
    this.body.add(this.arms);
  }

  tell(move, side, k, t) { // 癖。k は大きさ、t は秒
    const p = { ...POSES.set }; let heel = 0.22, eye = 0, turn = 0;
    if (move === 'atari') { p.pz += 0.17 * k; p.pitch += 0.10 * k; p.py += 0.05 * k; p.hz += 0.04 * k; heel += 0.7 * k; }
    if (move === 'uke') { p.pz -= 0.15 * k; p.py -= 0.13 * k; p.pitch -= 0.22 * k; p.hz -= 0.05 * k; p.knee += 0.3 * k; p.fx += 0.05 * k; heel = 0.22 * (1 - Math.min(1, k)); }
    if (move === 'henka') { const c = t % 1.5; if (c > 0.35 && c < 1.0) { eye = side; turn = side * (0.10 + 0.22 * k); } }
    return { p, heel, eye, turn };
  }
  wear(a, u) { this.heel += (a.heel - this.heel) * u; this.eye += (a.eye - this.eye) * Math.min(1, u * 3); this.turn += (a.turn - this.turn) * u; }

  snap(name) { Object.assign(this.p, POSES[name]); this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); this.heel = 0.1; this.eye = this.turn = 0; }

  // 目標の姿勢へ寄せる。k が大きいほど素早い（最初のコマから大きく動く）
  toward(target, k, dt) {
    const t = typeof target === 'string' ? POSES[target] : target, a = 1 - Math.exp(-k * dt);
    for (const key in this.p) this.p[key] += (t[key] - this.p[key]) * a;
  }

  apply() {
    if (!this.skin) return;
    const p = this.p, b = this.breath, up = b * this.lift, at = this.at, J = this.J, fp = this.fp;
    this.skin.morphTargetInfluences[0] = 1 - Math.min(1, Math.max(0, p.open));
    this.arms.morphTargetInfluences[0] = this.skin.morphTargetInfluences[0];
    this.wear2.visible = this.skin.visible = !fp; this.arms.visible = fp;

    // 背骨。腰、腹、胸の順に少しずつ前へ曲げる
    const pitch = p.pitch - b * 0.08, spin = (n, from, rx, sx = 1, sy = 1, sz = 1, ry = 0) => {
      const pos = J[n].clone(); if (from) pos.sub(J[from]).applyMatrix4(at[from]); else pos.set(0, p.py - 0.06 + up * 0.2, p.pz);
      return at[n].makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).scale(V(sx, sy, sz)).setPosition(pos);
    };
    spin('hips', null, pitch * 0.80); spin('waist', 'hips', pitch * 0.98, 1 + b * 0.02, 1, 1 + b * 0.03); spin('chest', 'waist', pitch * 1.12, 1 + b * 0.045, 1 + b * 0.025, 1 + b * 0.07);
    spin('belly', 'waist', pitch * 0.92, 1 + b * 0.03, 1, 1 + b * 0.06);
    // 腹は体の動きに少し遅れてついてくる
    const now = performance.now() / 1000, dt = Math.min(0.033, Math.max(0.001, now - this.time)); this.time = now;
    const c = V().setFromMatrixPosition(at.waist).add(this.root.position).add(this.body.position);
    if (this.last) {
      const v = c.clone().sub(this.last).divideScalar(dt).clampLength(0, 4); if (!this.lastV) this.lastV = v.clone();
      this.swayV.addScaledVector(v.clone().sub(this.lastV).applyAxisAngle(V(0, 1, 0), -this.root.rotation.y), -0.16).addScaledVector(this.sway, -260 * dt).multiplyScalar(Math.exp(-11 * dt));
      this.sway.addScaledVector(this.swayV, dt).clampLength(0, 0.022); this.lastV = v;
    }
    this.last = c;
    const e = at.belly.elements; e[12] += this.sway.x; e[13] += this.sway.y; e[14] += this.sway.z;
    const headX = Math.max(p.head + b * 0.03, pitch * 1.12 - 1.15);
    spin('neck', 'chest', (pitch * 1.12 + headX) / 2, 1, 1, 1, this.turn * 0.4); spin('head', 'neck', headX, 1, 1, 1, this.turn);
    for (const s of ['L', 'R']) spin('eye' + s, 'head', Math.min(0, -headX * 0.6) + 0.02, 1, 1, 1, this.turn + this.eye * 0.62);

    const qf = new THREE.Quaternion(), qp = new THREE.Quaternion(), qh = new THREE.Quaternion(), m = M(), one = V(1, 1, 1);
    for (const s of ['L', 'R']) {
      const d = this.side[s], k = d.k;
      // 肩。手を伸ばす側へ、肩甲骨ごと少し出す
      const hand = V(k * p.hx * (fp ? this.narrow : 1), k > 0 ? p.hyL : p.hyR, p.hz);
      const hang = fp ? 0.75 * Math.min(1, Math.max(0, (hand.y - 0.08) / 0.18)) : p.hang; // 目線の時、浮かせた拳は腕の延長へ向ける
      let sh0 = J['ua' + s].clone().sub(J.chest).applyMatrix4(at.chest); sh0.y += up * 0.6;
      const reach = hand.clone().sub(sh0), far = reach.length(); sh0.addScaledVector(reach.normalize(), Math.min(0.075, Math.max(0, far - 0.42) * 0.4));
      const cl = spin('clav' + s, 'chest', pitch * 1.12), cp = V().setFromMatrixPosition(cl), rest = J['ua' + s].clone().sub(J['clav' + s]).transformDirection(at.chest);
      qh.setFromUnitVectors(rest, sh0.clone().sub(cp).normalize()); m.makeRotationFromQuaternion(qh); cl.setPosition(0, 0, 0).premultiply(m).setPosition(cp);
      // 手の向き：土につく時は指の付け根が下、突く時は手のひらが前
      qf.setFromRotationMatrix(frame(V(), V(0, -1, 0.10), V(k * 0.55, 0, 1)));
      qp.setFromRotationMatrix(frame(V(), V(-k * 0.25, 0.92, 0.42), V(0, 0.3, -1)));
      const q = qf.clone().slerp(qp, p.palm);
      const f = V(0, 1, 0).applyQuaternion(q), wrist = hand.clone().addScaledVector(f, -d.hand * (1 - hang) * 0.85);
      let elbow;
      if (fp) { // 肩は目の斜め下。肘は少しだけ外へ曲げる
        const eye = V(k * (hand.x * k + 0.10), 0.44 + up, -0.22);
        elbow = wrist.clone().addScaledVector(eye.clone().sub(wrist).normalize().add(V(k * 0.10, 0.16, 0)).normalize(), d.fa);
        sh0 = elbow.clone().addScaledVector(eye.sub(elbow).normalize(), d.ua);
      } else elbow = ik(sh0, wrist, d.ua, d.fa, V(k * 0.9, -0.35, -0.45));
      const bend = elbow.clone().sub(sh0.clone().lerp(wrist, 0.5));
      const fa = wrist.clone().sub(elbow), ua = elbow.clone().sub(sh0);
      frame(sh0, ua, bend, at['ua' + s]);
      frame(elbow, fa, bend, at['fa' + s]);
      qh.setFromRotationMatrix(m.multiplyMatrices(at['fa' + s], d.handRel)); q.slerp(qh, hang);
      at['hand' + s].compose(wrist, q, one);
      // 手首のねじれは、前腕の先半分に分ける
      const z = V(0, 0, 1).applyQuaternion(q), z0 = V(0, 0, 1).applyQuaternion(qh), ax = fa.clone().normalize();
      z.addScaledVector(ax, -z.dot(ax)).normalize(); z0.addScaledVector(ax, -z0.dot(ax)).normalize();
      const tw = Math.atan2(z0.clone().cross(z).dot(ax), z0.dot(z));
      at['ft' + s].copy(m.makeRotationAxis(ax, tw * 0.55)).multiply(at['fa' + s]).setPosition(elbow.clone().addScaledVector(ax, d.ftY));

      // 足。母指球を軸に、かかとを上げる
      const fy = k > 0 ? p.fyL : p.fyR, lift = Math.min(0.85, this.heel * 0.75 + fy * 1.2), yaw = k * Math.min(0.72, p.knee * 0.55);
      const R = m.makeRotationFromEuler(new THREE.Euler(lift, yaw, 0, 'YXZ')), flat = M().makeRotationY(yaw);
      const ball = V(k * p.fx, fy, k > 0 ? p.fzL : p.fzR).add(d.ball.clone().applyMatrix4(flat)), ankle = ball.clone().sub(d.ball.clone().applyMatrix4(R));
      const hip = J['th' + s].clone().sub(J.hips).applyMatrix4(at.hips), foot = ankle.clone();
      const knee = ik(hip, foot, d.th, d.sh, V(k * p.knee, 0.25, 1)), kb = knee.clone().sub(hip.clone().lerp(foot, 0.5));
      if (kb.length() < 0.05) kb.add(V(k * p.knee * 0.1, 0, 0.1));
      frame(hip, knee.clone().sub(hip), kb, at['th' + s]); frame(knee, foot.clone().sub(knee), kb, at['sh' + s]);
      at['foot' + s].copy(R).setPosition(foot);
      const toe = d.toe.clone().applyMatrix4(R).add(foot);
      at['toe' + s].copy(fy > 0.1 ? R : flat).setPosition(toe);
    }
    for (const b of this.bones) b.matrixWorldNeedsUpdate = true;
  }
}

function ik(a, end, l1, l2, pole) { // 2本の骨の曲げ。届かない時は end を引き寄せる
  const d = end.clone().sub(a); let len = d.length(); d.divideScalar(len);
  const max = (l1 + l2) * 0.998;
  if (len > max) { len = max; end.copy(a).addScaledVector(d, len); }
  len = Math.max(len, 0.16);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const n = pole.addScaledVector(d, -pole.dot(d)).normalize();
  return a.clone().addScaledVector(d, x).addScaledVector(n, y);
}
