// 收藏：儲存、搜尋、匯出和匯入。
// name、artist 是使用者自己改的名字；null 表示沿用影片的標題和頻道。
import { cleanSong, cleanText, isVideoId, normalizeKeyword } from './util.js';

const KEY = 'ktv.favorites';
const VERSION = 1;
const DAY = 86400_000;
/** YouTube 規定影片資料最多存 30 天，提早在第 25 天更新 */
export const STALE_MS = 25 * DAY;

export function createFavorites(store, now = Date.now) {
  let lastRaw;
  let lastList = [];
  const removed = new Map(); // 這次打開網頁後移除的，按回來時還原改過的名字

  function cleanRecord(raw) {
    if (!isVideoId(raw?.id)) return null;
    // 兩台裝置的時鐘會差一點，一天以內都接受；離譜的未來時間才改成現在
    const time = (x) => (!Number.isFinite(x) ? 0 : x > now() + DAY ? now() : x);
    const { id, ...video } = cleanSong({ ...raw.video, id: raw.id });
    return {
      id,
      name: cleanText(raw.name) || null,
      artist: cleanText(raw.artist) || null,
      video: { ...video, at: time(video.at), gone: raw.video?.gone === true },
      addedAt: time(raw.addedAt),
      updatedAt: time(raw.updatedAt),
    };
  }

  // 每次都從瀏覽器讀最新的，這樣同時開兩個分頁也不會互相蓋掉
  function read() {
    let raw = null;
    try { raw = store.getItem(KEY); } catch { /* 瀏覽器不給存取 */ }
    if (raw === lastRaw) return lastList;
    lastRaw = raw;
    lastList = [];
    if (raw) {
      try {
        lastList = JSON.parse(raw).map(cleanRecord).filter(Boolean);
      } catch {
        try { store.setItem(`${KEY}.broken`, raw); } catch { /* 留不住就算了 */ }
      }
    }
    return lastList;
  }

  function write(list) {
    try {
      store.setItem(KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  const get = (id) => read().find((f) => f.id === id);
  const replace = (id, change) => write(read().map((f) => (f.id === id ? { ...f, ...change(f) } : f)));

  const api = {
    get,
    has: (id) => Boolean(get(id)),
    list: () => [...read()].reverse(),

    add(song) {
      if (get(song.id)) return true;
      const t = now();
      const before = removed.get(song.id);
      const { id, ...video } = cleanSong({ at: t, ...song });
      return write([...read(), { id, name: null, artist: null, ...before, video, addedAt: t, updatedAt: t }]);
    },
    remove(id) {
      if (get(id)) removed.set(id, get(id));
      return write(read().filter((f) => f.id !== id));
    },
    update(id, { name, artist }) {
      return replace(id, (f) => {
        const own = (text, original) => (cleanText(text) === original ? null : cleanText(text) || null);
        return { name: own(name, f.video.title), artist: own(artist, f.video.channel), updatedAt: now() };
      });
    },

    /** 畫面上要顯示的歌名和歌手 */
    label(song) {
      const f = get(song.id);
      return {
        title: f?.name ?? f?.video.title ?? song.title,
        artist: f?.artist ?? f?.video.channel ?? song.channel ?? '',
      };
    },
    toSong: (f) => ({ id: f.id, title: f.video.title, channel: f.video.channel, duration: f.video.duration, at: f.video.at }),

    search(keyword) {
      const words = normalizeKeyword(keyword).split(' ').filter(Boolean);
      if (!words.length) return [];
      return api.list().filter((f) => {
        const text = normalizeKeyword([f.name, f.artist, f.video.title, f.video.channel].join(' '));
        return words.every((w) => text.includes(w));
      });
    },

    staleIds: () => read().filter((f) => now() - f.video.at > STALE_MS).map((f) => f.id),
    applyVideoInfo(info) {
      return write(read().map((f) => {
        if (!info.has(f.id)) return f;
        const fresh = info.get(f.id);
        const video = fresh
          ? { ...f.video, ...fresh, duration: fresh.duration ?? f.video.duration, gone: false }
          : { ...f.video, gone: true };
        return { ...f, video: { ...video, at: now() } };
      }));
    },

    exportText: () => JSON.stringify({
      app: 'ktv', version: VERSION, exportedAt: new Date(now()).toISOString(), favorites: read(),
    }, null, 2),

    /** 合併匯入：沒有的加進來，同一首歌留比較新的。回傳各有幾首 */
    importText(text) {
      let data;
      try { data = JSON.parse(text); } catch { /* 下面一起處理 */ }
      if (data?.app !== 'ktv' || !Array.isArray(data.favorites)) throw new Error('這不是 KTV 的備份檔。');
      if (data.version > VERSION) throw new Error('這個備份檔來自較新的版本，請重新整理網頁後再匯入。');

      const merged = new Map(read().map((f) => [f.id, f]));
      const count = { added: 0, updated: 0, skipped: 0 };
      for (const f of data.favorites.map(cleanRecord).filter(Boolean)) {
        const mine = merged.get(f.id);
        if (mine && mine.updatedAt >= f.updatedAt) {
          count.skipped += 1;
          continue;
        }
        count[mine ? 'updated' : 'added'] += 1;
        merged.set(f.id, f);
      }
      if (!write([...merged.values()])) throw new Error('瀏覽器的儲存空間不夠，沒有匯入。');
      return count;
    },
  };
  return api;
}
