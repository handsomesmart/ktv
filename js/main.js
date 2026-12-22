import { looksLikeUrl, parseYouTubeLink, buildQuery, cleanSong } from './util.js';
import * as Queue from './queue.js';
import { createStorage } from './storage.js';
import { createFavorites, STALE_MS } from './favorites.js';
import { searchVideos, getVideoByLink, checkKey, refreshVideos } from './youtube-api.js';
import { createPlayer } from './player.js';
import { enableReorder } from './reorder.js';
import { saveFile, buildBackup, readBackup } from './backup.js';
import { createLyricsStore } from './lyrics-store.js';
import { createLyricsPanel } from './lyrics-panel.js';
import { guessSong } from './lrclib.js';
import { createReadings } from './mishear/readings.js';
import { apiErrorText, playErrorText } from './messages.js';
import { songRow, button, pickButton, confirmButton } from './song-row.js';
import { $, el, icon } from './dom.js';

const app = $('app');
const picker = $('picker');
const storage = createStorage(window.localStorage);
const favorites = createFavorites(window.localStorage);
const lyrics = createLyricsStore(window.localStorage);
const desktop = matchMedia('(min-width: 900px) and (min-height: 500px)');

let queue = Queue.restoreQueue(storage.loadQueue());
let playing = false;
let busy = false; // 搜尋中，避免連按浪費次數
let editing = null; // 正在改名的收藏

// ── 播放 ──────────────────────────────────────────

const player = createPlayer('player', {
  playing(isPlaying) {
    playing = isPlaying;
    if (isPlaying) hideNotice();
    renderNow();
  },
  ended() {
    if (queue.upcoming.length) next();
    else {
      setQueue(Queue.markIdle(queue));
      lyricsPanel.ended();
    }
  },
  error(code) {
    playing = false;
    setQueue(Queue.markIdle(queue));
    const text = playErrorText(code);
    showNotice(queue.upcoming.length ? text : `${text}請再點一首。`, true);
  },
  blocked() {
    showNotice('瀏覽器擋住了自動播放，請按「播放」。');
  },
});

const lyricsPanel = createLyricsPanel({
  root: $('panelLyrics'), player, store: lyrics, readings: createReadings(window.localStorage),
  guess(song) {
    const fav = favorites.get(song.id);
    const guessed = guessSong(fav?.video.title ?? song.title);
    return { name: fav?.name ?? guessed.name, artist: fav?.artist ?? guessed.artist };
  },
  onTiming: (on) => app.classList.toggle('timing', on),
});

function setQueue(nextQueue) {
  const changed = nextQueue.current?.uid !== queue.current?.uid;
  queue = nextQueue;
  storage.saveQueue(queue);
  if (changed) {
    playing = false;
    hideNotice();
    if (queue.current) player.load(queue.current.id);
    else player.stop();
    lyricsPanel.setSong(queue.current);
    if (queue.current) selectTab('lyrics');
  }
  renderNow();
  renderQueue();
}

const next = () => setQueue(Queue.advance(queue));
function pick(song, how) {
  const before = queue.current?.uid;
  setQueue(how(queue, cleanSong({ ...song, at: song.at ?? Date.now() })));
  // 點了就開始播的話，收起搜尋結果，讓歌詞露出來
  if (queue.current?.uid !== before) {
    setView('idle');
    closePicker();
  }
}

function showNotice(text, canSkip = false) {
  $('noticeText').textContent = text;
  $('noticeNext').hidden = !(canSkip && queue.upcoming.length);
  $('notice').hidden = false;
}
function hideNotice() { $('notice').hidden = true; }

function renderNow() {
  const song = queue.current;
  const label = song && favorites.label(song);
  app.classList.toggle('has-song', Boolean(song));
  $('nowTitle').textContent = label?.title ?? '還沒有歌';
  $('nowChannel').textContent = label?.artist ?? '';
  for (const id of ['restart', 'toggle', 'skip']) $(id).disabled = !song;
  $('toggleText').textContent = playing ? '暫停' : '播放';
  $('toggleIcon').setAttribute('href', playing ? '#i-pause' : '#i-play');
  $('favorite').hidden = !song;
  $('favorite').setAttribute('aria-pressed', String(Boolean(song && favorites.has(song.id))));
}

$('toggle').onclick = () => (playing ? player.pause() : player.play());
$('restart').onclick = () => player.seek(0);
$('skip').onclick = next;
$('noticeNext').onclick = next;
$('expand').onclick = () => {
  const on = app.classList.toggle('expanded');
  $('expand').setAttribute('aria-pressed', on);
  $('expandText').textContent = on ? '還原' : '放大';
  $('expandIcon').setAttribute('href', on ? '#i-shrink' : '#i-expand');
};

