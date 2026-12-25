import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../js/config.js';
import { seeded, makeBreaths, breathAt, judge, resolve, makeFoe, feintBreaths, MOVES, ANSWER } from '../js/judge.js';

const J = { ...CFG.judge, aun: 0.06, goodEarly: 0.16, goodLate: 0.18, lateMax: 0.6, offset: 0 };
const list = [{ end: 10 }, { end: 14 }];

test('ずれの大きさで判定が分かれる', () => {
  for (const [t, kind] of [[10.03, 'aun'], [9.95, 'aun'], [9.9, 'good'], [10.15, 'good'],
    [9.8, 'early'], [10.3, 'late'], [5, 'early']])
    assert.equal(judge(t, list, J).kind, kind, `t=${t}`);
});
test('遅れすぎたら次の息への早すぎになる', () => {
  const r = judge(11, list, J);
  assert.equal(r.kind, 'early');
  assert.ok(Math.abs(r.err + 3) < 1e-9);
});
test('最後の息のあとは、いつでも遅い', () => assert.equal(judge(16, list, J).kind, 'late'));
test('表示の遅れを補正できる', () =>
  assert.equal(judge(10.08, list, { ...J, offset: 0.05 }).kind, 'aun'));
test('呼吸は順に並び、吐ききりで0になる', () => {
  for (let i = 0; i < 300; i++) {
    const b = makeBreaths(100, CFG.breath);
    assert.ok(b.length >= CFG.breath.count[0] && b.length <= CFG.breath.count[1]);
    for (let k = 0; k < b.length; k++) {
      assert.ok(b[k].t0 < b[k].top && b[k].top < b[k].out && b[k].out < b[k].end);
      if (k) assert.ok(b[k - 1].end < b[k].t0);
      assert.equal(breathAt(b, b[k].end, CFG.breath).v, 0);
      assert.ok(breathAt(b, b[k].end - 0.1, CFG.breath).v > 0.02);
    }
  }
});

test('三すくみ：正解なら必ず勝ち、逆なら必ず負け、同じならずれで決まる', () => {
  for (const foe of MOVES) {
    const ok = ANSWER[foe], ng = MOVES.find(m => m !== ok && m !== foe);
    assert.equal(resolve(ok, foe, 9, 0), true); assert.equal(resolve(ng, foe, 0, 9), false);
    assert.equal(resolve(foe, foe, -0.05, 0.1), true); assert.equal(resolve(foe, foe, 0.15, 0.1), false);
  }
  assert.equal(resolve('henka', 'atari', 0, 0), true);
});
test('連勝すると癖が小さくなり、だましは決めた連勝数から', () => {
  const seen = new Set(); let feints = 0;
  for (let i = 0; i < 600; i++) {
    const a = makeFoe(0, CFG.read), b = makeFoe(9, CFG.read);
    seen.add(a.move); assert.equal(a.feint, null); assert.ok(b.tell < a.tell && b.tell >= CFG.read.tellMin);
    if (b.feint) { feints++; assert.notEqual(b.feint, b.move); }
  }
  assert.equal(seen.size, 3); assert.ok(feints > 100);
});

test('同じ種なら、同じ呼吸になる', () => {
  const m = (s) => makeBreaths(0, CFG.breath, seeded(s));
  assert.deepEqual(m(7), m(7)); assert.notDeepEqual(m(7), m(8));
});

test('連勝すると、正解の立ち方でもずれの許される幅が狭まる', () => {
  let last = Infinity;
  for (let s = 0; s < 15; s++) {
    const f = makeFoe(s, CFG.read);
    assert.ok(f.need <= last && f.need >= CFG.read.need.min && f.need > J.aun && f.needUke >= CFG.read.needUke.min); last = f.need;
  }
  assert.equal(makeFoe(0, CFG.read).need, CFG.judge.goodLate); // 連勝する前は、これまでと同じ
  const { need } = makeFoe(9, CFG.read);
  for (const foe of ['uke', 'atari']) {
    assert.equal(resolve(ANSWER[foe], foe, need + 0.004, 0, need), true); // 画面の数字が同じなら勝ち
    assert.equal(resolve(ANSWER[foe], foe, -need - 0.02, 0, need), false);
  }
});
test('だます相手は必ずだまし、最後の息では必ず本物を見せる', () => {
  const rate = (s) => { let n = 0; for (let i = 0; i < 4000; i++) n += !!makeFoe(s, CFG.read).feint; return n / 4000; };
  assert.ok(rate(9) > rate(3) + 0.15);
  for (let i = 0; i < 400; i++) for (const s of [3, 9]) {
    const f = makeFoe(s, CFG.read); if (!f.feint) { assert.equal(feintBreaths(f, 3), 0); continue; }
    const b = makeBreaths(0, CFG.breath, Math.random, 2), n = feintBreaths(f, b.length);
    assert.ok(n >= 1 && n < b.length); if (s === 3) assert.equal(n, 1);
  }
});
