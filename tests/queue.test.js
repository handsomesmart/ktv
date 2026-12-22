import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyQueue, addSong, insertNext, advance, markIdle } from '../js/queue.js';

const s = (id) => ({ id });
const ids = (q) => [q.current?.id ?? null, ...q.upcoming.map((x) => x.id)];

test('沒有歌在播時，加入就開始播', () => {
  assert.deepEqual(ids(addSong(emptyQueue(), s('a'))), ['a']);
  assert.deepEqual(ids(insertNext(emptyQueue(), s('a'))), ['a']);
});
test('加入排最後，插播排下一首', () => {
  let q = ['a', 'b', 'c'].reduce((q, i) => addSong(q, s(i)), emptyQueue());
  assert.deepEqual(ids(insertNext(q, s('x'))), ['a', 'x', 'b', 'c']);
});
test('切歌接下一首，沒有下一首就清空', () => {
  let q = addSong(addSong(emptyQueue(), s('a')), s('b'));
  q = advance(q); assert.deepEqual(ids(q), ['b']);
  q = advance(q); assert.deepEqual(ids(q), [null]);
});
test('唱完或無法播放後，再點歌會直接開始', () => {
  let q = markIdle(addSong(emptyQueue(), s('a')));
  assert.deepEqual(ids(q), ['a']);
  q = addSong(q, s('b'));
  assert.deepEqual(ids(q), ['b']);
  assert.deepEqual(ids(addSong(q, s('c'))), ['b', 'c'], '新歌開始後恢復排隊');
});
test('影片壞掉但後面還有歌時，新歌照排隊', () => {
  const q = markIdle(addSong(addSong(emptyQueue(), s('a')), s('b')));
  assert.deepEqual(ids(addSong(q, s('c'))), ['a', 'b', 'c']);
});
test('同一首歌可以點兩次，各有自己的編號', () => {
  const q = addSong(addSong(emptyQueue(), s('a')), s('a'));
  assert.notEqual(q.current.uid, q.upcoming[0].uid);
});
