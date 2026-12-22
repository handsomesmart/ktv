// 備份檔：收藏加歌詞，不含金鑰。
const VERSION = 2; // 第 1 版沒有歌詞

export const buildBackup = (favorites, lyrics) => JSON.stringify({
  app: 'ktv', version: VERSION, exportedAt: new Date().toISOString(),
  favorites: favorites.exportList(), lyrics: lyrics.exportAll(),
});

export function readBackup(text, favorites, lyrics) {
  let data;
  try { data = JSON.parse(text); } catch { /* 下面一起處理 */ }
  if (data?.app !== 'ktv' || !Array.isArray(data.favorites)) throw new Error('這不是 KTV 的備份檔。');
  if (data.version > VERSION) throw new Error('這個備份檔來自較新的版本，請重新整理網頁後再匯入。');
  return { favorites: favorites.mergeList(data.favorites), lyrics: lyrics.merge(data.lyrics) };
}

// 存成檔案。手機優先用「分享」，可以直接傳到電腦；不支援時改用下載。

export async function saveFile(text, name) {
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'downloaded';
}
