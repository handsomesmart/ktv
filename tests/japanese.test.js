import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { kanaToMishear, kanaToRoman, readJapanese } from '../js/mishear/japanese.js';
globalThis.self ??= globalThis;
const kuromoji = createRequire(import.meta.url)('../vendor/kuromoji/kuromoji.js');
const { readFileSync } = await import('node:fs');
globalThis.XMLHttpRequest ??= class { open(_, u) { this.u = u; } send() { const b = readFileSync(this.u); this.status = 200; this.response = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); this.onload(); } };
const tokenizer = await new Promise((ok, no) => kuromoji.builder({ dicPath: 'vendor/kuromoji/dict' }).build((e, t) => (e ? no(e) : ok(t))));
const roman = (s) => readJapanese(s, tokenizer).roman;
test('假名轉羅馬拼音', () => {
  for (const [a, b] of Object.entries({ アリガトー: 'arigatō', キット: 'kitto', マッチャ: 'matcha', シャシン: 'shashin', チョット: 'chotto', ツヅク: 'tsuzuku', ジュース: 'jūsu', ファン: 'fan', パーティー: 'pātī', カワイイ: 'kawaii' })) assert.equal(kanaToRoman(a), b, a);
});
test('漢字查得出讀音，助詞讀音正確', () => {
  assert.equal(roman('私は君を愛してる'), 'watashiwa kimio aishiteru');
  assert.equal(roman('東京へ行く'), 'tōkyōe iku');
  assert.equal(roman('夜空'), 'yozora');
});
test('英文、數字、標點保持原樣', () => {
  const r = readJapanese('Love you 愛、123！', tokenizer); assert.match(r.mishear, /^Love you \p{Script=Han}+、123！$/u);
});
test('每個音都轉得出中文', () => {
  const small = ['ャ', 'ュ', 'ョ']; const rows = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴ';
  const all = [...rows, ...[...'キシチニヒミリギジビピ'].flatMap((k) => small.map((s) => k + s)), 'ファ', 'フィ', 'フェ', 'フォ', 'ティ', 'ディ', 'シェ', 'ジェ', 'チェ', 'ウィ', 'ウェ', 'ウォ', 'ヴァ', 'トゥ', 'ドゥ'];
  for (const k of all) for (const tail of ['', 'ン', 'ー', 'イ']) assert.match(kanaToMishear(k + tail), /^\p{Script=Han}{1,4}$/u, k + tail);
  assert.equal(kanaToMishear('ッ'), ''); assert.match(kanaToMishear('ン'), /^\p{Script=Han}$/u);
});
test('歌詞常見、字典會讀錯的詞', () => {
  for (const [a, b] of Object.entries({ 二人: 'futari', 一人: 'hitori', 一人ぼっち: 'hitoribotchi', 三人: 'sannin', 十二人: 'jūninin', ひとりぼっち: 'hitoribotchi', 傍にいて: 'sobani ite', 身体: 'karada', 一歩: 'ippo', 間に合う: 'maniau' })) assert.equal(roman(a).replaceAll(' ', ''), b.replaceAll(' ', ''), a);
});
test('長音只併該併的音', () => {
  const chars = (s) => [...readJapanese(s, tokenizer).mishear.replaceAll(' ', '')].length;
  assert.equal(chars('永遠に'), 3); // 欸・言・尼
  assert.equal(chars('降っている'), 4); // fu・te・i・ru
  assert.equal(chars('先生'), 2);
});