// ── 待播 ──────────────────────────────────────────

const reorder = enableReorder($('queueList'), (key, index) => setQueue(Queue.moveTo(queue, Number(key), index)));

function queueRow(song, index) {
  const { title, artist } = favorites.label(song);
  const actions = (className) => {
    const jump = button('插播', `插播到下一首：${title}`, () => setQueue(Queue.moveToFront(queue, song.uid)), className);
    jump.disabled = index === 0; // 已經是下一首
    return [jump, button('刪除', `從待播刪除：${title}`, () => setQueue(Queue.removeSong(queue, song.uid)), className)];
  };
  const handle = el('button', { type: 'button', className: 'icon-btn handle', 'aria-label': `調整順序：${title}，拖曳或按上下鍵` }, icon('grip'));
  return songRow({
    song: { ...song, title, artist }, key: String(song.uid),
    actions: [...actions('desktop-only'), handle], menu: actions(''), menuClass: 'mobile-only',
  });
}

function renderQueue() {
  reorder.cancel();
  const songs = queue.upcoming;
  $('queueCount').textContent = songs.length ? ` ${songs.length}` : '';
  $('queueEmpty').hidden = songs.length > 0;
  $('queueEmpty').textContent = queue.current ? '後面沒有歌了，再點一首吧' : '搜尋歌名，點第一首歌';
  $('queueList').replaceChildren(...songs.map(queueRow));
}

// ── 收藏 ──────────────────────────────────────────

const STORAGE_FULL = '瀏覽器沒有空間存收藏了，這次的修改沒有存到。';

/** 改收藏的動作都走這裡：存檔失敗要說，成功就更新畫面 */
function changeFavorites(saved) {
  if (!saved) showNotice(STORAGE_FULL);
  renderFavorites();
  renderNow();
  renderQueue();
}

$('favorite').onclick = () => {
  const song = queue.current;
  if (favorites.has(song.id)) return changeFavorites(favorites.remove(song.id));
  navigator.storage?.persist?.().catch(() => {}); // 請瀏覽器盡量不要自動清掉資料
  changeFavorites(favorites.add(song));
};

function editForm(fav) {
  const { title, artist } = favorites.label(fav);
  const name = el('input', { value: title, maxLength: 200, autocomplete: 'off' });
  const singer = el('input', { value: artist, maxLength: 200, autocomplete: 'off' });
  const stop = () => { editing = null; };
  const form = el('form', { className: 'edit' },
    el('label', {}, '歌名', name),
    el('label', {}, '歌手', singer),
    el('div', { className: 'row' },
      el('button', { type: 'submit', className: 'btn', textContent: '儲存' }),
      button('取消', '取消修改', () => { stop(); renderFavorites(); })));
  form.onsubmit = (event) => {
    event.preventDefault();
    stop();
    changeFavorites(favorites.update(fav.id, { name: name.value, artist: singer.value }));
  };
  return el('li', { 'data-key': fav.id }, form);
}

function favoriteRow(fav) {
  if (editing === fav.id) return editForm(fav);
  const { title, artist } = favorites.label(fav);
  const song = favorites.toSong(fav);
  const insert = (className) => pickButton('插播', `插播到下一首：${title}`, () => pick(song, Queue.insertNext), className);
  return songRow({
    song: { ...song, title, artist, note: fav.video.gone ? '影片可能已經下架' : '' }, key: `fav-${fav.id}`,
    actions: [pickButton('＋', `加入待播：${title}`, () => pick(song, Queue.addSong)), insert('desktop-only')],
    menu: [
      insert('mobile-only'),
      button('編輯', `編輯歌名和歌手：${title}`, (event) => {
        const list = event.target.closest('ul');
        editing = fav.id;
        renderFavorites();
        list.querySelector('.edit input')?.focus();
      }),
      confirmButton('刪除', '再按一次刪除', `刪除收藏：${title}`, () => changeFavorites(favorites.remove(fav.id))),
    ],
  });
}

function renderFavorites() {
  const list = favorites.list();
  const count = list.length ? ` ${list.length}` : '';
  $('favCount').textContent = count;
  $('sheetFavTitle').textContent = `收藏${count}`;
  for (const id of ['favEmpty', 'sheetFavEmpty']) $(id).hidden = list.length > 0;
  // 電腦在分頁、手機在點歌面板，各放一份，由 CSS 決定顯示哪一份
  for (const id of ['favList', 'sheetFavList']) $(id).replaceChildren(...list.map(favoriteRow));
}

