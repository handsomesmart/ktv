// 小工具：都是不碰畫面的純函式，方便測試。

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com']);
const VIDEO_ID = /^[\w-]{11}$/;

export function looksLikeUrl(text) {
  return /^\s*(https?:\/\/|www\.|(m\.|music\.)?youtube\.com\/|youtu\.be\/)/i.test(text);
}

/** 從 YouTube 連結取出影片 ID，不是影片連結就回傳 null */
export function parseYouTubeLink(text) {
  const raw = text.trim();
  if (!looksLikeUrl(raw)) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  let id = null;
  if (url.hostname === 'youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (YT_HOSTS.has(url.hostname)) {
    const [, first, second] = url.pathname.split('/');
    if (first === 'watch') id = url.searchParams.get('v');
    else if (['shorts', 'embed', 'live', 'v'].includes(first)) id = second;
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

/** YouTube 的 PT4M5S 轉成秒數 */
export function parseDuration(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso ?? '');
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export function formatDuration(sec) {
  if (sec == null) return '';
  if (sec === 0) return '直播';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const SUFFIX = { inst: ' karaoke inst', ktv: ' KTV', original: '' };

export function buildQuery(keyword, mode) {
  return keyword.trim() + SUFFIX[mode];
}

export function normalizeKeyword(text) {
  return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function pacificParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** YouTube 的額度以太平洋時間換日，所以「同一天」要照它算 */
export function pacificDay(date = new Date()) {
  const p = pacificParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function msUntilPacificMidnight(date = new Date()) {
  const p = pacificParts(date);
  return (86400 - (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second))) * 1000;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" };

/** 搜尋 API 的標題會把 & 寫成 &amp;，這裡還原 */
export function decodeEntities(text) {
  return text.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name) => ENTITIES[name]);
}
