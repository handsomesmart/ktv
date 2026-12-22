import test from 'node:test';
import assert from 'node:assert/strict';
import { languagesOf } from '../js/mishear/languages.js';
const of = (...texts) => languagesOf(texts.map((text, i) => ({ t: i, text })));
test('韓文歌：有韓文字的句子才轉', () => assert.deepEqual(of('사랑해', 'Oh my love', '我愛你', 'Hey 너', ''), ['ko', null, null, 'ko', null]));
test('日文歌：只有漢字的句子也算日文', () => assert.deepEqual(of('君が好きだ', '永遠', '夜空を見上げて', 'I love you', '東京！'), ['ja', 'ja', 'ja', null, 'ja']));
test('中文和英文歌都不轉', () => { assert.deepEqual(of('我愛你', '永遠在一起', '故事的小黃花'), [null, null, null]); assert.deepEqual(of('Hello', "Don't go", '123'), [null, null, null]); });
test('中文歌裡有一兩句日文，只轉那幾句', () => assert.deepEqual(of('我愛你', '永遠', '再見', '愛の歌', '好想你', '一直走', '回頭看', 'さよなら', '下雨天', '晴天', '想念'), [null, null, null, null, null, null, null, 'ja', null, null, null]));
test('中日對照：中文翻譯不轉', () => {
  assert.deepEqual(languagesOf([{ t: 1, text: '夜空を見て' }, { t: 1, text: '仰望夜空' }, { t: 2, text: '永遠' }, { t: 3, text: '君と' }, { t: 3, text: '和你' }]), ['ja', null, 'ja', 'ja', null]);
  assert.deepEqual(of('君が好き', '我喜歡你', '忘れない', '不會忘記你們'), ['ja', null, 'ja', null]);
});
test('沒有時間軸也不會把所有句子當成同一時間', () => assert.deepEqual(languagesOf([{ t: null, text: '君が' }, { t: null, text: '永遠' }]), ['ja', 'ja']));
test('其他語言不轉', () => assert.deepEqual(of('Te quiero', 'ฉันรักเธอ', 'Привет'), [null, null, null]));
