// 待播清單的規則。每個函式都回傳新的狀態，不直接改舊的。
// idle：目前這首已經唱完或無法播放，下一次點歌可以直接開始。
import { cleanSong } from './util.js';

let nextUid = 1;
const entry = (song) => ({ ...song, uid: nextUid++ });

export const emptyQueue = () => ({ current: null, upcoming: [], idle: false });

const canStartNow = (q) => q.upcoming.length === 0 && (!q.current || q.idle);
const start = (song) => ({ current: entry(song), upcoming: [], idle: false });

export function addSong(q, song) {
  return canStartNow(q) ? start(song) : { ...q, upcoming: [...q.upcoming, entry(song)] };
}

export function insertNext(q, song) {
  return canStartNow(q) ? start(song) : { ...q, upcoming: [entry(song), ...q.upcoming] };
}

export function advance(q) {
  const [current = null, ...upcoming] = q.upcoming;
  return { current, upcoming, idle: false };
}

export const markIdle = (q) => ({ ...q, idle: true });

export const removeSong = (q, uid) => ({ ...q, upcoming: q.upcoming.filter((s) => s.uid !== uid) });

export function moveTo(q, uid, index) {
  const song = q.upcoming.find((s) => s.uid === uid);
  if (!song) return q;
  const rest = q.upcoming.filter((s) => s !== song);
  rest.splice(Math.max(0, index), 0, song);
  return { ...q, upcoming: rest };
}

export const moveToFront = (q, uid) => moveTo(q, uid, 0);

/** 從存檔還原。編號重新給，避免和新加入的歌重複；看不懂的內容直接略過 */
export function restoreQueue(raw) {
  const load = (x) => {
    const song = cleanSong(x);
    return song && entry(song);
  };
  const current = load(raw?.current);
  const upcoming = (Array.isArray(raw?.upcoming) ? raw.upcoming : []).map(load).filter(Boolean);
  const q = { current, upcoming, idle: Boolean(current && raw.idle) };
  return current ? q : advance(q);
}
