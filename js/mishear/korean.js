// 韓文：先依發音規則算出實際讀音，再轉成中文空耳或羅馬拼音。
import { syllable, soften } from './table.js';

const L = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const V = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const T = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const HANGUL = /[가-힣]+/g;

const split = (ch) => {
  const n = ch.charCodeAt(0) - 0xac00;
  return { l: L[Math.floor(n / 588)], v: V[Math.floor((n % 588) / 28)], t: T[n % 28] };
};
const join = ({ l, v, t }) => String.fromCharCode(0xac00 + L.indexOf(l) * 588 + V.indexOf(v) * 28 + T.indexOf(t));

const CLUSTER = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
const TENSE = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' };
const ASPIRATE = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' };
const NASAL = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };
// 尾音實際上只有七種
const NEUTRAL = {
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ', ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ', ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ', ㅁ: 'ㅁ', ㄻ: 'ㅁ', ㅇ: 'ㅇ', '': '',
};
// 規則推不出來的常見字（複合詞）
const SPECIAL = [['꽃잎', '꼰닢'], ['나뭇잎', '나문닢'], ['깻잎', '깬닢'], ['맛없', '마덦'], ['한여름', '한녀름'], ['별일', '별릴'], ['서울역', '서울력']];

/** 整段文字的實際讀音，非韓文的部分不變 */
export function pronounce(text) {
  let s = text;
  for (const [from, to] of SPECIAL) s = s.replaceAll(from, to);
  // 할 거야、할 수 있어：ㄹ 後面的依存名詞要唸重
  s = s.replace(/([가-힣]) (거(?=[야예에라니지란]|[^가-힣]|$)|것|수(?=[가도는만밖]|[^가-힣]|$)|줄(?=[은을도]|[^가-힣]|$))/g, (all, before, noun) => {
    if (split(before).t !== 'ㄹ') return all;
    const first = split(noun[0]);
    return `${before} ${join({ ...first, l: TENSE[first.l] })}${noun.slice(1)}`;
  });
  return s.replace(HANGUL, (word) => pronounceWord([...word].map(split)).map(join).join(''));
}

function pronounceWord(word) {
  word.forEach((s, i) => {
    if (s.v !== 'ㅢ') return;
    if (s.l !== 'ㅇ') s.v = 'ㅣ';
    else if (i > 0) s.v = i === word.length - 1 ? 'ㅔ' : 'ㅣ'; // 너의 → 너에
  });
  word.forEach((s, i) => link(s, word[i + 1]));
  for (const s of word) {
    if ('ㅈㅉㅊ'.includes(s.l)) s.v = { ㅑ: 'ㅏ', ㅕ: 'ㅓ', ㅛ: 'ㅗ', ㅠ: 'ㅜ' }[s.v] ?? s.v;
    if (!'ㅇㄹ'.includes(s.l)) s.v = { ㅖ: 'ㅔ', ㅒ: 'ㅐ' }[s.v] ?? s.v;
  }
  return word;
}

