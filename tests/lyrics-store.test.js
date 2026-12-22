import test from 'node:test';
import assert from 'node:assert/strict';
import { createLyricsStore } from '../js/lyrics-store.js';
import { buildBackup, readBackup } from '../js/backup.js';
import { createFavorites } from '../js/favorites.js';
export const mem = () => { const m = new Map(); return { m, full: false, get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem(k, v) { if (this.full) throw new Error('full'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb'; const lines = [{ t: 1, text: 'a' }, { t: 2, text: 'b' }];
const setup = (t0 = 1000) => { let t = t0; const s = mem(); const now = () => t; return { s, ly: createLyricsStore(s, now), fav: createFavorites(s, now), tick: (n) => (t += n) }; };
test('每首歌分開記住歌詞和微調', () => {
  const { ly } = setup(); assert.equal(ly.get(A), null);
  ly.save(A, { lines, source: 'LRCLIB' }); ly.save(B, { lines, source: '自己貼的' });
  ly.shift(A, 0.5); ly.shift(A, 0.5); ly.shift(B, -0.5);
  assert.equal(ly.get(A).offset, 1); assert.equal(ly.get(B).offset, -0.5);
  ly.shift(A, null); assert.equal(ly.get(A).offset, 0);
  ly.remove(A); assert.equal(ly.get(A), null); assert.ok(ly.get(B));
});
test('換歌詞時微調歸零，改內容時可以保留', () => {
  const { ly } = setup(); ly.save(A, { lines, source: 'x' }); ly.shift(A, 0.5);
  ly.save(A, { lines, source: 'x', offset: ly.get(A).offset }); assert.equal(ly.get(A).offset, 0.5);
  ly.save(A, { lines, source: 'y' }); assert.equal(ly.get(A).offset, 0);
});
test('空間滿了回報失敗，壞資料當作沒有', () => {
  const { s, ly } = setup(); s.full = true; assert.equal(ly.save(A, { lines, source: '' }), false);
  s.m.set('ktv.lyrics.' + A, '{x'); assert.equal(ly.get(A), null);
  s.m.set('ktv.lyrics.' + A, '{"lines":[1,{"t":"9","text":5},{"t":3,"text":"ok"}]}'); assert.deepEqual(ly.get(A).lines, [{ t: 3, text: 'ok' }]);
});
test('備份包含收藏和歌詞，不含金鑰；匯入合併', () => {
  const a = setup(); a.s.setItem('ktv.apiKey', 'SECRETKEY'); a.fav.add({ id: A, title: 'T' }); a.ly.save(A, { lines, source: 'x' }); a.ly.shift(A, 0.5); a.ly.save(B, { lines, source: 'x' });
  const text = buildBackup(a.fav, a.ly); assert.ok(!text.includes('SECRETKEY'));
  const b = setup(); assert.deepEqual(readBackup(text, b.fav, b.ly), { favorites: { added: 1, updated: 0, skipped: 0 }, lyrics: { added: 2, updated: 0, skipped: 0 } });
  assert.equal(b.ly.get(A).offset, 0.5);
  assert.deepEqual(readBackup(text, b.fav, b.ly).lyrics, { added: 0, updated: 0, skipped: 2 });
  a.tick(50); a.ly.shift(A, 0.5); assert.equal(readBackup(buildBackup(a.fav, a.ly), b.fav, b.ly).lyrics.updated, 1); assert.equal(b.ly.get(A).offset, 1);
});
test('第 1 版備份檔仍可匯入', () => {
  const { fav, ly } = setup(); const r = readBackup(JSON.stringify({ app: 'ktv', version: 1, favorites: [{ id: A, name: 'x' }] }), fav, ly);
  assert.equal(r.favorites.added, 1); assert.equal(r.lyrics.added, 0);
});
test('不對的檔案說清楚，而且不動到現有資料', () => {
  const { fav, ly } = setup(); fav.add({ id: A, title: 'T' });
  for (const t of ['', 'hello', '[]', 'null', '{"app":"other"}', '{"app":"ktv","version":1}']) assert.throws(() => readBackup(t, fav, ly), /不是 KTV/);
  assert.throws(() => readBackup('{"app":"ktv","version":999,"favorites":[]}', fav, ly), /較新/); assert.equal(fav.list().length, 1);
  const r = readBackup('{"app":"ktv","version":2,"favorites":[],"lyrics":{"<bad>":{},"' + B + '":{"lines":"x"}}}', fav, ly); assert.equal(r.lyrics.added, 0);
});
test('空間不夠時說清楚', () => { const { s, fav, ly } = setup(); s.full = true; assert.throws(() => readBackup(JSON.stringify({ app: 'ktv', version: 1, favorites: [{ id: A }] }), fav, ly), /空間/); });
test('手動改的空耳：換歌詞、對時間、微調都保留，還能還原', () => {
  const { ly } = setup(); assert.equal(ly.setMishear(A, 'a', 'x'), false);
  ly.save(A, { lines, source: 'x' }); assert.deepEqual(ly.get(A).edits, {});
  assert.ok(ly.setMishear(A, 'a', '阿')); ly.setMishear(A, '__proto__', '怪'); ly.shift(A, 0.5); ly.save(A, { lines: [{ t: 9, text: 'a' }], source: 'y' });
  assert.equal(ly.get(A).edits.a, '阿'); assert.ok(Object.hasOwn(ly.get(A).edits, '__proto__'));
  ly.setMishear(A, 'a', null); assert.ok(!Object.hasOwn(ly.get(A).edits, 'a'));
});
test('手動改的空耳跟著備份，開關和讀音不匯出', () => {
  const a = setup(), b = setup(); a.ly.save(A, { lines, source: 'x' }); a.ly.setMishear(A, 'a', '阿'); a.s.setItem('ktv.readings.' + A, 'READING'); a.ly.setView({ roman: true });
  const text = buildBackup(a.fav, a.ly); assert.ok(!text.includes('READING'));
  readBackup(text, b.fav, b.ly); assert.equal(b.ly.get(A).edits.a, '阿'); assert.deepEqual(b.ly.view(), { mishear: true, roman: false });
});
test('開關：預設只開空耳，改了會記住', () => {
  const { s, ly } = setup(); assert.deepEqual(ly.view(), { mishear: true, roman: false });
  ly.setView({ roman: true }); assert.deepEqual(ly.view(), { mishear: true, roman: true }); ly.setView({ mishear: false }); assert.deepEqual(ly.view(), { mishear: false, roman: true });
  s.m.set('ktv.view', '{x'); assert.deepEqual(ly.view(), { mishear: true, roman: false });
});
