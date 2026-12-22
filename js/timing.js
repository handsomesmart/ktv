// 自己對時間：一句一句記下開始的秒數。index 是下一句要記的。

const REWIND = 3;

export function startTiming(source) {
  const lines = source.filter((l) => l.text);
  const next = lines.findIndex((l) => l.t == null);
  if (next > 0) return { lines, index: next }; // 上次對到一半，接著做
  return { lines: lines.map((l) => ({ ...l, t: null })), index: 0 };
}

/** 要從影片的哪裡開始播 */
export function resumeAt(lines) {
  const next = lines.findIndex((l) => l.t == null);
  return next > 0 ? Math.max(0, lines[next - 1].t - REWIND) : 0;
}

export const isDone = (s) => s.index >= s.lines.length;

const setTime = (s, i, t) => s.lines.map((l, n) => (n === i ? { ...l, t } : l));

export function mark(s, time) {
  if (isDone(s)) return s;
  const t = Math.max(Math.round(time * 100) / 100, s.lines[s.index - 1]?.t ?? 0);
  return { lines: setTime(s, s.index, t), index: s.index + 1 };
}

export function undo(s) {
  if (s.index === 0) return { state: s, seekTo: null };
  const index = s.index - 1;
  return { state: { lines: setTime(s, index, null), index }, seekTo: Math.max(0, s.lines[index].t - REWIND) };
}
