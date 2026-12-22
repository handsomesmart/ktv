// 歌詞格式：每一行是 {t: 開始秒數或 null, text}

const TIME = /^\s*\[(\d{1,3}):(\d{1,2})(?:[.:,](\d{1,3}))?\]/;
const ms = (sec) => Math.round(sec * 1000) / 1000;

export function parseLyrics(source) {
  const rows = source.replace(/\r\n?/g, '\n').split('\n');
  const timed = [];
  let shift = 0;
  for (const row of rows) {
    const offset = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(row);
    if (offset) shift = Number(offset[1]) / 1000;
    const times = [];
    let rest = row;
    for (let m; (m = TIME.exec(rest)); rest = rest.slice(m[0].length)) {
      times.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(`0.${m[3]}`) : 0));
    }
    const text = rest.replace(/<\d+:\d+(?:[.:]\d+)?>/g, '').replace(/\s+/g, ' ').trim(); // 拿掉逐字時間
    for (const t of times) timed.push({ t, text });
  }
  if (timed.length) {
    return timed.map(({ t, text }) => ({ t: Math.max(0, ms(t - shift)), text })).sort((a, b) => a.t - b.t);
  }
  return rows.map((r) => r.trim()).filter(Boolean).map((text) => ({ t: null, text }));
}

export const isSynced = (lines) => lines.length > 0 && lines.every((l) => l.t != null);

/** 轉回文字，讓使用者編輯。還沒全部對好時間的，只給純文字 */
export function toLrc(lines) {
  if (!isSynced(lines)) return lines.map((l) => l.text).join('\n');
  return lines.map(({ t, text }) => {
    const cs = Math.round(t * 100);
    const pad = (n) => String(n).padStart(2, '0');
    return `[${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}]${text}`;
  }).join('\n');
}

/** 這個時間唱到第幾行，還沒開始是 -1 */
export function indexAt(lines, time) {
  let found = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].t == null) continue;
    if (lines[i].t > time) break;
    found = i;
  }
  return found;
}