/** 處理 a 的尾音碰到 b 的聲母 */
function link(a, b) {
  if (!b || !a.t) { a.t = NEUTRAL[a.t]; return; }
  const [stay, move] = CLUSTER[a.t] ?? ['', a.t];
  const palatal = b.v === 'ㅣ' || b.v === 'ㅕ';

  if (b.l === 'ㅇ') {
    if (a.t === 'ㅇ') return;
    if (move === 'ㅎ') { // 좋아 → 조아、많아 → 마나
      a.t = '';
      if (stay) b.l = stay;
      return;
    }
    a.t = stay;
    b.l = palatal && move === 'ㄷ' ? 'ㅈ' : palatal && move === 'ㅌ' ? 'ㅊ' : stay && move === 'ㅅ' ? 'ㅆ' : move;
    return;
  }
  if (b.l === 'ㅎ') {
    const base = 'ㅈㅂㄱ'.includes(move) ? move : NEUTRAL[move];
    if (ASPIRATE[base]) { // 축하 → 추카
      a.t = stay;
      b.l = move === 'ㄷ' && palatal ? 'ㅊ' : ASPIRATE[base];
      if (move === 'ㅎ') b.l = 'ㅎ';
      return;
    }
  }
  if (move === 'ㅎ') {
    if (ASPIRATE[b.l] || b.l === 'ㅅ') { // 좋다 → 조타
      a.t = stay;
      b.l = ASPIRATE[b.l] ?? 'ㅆ';
      return;
    }
    if (stay) a.t = stay; // 않는 → 안는、잃는 → 일른
  }
  const doubled = 'ㄵㄼㄾ'.includes(a.t);
  if (a.t === 'ㄺ' && b.l === 'ㄱ') { a.t = 'ㄹ'; b.l = 'ㄲ'; return; } // 읽고 → 일꼬
  const end = NEUTRAL[a.t];
  a.t = end;
  if (NASAL[end]) {
    if (TENSE[b.l]) b.l = TENSE[b.l];
    else if ('ㄴㅁㄹ'.includes(b.l)) {
      a.t = NASAL[end];
      if (b.l === 'ㄹ') b.l = 'ㄴ';
    }
  } else if (doubled && TENSE[b.l]) b.l = TENSE[b.l];
  else if (end === 'ㄹ' && b.l === 'ㄱ' && b.v === 'ㅔ' && !b.t) b.l = 'ㄲ'; // 할게 → 할께
  else if ((end === 'ㅁ' || end === 'ㅇ') && b.l === 'ㄹ') b.l = 'ㄴ';
  else if ((end === 'ㄴ' && b.l === 'ㄹ') || (end === 'ㄹ' && b.l === 'ㄴ')) { a.t = 'ㄹ'; b.l = 'ㄹ'; }
}

// ── 中文空耳 ──

const ONSET = { ㄱ: 'g', ㄲ: 'g', ㄴ: 'n', ㄷ: 'd', ㄸ: 'd', ㄹ: 'l', ㅁ: 'm', ㅂ: 'b', ㅃ: 'b', ㅅ: 's', ㅆ: 's', ㅇ: '', ㅈ: 'j', ㅉ: 'j', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h' };
const FIRST = { ㄱ: 'k', ㄷ: 't', ㅂ: 'p', ㅈ: 'ch' }; // 字首聽起來比較像送氣音
const VOWEL = { ㅏ: 'a', ㅐ: 'e', ㅑ: 'ya', ㅒ: 'ye', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'we', ㅚ: 'we', ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i' };
const CODA = { ㄱ: 'k', ㄴ: 'n', ㄷ: '', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng', '': '' };

export function koreanToMishear(text) {
  return pronounce(text).replace(HANGUL, (word) => {
    const list = [...word].map(split);
    return soften(list.map((s, i) => {
      const next = list[i + 1];
      let coda = CODA[s.t];
      if (next) {
        if (coda === 'k' || coda === 'p') coda = '';      // 後面還有字時只是停頓
        if (coda === 'm') coda = 'n';                     // 감사 → 侃薩
        if (coda === 'l' && next.l === 'ㄹ') coda = '';   // 몰라 → 摸拉
      }
      return syllable((i === 0 && FIRST[s.l]) || ONSET[s.l], VOWEL[s.v], coda);
    }).join(''));
  });
}

// ── 羅馬拼音 ──

const R_L = { ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss', ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h' };
const R_V = { ㅏ: 'a', ㅐ: 'ae', ㅑ: 'ya', ㅒ: 'yae', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'wae', ㅚ: 'oe', ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i' };
const R_T = { ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng', '': '' };
const LAX = Object.fromEntries(Object.entries(TENSE).map(([lax, tense]) => [tense, lax]));

export function koreanToRoman(text) {
  return pronounce(text).replace(HANGUL, (word) => {
    const list = [...word].map(split);
    return list.map((s, i) => {
      const before = list[i - 1]?.t;
      // 尾音後面的重音不重複寫：학교 → hakgyo
      const l = before === 'ㄹ' && s.l === 'ㄹ' ? 'l' : R_L[before && LAX[s.l] ? LAX[s.l] : s.l];
      return l + R_V[s.v] + R_T[s.t];
    }).join('');
  });
}
