// 丸みのある力士の体と、姿勢づくり。姿勢は数値の組で、目標の姿勢へ滑らかに寄せる。
import * as THREE from '../vendor/three.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// 手: [左右の開き, 高さ, 前後]、足も同じ。前が +z。
export const POSES = {
  stand:  { py: 0.86, pz: -0.05, pitch: 0.06, head: 0.05, hx: 0.42, hyL: 0.72, hyR: 0.72, hz: 0.14, fx: 0.25, fzL: 0, fzR: 0, fyL: 0, fyR: 0, knee: 0.5 },
  bow:    { py: 0.84, pz: -0.16, pitch: 0.72, head: 0.95, hx: 0.31, hyL: 0.60, hyR: 0.60, hz: 0.30, fx: 0.25, fzL: 0, fzR: 0, fyL: 0, fyR: 0, knee: 0.5 },
  ready:  { py: 0.50, pz: -0.26, pitch: 0.72, head: 0.02, hx: 0.40, hyL: 0.52, hyR: 0.52, hz: 0.26, fx: 0.40, fzL: -0.14, fzR: -0.14, fyL: 0, fyR: 0, knee: 1.1 },
  set:    { py: 0.53, pz: -0.34, pitch: 1.12, head: -0.12, hx: 0.27, hyL: 0.075, hyR: 0.075, hz: 0.38, fx: 0.38, fzL: -0.26, fzR: -0.30, fyL: 0, fyR: 0, knee: 1.0 },
  fpDown: { py: 0.53, pz: -0.34, pitch: 1.12, head: -0.12, hx: 0.27, hyL: 0.075, hyR: 0.075, hz: 0.55, fx: 0.38, fzL: -0.26, fzR: -0.30, fyL: 0, fyR: 0, knee: 1.0 }, // 自分の目線での両手つき
  uke:    { py: 0.56, pz: -0.20, pitch: 0.42, head: 0.0, hx: 0.40, hyL: 0.80, hyR: 0.80, hz: 0.44, fx: 0.46, fzL: 0.04, fzR: -0.20, fyL: 0, fyR: 0, knee: 1.1 },
  dodge:  { py: 0.72, pz: -0.08, pitch: 0.42, head: 0.05, hx: 0.34, hyL: 1.16, hyR: 1.02, hz: 0.52, fx: 0.36, fzL: 0.16, fzR: -0.22, fyL: 0.02, fyR: 0, knee: 0.7 },
  slap:   { py: 0.68, pz: 0.0, pitch: 0.66, head: 0.15, hx: 0.22, hyL: 0.62, hyR: 0.70, hz: 0.72, fx: 0.38, fzL: 0.20, fzR: -0.30, fyL: 0, fyR: 0, knee: 0.8 },
  dive:   { py: 0.62, pz: -0.05, pitch: 0.55, head: -0.1, hx: 0.42, hyL: 1.10, hyR: 1.10, hz: 0.62, fx: 0.28, fzL: -0.12, fzR: -0.34, fyL: 0.06, fyR: 0.02, knee: 0.4 },
  charge: { py: 0.64, pz: -0.10, pitch: 0.98, head: 0.05, hx: 0.24, hyL: 0.86, hyR: 0.92, hz: 0.74, fx: 0.30, fzL: 0.16, fzR: -0.58, fyL: 0, fyR: 0.03, knee: 0.5 },
  push:   { py: 0.66, pz: 0.02, pitch: 0.62, head: 0.0, hx: 0.23, hyL: 1.02, hyR: 1.05, hz: 0.88, fx: 0.32, fzL: 0.28, fzR: -0.42, fyL: 0, fyR: 0, knee: 0.7 },
  pushed: { py: 0.74, pz: -0.08, pitch: 0.02, head: 0.25, hx: 0.44, hyL: 0.96, hyR: 0.90, hz: 0.42, fx: 0.33, fzL: 0.22, fzR: -0.24, fyL: 0, fyR: 0, knee: 0.7 },
  halt:   { py: 0.72, pz: -0.10, pitch: 0.36, head: 0.0, hx: 0.36, hyL: 0.92, hyR: 0.92, hz: 0.46, fx: 0.32, fzL: 0.08, fzR: -0.22, fyL: 0, fyR: 0, knee: 0.8 },
  fly:    { py: 0.62, pz: -0.12, pitch: 0.30, head: 0.45, hx: 0.62, hyL: 1.18, hyR: 1.04, hz: 0.58, fx: 0.36, fzL: 0.62, fzR: 0.50, fyL: 0.42, fyR: 0.28, knee: 0.7 },
  sit:    { py: 0.26, pz: -0.20, pitch: -0.12, head: 0.12, hx: 0.50, hyL: 0.10, hyR: 0.10, hz: -0.36, fx: 0.38, fzL: 0.46, fzR: 0.40, fyL: 0, fyR: 0, knee: 0.8 },
};

