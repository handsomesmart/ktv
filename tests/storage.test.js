import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../js/storage.js';

const mem = (fail) => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (fail) throw new Error('full'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };

test('同一天相同關鍵字用存下來的結果，隔天失效', () => {
  let day = 'd1'; const st = createStorage(mem(), () => day);
  assert.equal(st.getCached('inst', '晴天'), null);
  st.saveSearch('inst', '晴天', [{ id: 'a' }]);
  assert.deepEqual(st.getCached('inst', ' 晴天 '), [{ id: 'a' }]);
  assert.equal(st.getCached('ktv', '晴天'), null);
  assert.equal(st.searchCount(), 1);
  day = 'd2';
  assert.equal(st.getCached('inst', '晴天'), null); assert.equal(st.searchCount(), 0);
});
test('關鍵字叫 __proto__ 或 constructor 也沒問題', () => {
  const st = createStorage(mem(), () => 'd');
  assert.equal(st.getCached('original', 'constructor'), null);
  assert.equal(st.getCached('original', '__proto__'), null);
});
test('儲存空間滿了或資料壞掉不會當掉', () => {
  const st = createStorage(mem(true), () => 'd');
  assert.equal(st.setKey('k'), false); st.saveSearch('inst', 'a', []);
  const bad = mem(); bad.m.set('ktv.searchCache', '{oops');
  assert.equal(createStorage(bad, () => 'd').getCached('inst', 'a'), null);
});
test('金鑰存取', () => {
  const st = createStorage(mem(), () => 'd');
  assert.equal(st.setKey('  abc \n'), true); assert.equal(st.getKey(), 'abc'); st.clearKey(); assert.equal(st.getKey(), '');
});
