// 一列歌曲：縮圖、歌名、按鈕，以及在下方展開的「⋯」選單。
import { el, icon } from './dom.js';
import { formatDuration, thumbOf } from './util.js';

let openMenu = null; // 重畫列表後，打開的選單要維持打開

/**
 * @param song { id, title, artist, duration, note }
 * @param key  這一列的固定編號，用來記住選單和拖曳對象
 * @param actions 直接顯示的按鈕
 * @param menu    收進「⋯」的按鈕；menuClass 可以限定只在手機出現
 */
export function songRow({ song, key = '', actions = [], menu = [], menuClass = '' }) {
  const thumb = el('div', { className: 'thumb' }, el('img', { src: thumbOf(song.id), alt: '', loading: 'lazy' }));
  const length = formatDuration(song.duration);
  if (length) thumb.append(el('span', { textContent: length }));

  const text = el('div', { className: 'text' },
    el('h3', { textContent: song.title, title: song.title }),
    el('p', { className: 'channel', textContent: song.artist }));
  if (song.note) text.append(el('p', { className: 'note', textContent: song.note }));

  const row = el('li', { className: 'song', 'data-key': key }, thumb, text);
  const buttons = el('div', { className: 'actions' }, ...actions);
  if (menu.length) {
    const strip = el('div', { className: `menu ${menuClass}`, hidden: openMenu !== key }, ...menu);
    const more = el('button', {
      type: 'button', className: `icon-btn more ${menuClass}`, 'aria-label': `更多：${song.title}`, 'aria-expanded': String(!strip.hidden),
    }, icon('more'));
    more.onclick = () => {
      strip.hidden = !strip.hidden;
      openMenu = strip.hidden ? null : key;
      more.setAttribute('aria-expanded', String(!strip.hidden));
    };
    buttons.append(more);
    row.append(buttons, strip);
  } else if (actions.length) {
    row.append(buttons);
  }
  return row;
}

export function button(label, name, onclick, className = '') {
  return el('button', { type: 'button', className: `btn ${className}`, textContent: label, 'aria-label': name, onclick });
}

/** 按了會短暫變成 ✓，讓人知道有按到 */
export function pickButton(label, name, onPick, className = '') {
  let timer;
  const node = button(label, name, () => {
    onPick();
    node.textContent = '✓';
    clearTimeout(timer);
    timer = setTimeout(() => { node.textContent = label; }, 1200);
  }, className);
  return node;
}

/** 要按兩次才會執行，避免誤刪 */
export function confirmButton(label, confirmLabel, name, onConfirm) {
  let timer;
  let armed = false;
  const node = button(label, name, () => {
    if (armed) return onConfirm();
    armed = true;
    node.textContent = confirmLabel;
    node.setAttribute('aria-label', `${confirmLabel}：${name}`);
    timer = setTimeout(() => {
      armed = false;
      node.textContent = label;
      node.setAttribute('aria-label', name);
    }, 4000);
  });
  return node;
}
