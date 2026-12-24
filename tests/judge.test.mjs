import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../js/config.js';
import { makeBreaths, breathAt, judge } from '../js/judge.js';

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
