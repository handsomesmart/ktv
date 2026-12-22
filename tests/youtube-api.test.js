import test from 'node:test';
import assert from 'node:assert/strict';
import { searchVideos, getVideoByLink, checkKey } from '../js/youtube-api.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const err = (status, reason, metadata) => json({ error: { code: status, message: 'x', errors: [{ reason }], details: [{ reason, metadata }] } }, status);
const mock = (...replies) => { const calls = []; const f = async (url, opt) => { calls.push({ url: new URL(url), opt }); const r = replies.shift(); if (r instanceof Error) throw r; return r; }; return { f, calls }; };
const kind = (k) => (e) => e.kind === k;

test('搜尋帶正確參數，金鑰不出現在網址', async () => {
  const { f, calls } = mock(
    json({ items: [{ id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'A &amp; B', channelTitle: 'Ch', thumbnails: { medium: { url: 'https://i/x.jpg' } } } }, { id: { videoId: 'bbbbbbbbbbb' }, snippet: { title: 'B', channelTitle: 'Ch' } }] }),
    json({ items: [{ id: 'aaaaaaaaaaa', contentDetails: { duration: 'PT3M' }, status: { embeddable: true } }, { id: 'bbbbbbbbbbb', contentDetails: { duration: 'PT1M' }, status: { embeddable: false } }] }));
  const r = await searchVideos('晴天 KTV', 'SECRET', f);
  assert.deepEqual(r, [{ id: 'aaaaaaaaaaa', title: 'A & B', channel: 'Ch', thumb: 'https://i/x.jpg', duration: 180 }]);
  const p = calls[0].url.searchParams;
  assert.equal(calls[0].url.pathname, '/youtube/v3/search');
  assert.equal(p.get('type'), 'video'); assert.equal(p.get('videoEmbeddable'), 'true'); assert.equal(p.get('q'), '晴天 KTV');
  assert.equal(calls[0].opt.headers['X-Goog-Api-Key'], 'SECRET');
  assert.ok(calls.every((c) => !c.url.href.includes('SECRET')));
});
test('長度查詢失敗時仍顯示搜尋結果', async () => {
  const { f } = mock(json({ items: [{ id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'A', channelTitle: 'C' } }] }), err(500, 'backendError'));
  const r = await searchVideos('a', 'k', f);
  assert.equal(r.length, 1); assert.equal(r[0].duration, null);
});
test('沒有結果時不多查一次', async () => {
  const { f, calls } = mock(json({ items: [] }));
  assert.deepEqual(await searchVideos('a', 'k', f), []); assert.equal(calls.length, 1);
});
test('錯誤分類', async () => {
  const go = (r) => searchVideos('a', 'k', mock(r).f);
  await assert.rejects(go(err(403, 'quotaExceeded')), kind('quota'));
  await assert.rejects(go(err(429, 'RATE_LIMIT_EXCEEDED', { quota_unit: '1/d/{project}' })), kind('quota'));
  await assert.rejects(go(err(429, 'RATE_LIMIT_EXCEEDED', { quota_unit: '1/min/{project}' })), kind('tooFast'));
  await assert.rejects(go(err(400, 'API_KEY_INVALID')), kind('badKey'));
  await assert.rejects(go(err(403, 'API_KEY_HTTP_REFERRER_BLOCKED')), kind('referrer'));
  await assert.rejects(go(err(403, 'API_KEY_SERVICE_BLOCKED')), kind('apiBlocked'));
  await assert.rejects(go(err(403, 'accessNotConfigured')), kind('apiDisabled'));
  await assert.rejects(go(err(403, 'SERVICE_DISABLED')), kind('apiDisabled'));
  await assert.rejects(go(new TypeError('Failed to fetch')), kind('network'));
  await assert.rejects(go(new Response('<html>', { status: 502 })), kind('other'));
});
test('貼連結不需要金鑰', async () => {
  const { f, calls } = mock(json({ title: 'T', author_name: 'C' }));
  const v = await getVideoByLink('aaaaaaaaaaa', '', f);
  assert.equal(v.title, 'T'); assert.equal(v.channel, 'C'); assert.equal(calls[0].url.pathname, '/oembed');
});
test('貼連結有金鑰時查得到長度，失敗就改用免金鑰方式', async () => {
  const a = mock(json({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: 'T', channelTitle: 'C' }, contentDetails: { duration: 'PT3M' }, status: {} }] }));
  assert.equal((await getVideoByLink('aaaaaaaaaaa', 'k', a.f)).duration, 180);
  const b = mock(err(403, 'quotaExceeded'), json({ title: 'T2', author_name: 'C' }));
  assert.equal((await getVideoByLink('aaaaaaaaaaa', 'k', b.f)).title, 'T2');
});
test('影片不存在或不能嵌入時說清楚', async () => {
  await assert.rejects(getVideoByLink('aaaaaaaaaaa', '', mock(new Response('Not Found', { status: 404 })).f), kind('notFound'));
  await assert.rejects(getVideoByLink('aaaaaaaaaaa', 'k', mock(json({ items: [] })).f), kind('notFound'));
  await assert.rejects(getVideoByLink('aaaaaaaaaaa', 'k', mock(json({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: 'T' }, status: { embeddable: false } }] })).f), kind('notEmbeddable'));
});
test('檢查金鑰不占用搜尋次數', async () => {
  const { f, calls } = mock(json({ items: [] })); await checkKey('k', f);
  assert.equal(calls[0].url.pathname, '/youtube/v3/videos');
});

import { refreshVideos } from '../js/youtube-api.js';
const vid = (id) => ({ id, snippet: { title: 'T' + id, channelTitle: 'C' }, contentDetails: { duration: 'PT1M' }, status: {} });
test('更新影片資料：每 50 首查一次，查不到的回傳 null', async () => {
  const all = Array.from({ length: 60 }, (_, i) => String(i).padStart(11, '0'));
  const { f, calls } = mock(json({ items: all.slice(1, 50).map(vid) }), json({ items: all.slice(50).map(vid) }));
  const r = await refreshVideos(all, 'k', f);
  assert.equal(calls.length, 2); assert.equal(r.size, 60); assert.equal(r.get(all[0]), null); assert.equal(r.get(all[1]).duration, 60);
});
test('沒有金鑰時逐首查；連不上就整批放棄，不誤標成下架', async () => {
  const a = mock(json({ title: 'T', author_name: 'C' }), new Response('', { status: 404 }));
  const r = await refreshVideos(['aaaaaaaaaaa', 'bbbbbbbbbbb'], '', a.f);
  assert.equal(r.get('aaaaaaaaaaa').title, 'T'); assert.equal(r.get('bbbbbbbbbbb'), null);
  await assert.rejects(refreshVideos(['aaaaaaaaaaa'], '', mock(new TypeError('x')).f), kind('network'));
});
