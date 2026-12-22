import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLyrics, guessSong } from '../js/lrclib.js';
const rec = (o) => ({ id: 1, trackName: 'T', artistName: 'A', albumName: 'Al', duration: 200, instrumental: false, plainLyrics: 'p', syncedLyrics: null, ...o });
const mock = (...rs) => { const calls = []; return { calls, f: async (u, o) => { calls.push([new URL(u).searchParams, o]); const r = rs.shift(); if (r instanceof Error) throw r; return r instanceof Response ? r : new Response(JSON.stringify(r)); } }; };
test('有時間軸優先，再比長度；去掉重複、純音樂和空的', async () => {
  const { f, calls } = mock([rec({ id: 1 }), rec({ id: 2, syncedLyrics: '[00:01.00]a', duration: 300 }), rec({ id: 3, syncedLyrics: '[00:01.00]b', duration: 205 }), rec({ id: 4, syncedLyrics: '[00:01.00]b ', duration: 290 }), rec({ id: 5, instrumental: true }), rec({ id: 6, plainLyrics: null })]);
  const r = await searchLyrics({ name: 'T', artist: 'A', duration: 204 }, f);
  assert.deepEqual(r.map((x) => x.id), [3, 2, 1]); assert.equal(r[0].synced, true); assert.equal(r[2].synced, false);
  assert.equal(calls[0][0].get('track_name'), 'T'); assert.equal(calls[0][0].get('artist_name'), 'A'); assert.ok(calls[0][1].headers['Lrclib-Client']);
});
test('沒有結果就放寬條件', async () => {
  const { f, calls } = mock([], [], [rec({})]);
  assert.equal((await searchLyrics({ name: 'T', artist: 'A' }, f)).length, 1);
  assert.deepEqual(calls.map(([p]) => p.get('q')), [null, 'T A', 'T']);
});
test('沒填歌手只查歌名，不重複查一樣的', async () => {
  const { f, calls } = mock([], []); assert.deepEqual(await searchLyrics({ name: 'T', artist: '' }, f), []); assert.equal(calls.length, 2); assert.equal(calls[0][0].has('artist_name'), false);
});
test('錯誤說得清楚', async () => {
  await assert.rejects(searchLyrics({ name: 'T', artist: '' }, mock(new TypeError('x')).f), /連不上/);
  await assert.rejects(searchLyrics({ name: 'T', artist: '' }, mock(new Response('{}', { status: 429, headers: { 'Retry-After': '7' } })).f), /7 秒/);
  await assert.rejects(searchLyrics({ name: 'T', artist: '' }, mock(new Response('<html>', { status: 502 })).f), /歌詞服務/);
});
test('從影片標題猜歌名和歌手', () => {
  const g = (t) => { const { name, artist } = guessSong(t); return `${name}/${artist}`; };
  assert.equal(g('周杰倫 - 晴天 (高音質伴奏)'), '晴天/周杰倫');
  assert.equal(g('（伴奏版）晴天 - 周杰伦 《歌词拼音》【还有多久我才能在你身边】'), '周杰伦/晴天', '分不出順序時交給使用者對調');
  assert.equal(g('周杰倫 Jay Chou【晴天】KTV 伴奏'), '晴天/周杰倫 Jay Chou');
  assert.equal(g('IU - Blueming MR'), 'Blueming/IU');
  assert.equal(g('Lemon karaoke inst'), 'Lemon/');
  assert.equal(g('伴奏'), '伴奏/');
});
