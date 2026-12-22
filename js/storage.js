// 存在瀏覽器裡的資料。金鑰只放這裡，不會出現在程式碼或匯出檔。
import { normalizeKeyword, pacificDay } from './util.js';

const KEY = 'ktv.apiKey';
const QUEUE = 'ktv.queue';
const CACHE = 'ktv.searchCache';

export function createStorage(store, today = pacificDay) {
  const write = (name, value) => {
    try {
      store.setItem(name, value);
      return true;
    } catch {
      return false;
    }
  };
  const readCache = () => {
    try {
      const c = JSON.parse(store.getItem(CACHE));
      if (c?.day === today() && c.entries) return c;
    } catch { /* 資料壞掉就當作沒有 */ }
    return { day: today(), count: 0, entries: {} };
  };
  const cacheKey = (mode, keyword) => `${mode}|${normalizeKeyword(keyword)}`;

  return {
    getKey() {
      try { return store.getItem(KEY) ?? ''; } catch { return ''; }
    },
    setKey: (key) => write(KEY, key.trim()),
    clearKey() {
      try { store.removeItem(KEY); } catch { /* 沒東西可刪 */ }
    },
    getCached: (mode, keyword) => readCache().entries[cacheKey(mode, keyword)] ?? null,
    saveSearch(mode, keyword, results) {
      const c = readCache();
      c.count += 1;
      c.entries[cacheKey(mode, keyword)] = results;
      write(CACHE, JSON.stringify(c));
    },
    loadQueue() {
      try { return JSON.parse(store.getItem(QUEUE)); } catch { return null; }
    },
    saveQueue: (queue) => write(QUEUE, JSON.stringify(queue)),
    searchCount: () => readCache().count,
  };
}
