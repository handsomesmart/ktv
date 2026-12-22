// 判斷每一句要用哪種規則轉空耳：'ko'、'ja'，或 null（不用轉）。
const HANGUL = /[가-힣]/;
const KANA = /[ぁ-ゖァ-ヺ]/;
const HAN = /[\u3400-\u9fff々]/;
// 日文歌詞不會出現的中文字詞，用來認出中文翻譯
const CHINESE = /[你妳您們们這这麼么嗎吗很還沒说說讓让她它吧呢啊哪啦喔咱啥]|我的|可以|知道/;
const kanaCount = (s) => (s.match(/[ぁ-ゖァ-ヺ]/g) ?? []).filter((c) => c !== 'の').length; // 中文也常用「の」

export function languagesOf(lines) {
  const withKana = lines.filter((l) => KANA.test(l.text));
  const cjk = lines.filter((l) => KANA.test(l.text) || HAN.test(l.text));
  // 看整首歌：日文歌幾乎每句都有假名，中日對照也有一半
  const japanese = withKana.some((l) => kanaCount(l.text)) && withKana.length >= cjk.length * 0.2;
  const kanaTimes = new Set(withKana.filter((l) => l.t != null).map((l) => l.t));

  return lines.map(({ t, text }) => {
    if (HANGUL.test(text)) return 'ko';
    if (KANA.test(text)) return japanese || kanaCount(text) >= 2 ? 'ja' : null;
    if (!japanese || !HAN.test(text)) return null;
    const translation = CHINESE.test(text) || (t != null && kanaTimes.has(t));
    return translation ? null : 'ja';
  });
}
