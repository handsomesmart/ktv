// 日文：用分詞字典（kuromoji）查出讀音，再轉成中文空耳或羅馬拼音。
import { syllable, soften } from './table.js';

const JAPANESE = /[\u3041-\u309f\u30a1-\u30fa\u30fc-\u30ff\u3400-\u9fff\uf900-\ufaff々〆]+/g;
const EDGE = '|'; // 詞和詞的界線，前後的母音不併成長音
const QUIET_SU = 'ㇲ'; // です、ます 的 す，母音幾乎不發音

// 片假名 → [聲母, 母音, 羅馬拼音]
const KANA = {};
const add = (kana, onsets, vowels, romans) => [...kana].forEach((k, i) => { KANA[k] = [[onsets].flat()[i] ?? [onsets].flat()[0], vowels[i], romans[i]]; });
const AIUEO = ['a', 'i', 'u', 'e', 'o'];
const plain = (kana, onset, roman = onset) => add(kana, onset, AIUEO, AIUEO.map((v) => roman + v));
plain('アイウエオ', '');
plain('カキクケコ', 'k');
plain('ガギグゲゴ', 'g');
add('サシスセソ', 's', AIUEO, ['sa', 'shi', 'su', 'se', 'so']);
add('ザジズゼゾ', ['z', 'j', 'z', 'z', 'z'], AIUEO, ['za', 'ji', 'zu', 'ze', 'zo']);
add('タチツテト', ['t', 'ch', 'ts', 't', 't'], AIUEO, ['ta', 'chi', 'tsu', 'te', 'to']);
add('ダヂヅデド', ['d', 'j', 'z', 'd', 'd'], AIUEO, ['da', 'ji', 'zu', 'de', 'do']);
plain('ナニヌネノ', 'n');
add('ハヒフヘホ', 'h', AIUEO, ['ha', 'hi', 'fu', 'he', 'ho']);
plain('バビブベボ', 'b');
plain('パピプペポ', 'p');
plain('マミムメモ', 'm');
plain('ラリルレロ', 'l', 'r');
add('ヤユヨ', '', ['ya', 'yu', 'yo'], ['ya', 'yu', 'yo']);
add('ワヰヱヲ', '', ['wa', 'i', 'e', 'o'], ['wa', 'i', 'e', 'o']);
add('ァィゥェォ', '', AIUEO, AIUEO);
add('ャュョヮ', '', ['ya', 'yu', 'yo', 'wa'], ['ya', 'yu', 'yo', 'wa']);
KANA.ヴ = ['b', 'u', 'vu'];
KANA[QUIET_SU] = ['s', 'eu', 'su'];
for (const k of 'キギニヒビピミリ') {
  const [onset, , roman] = KANA[k];
  for (const [small, v] of [['ャ', 'ya'], ['ュ', 'yu'], ['ョ', 'yo']]) KANA[k + small] = [onset, v, roman[0] + v];
}
for (const [k, r] of [['チ', 'ch'], ['ジ', 'j'], ['ヂ', 'j']]) {
  const onset = KANA[k][0];
  Object.assign(KANA, { [k + 'ャ']: [onset, 'a', r + 'a'], [k + 'ュ']: [onset, 'yu', r + 'u'], [k + 'ョ']: [onset, 'o', r + 'o'], [k + 'ェ']: [onset, 'e', r + 'e'] });
}
Object.assign(KANA, {
  シャ: ['s', 'ya', 'sha'], シュ: ['s', 'yu', 'shu'], ショ: ['s', 'yo', 'sho'], シェ: ['s', 'ye', 'she'],
  ファ: ['f', 'a', 'fa'], フィ: ['f', 'i', 'fi'], フェ: ['f', 'e', 'fe'], フォ: ['f', 'o', 'fo'],
  ティ: ['t', 'i', 'ti'], ディ: ['d', 'i', 'di'], トゥ: ['t', 'u', 'tu'], ドゥ: ['d', 'u', 'du'],
  ウィ: ['', 'wi', 'wi'], ウェ: ['', 'we', 'we'], ウォ: ['', 'wo', 'wo'],
  ヴァ: ['b', 'a', 'va'], ヴィ: ['b', 'i', 'vi'], ヴェ: ['b', 'e', 've'], ヴォ: ['b', 'o', 'vo'],
  ツァ: ['ts', 'a', 'tsa'], ツェ: ['ts', 'e', 'tse'], ツォ: ['ts', 'o', 'tso'],
});

