/**
 * 音訊管理模組：
 * 1. 從 public/audio/ 抓取外部迎賓音檔（支援單檔或多檔隨機／輪播）
 * 2. 若未設定音檔或檔案不存在，自動降級為無語音模式（不報錯）
 * 3. 內建共用 AudioContext 的擬真相機快門音效（免外部檔案）
 */

async function checkAudioAvailable(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch (_) {
    // 某些本地伺服器不支援 HEAD 時，退回嘗試載入
    return true;
  }
}

export function createAudioManager(audioConfig = {}) {
  const configuredFiles = Array.isArray(audioConfig.files)
    ? audioConfig.files.map((item) => String(item || '').trim()).filter(Boolean)
    : [];
  const mode = audioConfig.mode === 'sequential' ? 'sequential' : 'random';

  let availableFiles = [];
  let sharedAudioCtx = null;
  let currentAudioEl = null;
  let seqIndex = 0;

  async function init() {
    if (!configuredFiles.length) {
      availableFiles = [];
      return false;
    }

    const checks = await Promise.all(
      configuredFiles.map(async (url) => ((await checkAudioAvailable(url)) ? url : null))
    );
    availableFiles = checks.filter(Boolean);
    return availableFiles.length > 0;
  }

  function hasAudio() {
    return availableFiles.length > 0;
  }

  function pickNextUrl() {
    if (!availableFiles.length) return '';
    if (availableFiles.length === 1) return availableFiles[0];
    if (mode === 'sequential') {
      const url = availableFiles[seqIndex % availableFiles.length];
      seqIndex = (seqIndex + 1) % availableFiles.length;
      return url;
    }
    const idx = Math.floor(Math.random() * availableFiles.length);
    return availableFiles[idx];
  }

  function playWelcome({ force = false, onBlocked } = {}) {
    const url = pickNextUrl();
    if (!url) return false;

    if (currentAudioEl) {
      currentAudioEl.pause();
      currentAudioEl.currentTime = 0;
    }

    const audio = new Audio(url);
    currentAudioEl = audio;
    audio.play().catch(() => {
      if (force && typeof onBlocked === 'function') {
        onBlocked();
      }
    });
    return true;
  }

  function playShutterSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }

      const bufferSize = Math.floor(sharedAudioCtx.sampleRate * 0.09);
      const buffer = sharedAudioCtx.createBuffer(1, bufferSize, sharedAudioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sharedAudioCtx.sampleRate * 0.018));
      }

      const noise = sharedAudioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = sharedAudioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;

      noise.connect(filter);
      filter.connect(sharedAudioCtx.destination);
      noise.start();
    } catch (_) {
      // 忽略音訊權限限制
    }
  }

  return {
    init,
    hasAudio,
    playWelcome,
    playShutterSound
  };
}
