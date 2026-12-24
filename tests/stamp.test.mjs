import test from 'node:test';
import assert from 'node:assert/strict';
import { stamp } from '../tools/stamp.mjs';
test('版番号が最新（古い時は npm run stamp）', () => { const { old, html } = stamp(); assert.ok(old === html); });