// 另一個分頁改了收藏，這裡也跟著更新
window.addEventListener('storage', (event) => {
  if (event.key === 'ktv.favorites' && !editing) changeFavorites(true);
  if (queue.current && event.key === `ktv.lyrics.${queue.current.id}`) lyricsPanel.refresh();
});

/** YouTube 規定影片資料不能存超過 30 天，所以快到期就重新查 */
async function refreshOldVideos() {
  const queued = [queue.current, ...queue.upcoming].filter((s) => s && Date.now() - s.at > STALE_MS).map((s) => s.id);
  const ids = [...new Set([...favorites.staleIds(), ...queued])];
  if (!ids.length) return;
  try {
    const info = await refreshVideos(ids, storage.getKey());
    favorites.applyVideoInfo(info);
    const update = (s) => (s && info.has(s.id) ? { ...s, ...info.get(s.id), duration: info.get(s.id)?.duration ?? s.duration, at: Date.now() } : s);
    queue = { ...queue, current: update(queue.current), upcoming: queue.upcoming.map(update) };
    storage.saveQueue(queue);
    if (!editing) changeFavorites(true);
  } catch { /* 沒網路或額度用完，下次打開再試 */ }
}

// ── 分頁 ──────────────────────────────────────────

const TABS = { lyrics: ['tabLyrics', 'panelLyrics'], queue: ['tabQueue', 'panelQueue'], favorites: ['tabFavorites', 'panelFavorites'] };

function selectTab(name) {
  for (const [key, [tab, panel]] of Object.entries(TABS)) {
    const on = key === name;
    $(tab).setAttribute('aria-selected', String(on));
    $(tab).tabIndex = on ? 0 : -1;
    $(panel).hidden = !on;
  }
}
for (const [key, [tab]] of Object.entries(TABS)) $(tab).onclick = () => selectTab(key);
$('tabQueue').parentElement.onkeydown = (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  const names = Object.keys(TABS).filter((n) => n !== 'favorites' || desktop.matches);
  const now = names.findIndex((n) => $(TABS[n][0]).getAttribute('aria-selected') === 'true');
  const name = names[(now + step + names.length) % names.length];
  selectTab(name);
  $(TABS[name][0]).focus();
};
// 手機版沒有收藏分頁，視窗變窄時回到待播
desktop.onchange = () => { if (!desktop.matches && !$('panelFavorites').hidden) selectTab('queue'); };

// ── 搜尋 ──────────────────────────────────────────

const setView = (view) => { picker.dataset.view = view; };

function resultRow(song) {
  const { title, artist } = favorites.label(song);
  return songRow({
    song: { ...song, title, artist },
    actions: [
      pickButton('＋', `加入待播：${title}`, () => pick(song, Queue.addSong)),
      pickButton('插播', `插播到下一首：${title}`, () => pick(song, Queue.insertNext)),
    ],
  });
}

function showResults(text, { songs = [], favs = [], warn = false } = {}) {
  $('resultsInfo').textContent = text;
  $('resultsInfo').classList.toggle('warn', warn);
  $('favResults').hidden = !favs.length;
  const others = songs.filter((s) => !favs.some((f) => f.id === s.id)); // 上面列過的不重複列
  $('ytGroup').hidden = !others.length;
  $('favResultList').replaceChildren(...favs.map((f) => resultRow(favorites.toSong(f))));
  $('resultList').replaceChildren(...others.map(resultRow));
  $('results').scrollTop = 0;
  setView('results');
}

async function addByLink(text) {
  const id = parseYouTubeLink(text);
  if (!id) return showResults('這不是 YouTube 影片的連結，請貼上單一影片的網址。', { warn: true });
  showResults('正在讀取影片…');
  const song = await getVideoByLink(id, storage.getKey());
  const before = queue.current?.uid;
  pick(song, Queue.addSong);
  $('searchInput').value = '';
  // 開始播的話 pick 已經切到歌詞，不用再顯示訊息
  if (queue.current.uid === before) showResults(`已加入待播：${song.title}`);
}

