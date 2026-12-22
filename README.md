# 網頁版 KTV

搜尋 YouTube 歌曲並點歌的個人用靜態網頁，手機和電腦都能用。

- 本機測試：`npm start`，然後打開 http://localhost:5173
- 自動測試：`npm test`
- 第一次使用要在網頁裡輸入自己的 YouTube Data API v3 金鑰。金鑰只存在瀏覽器裡，不要放進這個版本庫。

## 中文空耳

- 想換某個音的字，改 `js/mishear/table.js`，再打開 `test-mishear.html` 看結果。
- 日文讀音使用 [kuromoji.js](https://github.com/takuyaa/kuromoji.js)（Apache-2.0）和 mecab-ipadic 字典，授權文件在 `vendor/kuromoji/`。
