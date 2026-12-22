import test from 'node:test';
import assert from 'node:assert/strict';
import { createFavorites, STALE_MS } from '../js/favorites.js';

const mem = () => { const m = new Map(); return { m, full: false, getItem: (k) => m.get(k) ?? null, setItem(k, v) { if (this.full) throw new Error('full'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
const A = { id: 'aaaaaaaaaaa', title: '周杰倫 - 晴天 (伴奏)', channel: 'Ch A', duration: 269 };
const B = { id: 'bbbbbbbbbbb', title: 'IU - Blueming MR', channel: 'Ch B', duration: 200 };
const setup = () => { let t = 1000; const s = mem(); return { s, f: createFavorites(s, () => t), tick: (n = 1) => (t += n) }; };

test('加入、改名、移除，最新加入的排前面', () => {
  const { f, tick } = setup();
  assert.equal(f.add(A), true); tick(); f.add(B); f.add(B);
  assert.deepEqual(f.list().map((x) => x.id), [B.id, A.id]);
  f.update(A.id, { name: ' 晴天 ', artist: '周杰倫' });
  assert.deepEqual(f.label(A), { title: '晴天', artist: '周杰倫' });
  assert.deepEqual(f.label(B), { title: B.title, artist: B.channel });
  assert.equal(f.label({ id: 'ccccccccccc', title: 'T', channel: 'C' }).title, 'T');
  f.remove(A.id); assert.equal(f.has(A.id), false);
});
test('清空歌名就恢復影片標題', () => {
  const { f } = setup(); f.add(A);
  f.update(A.id, { name: '晴天', artist: '周' }); f.update(A.id, { name: '  ', artist: '' });
  assert.deepEqual(f.label(A), { title: A.title, artist: A.channel });
});
test('不小心取消收藏再按回來，改過的歌名還在', () => {
  const { f } = setup(); f.add(A); f.update(A.id, { name: '晴天', artist: '周杰倫' });
  f.remove(A.id); f.add(A); assert.equal(f.label(A).title, '晴天');
});
test('搜尋收藏：每個詞都要符合，不分大小寫全形', () => {
  const { f } = setup(); f.add(A); f.add(B); f.update(A.id, { name: '晴天', artist: 'Jay' });
  assert.deepEqual(f.search('jay 晴天').map((x) => x.id), [A.id]);
  assert.deepEqual(f.search('周杰倫').map((x) => x.id), [A.id], '原本的標題也找得到');
  assert.deepEqual(f.search('ｂｌｕｅ').map((x) => x.id), [B.id]);
  assert.deepEqual(f.search('jay blueming'), []); assert.deepEqual(f.search('  '), []);
});
test('兩個分頁各自收藏，不互相蓋掉', () => {
  const s = mem(); const one = createFavorites(s), two = createFavorites(s);
  one.list(); two.list(); one.add(A); two.add(B); assert.equal(one.list().length, 2);
});
test('空間滿了回報失敗；資料壞掉時留下原始內容', () => {
  const { s, f } = setup(); s.full = true; assert.equal(f.add(A), false);
  const bad = mem(); bad.m.set('ktv.favorites', '{oops'); const g = createFavorites(bad);
  assert.deepEqual(g.list(), []); g.add(A); assert.equal(bad.m.get('ktv.favorites.broken'), '{oops');
});
test('匯出再匯入到另一台，不含金鑰', () => {
  const a = setup(); a.s.setItem('ktv.apiKey', 'SECRETKEY'); a.f.add(A); a.f.update(A.id, { name: '晴天', artist: '周杰倫' });
  const text = a.f.exportText(); assert.ok(!text.includes('SECRETKEY'));
  const b = setup(); b.f.add(B);
  assert.deepEqual(b.f.importText(text), { added: 1, updated: 0, skipped: 0 });
  assert.equal(b.f.label(A).title, '晴天'); assert.equal(b.f.list().length, 2);
  assert.deepEqual(b.f.importText(text), { added: 0, updated: 0, skipped: 1 });
});
test('同一首歌留比較新的版本', () => {
  const a = setup(), b = setup(); a.f.add(A); b.f.add(A);
  a.tick(100); a.f.update(A.id, { name: '新', artist: '' });
  const older = b.f.exportText();
  assert.deepEqual(a.f.importText(older), { added: 0, updated: 0, skipped: 1 }); assert.equal(a.f.label(A).title, '新');
  assert.deepEqual(b.f.importText(a.f.exportText()), { added: 0, updated: 1, skipped: 0 }); assert.equal(b.f.label(A).title, '新');
});
test('不對的檔案說清楚，而且不動到現有收藏', () => {
  const { f } = setup(); f.add(A);
  for (const t of ['', 'hello', '[]', 'null', '{"app":"other"}', '{"app":"ktv","version":1}']) assert.throws(() => f.importText(t), /不是 KTV/);
  assert.throws(() => f.importText('{"app":"ktv","version":999,"favorites":[]}'), /較新/);
  assert.equal(f.list().length, 1);
});
test('備份檔裡的奇怪內容會被整理或略過', () => {
  const { f } = setup();
  const r = f.importText(JSON.stringify({ app: 'ktv', version: 1, favorites: [null, 5, { id: 'javascript:1' }, { id: A.id, name: { x: 1 }, artist: 'x'.repeat(5000), video: 'no', evil: 1, updatedAt: 'NaN' }] }));
  assert.equal(r.added, 1); const [x] = f.list();
  assert.equal(x.name, null); assert.equal(x.artist.length, 200); assert.equal(x.evil, undefined); assert.equal(typeof x.updatedAt, 'number');
  assert.ok(f.label({ id: A.id }).title);
});
test('備份檔時間在未來，之後仍能修改和匯入', () => {
  const { f } = setup();
  f.importText(JSON.stringify({ app: 'ktv', version: 1, favorites: [{ id: A.id, updatedAt: 9e15, video: { title: 'T' } }] }));
  assert.ok(f.list()[0].updatedAt <= 1000);
});
test('影片資料過期才更新，下架的歌留著並標記', () => {
  const { f, tick } = setup(); f.add(A); f.add(B); f.update(A.id, { name: '晴天', artist: '' });
  assert.deepEqual(f.staleIds(), []); tick(STALE_MS + 1);
  assert.deepEqual(f.staleIds().sort(), [A.id, B.id]);
  f.applyVideoInfo(new Map([[A.id, { title: '新標題', channel: 'N', duration: 1 }], [B.id, null]]));
  assert.deepEqual(f.staleIds(), []); assert.equal(f.label(A).title, '晴天'); assert.equal(f.get(A.id).video.title, '新標題');
  assert.equal(f.get(B.id).video.gone, true); assert.equal(f.label(B).title, B.title);
});
