import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, LANGS, detect } from '../js/i18n.js';
test('20言語すべてに、同じ数の文言がある', () => {
  assert.equal(Object.keys(LANGS).length, 20);
  for (const [k, [name, t]] of Object.entries(LANGS)) {
    assert.ok(name); assert.equal(t.length, KEYS.length, k);
    assert.ok(t.every(s => s.trim()), k); assert.ok(t.at(-1).includes('{n}'), k);
    assert.match(t[KEYS.indexOf('pc')], /F.*J/, k);
  }
});
test('題名は言語ごとに別', () => assert.equal(new Set(Object.values(LANGS).map(l => l[1][0])).size, 20));
test('端末の言語から選ぶ', () => {
  assert.equal(detect(['zh-TW']), 'zh-Hant'); assert.equal(detect(['pt-BR']), 'pt');
  assert.equal(detect(['nl', 'fr-CA']), 'fr'); assert.equal(detect(['xx']), 'en');
});
