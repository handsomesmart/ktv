import { looksLikeUrl, parseYouTubeLink, buildQuery, formatDuration, msUntilPacificMidnight } from './util.js';
import { emptyQueue, addSong, insertNext, advance, markIdle } from './queue.js';
import { createStorage } from './storage.js';
import { searchVideos, getVideoByLink, checkKey } from './youtube-api.js';
import { createPlayer } from './player.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const picker = $('picker');
const storage = createStorage(window.localStorage);

let queue = emptyQueue();
let playing = false;
let busy = false; // 搜尋中，避免連按浪費次數

// ── 播放 ──────────────────────────────────────────

const PLAY_ERRORS = {
  2: '這個影片的編號不正確，沒辦法播放。',
  5: '播放器播不了這部影片。',
  100: '這部影片已經被刪除或設為私人。',
  101: '這部影片不開放在其他網站播放，或是已經下架。',
  150: '這部影片不開放在其他網站播放，或是已經下架。',
  153: 'YouTube 認不出這個網頁的來源。請用 http://localhost:5173 或正式網址開啟，不要直接開 HTML 檔。',
  api: '載入不了 YouTube 播放器，請檢查網路後再點一次歌。',
};

const player = createPlayer('player', {
  playing(isPlaying) {
    playing = isPlaying;
    if (isPlaying) hideNotice();
    renderNow();
  },
  ended() {
    if (queue.upcoming.length) next();
    else queue = markIdle(queue);
  },
  error(code) {
    playing = false;
    queue = markIdle(queue);
    const text = PLAY_ERRORS[code] ?? `這部影片播不了（錯誤 ${code}）。`;
    showNotice(queue.upcoming.length ? text : `${text}請再點一首。`, true);
    renderNow();
  },
  blocked() {
    showNotice('瀏覽器擋住了自動播放，請按「播放」。');
  },
});

function setQueue(nextQueue) {
  const changed = nextQueue.current?.uid !== queue.current?.uid;
  queue = nextQueue;
  if (changed) {
    playing = false;
    hideNotice();
    if (queue.current) player.load(queue.current.id);
    else player.stop();
  }
  renderNow();
  renderQueue();
}

const next = () => setQueue(advance(queue));

function showNotice(text, canSkip = false) {
  $('noticeText').textContent = text;
  $('noticeNext').hidden = !(canSkip && queue.upcoming.length);
  $('notice').hidden = false;
}
function hideNotice() { $('notice').hidden = true; }

function renderNow() {
  const song = queue.current;
  app.classList.toggle('has-song', Boolean(song));
  $('nowTitle').textContent = song?.title ?? '還沒有歌';
  $('nowChannel').textContent = song?.channel ?? '';
  for (const id of ['restart', 'toggle', 'skip']) $(id).disabled = !song;
  $('toggleText').textContent = playing ? '暫停' : '播放';
  $('toggleIcon').setAttribute('href', playing ? '#i-pause' : '#i-play');
}

$('toggle').onclick = () => (playing ? player.pause() : player.play());
$('restart').onclick = () => player.restart();
$('skip').onclick = next;
$('noticeNext').onclick = next;
$('expand').onclick = () => {
  const on = app.classList.toggle('expanded');
  $('expand').setAttribute('aria-pressed', on);
  $('expandText').textContent = on ? '還原' : '放大';
  $('expandIcon').setAttribute('href', on ? '#i-shrink' : '#i-expand');
};

// ── 歌曲列表 ──────────────────────────────────────

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function songRow(song, ...actions) {
  const thumb = el('div', { className: 'thumb' }, el('img', { src: song.thumb, alt: '', loading: 'lazy' }));
  const length = formatDuration(song.duration);
  if (length) thumb.append(el('span', { textContent: length }));
  const text = el('div', {},
    el('h3', { textContent: song.title, title: song.title }),
    el('p', { className: 'channel', textContent: song.channel }));
  const row = el('li', { className: 'song' }, thumb, text);
  if (actions.length) row.append(el('div', { className: 'actions' }, ...actions));
  return row;
}

