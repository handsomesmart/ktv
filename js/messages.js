// 給使用者看的錯誤文字。
import { msUntilPacificMidnight } from './util.js';

const PLAY_ERRORS = {
  2: '這個影片的編號不正確，沒辦法播放。',
  5: '播放器播不了這部影片。',
  100: '這部影片已經被刪除或設為私人。',
  101: '這部影片不開放在其他網站播放，或是已經下架。',
  150: '這部影片不開放在其他網站播放，或是已經下架。',
  153: 'YouTube 認不出這個網頁的來源。請用 http://localhost:5173 或正式網址開啟，不要直接開 HTML 檔。',
  api: '載入不了 YouTube 播放器，請檢查網路後再試一次。',
};
export const playErrorText = (code) => PLAY_ERRORS[code] ?? `這部影片播不了（錯誤 ${code}）。`;

function resetTime() {
  const at = new Date(Date.now() + msUntilPacificMidnight());
  const day = at.toDateString() === new Date().toDateString() ? '今天' : '明天';
  return `${day}${at.toLocaleTimeString('zh-TW', { hour: 'numeric', minute: '2-digit' })}`;
}

export function apiErrorText(error) {
  switch (error.kind) {
    case 'quota': return `今天的 100 次搜尋用完了，${resetTime()}恢復。今天搜過的關鍵字和收藏還能用，也可以直接貼 YouTube 連結。`;
    case 'tooFast': return '搜尋太頻繁了，請等一分鐘再試。';
    case 'badKey': return '金鑰不正確，請到設定重新貼一次。';
    case 'referrer': return `金鑰的網站限制沒有包含這個網址（${location.origin}）。請到 Google Cloud 加入，等幾分鐘再試。`;
    case 'apiBlocked': return '金鑰的 API 限制沒有包含 YouTube Data API v3，請到 Google Cloud 勾選。';
    case 'apiDisabled': return '這個 Google Cloud 專案還沒啟用 YouTube Data API v3。剛啟用的話，請等幾分鐘再試。';
    case 'network': return '連不上 YouTube，請檢查網路後再試。';
    case 'notFound': return '找不到這部影片，可能已經刪除或設為私人。';
    case 'notEmbeddable': return '這部影片的擁有者不開放在其他網站播放，請換一部。';
    default: return `YouTube 回報錯誤，請稍後再試。${error.kind ? `（${error.message}）` : ''}`;
  }
}
