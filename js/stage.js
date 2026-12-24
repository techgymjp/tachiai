// 土俵、照明、客席、砂と汗。
import * as THREE from '../vendor/three.min.js';

export function makeStage(canvas, lite) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite || devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0708);
  scene.fog = new THREE.Fog(0x0b0708, 6, 15);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 40);

  // 照明は土俵だけ
  const key = new THREE.SpotLight(0xffe6c8, 74, 14, 0.74, 0.55, 1.7);
  key.position.set(1.3, 5.6, 1.6); key.target.position.set(0, 0, -0.5);
  key.castShadow = true; key.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = lite ? 0.05 : 0.025; key.shadow.radius = 4;
  key.shadow.camera.near = 2; key.shadow.camera.far = 11;
  const rim = new THREE.DirectionalLight(0x8fb0ff, 0.9); rim.position.set(-3, 3.4, -5);
  const fill = new THREE.DirectionalLight(0xffc48a, 0.75); fill.position.set(1.5, 1.2, 4);
  const hemi = new THREE.HemisphereLight(0xffe9d0, 0x6b3a1c, 0.55);
  scene.add(key, key.target, rim, fill, hemi);
  const Mat = lite ? ({ roughness, ...o }) => new THREE.MeshLambertMaterial(o) : (o) => new THREE.MeshStandardMaterial(o);

  // 土
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const c = cv.getContext('2d'); c.fillStyle = '#b98650'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = Math.random() < 0.5 ? 'rgba(80,45,18,.10)' : 'rgba(255,225,175,.10)';
    const r = Math.random() * 2.2; c.fillRect(Math.random() * 512, Math.random() * 512, r + 0.5, r + 0.5);
  }
  c.strokeStyle = 'rgba(90,52,22,.10)';
  for (let i = 0; i < 70; i++) { c.lineWidth = 1 + Math.random() * 2; c.beginPath(); c.arc(256, 256, 40 + i * 5, Math.random() * 6, Math.random() * 6 + 1); c.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const clay = Mat({ map: tex, roughness: 0.96 });
  const mound = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.6, 8.4), clay);
  mound.position.y = -0.3; mound.receiveShadow = true; scene.add(mound);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), Mat({ color: 0x1c0f0d, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.6; scene.add(floor);

  // 俵
  const n = 26, R = 2.3, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1);
  const bales = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.075, 0.4, 6, 12), Mat({ color: 0xd9b878, roughness: 0.9 }), n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    Q.setFromEuler(new THREE.Euler(0, -a, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
    bales.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * R, 0.02, Math.sin(a) * R), Q, S));
  }
  bales.castShadow = bales.receiveShadow = true; scene.add(bales);
  // 仕切り線
  for (const z of [0.4, -0.4]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.006, 0.06), Mat({ color: 0xf4ead9, roughness: 0.9 }));
    l.position.set(0, 0.002, z); l.receiveShadow = true; scene.add(l);
  }

  // 客席（暗い人影）
  const rows = lite ? 4 : 6, per = lite ? 24 : 34, N = rows * per;
  const bodyG = new THREE.CapsuleGeometry(0.24, 0.34, 3, 7), headG = new THREE.SphereGeometry(0.14, 8, 6);
  const crowdMat = () => Mat({ roughness: 1, color: 0xffffff });
  const bodies = new THREE.InstancedMesh(bodyG, crowdMat(), N), heads = new THREE.InstancedMesh(headG, crowdMat(), N);
  const seats = [], col = new THREE.Color();
  for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
    const a = -Math.PI * (0.02 + 0.96 * (i + (r % 2) * 0.5) / per), d = 6.1 + r * 0.95;
    seats.push({ x: Math.cos(a) * d + (Math.random() - 0.5) * 0.15, y: -0.25 + r * 0.42, z: Math.sin(a) * d, ph: Math.random() * 6.3, h: Math.random() });
    const k = seats.length - 1;
    bodies.setColorAt(k, col.setHSL(Math.random() * 0.12 + (Math.random() < 0.3 ? 0.55 : 0), 0.35, 0.2 + Math.random() * 0.14));
    heads.setColorAt(k, col.setHSL(0.06, 0.4, 0.34));
  }
  bodies.frustumCulled = heads.frustumCulled = false;
  scene.add(bodies, heads);
  let last = -1;
  function crowd(t, hype) { // 盛り上がると跳ねる。静かな時は動かさない
    if (hype < 0.01 && last === 0) return;
    last = hype < 0.01 ? 0 : hype;
    seats.forEach((s, i) => {
      const y = s.y + last * (0.1 + 0.32 * s.h) * Math.abs(Math.sin(t * (6 + s.h * 3) + s.ph));
      bodies.setMatrixAt(i, M.makeTranslation(s.x, y, s.z));
      heads.setMatrixAt(i, M.makeTranslation(s.x, y + 0.52, s.z));
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  }

  // 四隅の房
  [[-3.3, 0xf0e8dc], [3.3, 0x9c2a24]].forEach(([x, color]) => {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 1.1, 14), Mat({ color, roughness: 0.9 }));
    f.position.set(x, 3.0, -3.6); scene.add(f);
  });

  // 砂と汗
  const MAXP = 420, pos = new Float32Array(MAXP * 3).fill(-9), pc = new Float32Array(MAXP * 3), P = [];
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dx = dc.getContext('2d');
  const gr = dx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  dx.fillStyle = gr; dx.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.036, map: new THREE.CanvasTexture(dc), vertexColors: true, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  let pi = 0;
  function burst(x, y, z, count, power, sweat) {
    for (let i = 0; i < count; i++) {
      const wet = Math.random() < sweat, a = Math.random() * Math.PI * 2, v = power * (0.25 + Math.random());
      const up = wet ? Math.random() * 1.6 - 0.3 : 0.5 + Math.random() * 1.1, k = pi++ % MAXP;
      P[k] = { x: x + Math.cos(a) * 0.12, y: wet ? y : 0.03 + Math.random() * 0.08, z: z + Math.sin(a) * 0.12, vx: Math.cos(a) * v, vy: up * power * 0.8, vz: Math.sin(a) * v * 0.7 };
      const g = 0.6 + Math.random() * 0.4;
      pc.set(wet ? [0.95, 0.97, 1] : [0.86 * g, 0.62 * g, 0.36 * g], k * 3);
    }
    pg.attributes.color.needsUpdate = true;
  }
  function particles(dt) {
    P.forEach((p, k) => {
      if (p.y < 0 && p.vy < 0) { p.y = -5; p.vx = p.vz = p.vy = 0; } // 土に落ちたら隠す
      else { p.vy -= 7 * dt; const d = Math.exp(-1.3 * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
    });
    pg.attributes.position.needsUpdate = true;
  }
  // 衝撃の輪
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; scene.add(ring);

  // 遅い端末では、画面の細かさを自動で下げる
  let ratio = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2);
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  let acc = 0, cnt = 0;
  function watch(dt) {
    if (dt > 0.2) return;
    acc += dt;
    if (++cnt < 50) return;
    if (acc / cnt > 0.021 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.25); resize(); }
    acc = cnt = 0;
  }
  return { renderer, scene, camera, crowd, burst, particles, ring, watch };
}