function pickButton(label, name, song, apply) {
  const button = el('button', { type: 'button', className: 'btn', textContent: label });
  button.setAttribute('aria-label', `${name}：${song.title}`);
  let timer;
  button.onclick = () => {
    setQueue(apply(queue, song));
    button.textContent = '✓';
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; }, 1200);
  };
  return button;
}

function renderQueue() {
  const songs = queue.upcoming;
  $('queueCount').textContent = songs.length ? ` ${songs.length}` : '';
  $('queueEmpty').hidden = songs.length > 0;
  $('queueEmpty').textContent = queue.current ? '後面沒有歌了，再點一首吧' : '搜尋歌名，點第一首歌';
  $('queueList').replaceChildren(...songs.map((s) => songRow(s)));
}

// ── 搜尋 ──────────────────────────────────────────

const setView = (view) => { picker.dataset.view = view; };

function resetTime() {
  const at = new Date(Date.now() + msUntilPacificMidnight());
  const day = at.toDateString() === new Date().toDateString() ? '今天' : '明天';
  return `${day}${at.toLocaleTimeString('zh-TW', { hour: 'numeric', minute: '2-digit' })}`;
}

function errorText(error) {
  switch (error.kind) {
    case 'quota': return `今天的 100 次搜尋用完了，${resetTime()}恢復。今天搜過的關鍵字還能用，也可以直接貼 YouTube 連結。`;
    case 'tooFast': return '搜尋太頻繁了，請等一分鐘再試。';
    case 'badKey': return '金鑰不正確，請到設定重新貼一次。';
    case 'referrer': return `金鑰的網站限制沒有包含這個網址（${location.origin}）。請到 Google Cloud 加入，等幾分鐘再試。`;
    case 'apiBlocked': return '金鑰的 API 限制沒有包含 YouTube Data API v3，請到 Google Cloud 勾選。';
    case 'apiDisabled': return '這個 Google Cloud 專案還沒啟用 YouTube Data API v3。剛啟用的話，請等幾分鐘再試。';
    case 'network': return '連不上 YouTube，請檢查網路後再試。';
    case 'notFound': return '找不到這部影片，可能已經刪除或設為私人。';
    case 'notEmbeddable': return '這部影片的擁有者不開放在其他網站播放，請換一部。';
    default: return `YouTube 回報錯誤，請稍後再試。${error.kind ? `（${error.message}）` : ''}`;
  }
}

function showResults(text, songs = [], warn = false) {
  $('resultsInfo').textContent = text;
  $('resultsInfo').classList.toggle('warn', warn);
  $('resultList').replaceChildren(...songs.map((s) => songRow(s,
    pickButton('＋', '加入待播', s, addSong),
    pickButton('插播', '插播到下一首', s, insertNext))));
  $('results').scrollTop = 0;
  setView('results');
}

async function addByLink(text) {
  const id = parseYouTubeLink(text);
  if (!id) return showResults('這不是 YouTube 影片的連結，請貼上單一影片的網址。', [], true);
  showResults('正在讀取影片…');
  const song = await getVideoByLink(id, storage.getKey());
  const startsNow = !queue.current || (queue.idle && !queue.upcoming.length);
  setQueue(addSong(queue, song));
  $('searchInput').value = '';
  showResults(startsNow ? `開始播放：${song.title}` : `已加入待播：${song.title}`);
}

