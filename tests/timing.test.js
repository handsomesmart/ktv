import test from 'node:test';
import assert from 'node:assert/strict';
import { startTiming, mark, undo, isDone, resumeAt } from '../js/timing.js';
const P = (...t) => t.map((text) => ({ t: null, text }));
test('逐句記時間，按到最後就完成', () => {
  let s = startTiming(P('a', 'b')); assert.equal(s.index, 0); s = mark(s, 1.234); assert.equal(isDone(s), false); s = mark(s, 3);
  assert.equal(isDone(s), true); assert.deepEqual(s.lines, [{ t: 1.23, text: 'a' }, { t: 3, text: 'b' }]); assert.equal(mark(s, 9), s);
});
test('退回上一句，並倒轉到那一句前 3 秒', () => {
  let s = mark(mark(startTiming(P('a', 'b', 'c')), 5), 8); const r = undo(s);
  assert.equal(r.state.index, 1); assert.equal(r.state.lines[1].t, null); assert.equal(r.seekTo, 5);
  const z = undo(undo(r.state).state); assert.equal(z.state.index, 0); assert.equal(z.seekTo, null);
});
test('對到一半可以接著做；全部對過就從頭來', () => {
  const half = [{ t: 2, text: 'a' }, { t: 9, text: 'b' }, { t: null, text: 'c' }];
  assert.equal(startTiming(half).index, 2); assert.equal(resumeAt(half), 6);
  const s = startTiming([{ t: 2, text: 'a' }, { t: 5, text: '' }, { t: 9, text: 'b' }]);
  assert.equal(s.index, 0); assert.deepEqual(s.lines, P('a', 'b')); assert.equal(resumeAt(s.lines), 0);
});
test('時間不會倒退', () => { const s = mark(mark(startTiming(P('a', 'b')), 10), 4); assert.ok(s.lines[1].t >= s.lines[0].t); });
