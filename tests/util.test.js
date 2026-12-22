import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTubeLink, looksLikeUrl, parseDuration, formatDuration, buildQuery, normalizeKeyword, pacificDay, msUntilPacificMidnight, decodeEntities } from '../js/util.js';

const ID = 'M7lc1UVf-VE';

test('各種 YouTube 連結都能取出影片 ID', () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?list=PL123&v=${ID}&t=30s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&si=abc`,
    `https://youtu.be/${ID}?si=abc`,
    `youtu.be/${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `  https://youtu.be/${ID}  `,
  ]) assert.equal(parseYouTubeLink(url), ID, url);
});

test('不是影片連結時回傳 null', () => {
  for (const s of ['周杰倫 晴天', 'https://example.com/watch?v=' + ID, 'https://www.youtube.com/@channel',
    'https://www.youtube.com/watch?v=short', 'https://notyoutube.com/watch?v=' + ID, '', ID])
    assert.equal(parseYouTubeLink(s), null, s);
});

test('分得出網址和歌名', () => {
  assert.equal(looksLikeUrl('https://www.youtube.com/playlist?list=1'), true);
  assert.equal(looksLikeUrl('youtube.com/@abc'), true);
  assert.equal(looksLikeUrl('告白氣球'), false);
  assert.equal(looksLikeUrl('Mr. Brightside'), false);
});

test('影片長度', () => {
  assert.equal(parseDuration('PT4M5S'), 245);
  assert.equal(parseDuration('PT1H2M3S'), 3723);
  assert.equal(parseDuration('PT45S'), 45);
  assert.equal(parseDuration('P1DT1S'), 86401);
  assert.equal(parseDuration('P0D'), 0);
  assert.equal(parseDuration(undefined), null);
  assert.equal(formatDuration(245), '4:05');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(0), '直播');
  assert.equal(formatDuration(null), '');
});

test('搜尋模式加字', () => {
  assert.equal(buildQuery('晴天', 'inst'), '晴天 karaoke inst');
  assert.equal(buildQuery('晴天', 'ktv'), '晴天 KTV');
  assert.equal(buildQuery('晴天', 'original'), '晴天');
});

test('同一個關鍵字的不同寫法視為相同', () => {
  assert.equal(normalizeKeyword('  Hello   World '), normalizeKeyword('ｈｅｌｌｏ　world'));
});

test('額度日期以太平洋時間計算', () => {
  // 台灣 12/22 15:59 還是前一天的額度，16:00 才重置
  assert.equal(pacificDay(new Date('2026-12-22T15:59:00+08:00')), '2026-12-21');
  assert.equal(pacificDay(new Date('2026-12-22T16:00:00+08:00')), '2026-12-22');
  assert.equal(msUntilPacificMidnight(new Date('2026-12-22T15:00:00+08:00')), 3600_000);
  assert.equal(msUntilPacificMidnight(new Date('2026-07-01T14:00:00+08:00')), 3600_000);
});

test('還原標題裡的 HTML 字元，只還原一層', () => {
  assert.equal(decodeEntities('A &amp; B &#39;C&#39; &quot;D&quot; &lt;b&gt;'), `A & B 'C' "D" <b>`);
  assert.equal(decodeEntities('&amp;lt;'), '&lt;');
});
