// 包裝 YouTube IFrame Player，外面只需要知道：載入、播放、暫停、重唱、停止。

const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 };

function loadApi() {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { script.remove(); reject(new Error('iframe_api')); };
    document.head.append(script);
  });
}

/**
 * @param on { playing(bool), ended(), error(code), blocked() }
 *   error 的 code 是 YouTube 的數字代碼，或 'api'（播放器載入失敗）
 */
export function createPlayer(elementId, on) {
  let api = loadApi();
  api.catch(() => {}); // 真的要播時再提示
  let player = null;
  let ready = false;
  let wantedId = null;   // 目前應該播的影片
  let loadedId = null;   // 已經交給播放器的影片
  let hasPlayed = false; // 避免換歌時收到上一首的「播完」

  function create(YT) {
    if (player || !wantedId) return;
    loadedId = wantedId;
    player = new YT.Player(elementId, {
      videoId: wantedId,
      width: '100%',
      height: '100%',
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, hl: 'zh-TW', origin: location.origin },
      events: {
        onReady() {
          ready = true;
          if (!wantedId) player.stopVideo();
          else if (wantedId !== loadedId) start();
          else player.playVideo();
        },
        onStateChange({ data }) {
          if (!wantedId) return;
          if (data === STATE.PLAYING) hasPlayed = true;
          if (data === STATE.ENDED) {
            if (!hasPlayed) return;
            hasPlayed = false;
            on.playing(false);
            on.ended();
          } else if (data !== STATE.BUFFERING) {
            on.playing(data === STATE.PLAYING);
          }
        },
        onError({ data }) { if (wantedId) on.error(data); },
        onAutoplayBlocked() { if (wantedId) on.blocked(); },
      },
    });
  }

  function start() {
    loadedId = wantedId;
    player.loadVideoById(wantedId);
  }

  return {
    load(id) {
      wantedId = id;
      hasPlayed = false;
      if (ready) return start();
      if (player) return; // 建立中，onReady 會處理
      api.then(create, () => {
        on.error('api');
        api = loadApi(); // 下次點歌再試一次
        api.catch(() => {});
      });
    },
    play() { if (ready) player.playVideo(); },
    pause() { if (ready) player.pauseVideo(); },
    restart() {
      if (!ready) return;
      player.seekTo(0, true);
      player.playVideo();
    },
    stop() {
      wantedId = null;
      if (ready) player.stopVideo();
    },
  };
}