async function searchByKeyword(keyword) {
  const mode = new FormData($('searchForm')).get('mode');
  const cached = storage.getCached(mode, keyword);
  if (cached) {
    return showResults(cached.length ? `「${keyword}」找到 ${cached.length} 筆。今天搜過，這次沒有用掉次數。` : `「${keyword}」今天搜過，沒有結果。`, cached);
  }
  const key = storage.getKey();
  if (!key) return openSettings('要先輸入金鑰才能搜尋。沒有金鑰時，仍然可以貼 YouTube 連結點歌。');

  showResults('搜尋中…');
  const songs = await searchVideos(buildQuery(keyword, mode), key);
  storage.saveSearch(mode, keyword, songs);
  const used = `這台裝置今天搜了 ${storage.searchCount()} 次，每天上限 100 次。`;
  showResults(songs.length ? `「${keyword}」找到 ${songs.length} 筆。${used}` : `找不到「${keyword}」，換個寫法試試。${used}`, songs);
}

$('searchForm').onsubmit = async (event) => {
  event.preventDefault();
  const text = $('searchInput').value.trim();
  if (!text || busy) return;
  busy = true;
  $('searchBtn').disabled = true;
  try {
    await (looksLikeUrl(text) ? addByLink(text) : searchByKeyword(text));
  } catch (error) {
    showResults(errorText(error), [], true);
  } finally {
    busy = false;
    $('searchBtn').disabled = false;
  }
};

// 用注音選字時按 Enter 是確認文字，不是要搜尋（Safari 會誤送出）
$('searchInput').onkeydown = (event) => {
  if (event.key === 'Enter' && (event.isComposing || event.keyCode === 229)) event.preventDefault();
};
$('closeResults').onclick = () => setView('idle');

// ── 手機的點歌面板 ─────────────────────────────────

function openPicker() {
  app.classList.add('picker-open');
  window.scrollTo(0, 0);
}
function closePicker() {
  app.classList.remove('picker-open');
  $('openPicker').focus();
}
$('openPicker').onclick = () => {
  openPicker();
  if (picker.dataset.view === 'idle') $('searchInput').focus();
};
$('closePicker').onclick = closePicker;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && app.classList.contains('picker-open')) closePicker();
});

// ── 設定 ──────────────────────────────────────────

function keyMessage(text, warn = false) {
  $('keyMessage').textContent = text;
  $('keyMessage').classList.toggle('warn', warn);
}
function renderKeyState() {
  const key = storage.getKey();
  $('keyState').textContent = key ? `已存有一組金鑰（結尾 ${key.slice(-4)}）。貼上新的就能更換。` : '還沒有輸入金鑰。';
  $('removeKey').hidden = !key;
}
function openSettings(message = '') {
  renderKeyState();
  keyMessage(message);
  $('keyInput').value = '';
  setView('settings');
}
$('openSettings').onclick = () => openSettings();
$('closeSettings').onclick = () => setView('idle');
$('showKey').onchange = (event) => { $('keyInput').type = event.target.checked ? 'text' : 'password'; };
$('removeKey').onclick = () => {
  storage.clearKey();
  renderKeyState();
  keyMessage('已從這個瀏覽器移除金鑰。');
};
$('keyForm').onsubmit = async (event) => {
  event.preventDefault();
  const key = $('keyInput').value.trim() || storage.getKey();
  if (!key) return keyMessage('請先貼上金鑰。', true);
  if (!storage.setKey(key)) return keyMessage('瀏覽器不讓網頁存資料，請關閉無痕模式再試。', true);
  $('keyInput').value = '';
  renderKeyState();
  keyMessage('檢查中…');
  $('saveKey').disabled = true;
  try {
    await checkKey(key);
    keyMessage('金鑰可以用，已經存好了。關閉設定就能開始搜尋。');
  } catch (error) {
    keyMessage(`金鑰已存好，但檢查沒通過：${errorText(error)}`, true);
  } finally {
    $('saveKey').disabled = false;
  }
};
$('originA').textContent = location.origin;
$('originB').textContent = `${location.origin}/*`;

// ── 開始 ──────────────────────────────────────────

renderNow();
renderQueue();
if (!storage.getKey()) {
  openSettings('第一次使用，請先貼上你的 YouTube API 金鑰。');
  openPicker();
}
