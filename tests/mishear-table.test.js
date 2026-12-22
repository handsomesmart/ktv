import test from 'node:test';
import assert from 'node:assert/strict';
import { SYLLABLES, ENDINGS, AVOID, soften } from '../js/mishear/table.js';
const all = [...Object.values(SYLLABLES).flatMap((r) => Object.values(r)), ...Object.values(ENDINGS)];
test('對照表只有中文字，而且沒有不雅的字', () => {
  for (const s of all) assert.match(s, /^\p{Script=Han}{1,2}$/u, s);
  const bad = '屎死幹逼屁賤操插奶雞懶屌鳥陰淫姦尿糞騷妓娼蛋肛棺屍鬼殺病痛癌賊爛';
  for (const c of all.join('')) assert.ok(!bad.includes(c), c);
});
test('台灣能顯示的繁體字，沒有混進簡體', () => {
  const big5 = new TextDecoder('big5'); const set = new Set();
  for (let a = 0xa4; a <= 0xf9; a++) for (let b = 0x40; b <= 0xfe; b++) if (b < 0x7f || b > 0xa0) set.add(big5.decode(new Uint8Array([a, b])));
  for (const c of all.join('')) assert.ok(set.has(c), c);
});
test('不雅的連讀會換字', () => { for (const [from, to] of AVOID) { assert.equal(soften(from), to); assert.notEqual(from, to); } });
