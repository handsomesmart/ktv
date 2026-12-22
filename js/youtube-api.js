// 和 YouTube Data API 溝通，並把各種錯誤分類成畫面看得懂的 kind。
import { decodeEntities, parseDuration, thumbOf } from './util.js';

const API = 'https://www.googleapis.com/youtube/v3/';

export class ApiError extends Error {
  constructor(kind, detail = '') {
    super(detail || kind);
    this.kind = kind;
  }
}

function classify(status, body) {
  const error = body?.error ?? {};
  const details = error.details ?? [];
  const reasons = [...(error.errors ?? []), ...details].map((x) => x.reason);
  const has = (...names) => names.some((n) => reasons.includes(n));

  if (has('API_KEY_INVALID', 'keyInvalid', 'keyExpired')) return 'badKey';
  if (has('API_KEY_HTTP_REFERRER_BLOCKED', 'ipRefererBlocked')) return 'referrer';
  if (has('API_KEY_SERVICE_BLOCKED')) return 'apiBlocked';
  if (has('accessNotConfigured', 'SERVICE_DISABLED')) return 'apiDisabled';
  if (has('quotaExceeded', 'dailyLimitExceeded')) return 'quota';
  if (status === 429 || has('rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED')) {
    const perMinute = details.some((d) => /min/i.test(`${d.metadata?.quota_unit} ${d.metadata?.quota_limit}`));
    return perMinute ? 'tooFast' : 'quota';
  }
  return 'other';
}

async function request(url, options, fetchFn) {
  try {
    return await fetchFn(url, options);
  } catch {
    throw new ApiError('network');
  }
}

async function callApi(path, params, key, fetchFn) {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  // 金鑰放在標頭，不放網址，避免留在瀏覽紀錄或記錄檔
  const res = await request(url, { headers: { 'X-Goog-Api-Key': key } }, fetchFn);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new ApiError(classify(res.status, body), body?.error?.message);
  return body;
}

const listVideos = (ids, key, fetchFn) =>
  callApi('videos', { part: 'snippet,contentDetails,status', id: ids.join(',') }, key, fetchFn);

export async function searchVideos(query, key, fetchFn = fetch) {
  const found = await callApi('search', {
    part: 'snippet', type: 'video', videoEmbeddable: 'true', regionCode: 'TW', maxResults: '25', q: query,
  }, key, fetchFn);
  const songs = (found.items ?? []).filter((x) => x.id?.videoId).map((x) => ({
    id: x.id.videoId,
    title: decodeEntities(x.snippet.title),
    channel: decodeEntities(x.snippet.channelTitle ?? ''),
    thumb: x.snippet.thumbnails?.medium?.url ?? thumbOf(x.id.videoId),
    duration: null,
  }));
  if (!songs.length) return [];

  // 搜尋結果不含長度，要另外查。這一步失敗也不該浪費已經搜到的結果。
  let info;
  try {
    info = new Map((await listVideos(songs.map((s) => s.id), key, fetchFn)).items.map((v) => [v.id, v]));
  } catch {
    return songs;
  }
  return songs
    .filter((s) => info.get(s.id)?.status?.embeddable !== false)
    .map((s) => ({ ...s, duration: parseDuration(info.get(s.id)?.contentDetails?.duration) }));
}

/** 貼連結用：有金鑰就查完整資料，沒有就用免金鑰的 oEmbed */
export async function getVideoByLink(id, key, fetchFn = fetch) {
  if (key) {
    let items = null;
    try {
      ({ items = [] } = await listVideos([id], key, fetchFn));
    } catch { /* 改用下面的 oEmbed */ }
    if (items) {
      const v = items[0];
      if (!v) throw new ApiError('notFound');
      if (v.status?.embeddable === false) throw new ApiError('notEmbeddable');
      return {
        id, title: v.snippet.title, channel: v.snippet.channelTitle ?? '',
        thumb: thumbOf(id), duration: parseDuration(v.contentDetails?.duration),
      };
    }
  }
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const res = await request(`https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: watch })}`, {}, fetchFn);
  if (res.status === 401 || res.status === 403) throw new ApiError('notEmbeddable');
  if (res.status === 400 || res.status === 404) throw new ApiError('notFound');
  if (!res.ok) throw new ApiError('other', `HTTP ${res.status}`);
  const data = await res.json();
  return { id, title: data.title, channel: data.author_name ?? '', thumb: thumbOf(id), duration: null };
}

/** 檢查金鑰能不能用。查影片用的是另一個額度，不會扣搜尋次數。 */
export async function checkKey(key, fetchFn = fetch) {
  await callApi('videos', { part: 'id', id: 'M7lc1UVf-VE' }, key, fetchFn);
}

/**
 * 重新查一批影片的資料，回傳 Map：id → {title, channel, duration}，下架的是 null。
 * 連不上或額度用完會丟出錯誤，這樣才不會把好的歌誤標成下架。
 */
export async function refreshVideos(ids, key, fetchFn = fetch) {
  const result = new Map(ids.map((id) => [id, null]));
  if (key) {
    for (let i = 0; i < ids.length; i += 50) {
      const { items = [] } = await listVideos(ids.slice(i, i + 50), key, fetchFn);
      for (const v of items) {
        result.set(v.id, {
          title: v.snippet.title, channel: v.snippet.channelTitle ?? '', duration: parseDuration(v.contentDetails?.duration),
        });
      }
    }
    return result;
  }
  for (const id of ids) {
    try {
      const { title, channel, duration } = await getVideoByLink(id, '', fetchFn);
      result.set(id, { title, channel, duration });
    } catch (error) {
      if (!['notFound', 'notEmbeddable'].includes(error.kind)) throw error;
    }
  }
  return result;
}