export const toKatakana = (s) => s.replace(/[\u3041-\u3096\u309d\u309e]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** 拆成音拍：[聲母, 母音, 羅馬拼音]，或 'ー'、'ン'、'ッ'。edges 是每個詞開頭的位置 */
function moras(kana) {
  const out = [];
  const edges = new Set();
  const s = toKatakana(kana);
  for (let i = 0; i < s.length; i++) {
    const two = KANA[s.slice(i, i + 2)];
    if (two && s.length > i + 1) { out.push(two); i++; }
    else if ('ーンッ'.includes(s[i])) out.push(s[i]);
    else if (s[i] === EDGE && out.length) edges.add(out.length);
    else if (KANA[s[i]]) out.push(KANA[s[i]]);
  }
  return { list: out, edges };
}

export function kanaToMishear(kana) {
  const { list, edges } = moras(kana);
  let text = '';
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m === 'ー' || m === 'ッ') continue;
    if (m === 'ン') { text += '嗯'; continue; }
    let [onset, vowel] = m;
    const before = list[i - 1];
    // 字中的 た、て、と、ち 比較不送氣：ありがと → 多
    if (before && onset === 't') onset = 'd';
    if (before && before !== 'ッ' && onset === 'ch') onset = 'j';
    // す、く 後面接清音時，母音幾乎聽不到：すき → 斯奇
    if (vowel === 'u' && 'sk'.includes(onset) && onset && ['k', 's', 't', 'ch', 'ts', 'p'].includes(list[i + 1]?.[0])
      && !'ーンッ'.includes(list[i + 1])) vowel = 'eu';

    // 長音併成一個字
    const last = vowel.at(-1);
    const isLong = (x) => Array.isArray(x) && x[0] === '' && (x[1] === last || (last === 'e' && x[1] === 'i'));
    const isI = (x) => Array.isArray(x) && x[0] === '' && x[1] === 'i';
    if (vowel !== 'eu' && !edges.has(i + 1) && isLong(list[i + 1])) i++;
    while (list[i + 1] === 'ー') i++;
    // あい 併成「愛」，但 かわいい 的 いい 要分開
    if (last === 'a' && !edges.has(i + 1) && isI(list[i + 1]) && list[i + 2] !== 'ー' && !isI(list[i + 2])) {
      if (vowel === 'a') { vowel = 'ai'; i++; }
    }
    let coda = '';
    if (list[i + 1] === 'ン') { coda = 'n'; i++; }
    text += syllable(onset, vowel, coda);
  }
  return soften(text);
}

const MACRON = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
export function kanaToRoman(kana) {
  const { list } = moras(kana);
  let text = '';
  list.forEach((m, i) => {
    const next = list[i + 1];
    if (m === 'ー') text = text.replace(/[aiueo]$/, (v) => MACRON[v]);
    else if (m === 'ン') text += Array.isArray(next) && /^[aiueoy]/.test(next[2]) ? "n'" : 'n';
    else if (m === 'ッ') text += Array.isArray(next) && /^[^aiueo]/.test(next[2]) ? (next[2].startsWith('ch') ? 't' : next[2][0]) : '';
    else text += m[2];
  });
  return text;
}

/** 字典沒有讀音時，假名自己轉；漢字查不到就回傳 null */
function readingOf(token) {
  if (token.pronunciation && token.pronunciation !== '*') {
    const p = token.pronunciation;
    return ['です', 'ます'].includes(token.basic_form) && p.endsWith('ス') ? p.slice(0, -1) + QUIET_SU : p;
  }
  const kana = toKatakana(token.surface_form);
  if (!/^[\u30a1-\u30fc]+$/.test(kana)) return null;
  return kana.replace(/([オコゴソゾトドノホボポモヨロョ])ウ/g, '$1ー');
}

// 字典會讀錯，或歌詞裡習慣讀法不同的詞，先換成假名
const FIXES = [
  [/[一ひ][人と]り?ぼっち/g, 'ヒトリボッチ'],
  [/(?<![一二三四五六七八九十百千万何数])一人(?!前)/g, 'ひとり'], [/(?<![一二三四五六七八九十百千万何数])二人(?!前)/g, 'ふたり'],
  [/(?<![\u4e00-\u9fff])[傍側](?=[にでへ])/g, 'そば'], [/身体/g, 'からだ'], [/(?<![\u4e00-\u9fff])一歩/g, 'いっぽ'],
  [/(?<![\u4e00-\u9fff])間(?=に(?!合)|の|だけ)/g, 'あいだ'],
];
const fix = (s) => FIXES.reduce((t, [from, to]) => t.replace(from, to), s);

const JOINS = new Set(['助詞', '助動詞']);
const TAILS = new Set(['接尾', '非自立']);

/** 整句日文 → { mishear, roman }。英文、數字、標點保持原樣 */
export function readJapanese(text, tokenizer) {
  const both = { mishear: '', roman: '' };
  let end = 0;
  const raw = (s) => { both.mishear += s; both.roman += s; };
  for (const match of text.matchAll(JAPANESE)) {
    raw(text.slice(end, match.index));
    end = match.index + match[0].length;
    const words = []; // 助詞跟著前面的詞：[{ kana } | { surface }]
    let prefix = false;
    for (const token of tokenizer.tokenize(fix(match[0]))) {
      const kana = readingOf(token);
      const last = words.at(-1);
      if (kana === null) words.push({ surface: token.surface_form });
      else if (last?.kana && (prefix || JOINS.has(token.pos) || TAILS.has(token.pos_detail_1))) last.kana += EDGE + kana;
      else words.push({ kana });
      prefix = token.pos === '接頭詞';
    }
    both.mishear += words.map((w) => w.surface ?? kanaToMishear(w.kana)).join(' ');
    both.roman += words.map((w) => w.surface ?? kanaToRoman(w.kana)).join(' ');
  }
  raw(text.slice(end));
  return both;
}

// ── 在瀏覽器載入字典（約 18 MB，只在需要時下載） ──

let loading = null;
export function loadTokenizer(base = 'vendor/kuromoji') {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}/kuromoji.js`;
    script.onload = () => window.kuromoji.builder({ dicPath: `${base}/dict` })
      .build((error, tokenizer) => (error ? reject(new Error('日文字典下載失敗，請檢查網路後再試一次。')) : resolve(tokenizer)));
    script.onerror = () => reject(new Error('日文字典下載失敗，請檢查網路後再試一次。'));
    document.head.append(script);
  }).catch((error) => { loading = null; throw error; });
  return loading;
}
