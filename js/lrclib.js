// 到 LRCLIB（lrclib.net）找歌詞，以及從影片標題猜歌名和歌手。
import { parseLyrics } from './lrc.js';

async function query(params, fetchFn) {
  let res;
  try {
    res = await fetchFn(`https://lrclib.net/api/search?${new URLSearchParams(params)}`, {
      headers: { 'Lrclib-Client': 'ktv-web v1.0' }, signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error('連不上歌詞服務，請檢查網路後再試。');
  }
  if (res.status === 429) {
    throw new Error(`找歌詞太頻繁了，請等 ${Number(res.headers.get('Retry-After')) || 60} 秒再試。`);
  }
  const data = res.ok ? await res.json().catch(() => null) : null;
  if (!Array.isArray(data)) throw new Error('歌詞服務暫時有問題，請稍後再試。');
  return data;
}

/** 先精確找，沒有結果再放寬。有時間軸的優先，再來是長度最接近影片的 */
export async function searchLyrics({ name, artist, duration }, fetchFn = fetch) {
  const attempts = [artist ? { track_name: name, artist_name: artist } : { track_name: name }];
  if (artist) attempts.push({ q: `${name} ${artist}` });
  attempts.push({ q: name });

  const usable = (r) => !r.instrumental && (r.syncedLyrics || r.plainLyrics);
  let found = [];
  for (const params of attempts) {
    found = (await query(params, fetchFn)).filter(usable);
    if (found.length) break;
  }
  const gap = (r) => (duration && r.duration ? Math.abs(r.duration - duration) : 0);
  const seen = new Set();
  return found
    .map((r) => ({
      id: r.id, name: r.trackName ?? '', artist: r.artistName ?? '', album: r.albumName ?? '',
      duration: r.duration ? Math.round(r.duration) : null,
      synced: Boolean(r.syncedLyrics), lines: parseLyrics(r.syncedLyrics || r.plainLyrics),
    }))
    .sort((a, b) => b.synced - a.synced || gap(a) - gap(b))
    .filter((r) => {
      const content = JSON.stringify(r.lines);
      return r.lines.length && !seen.has(content) && seen.add(content);
    });
}

const NOISE = /伴奏版?|伴唱|高音質|高音质|歌詞|歌词|拼音|字幕|原版|純音樂|纯音乐|消音|カラオケ|노래방|반주|\b(?:karaoke|instrumental|inst|off vocal|mr|ktv|official|music video|video|m\/?v|lyrics?|hd|4k)\b\.?/gi;
const BRACKETS = /[（(【\[《「『〈][^）)】\]》」』〉]*[）)】\]》」』〉]/g;
const SEPARATOR = /\s+[-–—|｜/／~]\s+|\s*[|｜／]\s*|(?<=[^\x00-\x7f])\s*[-–—]\s*|\s*[-–—]\s*(?=[^\x00-\x7f])/;
const tidy = (s) => s.replace(NOISE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—|/]+|[\s\-–—|/]+$/g, '');

/** 標題寫法很多種，只能猜；最常見的是「歌手 - 歌名」 */
export function guessSong(title) {
  const base = title.replace(BRACKETS, ' ').trim();
  const [first, second] = base.split(SEPARATOR).map(tidy).filter(Boolean);
  if (second) return { name: second, artist: first };
  const quoted = (title.match(BRACKETS) ?? []).map((s) => s.slice(1, -1).trim()).find((s) => s && tidy(s) === s);
  if (first && quoted) return { name: quoted, artist: first };
  return { name: first || quoted || title.trim(), artist: '' };
}

