import { MOVE_KEYS, MOVE_TEXT } from '../js/i18n_moves.js';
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

test('読み合いの文言も20言語そろっている', () => {
  assert.deepEqual(Object.keys(MOVE_TEXT), Object.keys(LANGS));
  for (const [k, t] of Object.entries(MOVE_TEXT)) {
    assert.equal(t.length, MOVE_KEYS.length, k); assert.ok(t.every(s => s.trim()), k); assert.equal(new Set(t.slice(0, 3)).size, 3, k);
    for (const key of ['beats', 'answer']) assert.ok(t[MOVE_KEYS.indexOf(key)].includes('{m}'), k);
    assert.ok(t.at(-1).includes('{n}') && t[MOVE_KEYS.indexOf('getApp')].includes('Google Play') && t[MOVE_KEYS.indexOf('tight')].includes('{n}'), k);
  }
});

test('アプリ版の文言も20言語そろっている', async () => {
  const { APP_KEYS, APP_TEXT } = await import('../js/i18n_app.js');
  assert.deepEqual(Object.keys(APP_TEXT), Object.keys(LANGS));
  for (const [k, t] of Object.entries(APP_TEXT)) {
    assert.equal(t.length, APP_KEYS.length, k); assert.ok(t.every(s => s.trim()), k);
    for (const key of ['keep', 'redo']) assert.ok(t[APP_KEYS.indexOf(key)].includes('{n}'), k);
  }
});
