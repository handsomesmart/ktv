import test from 'node:test';
import assert from 'node:assert/strict';
import { pronounce, koreanToMishear, koreanToRoman } from '../js/mishear/korean.js';
const cases = {
  連音: { 사랑해: '사랑해', 옷이: '오시', 있어요: '이써요', 앉아: '안자', 읽어: '일거', 없어: '업써', 값이: '갑씨', 밖에: '바께', 강아지: '강아지' },
  ㅎ: { 좋아: '조아', 많아: '마나', 싫어: '시러', 괜찮아: '괜차나', 좋다: '조타', 않고: '안코', 축하: '추카', 못해: '모태', 입학: '이팍', 좋습니다: '조씀니다' },
  顎音化: { 같이: '가치', 굳이: '구지', 붙여: '부처', 닫혀: '다처' },
  鼻音化: { 감사합니다: '감사함니다', 국물: '궁물', 있는: '인는', 정리: '정니', 독립: '동닙', 끝나: '끈나' },
  流音化: { 설날: '설랄', 연락: '열락', 신라: '실라' },
  硬音化: { 학교: '학꾜', 있다: '읻따', 없다: '업따', 앉다: '안따', 할게: '할께', 넓다: '널따' },
  其他: { 너의: '너에', 의사: '의사', 희망: '히망', 가져: '가저', 시계: '시게', 꽃: '꼳', 닭: '닥', 꽃잎: '꼰닙', 안녕하세요: '안녕하세요' },
};
for (const [name, list] of Object.entries(cases)) {
  test(`韓文${name}`, () => { for (const [a, b] of Object.entries(list)) assert.equal(pronounce(a), b, a); });
}
test('羅馬拼音照實際讀音', () => {
  for (const [a, b] of Object.entries({ 감사합니다: 'gamsahamnida', 몰라: 'molla', 같이: 'gachi', 안녕하세요: 'annyeonghaseyo', 꽃: 'kkot', '보고 싶어': 'bogo sipeo' })) assert.equal(koreanToRoman(a), b, a);
});
test('英文、中文、標點保持原樣', () => {
  const s = koreanToMishear('Oh my 사랑, 我愛你! 123'); assert.match(s, /^Oh my \p{Script=Han}+, 我愛你! 123$/u); assert.equal(koreanToMishear('hello 你好'), 'hello 你好');
});
test('每一個可能的韓文字都轉得出中文，不會出現 undefined', () => {
  for (let c = 0xac00; c <= 0xd7a3; c++) { const ch = String.fromCharCode(c); assert.match(koreanToMishear(ch), /^\p{Script=Han}{1,4}$/u, ch); }
});
test('常見字不多拆', () => { assert.equal([...koreanToMishear('괜찮아')].length, 3); assert.equal([...koreanToMishear('마음')].length, 2); });
