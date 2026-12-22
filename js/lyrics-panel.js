// 歌詞分頁：顯示、找歌詞、貼歌詞、對時間、微調、空耳。
import { el, icon } from './dom.js';
import { button, confirmButton } from './song-row.js';
import { formatDuration } from './util.js';
import { parseLyrics, toLrc, indexAt, isSynced } from './lrc.js';
import { searchLyrics } from './lrclib.js';
import { languagesOf } from './mishear/languages.js';
import { koreanToMishear, koreanToRoman } from './mishear/korean.js';
import { render } from './mishear/japanese.js';
import { startTiming, resumeAt, mark, undo, isDone } from './timing.js';

const STEP = 0.5;
const FULL = '瀏覽器沒有空間存歌詞了，這次沒有存到。';

/**
 * @param root   放歌詞的分頁
 * @param player 需要 time() 和 seek()
 * @param store  createLyricsStore 的結果
 * @param readings createReadings 的結果，查日文讀音用
 * @param guess  (song) => {name, artist}，搜尋欄預填的內容
 * @param onTiming (bool) 開始或結束對時間
 */
export function createLyricsPanel({ root, player, store, readings, guess, onTiming }) {
  const tools = el('div', { className: 'lyrics-tools' });
  const body = el('div', { className: 'lyrics-body' });
  const foot = el('div', { className: 'lyrics-foot' });
  root.append(tools, body, foot);

  let song = null;
  let record = null;    // 目前這首存起來的歌詞
  let timing = null;    // 對時間中的狀態
  let active = null;    // 目前標示的是第幾行；null 代表要重新對齊
  let nodes = [];
  let menuOpen = false;
  let auto = [];        // 每一行自動轉的 { mishear, roman }，不用轉的是 null
  let editing = null;   // 正在改空耳：{ index, commit }
  let adding = false;   // 每一行都顯示「＋空耳」，給沒有自動轉換的語言用
  let wasVisible = false;
  let scrollPausedUntil = 0;

  function draw({ top = [], main = [], bottom = [] }) {
    tools.replaceChildren(...top);
    body.replaceChildren(...main);
    foot.replaceChildren(...bottom);
    nodes = [];
    active = null;
    body.scrollTop = 0;
  }
  const note = (text, warn = false) => el('p', { className: warn ? 'muted warn' : 'muted', textContent: text, role: 'status' });

  // ── 顯示 ──

  function show(message = '') {
    if (timing) endTiming();
    editing?.commit();
    record = song && store.get(song.id);
    if (!song) return draw({ main: [el('p', { className: 'empty', textContent: '開始播歌後，歌詞會出現在這裡' })] });
    if (!record) return find();

    const synced = isSynced(record.lines);
    const done = record.lines.filter((l) => l.t != null).length;
    const languages = languagesOf(record.lines);
    const hasNotes = languages.some(Boolean) || Object.keys(record.edits).length > 0;
    const menu = el('div', { className: 'menu', hidden: !menuOpen },
      ...(hasNotes ? [toggle('mishear', '空耳'), toggle('roman', '羅馬拼音')] : []),
      button(adding ? '加完了' : '自己加空耳', adding ? '不再顯示加空耳的按鈕' : '在沒有空耳的句子自己加上空耳', () => {
        adding = !adding;
        if (adding) store.setView({ mishear: true });
        menuOpen = false;
        show(adding ? '按「＋空耳」輸入。加完後到「⋯」按「加完了」。' : '');
      }),
      button('換歌詞', '重新找歌詞', find),
      button('改歌詞', '修改歌詞文字', paste),
      ...(synced ? [button('重新對時間', '從頭重新對時間', time)] : []),
      confirmButton('移除', '再按一次移除', '移除這首歌的歌詞', () => { store.remove(song.id); readings.remove(song.id); show(); }));
    const more = el('button', { type: 'button', className: 'icon-btn', 'aria-label': '更多歌詞選項', 'aria-expanded': String(menuOpen) }, icon('more'));
    more.onclick = () => {
      menuOpen = !menuOpen;
      menu.hidden = !menuOpen;
      more.setAttribute('aria-expanded', String(menuOpen));
    };

    const row = el('div', { className: 'row' });
    let hint = ''; // 放在歌詞最上面，跟著捲走，不佔空間
    if (synced) {
      const label = button('', '', () => shift(null), 'offset');
      const refresh = () => {
        const s = record.offset;
        label.textContent = s === 0 ? '微調' : `已${s > 0 ? '慢' : '快'} ${Math.abs(s).toFixed(1)} 秒`;
        label.setAttribute('aria-label', s === 0 ? '目前沒有微調' : `歌詞${label.textContent}，按一下歸零`);
        label.disabled = s === 0;
      };
      const shift = (seconds) => {
        if (!store.shift(song.id, seconds)) return show(FULL);
        record = store.get(song.id);
        scrollPausedUntil = 0;
        refresh();
        tick();
      };
      refresh();
      row.append(button('慢 0.5 秒', '歌詞慢 0.5 秒出現', () => shift(STEP)), label, button('快 0.5 秒', '歌詞快 0.5 秒出現', () => shift(-STEP)), more);
    } else {
      row.append(button(done ? '繼續對時間' : '對時間', '自己對時間，讓歌詞跟著捲動', time, 'grow'), more);
      hint = done ? `已對好 ${done} 句，還有 ${record.lines.length - done} 句。` : '這份歌詞沒有時間軸，不會自動捲動。';
    }

    const lines = record.lines.map((l, i) => el('div', { className: 'line' }, el('p', { lang: languages[i] ?? '', textContent: l.text || '♪' })));
    draw({
      top: [row, menu, ...(message ? [note(message)] : []), convertStatus],
      main: [...(hint ? [note(hint)] : []), ...lines, el('p', { className: 'muted source', textContent: `歌詞來源：${record.source || '不明'}` })],
    });
    nodes = lines;
    body.classList.toggle('synced', done > 0);
    convert(languages);
    tick();
  }

  // ── 空耳和羅馬拼音 ──

  const convertStatus = el('div', { className: 'convert-status', role: 'status', hidden: true });

  function toggle(name, label) {
    const on = store.view()[name];
    const b = button(`${label}：${on ? '開' : '關'}`, `${label}，目前${on ? '開啟' : '關閉'}`, () => {
      editing?.commit();
      store.setView({ [name]: !on });
      b.replaceWith(toggle(name, label));
      convert(languagesOf(record.lines));
    }, 'toggle');
    b.setAttribute('aria-pressed', String(on));
    return b;
  }

  async function convert(languages) {
    const { id } = song;
    const { lines } = record;
    const mine = nodes;
    const japanese = lines.filter((_, i) => languages[i] === 'ja').map((l) => l.text);
    const apply = (map) => {
      auto = lines.map(({ text }, i) => {
        if (languages[i] === 'ko') return { mishear: koreanToMishear(text), roman: koreanToRoman(text) };
        return languages[i] === 'ja' && map ? render(map.get(text)) : null;
      });
      drawNotes();
    };
    convertStatus.hidden = true;
    const known = readings.cached(id, japanese);
    apply(known);
    const view = store.view();
    if (known || !(view.mishear || view.roman)) return;

    convertStatus.hidden = false;
    convertStatus.replaceChildren(note('正在準備日文讀音，第一次要下載約 18 MB 的字典…'));
    try {
      const map = await readings.load(id, japanese);
      if (nodes !== mine) return; // 已經換歌或換畫面
      convertStatus.hidden = true;
      apply(map);
    } catch (error) {
      if (nodes !== mine) return;
      convertStatus.replaceChildren(note(error.message, true), button('再試一次', '再下載一次日文字典', () => convert(languages)));
    }
  }

  /** 在每一行下面畫出空耳和羅馬拼音，正在改的那一行不動 */
  function drawNotes() {
    const view = store.view();
    nodes.forEach((node, i) => {
      if (editing?.index === i) return;
      const { text } = record.lines[i];
      const mine = Object.hasOwn(record.edits, text) ? record.edits[text] : null;
      const mishear = mine ?? auto[i]?.mishear;
      const extras = [];
      if (view.mishear && text && (mishear || adding)) {
        extras.push(button(mishear || '＋空耳', mishear ? `空耳：${mishear}，按一下修改` : `幫「${text}」加空耳`, () => edit(i), mishear ? 'mishear' : 'mishear add'));
      }
      if (view.roman && auto[i]) extras.push(el('p', { className: 'roman', textContent: auto[i].roman }));
      node.replaceChildren(node.firstChild, ...extras);
    });
    if (active !== null && !editing) scrollTo(active, false);
  }

  function edit(index) {
    editing?.commit();
    const { id } = song;
    const { text } = record.lines[index];
    const automatic = auto[index]?.mishear ?? '';
    const before = Object.hasOwn(record.edits, text) ? record.edits[text] : null;
    const input = el('input', { value: before ?? automatic, maxLength: 200, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': `「${text}」的空耳` });
    const close = (focus = true) => {
      editing = null;
      drawNotes();
      if (focus) nodes[index]?.querySelector('.mishear')?.focus({ preventScroll: true });
    };
    const save = (value, focus) => {
      const next = value.trim();
      // 清空，或改回和自動的一樣，就當作還原
      const ok = store.setMishear(id, text, next && next !== automatic ? next : null);
      record = store.get(id) ?? record;
      close(focus);
      if (!ok) {
        convertStatus.hidden = false;
        convertStatus.replaceChildren(note('瀏覽器沒有空間了，這次的修改沒有存到。', true));
      }
    };
    const form = el('form', { className: 'mishear-edit' }, input,
      el('div', { className: 'row' },
        el('button', { type: 'submit', className: 'btn', textContent: '儲存' }),
        ...(before !== null ? [button(automatic ? '還原' : '刪除', automatic ? '還原成自動轉換的空耳' : '刪除這句空耳', () => save(''))] : []),
        button('取消', '取消修改', () => close())));
    input.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault();
      if (e.key === 'Escape' && !e.isComposing) close();
    };
    form.onsubmit = (e) => { e.preventDefault(); save(input.value); };
    // 改到一半換歌或換畫面時，先存起來
    editing = { index, commit: () => (input.value === (before ?? automatic) ? close(false) : save(input.value, false)) };
    nodes[index].replaceChildren(nodes[index].firstChild, form);
    input.focus({ preventScroll: true });
    body.scrollTo({ top: nodes[index].offsetTop, behavior: 'instant' }); // 原句和輸入框都要看得到
  }

  function save(data, message) {
    const ok = store.save(song.id, data);
    menuOpen = false;
    show(ok ? message : FULL);
  }

  // ── 找歌詞 ──

  function find() {
    editing?.commit();
    const mine = song;
    const start = guess(song);
    const name = el('input', { value: start.name, maxLength: 200, autocomplete: 'off', enterKeyHint: 'search' });
    const artist = el('input', { value: start.artist, maxLength: 200, autocomplete: 'off', enterKeyHint: 'search' });
    const submit = el('button', { type: 'submit', className: 'btn', textContent: '找歌詞' });
    const swap = button('對調', '歌名和歌手對調', () => { [name.value, artist.value] = [artist.value, name.value]; });
    const status = note(record ? '' : '這首歌還沒有歌詞。確認歌名和歌手後，按「找歌詞」。');
    const list = el('ul', { className: 'matches' });
    const form = el('form', { className: 'lyrics-form' },
      el('label', {}, '歌名', name), el('label', {}, '歌手（可以不填）', artist),
      el('div', { className: 'row' }, submit, swap, button('自己貼歌詞', '自己貼上歌詞', paste),
        ...(record ? [button('取消', '回到原本的歌詞', () => show())] : [])),
      status);
    for (const input of [name, artist]) {
      input.onkeydown = (e) => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); };
    }
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (!name.value.trim()) return;
      submit.disabled = true;
      list.replaceChildren();
      status.classList.remove('warn');
      status.textContent = '找歌詞中…';
      try {
        const found = await searchLyrics({ name: name.value.trim(), artist: artist.value.trim(), duration: mine.duration });
        if (song !== mine) return; // 找到一半換歌了
        status.textContent = found.length
          ? `找到 ${found.length} 份，長度最接近影片的排在前面。`
          : '找不到歌詞。可以改用原文歌名、只填歌名，或自己貼歌詞。';
        list.replaceChildren(...found.map(matchRow));
      } catch (error) {
        status.textContent = error.message;
        status.classList.add('warn');
      } finally {
        submit.disabled = false;
      }
    };
    draw({ main: [form, list] });
  }

  function matchRow(m) {
    const preview = m.lines.map((l) => l.text).filter(Boolean).slice(0, 3).join(' / ');
    const info = [m.artist, m.album, formatDuration(m.duration)].filter(Boolean).join('・');
    const pick = el('button', { type: 'button', className: 'match' },
      el('strong', { textContent: m.name }),
      el('span', { className: 'badge', textContent: m.synced ? '有時間軸' : '純文字' }),
      el('span', { className: 'muted', textContent: info }),
      el('span', { className: 'preview', textContent: preview }));
    pick.onclick = () => save({ lines: m.lines, source: 'LRCLIB' });
    return el('li', {}, pick);
  }

  // ── 貼歌詞 ──

  function paste() {
    editing?.commit();
    const old = record;
    const text = el('textarea', { value: old ? toLrc(old.lines) : '', rows: 10, spellcheck: false, placeholder: '一行一句。也可以貼 .lrc 內容，例如 [00:12.50]第一句' });
    const status = note(old && !isSynced(old.lines) && old.lines.some((l) => l.t != null) ? '改完儲存後，對到一半的時間要重新對。' : '');
    const form = el('form', { className: 'lyrics-form' },
      el('label', {}, old ? '改歌詞' : '貼上歌詞', text),
      el('div', { className: 'row' },
        el('button', { type: 'submit', className: 'btn', textContent: '儲存' }),
        button('取消', '取消', () => show())),
      status);
    form.onsubmit = (event) => {
      event.preventDefault();
      const lines = parseLyrics(text.value);
      if (!lines.some((l) => l.text)) {
        status.textContent = '請先貼上歌詞。';
        status.classList.add('warn');
        return;
      }
      save({ lines, source: old?.source ?? '自己貼的', offset: isSynced(lines) ? old?.offset : 0 });
    };
    draw({ main: [form] });
    text.focus();
  }

  // ── 對時間 ──

  function time() {
    editing?.commit();
    // 之前微調過的話，先把微調算進時間裡，才能接著對
    const lines = record.lines.map((l) => ({ ...l, t: l.t == null ? null : Math.max(0, l.t + record.offset) }));
    timing = { song, source: record.source, redo: isSynced(record.lines), state: startTiming(lines) };
    onTiming(true);
    const tap = el('button', { type: 'button', className: 'big tap' });
    // 手指一碰到就記，不等放開，時間比較準；鍵盤操作時 detail 是 0
    tap.onpointerdown = (e) => { if (e.button === 0) hit(); };
    tap.onclick = (e) => { if (e.detail === 0) hit(); };
    const back = button('退回上一句', '退回上一句，影片倒轉幾秒', stepBack);
    draw({
      top: [note('影片唱到標示的那一句時，按空白鍵或下面的大按鈕。')],
      main: timing.state.lines.map((l) => el('p', { className: 'line', textContent: l.text })),
      bottom: [tap, el('div', { className: 'row' }, back,
        ...(timing.redo ? [] : [button('先停在這裡', '存下目前對好的，之後再繼續', () => { keepPartial(); show(); })]),
        button('取消', '取消對時間，這次對的不會存', () => show()))],
    });
    nodes = [...body.children];
    body.classList.remove('synced');
    timing.tap = tap;
    timing.back = back;
    drawTiming();
    tap.focus({ preventScroll: true });
    player.seek(resumeAt(timing.state.lines));
  }

  function drawTiming() {
    const { state, tap, back } = timing;
    tap.textContent = `這一句開始（${state.index + 1}／${state.lines.length}）`;
    back.disabled = state.index === 0;
    nodes.forEach((n, i) => {
      n.classList.toggle('passed', i < state.index);
      n.classList.toggle('active', i === state.index);
    });
    scrollTo(state.index);
  }

  function hit() {
    timing.state = mark(timing.state, player.time());
    if (!isDone(timing.state)) return drawTiming();
    const { state, source } = timing;
    endTiming();
    save({ lines: state.lines, source }, '時間對好了。覺得太快或太慢，可以用微調。');
  }

  function stepBack() {
    const { state, seekTo } = undo(timing.state);
    timing.state = state;
    if (seekTo != null) player.seek(seekTo);
    drawTiming();
    timing.tap.focus({ preventScroll: true });
  }

  /** 對到一半要離開時存起來。重新對已經有時間軸的歌則不存，免得弄壞原本的 */
  function keepPartial() {
    if (timing && !timing.redo && timing.state.index > 0) {
      store.save(timing.song.id, { lines: timing.state.lines, source: timing.source });
    }
  }
  function endTiming() {
    timing = null;
    onTiming(false);
  }

  // 對時間時，空白鍵不管焦點在哪個按鈕都算「這一句開始」
  const onSpace = (event) => {
    if (!timing || event.code !== 'Space') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'keydown' && !event.repeat) hit();
  };
  document.addEventListener('keydown', onSpace, true);
  document.addEventListener('keyup', onSpace, true);

  // ── 跟著影片捲動 ──

  function scrollTo(index, smooth = true) {
    const node = nodes[index];
    if (!node || editing || Date.now() < scrollPausedUntil) return;
    const still = !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollTo({ top: node.offsetTop - (body.clientHeight - node.offsetHeight) / 2, behavior: still ? 'instant' : 'smooth' });
  }
  // 使用者自己捲動時，先不要搶回來
  for (const type of ['wheel', 'touchmove', 'pointerdown']) {
    body.addEventListener(type, () => { scrollPausedUntil = Date.now() + 4000; }, { passive: true });
  }

  function tick() {
    const visible = body.clientHeight > 0;
    const appeared = visible && !wasVisible;
    wasVisible = visible;
    if (timing) {
      // 點了影片之後，鍵盤會被 YouTube 收走，要拿回來
      if (document.activeElement?.tagName === 'IFRAME') timing.tap.focus({ preventScroll: true });
      return;
    }
    if (!record || !nodes.length) return;
    const index = indexAt(record.lines, player.time() - record.offset);
    if (index === active && !appeared) return;
    const first = active === null || appeared;
    active = index;
    const t = record.lines[index]?.t;
    nodes.forEach((n, i) => n.classList.toggle('active', index >= 0 && record.lines[i].t === t));
    if (index >= 0) scrollTo(index, !first);
  }
  setInterval(tick, 100);

  return {
    setSong(next) {
      keepPartial();
      editing?.commit();
      song = next;
      adding = false;
      menuOpen = false;
      scrollPausedUntil = 0;
      show();
    },
    /** 影片唱完，但沒有換歌 */
    ended() {
      if (!timing) return;
      keepPartial();
      show();
    },
    /** 歌詞被匯入或另一個分頁改了 */
    refresh() { if (!timing && !editing) show(); },
  };
}
