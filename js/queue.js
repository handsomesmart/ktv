// 待播清單的規則。每個函式都回傳新的狀態，不直接改舊的。
// idle：目前這首已經唱完或無法播放，下一次點歌可以直接開始。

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
