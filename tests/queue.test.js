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

import { removeSong, moveToFront, moveTo, restoreQueue } from '../js/queue.js';
const V = (c) => ({ id: c.repeat(11), title: c });
const make = (...cs) => cs.reduce((q, c) => addSong(q, V(c)), emptyQueue());
const names = (q) => [q.current?.title ?? null, ...q.upcoming.map((x) => x.title)].join('');

test('刪除、插播、調整順序', () => {
  const q = make('a', 'b', 'c', 'd');
  const uid = (t) => q.upcoming.find((x) => x.title === t).uid;
  assert.equal(names(removeSong(q, uid('c'))), 'abd');
  assert.equal(names(moveToFront(q, uid('d'))), 'adbc');
  assert.equal(names(moveTo(q, uid('b'), 2)), 'acdb');
  assert.equal(names(moveTo(q, uid('d'), 0)), 'adbc');
  assert.equal(names(moveTo(q, uid('b'), 99)), 'acdb');
  assert.equal(names(moveTo(q, uid('b'), -1)), 'abcd');
  assert.equal(names(moveTo(q, 12345, 0)), 'abcd', '找不到的歌不影響清單');
  assert.equal(names(q), 'abcd', '不改到原本的狀態');
});
test('重新整理後還原待播，編號不重複', () => {
  const q = restoreQueue(JSON.parse(JSON.stringify(make('a', 'b', 'c'))));
  assert.equal(names(q), 'abc');
  assert.equal(new Set([q.current.uid, ...q.upcoming.map((x) => x.uid)]).size, 3);
  assert.equal(names(addSong(q, V('d'))), 'abcd');
});
test('唱完的歌還原後，再點歌直接開始', () => {
  const q = restoreQueue(JSON.parse(JSON.stringify(markIdle(make('a')))));
  assert.equal(names(addSong(q, V('b'))), 'b');
});
test('待播資料壞掉時當作空的，壞的歌略過', () => {
  for (const bad of [null, 5, 'x', [], {}, { current: 1, upcoming: 2 }]) assert.deepEqual(restoreQueue(bad), emptyQueue());
  const q = restoreQueue({ current: null, upcoming: [{ id: '<img>', title: 'x' }, V('b')] });
  assert.equal(names(q), 'b', '沒有目前這首時，第一首補上');
});
