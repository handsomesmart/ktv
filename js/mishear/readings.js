// 日文歌詞的讀音。查過的存起來，下次唱同一首就不用再載入字典。
import { runsOf, parse } from './japanese.js';

const PREFIX = 'ktv.readings.';
const VERSION = 1; // 改了 japanese.js 的 FIXES 或分詞方式就加一，讓舊的讀音重查

export function createReadings(store, tokenize = tokenizeInWorker) {
  function saved(id) {
    try {
      const { v, map } = JSON.parse(store.getItem(PREFIX + id));
      return new Map(v === VERSION ? Object.entries(map).filter(([, parts]) => Array.isArray(parts)) : []);
    } catch { return new Map(); }
  }
  return {
    /** 全部都查過才回傳，否則 null */
    cached(id, texts) {
      const map = saved(id);
      return texts.every((t) => map.has(t)) ? map : null;
    },
    async load(id, texts) {
      const known = saved(id);
      const missing = [...new Set(texts)].filter((t) => !known.has(t));
      if (missing.length) {
        const runs = [...new Set(missing.flatMap(runsOf))];
        const tokens = await tokenize(runs);
        const lookup = new Map(runs.map((run, i) => [run, tokens[i]]));
        for (const t of missing) known.set(t, parse(t, { tokenize: (run) => lookup.get(run) }));
      }
      const map = new Map(texts.map((t) => [t, known.get(t)]));
      try { store.setItem(PREFIX + id, JSON.stringify({ v: VERSION, map: Object.fromEntries(map) })); } catch { /* 沒空間就下次再查 */ }
      return map;
    },
    remove(id) {
      try { store.removeItem(PREFIX + id); } catch { /* 沒東西可刪 */ }
    },
  };
}

// ── 背景分詞 ──

const IDLE = 60_000; // 字典很佔記憶體，一分鐘沒用就關掉
const FAILED = '日文字典下載失敗，請檢查網路後再試一次。';
let worker = null;
let idleTimer = 0;
let lastId = 0;
const waiting = new Map();

function close(message) {
  worker?.terminate();
  worker = null;
  for (const { reject } of waiting.values()) reject(new Error(message));
  waiting.clear();
}

export function tokenizeInWorker(runs) {
  clearTimeout(idleTimer);
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url));
    worker.onerror = () => close(FAILED);
    worker.onmessage = ({ data }) => {
      if (data.failed) return close(FAILED);
      waiting.get(data.id)?.resolve(data.tokens);
      waiting.delete(data.id);
      if (!waiting.size) idleTimer = setTimeout(close, IDLE);
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++lastId;
    waiting.set(id, { resolve, reject });
    // 分詞程式會把 https:// 合併成 https:/，所以只給路徑
    worker.postMessage({ id, runs, dict: new URL('../../vendor/kuromoji/dict', import.meta.url).pathname });
  });
}