async function searchByKeyword(keyword) {
  const mode = new FormData($('searchForm')).get('mode');
  const favs = favorites.search(keyword); // 收藏不用連網路，先列出來
  const cached = storage.getCached(mode, keyword);
  if (cached) {
    const text = cached.length ? `「${keyword}」找到 ${cached.length} 筆。今天搜過，這次沒有用掉次數。` : `「${keyword}」今天搜過，沒有結果。`;
    return showResults(text, { songs: cached, favs });
  }
  const key = storage.getKey();
  if (!key) {
    if (favs.length) return showResults('這些是收藏裡的歌。要搜尋 YouTube，請先到設定輸入金鑰。', { favs, warn: true });
    return openSettings('要先輸入金鑰才能搜尋。沒有金鑰時，仍然可以貼 YouTube 連結點歌。');
  }
  showResults('搜尋中…', { favs });
  try {
    const songs = await searchVideos(buildQuery(keyword, mode), key);
    storage.saveSearch(mode, keyword, songs);
    const used = `這台裝置今天搜了 ${storage.searchCount()} 次，每天上限 100 次。`;
    showResults(songs.length ? `「${keyword}」找到 ${songs.length} 筆。${used}` : `YouTube 找不到「${keyword}」，換個寫法試試。${used}`, { songs, favs });
  } catch (error) {
    showResults(apiErrorText(error), { favs, warn: true });
  }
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
    showResults(apiErrorText(error), { warn: true });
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
  // 有收藏時先不跳出鍵盤，免得把收藏擋住
  if (picker.dataset.view === 'idle' && !favorites.list().length) $('searchInput').focus();
};
$('closePicker').onclick = closePicker;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && app.classList.contains('picker-open')) closePicker();
});

// ── 設定 ──────────────────────────────────────────

function say(id, text, warn = false) {
  $(id).textContent = text;
  $(id).classList.toggle('warn', warn);
}
function renderKeyState() {
  const key = storage.getKey();
  $('keyState').textContent = key ? `已存有一組金鑰（結尾 ${key.slice(-4)}）。貼上新的就能更換。` : '還沒有輸入金鑰。';
  $('removeKey').hidden = !key;
}
function openSettings(message = '') {
  renderKeyState();
  say('keyMessage', message);
  say('backupMessage', '');
  $('keyInput').value = '';
  setView('settings');
}
$('openSettings').onclick = () => openSettings();
$('closeSettings').onclick = () => setView('idle');
$('showKey').onchange = (event) => { $('keyInput').type = event.target.checked ? 'text' : 'password'; };
$('removeKey').onclick = () => {
  storage.clearKey();
  renderKeyState();
  say('keyMessage', '已從這個瀏覽器移除金鑰。');
};
$('keyForm').onsubmit = async (event) => {
  event.preventDefault();
  const key = $('keyInput').value.trim() || storage.getKey();
  if (!key) return say('keyMessage', '請先貼上金鑰。', true);
  if (!storage.setKey(key)) return say('keyMessage', '瀏覽器不讓網頁存資料，請關閉無痕模式再試。', true);
  $('keyInput').value = '';
  renderKeyState();
  say('keyMessage', '檢查中…');
  $('saveKey').disabled = true;
  try {
    await checkKey(key);
    say('keyMessage', '金鑰可以用，已經存好了。關閉設定就能開始搜尋。');
  } catch (error) {
    say('keyMessage', `金鑰已存好，但檢查沒通過：${apiErrorText(error)}`, true);
  } finally {
    $('saveKey').disabled = false;
  }
};
$('originA').textContent = location.origin;
$('originB').textContent = `${location.origin}/*`;

$('exportFav').onclick = async () => {
  const day = new Date().toLocaleDateString('sv'); // 2026-12-22 這種格式
  const total = `${favorites.list().length} 首收藏、${Object.keys(lyrics.exportAll()).length} 份歌詞`;
  const result = await saveFile(buildBackup(favorites, lyrics), `ktv-backup-${day}.json`);
  if (result !== 'cancelled') say('backupMessage', `已匯出 ${total}。${result === 'downloaded' ? '檔案在瀏覽器的「下載」資料夾。' : ''}`);
};
$('importFav').onclick = () => $('importFile').click();
$('importFile').onchange = async (event) => {
  const [file] = event.target.files;
  event.target.value = ''; // 同一個檔案可以再選一次
  if (!file) return;
  try {
    const result = readBackup(await file.text(), favorites, lyrics);
    editing = null;
    changeFavorites(true);
    lyricsPanel.refresh();
    const count = ({ added, updated, skipped }) => `新增 ${added}、更新 ${updated}、沒有變動 ${skipped}`;
    say('backupMessage', `匯入完成。收藏：${count(result.favorites)}。歌詞：${count(result.lyrics)}。`);
    refreshOldVideos();
  } catch (error) {
    say('backupMessage', error.message, true);
  }
};

// ── 開始 ──────────────────────────────────────────

if (queue.current) player.cue(queue.current.id); // 上次唱到的歌先準備好，按播放才開始
lyricsPanel.setSong(queue.current);
if (queue.current) selectTab('lyrics');
renderNow();
renderQueue();
renderFavorites();
refreshOldVideos();
if (!storage.getKey()) {
  openSettings('第一次使用，請先貼上你的 YouTube API 金鑰。');
  openPicker();
}
