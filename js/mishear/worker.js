// 在背景執行日文分詞，才不會卡住歌詞捲動。
/* global importScripts, kuromoji */
importScripts('../../vendor/kuromoji/kuromoji.js');

let ready = null;
onmessage = async ({ data: { id, dict, runs } }) => {
  try {
    ready ??= new Promise((resolve, reject) => {
      kuromoji.builder({ dicPath: dict }).build((error, tokenizer) => (error ? reject(error) : resolve(tokenizer)));
    });
    const tokenizer = await ready;
    const tokens = runs.map((run) => tokenizer.tokenize(run)
      .map(({ surface_form, pos, pos_detail_1, basic_form, pronunciation }) => ({ surface_form, pos, pos_detail_1, basic_form, pronunciation })));
    postMessage({ id, tokens });
  } catch {
    postMessage({ id, failed: true });
  }
};