function capsule(r1, r2, len, seg = 18) { // 太さの変わる丸棒。原点から +y へ
  const p = [];
  for (let i = 0; i <= 7; i++) { const a = -Math.PI / 2 + (i / 7) * Math.PI / 2; p.push(new THREE.Vector2(Math.cos(a) * r1, Math.sin(a) * r1)); }
  for (let i = 1; i < 5; i++) { const u = i / 5; p.push(new THREE.Vector2(r1 + (r2 - r1) * u + Math.sin(u * Math.PI) * r1 * 0.07, len * u)); }
  for (let i = 0; i <= 7; i++) { const a = (i / 7) * Math.PI / 2; p.push(new THREE.Vector2(Math.cos(a) * r2, len + Math.sin(a) * r2)); }
  p[0].x = 0; p[p.length - 1].x = 0;
  return new THREE.LatheGeometry(p, seg);
}

function torsoGeometry() { // 腰から首までを、継ぎ目のない一つの形に
  const prof = [[0, -0.2], [0.2, -0.18], [0.3, -0.09], [0.345, 0.02], [0.365, 0.13], [0.362, 0.24], [0.35, 0.34], [0.335, 0.43], [0.29, 0.52], [0.2, 0.59], [0.14, 0.64], [0.125, 0.72]];
  const curve = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.LatheGeometry(curve.getPoints(40), 40);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i); let z = a.getZ(i) * 0.82;
    const belly = Math.exp(-(((y - 0.13) / 0.17) ** 2)), chest = Math.exp(-(((y - 0.42) / 0.1) ** 2));
    const r = Math.hypot(x, z) || 1;
    if (z > 0) z += (z / r) * (belly * 0.1 + chest * 0.05 * (1 - 0.7 * Math.exp(-((x / 0.05) ** 2))));
    else z += 0.025 * chest * Math.exp(-((x / 0.05) ** 2)); // 背筋のくぼみ
    a.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function merge(list) { // 色を頂点に焼き込み、1つの形にする
  const pos = [], nor = [], col = [], idx = [], v = new THREE.Vector3(), n3 = new THREE.Matrix3(), c = new THREE.Color();
  for (const { geo, color, m } of list) {
    const base = pos.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
    n3.getNormalMatrix(m); c.set(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
    for (const i of geo.index.array) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry(), f = (a) => new THREE.BufferAttribute(new Float32Array(a), 3);
  g.setAttribute('position', f(pos)); g.setAttribute('normal', f(nor)); g.setAttribute('color', f(col));
  g.setIndex(idx);
  return g;
}

export class Rikishi {
  constructor({ skin, mawashi, sagari, lite }) {
    this.root = new THREE.Group();    // 土俵の上での位置と向き
    this.body = new THREE.Group();    // 飛ぶ時の回転
    this.root.add(this.body);
    this.skin = skin; this.cloth = mawashi; this.hair = 0x0d0b0c;
    const dark = 0x1c100d, white = 0xf6efe4, lip = 0x9a4a3a, cord = sagari;
    const mat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.54 });
    const ball = lite ? new THREE.SphereGeometry(1, 16, 11) : new THREE.SphereGeometry(1, 26, 18);
    // 描画回数を減らすため、一緒に動く部品は最後に1つの形へまとめる
    const buckets = new Map();
    const add = (parent, geo, color, pos, scl, rot) => {
      if (!buckets.has(parent)) buckets.set(parent, []);
      const s = scl ?? 1;
      buckets.get(parent).push({ geo, color, m: new THREE.Matrix4().compose(
        new THREE.Vector3(...(pos ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))),
        typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)) });
    };
    const part = (geo, color) => { const g = new THREE.Group(); this.body.add(g); add(g, geo, color); return g; };

    // 胴
    this.torso = new THREE.Group(); this.body.add(this.torso);
    this.trunk = new THREE.Group(); this.torso.add(this.trunk);
    add(this.trunk, torsoGeometry(), this.skin);
    for (const s of [1, -1]) add(this.trunk, ball, lip, [s * 0.15, 0.4, 0.323], [0.022, 0.022, 0.012]);
    add(this.trunk, ball, dark, [0, 0.2, 0.392], [0.014, 0.017, 0.008]);
    // まわし
    const band = new THREE.LatheGeometry([[0.33, -0.1], [0.368, -0.085], [0.385, -0.02], [0.383, 0.045], [0.36, 0.06]].map(p => new THREE.Vector2(...p)), 40);
    add(this.torso, band, this.cloth, [0, -0.015, 0.02], [1, 1, 0.98]);
    add(this.torso, new THREE.CapsuleGeometry(0.075, 0.2, 6, 14), this.cloth, [0, -0.13, 0.33], [1.15, 1, 0.55], [0.32, 0, 0]);
    add(this.torso, new THREE.CapsuleGeometry(0.055, 0.12, 6, 14), this.cloth, [0, 0.05, -0.375], [1.5, 1, 0.8], [0, 0, 1.25]);
    for (let i = -4; i <= 4; i++) add(this.torso, new THREE.CapsuleGeometry(0.0075, 0.2, 3, 6), cord, [i * 0.042, -0.17, 0.4 - Math.abs(i) * 0.008], null, [0.1, 0, i * 0.03]);
    // 尻と、縦のまわし
    for (const s of [1, -1]) add(this.torso, ball, this.skin, [s * 0.14, -0.13, -0.15], [0.19, 0.19, 0.18]);
    add(this.torso, new THREE.CapsuleGeometry(0.035, 0.26, 5, 10), this.cloth, [0, -0.11, -0.3], [1, 1, 0.7], [-0.12, 0, 0]);

    // 頭
    this.head = new THREE.Group(); this.torso.add(this.head);
    const h = this.head;
    this.eyes = new THREE.Group(); h.add(this.eyes);
    add(h, ball, this.skin, [0, 0.13, 0.02], [0.138, 0.158, 0.148]);
    add(h, ball, this.skin, [0, 0.055, 0.035], [0.142, 0.1, 0.132]);
    add(h, ball, this.hair, [0, 0.175, -0.022], [0.15, 0.137, 0.15]);
    add(h, ball, this.hair, [0, 0.12, -0.075], [0.135, 0.12, 0.11]);
    add(h, new THREE.CapsuleGeometry(0.03, 0.11, 6, 12), this.hair, [0, 0.318, -0.015], [1.1, 1, 0.8], [Math.PI / 2 - 0.12, 0, 0]);
    add(h, ball, this.hair, [0, 0.325, 0.058], [0.046, 0.024, 0.036]);
    add(h, new THREE.CylinderGeometry(0.026, 0.026, 0.026, 12), white, [0, 0.303, -0.07], null, [0.5, 0, 0]);
    for (const s of [1, -1]) {
      add(h, ball, this.skin, [s * 0.146, 0.115, 0.0], [0.022, 0.042, 0.03]);          // 耳
      add(h, ball, this.skin, [s * 0.078, 0.062, 0.115], [0.055, 0.05, 0.045]);         // ほお
      add(h, ball, white, [s * 0.053, 0.13, 0.147], [0.026, 0.0165, 0.016]);
      add(this.eyes, ball, dark, [s * 0.05, 0.13, 0.159], [0.0135, 0.0152, 0.008]);
      add(h, new THREE.CapsuleGeometry(0.0085, 0.042, 4, 8), this.hair, [s * 0.056, 0.166, 0.156], null, [0, s * 0.3, Math.PI / 2 + s * 0.24]);
    }
    add(h, ball, this.skin, [0, 0.092, 0.168], [0.027, 0.023, 0.026]);
    add(h, new THREE.CapsuleGeometry(0.0065, 0.044, 4, 8), lip, [0, 0.04, 0.165], null, [0, 0, Math.PI / 2]);

    // 手足
    this.L = { ua: 0.33, fa: 0.3, th: 0.44, sh: 0.4 };
    this.arms = []; this.legs = [];
    for (const s of [1, -1]) {
      const upper = part(capsule(0.125, 0.088, this.L.ua), this.skin);
      const fore = part(capsule(0.09, 0.06, this.L.fa), this.skin);
      const hand = new THREE.Group(); this.body.add(hand);
      add(hand, ball, this.skin, [0, 0, 0], [0.07, 0.062, 0.068]);
      for (let i = 0; i < 4; i++) add(hand, new THREE.CapsuleGeometry(0.0185, 0.034, 4, 8), this.skin, [(i - 1.5) * 0.034, -0.034, 0.042], null, [0.5, 0, 0]);
      add(hand, new THREE.CapsuleGeometry(0.019, 0.045, 4, 8), this.skin, [-s * 0.06, -0.002, 0.036], null, [1.1, 0, s * 0.5]);
      this.arms.push({ s, upper, fore, hand });
      const thigh = part(capsule(0.185, 0.125, this.L.th), this.skin);
      const shin = part(capsule(0.122, 0.07, this.L.sh), this.skin);
      const foot = new THREE.Group(); this.body.add(foot);
      add(foot, ball, this.skin, [0, 0.045, 0.05], [0.068, 0.05, 0.13]);
      for (let i = 0; i < 5; i++) add(foot, ball, this.skin, [-s * (0.044 - i * 0.023), 0.026, 0.178 - i * i * 0.0035], [i ? 0.0135 : 0.021, i ? 0.016 : 0.021, i ? 0.024 : 0.032]);
      this.legs.push({ s, thigh, shin, foot });
    }
    for (const [parent, list] of buckets) {
      const m = new THREE.Mesh(merge(list), mat);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    }
    this.p = { ...POSES.ready };
    this.heel = 0.25; this.eye = 0; this.turn = 0; // かかとの浮き、目の向き、顔の向き（癖に使う）
    this.breath = 0;
    this.lift = 0.08;
    this.fp = false; // 自分の目線（腕だけを見せる）
  }

  tell(move, side, k, t) { // 癖。k は大きさ、t は秒
    const p = { ...POSES.set }; let heel = 0.22, eye = 0, turn = 0;
    if (move === 'atari') { p.pz += 0.13 * k; p.pitch += 0.13 * k; p.py += 0.035 * k; p.head += 0.06 * k; heel += 0.6 * k; }
    if (move === 'uke') { p.pz -= 0.13 * k; p.py -= 0.06 * k; p.pitch -= 0.24 * k; heel = 0.22 * (1 - Math.min(1, k)); }
    if (move === 'henka') { const c = t % 1.5; if (c > 0.35 && c < 1.0) { eye = side; turn = side * 0.17 * k; } }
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
    const p = this.p, b = this.breath, up = b * this.lift;
    this.torso.position.set(0, p.py + up * 0.25, p.pz);
    this.torso.rotation.x = p.pitch - b * 0.09;
    this.trunk.scale.set(1 + b * 0.05, 1 + b * 0.025, 1 + b * 0.075);
    this.head.position.set(0, 0.64 + up * 0.25, 0.03);
    this.head.rotation.set(p.head - p.pitch + b * 0.03, this.turn, 0, 'XYZ');
    this.eyes.position.x = this.eye * 0.0165;
    this.torso.updateMatrix();
    const { ua, fa, th, sh } = this.L;
    this.torso.visible = !this.fp;
    for (const l of this.legs) l.thigh.visible = l.shin.visible = l.foot.visible = !this.fp;
    for (const a of this.arms) {
      const s = a.s;
      const sh0 = this.fp ? V(s * 0.46, 0.53 + up, p.hz - 0.38)
        : V(s * (0.305 + b * 0.015), 0.475 + up * 0.75, 0.0).applyMatrix4(this.torso.matrix);
      const hand = V(s * p.hx, s > 0 ? p.hyL : p.hyR, p.hz);
      const elbow = ik(sh0, hand, ua, fa, V(s * 0.9, -0.15, -0.35));
      a.upper.scale.set(this.fp ? 0.72 : 1, this.fp ? 3 : 1, this.fp ? 0.72 : 1); // 目線の時は、肩先が画面の外へ続くように伸ばす
      limb(a.upper, this.fp ? elbow.clone().lerp(sh0, 3) : sh0, elbow); limb(a.fore, elbow, hand);
      a.hand.position.copy(hand);
      a.hand.rotation.x = -Math.min(1.5, Math.max(0, hand.y - 0.1) * 1.7);
    }
    for (const l of this.legs) {
      const s = l.s;
      const hip = V(s * 0.155, -0.07, -0.02).applyMatrix4(this.torso.matrix);
      const ank = V(s * p.fx, 0.095 + (s > 0 ? p.fyL : p.fyR), s > 0 ? p.fzL : p.fzR);
      const knee = ik(hip, ank, th, sh, V(s * p.knee, 0.25, 1));
      limb(l.thigh, hip, knee); limb(l.shin, knee, ank);
      l.foot.position.set(ank.x, ank.y - 0.085, ank.z);
      l.foot.rotation.y = s * Math.min(0.75, p.knee * 0.6);
      l.foot.rotation.x = -(s > 0 ? p.fyL : p.fyR) * 1.6 + this.heel * 0.75; // つま先を軸に、かかとを上げる
      l.foot.position.y += this.heel * 0.085; l.foot.position.z += this.heel * 0.02;
    }
  }
}

function limb(mesh, a, b) {
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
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
