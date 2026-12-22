import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadings } from '../js/mishear/readings.js';
import { render } from '../js/mishear/japanese.js';
import { mem } from './lyrics-store.test.js';
const A = 'aaaaaaaaaaa';
const fake = () => { const calls = []; const f = async (runs) => { calls.push(runs); return runs.map((r) => [{ surface_form: r, pos: '名詞', pos_detail_1: '一般', basic_form: r, pronunciation: 'ウミ' }]); }; return { calls, f }; };
test('查過的讀音記住，下次不用字典', async () => {
  const s = mem(), { calls, f } = fake();
  assert.equal(createReadings(s, f).cached(A, ['海']), null);
  const got = await createReadings(s, f).load(A, ['海', '海', 'Oh 海 yeah']);
  assert.equal(render(got.get('Oh 海 yeah')).roman, 'Oh umi yeah'); assert.deepEqual(calls, [['海']]);
  assert.equal(render(createReadings(s, f).cached(A, ['海']).get('海')).roman, 'umi');
  await createReadings(s, f).load(A, ['海', '空']); assert.deepEqual(calls[1], ['空']);
  createReadings(s, f).remove(A); assert.equal(s.length, 0);
});
test('空間滿了或存的資料壞掉，還是查得到', async () => {
  const s = mem(), { f } = fake(); s.full = true; assert.equal((await createReadings(s, f).load(A, ['海'])).size, 1);
  for (const bad of ['{x', '{"v":1,"map":5}', '{"v":0,"map":{"海":["x"]}}', '{"v":1,"map":{"海":5}}', 'null']) { s.m.set('ktv.readings.' + A, bad); assert.equal(createReadings(s, f).cached(A, ['海']), null, bad); }
});
test('字典下載失敗會回報，之後可以重試', async () => {
  const s = mem(); let ok = false; const { f } = fake(); const r = createReadings(s, async (x) => { if (!ok) throw new Error('下載失敗'); return f(x); });
  await assert.rejects(r.load(A, ['海']), /下載失敗/); ok = true; assert.equal((await r.load(A, ['海'])).size, 1);
});
