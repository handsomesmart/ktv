import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLyrics, toLrc, indexAt, isSynced } from '../js/lrc.js';
const L = (s) => parseLyrics(s);
test('一般 .lrc，略過標題標籤並照時間排序', () => {
  assert.deepEqual(L('[ti:歌]\r\n[ar:人]\r\n[00:12.50]第二句\r\n[00:01.2] 第一句 \r\n[01:02]第三句\n[00:20.00]\n'),
    [{ t: 1.2, text: '第一句' }, { t: 12.5, text: '第二句' }, { t: 20, text: '' }, { t: 62, text: '第三句' }]);
});
test('一行多個時間、逐字標籤、不同的小數寫法', () => {
  assert.deepEqual(L('[00:01.00][00:05.00]副歌'), [{ t: 1, text: '副歌' }, { t: 5, text: '副歌' }]);
  assert.deepEqual(L('[00:01.00]<00:01.00>你 <00:01.50>好'), [{ t: 1, text: '你 好' }]);
  assert.equal(L('[00:01:50]a')[0].t, 1.5); assert.equal(L('[00:01,500]a')[0].t, 1.5); assert.equal(L('[100:00.00]a')[0].t, 6000);
});
test('offset 標籤：正數代表提早', () => {
  assert.equal(L('[offset:+500]\n[00:10.00]a')[0].t, 9.5); assert.equal(L('[offset:-500]\n[00:10.00]a')[0].t, 10.5);
  assert.equal(L('[offset:5000]\n[00:01.00]a')[0].t, 0);
});
test('純文字：去掉空行，沒有時間；中括號文字保留', () => {
  assert.deepEqual(L(' 第一句\n\n [Chorus]\r\n第二句\n'), [{ t: null, text: '第一句' }, { t: null, text: '[Chorus]' }, { t: null, text: '第二句' }]);
  assert.deepEqual(L('  \n '), []);
});
test('有時間的檔案，沒時間的雜行不算歌詞', () => assert.equal(L('作詞\n[00:01.00]a').length, 1));
test('轉回 .lrc 再解析會一樣', () => {
  const a = L('[00:01.23]a\n[01:59.99]b\n[02:00.00]'); assert.deepEqual(L(toLrc(a)), a);
  const p = L('a\nb'); assert.deepEqual(L(toLrc(p)), p);
  assert.equal(L(toLrc([{ t: 59.999, text: 'x' }]))[0].t, 60);
});
test('對到一半的歌詞轉成文字編輯，不會弄丟沒時間的句子', () => {
  const half = [{ t: 1, text: 'a' }, { t: null, text: 'b' }];
  assert.deepEqual(L(toLrc(half)).map((x) => x.text), ['a', 'b']);
});
test('找目前這句', () => {
  const s = [{ t: 1 }, { t: 5 }, { t: 5 }, { t: 9 }, { t: null }];
  assert.deepEqual([0, 1, 4.9, 5, 8, 100].map((x) => indexAt(s, x)), [-1, 0, 0, 2, 2, 3]);
  assert.equal(indexAt([{ t: null }], 5), -1); assert.equal(indexAt([], 5), -1);
  assert.equal(isSynced(s), false); assert.equal(isSynced([{ t: 0 }]), true); assert.equal(isSynced([]), false);
});
