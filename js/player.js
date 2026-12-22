// 包裝 YouTube IFrame Player，外面只需要知道：載入、準備好但先不播（cue）、播放、暫停、跳到某一秒、停止。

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
  let wantPlay = true;   // 載入後要不要馬上播
  let hasPlayed = false; // 避免換歌時收到上一首的「播完」

  function create(YT) {
    if (player || !wantedId) return;
    loadedId = wantedId;
    player = new YT.Player(elementId, {
      videoId: wantedId,
      width: '100%',
      height: '100%',
      playerVars: { autoplay: wantPlay ? 1 : 0, playsinline: 1, rel: 0, hl: 'zh-TW', origin: location.origin },
      events: {
        onReady() {
          ready = true;
          if (!wantedId) player.stopVideo();
          else if (wantedId !== loadedId) start();
          else if (wantPlay) player.playVideo();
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
    if (wantPlay) player.loadVideoById(wantedId);
    else player.cueVideoById(wantedId);
  }

  function build() {
    if (player) return; // 建立中，onReady 會處理
    api.then(create, () => {
      on.error('api');
      api = loadApi(); // 下次再試一次
      api.catch(() => {});
    });
  }

  function open(id, playNow) {
    wantedId = id;
    wantPlay = playNow;
    hasPlayed = false;
    if (ready) start();
    else build();
  }

  return {
    load: (id) => open(id, true),
    cue: (id) => open(id, false),
    play() {
      wantPlay = true;
      if (ready) player.playVideo();
      else build();
    },
    pause() { if (ready) player.pauseVideo(); },
    time: () => (ready && wantedId ? player.getCurrentTime() || 0 : 0),
    seek(seconds) {
      if (!ready) return;
      player.seekTo(seconds, true);
      player.playVideo();
    },
    stop() {
      wantedId = null;
      if (ready) player.stopVideo();
    },
  };
}
