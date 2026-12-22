// 每首歌的歌詞和微調，只存在這個瀏覽器裡。
import { cleanText, isVideoId } from './util.js';

const PREFIX = 'ktv.lyrics.';
const VIEW = 'ktv.view';

export function createLyricsStore(store, now = Date.now) {
  function clean(raw) {
    if (!Array.isArray(raw?.lines)) return null;
    const lines = raw.lines.slice(0, 3000)
      .filter((l) => typeof l?.text === 'string')
      .map((l) => ({ t: Number.isFinite(l.t) && l.t >= 0 ? l.t : null, text: l.text.slice(0, 500) }));
    if (!lines.length) return null;
    return {
      lines,
      offset: Number.isFinite(raw.offset) ? raw.offset : 0, // 正數：歌詞慢一點出現
      source: cleanText(raw.source),
      edits: cleanEdits(raw.edits),
      updatedAt: Number.isFinite(raw.updatedAt) ? Math.min(raw.updatedAt, now() + 86400_000) : 0,
    };
  }
  /** 自己改過的空耳：原句 → 空耳 */
  function cleanEdits(raw) {
    const list = raw && typeof raw === 'object' ? Object.entries(raw) : [];
    return Object.fromEntries(list.filter(([, v]) => typeof v === 'string' && v).slice(0, 3000).map(([k, v]) => [k.slice(0, 500), v.slice(0, 500)]));
  }
  function get(id) {
    try { return clean(JSON.parse(store.getItem(PREFIX + id))); } catch { return null; }
  }
  function write(id, record) {
    try {
      store.setItem(PREFIX + id, JSON.stringify(record));
      return true;
    } catch {
      return false;
    }
  }

  return {
    get,
    save: (id, { lines, source, offset = 0 }) => write(id, clean({ lines, source, offset, edits: get(id)?.edits, updatedAt: now() })),
    /** 改某一句的空耳；傳 null 是還原成自動的 */
    setMishear(id, text, mishear) {
      const record = get(id);
      if (!record) return false;
      const edits = Object.entries(record.edits).filter(([k]) => k !== text);
      if (mishear) edits.push([text, mishear]);
      return write(id, clean({ ...record, edits: Object.fromEntries(edits), updatedAt: now() }));
    },
    /** 要顯示哪些：{ mishear, roman } */
    view() {
      let v = null;
      try { v = JSON.parse(store.getItem(VIEW)); } catch { /* 用預設值 */ }
      return { mishear: v?.mishear ?? true, roman: v?.roman ?? false };
    },
    setView(change) {
      try { store.setItem(VIEW, JSON.stringify({ ...this.view(), ...change })); } catch { /* 這次有效就好 */ }
    },
    /** 微調幾秒；傳 null 是歸零 */
    shift(id, seconds) {
      const record = get(id);
      if (!record) return false;
      const offset = seconds == null ? 0 : Math.round((record.offset + seconds) * 10) / 10;
      return write(id, { ...record, offset, updatedAt: now() });
    },
    remove(id) {
      try { store.removeItem(PREFIX + id); } catch { /* 沒東西可刪 */ }
    },
    exportAll() {
      const all = {};
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key.startsWith(PREFIX)) continue;
        const id = key.slice(PREFIX.length);
        const record = get(id);
        if (record) all[id] = record;
      }
      return all;
    },
    merge(all) {
      const count = { added: 0, updated: 0, skipped: 0 };
      for (const [id, raw] of Object.entries(all ?? {})) {
        const record = isVideoId(id) && clean(raw);
        if (!record) continue;
        const mine = get(id);
        if (mine && mine.updatedAt >= record.updatedAt) {
          count.skipped += 1;
          continue;
        }
        if (!write(id, record)) throw new Error('瀏覽器的儲存空間不夠，有些歌詞沒有匯入。');
        count[mine ? 'updated' : 'added'] += 1;
      }
      return count;
    },
  };
}
