/**
 * 拍貼機主頁控制器 (public/index.html)
 * 組合：EVENT_CONFIG、主題、鏡頭、橫／直式相框、外部音檔、動態偵測、翻頁器、Vercel Blob 上傳。
 */

import { EVENT_CONFIG } from '../config/event.js';
import { applyTheme } from './theme.js';
import {
  SETTINGS_STORAGE_KEY,
  LEGACY_TWO_KEY_STORAGE_KEY,
  loadSettings,
  computeMotionThresholds
} from './settings.js';
import { getClickerRawAction, resolveClickerIntent } from './clicker.js';
import { createAudioManager } from './audio.js';
import { createFrameManager } from './frames.js';
import { initCamera, drawCameraToCanvas } from './camera.js';
import { createMotionDetector } from './motion.js';
import { resolveUploadUrl, uploadToVercel, renderQrCode } from './upload.js';

// 1. 套用主題配色與品牌文字
applyTheme(EVENT_CONFIG.theme);

const state = {
  isMirror: true,
  isMockMode: false,
  isCountingDown: false,
  isUploading: false,
  hasAudio: false,
  canvasWidth: EVENT_CONFIG.canvas?.defaultWidth || 1280,
  canvasHeight: EVENT_CONFIG.canvas?.defaultHeight || 960,
  uploadUrl: resolveUploadUrl(EVENT_CONFIG.api?.uploadUrl),
  lastSnapshotBlob: null,
  lastSnapshotFilename: '',
  lastPreviewObjectUrl: '',
  cameraDeviceId: '',
  motionEnabled: true,
  motionThreshold: 30,
  motionAreaThreshold: 0.035,
  cooldownSeconds: 20,
  twoKeyClickerMode: false,
  resultLockUntil: 0,
  resultAutoCloseTimer: null
};

// 2. DOM 參照
const videoEl = document.getElementById('webcamVideo');
const previewCanvas = document.getElementById('previewCanvas');
const ctx = previewCanvas.getContext('2d');
const stageContainer = document.getElementById('stageContainer');
const sensorBadge = document.getElementById('sensorBadge');
const sensorDot = document.getElementById('sensorDot');
const sensorText = document.getElementById('sensorText');
const replayVoiceBtn = document.getElementById('replayVoiceBtn');

// 3. 工具：輕量 Toast 與時間戳記
let toastTimer = null;
function showToast(msg) {
  const box = document.getElementById('toastBox');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('opacity-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.classList.add('opacity-0');
  }, 2800);
}

function formatLocalTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    '_' +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

// 4. 依 EVENT_CONFIG 渲染靜態介面文案
function applyEventMetaToUI() {
  const meta = EVENT_CONFIG.meta || {};
  const capture = EVENT_CONFIG.capture || {};
  const notice = EVENT_CONFIG.noticeCard || {};
  const audioCfg = EVENT_CONFIG.audio || {};

  document.title = meta.pageTitle || meta.title || '活動互動拍貼機';

  const titleEl = document.getElementById('eventTitle');
  const badgeEl = document.getElementById('eventBadge');
  const subtitleEl = document.getElementById('eventSubtitle');
  const logoContainer = document.getElementById('eventLogo');

  if (titleEl) titleEl.textContent = meta.title || '活動互動拍貼機';
  if (badgeEl) {
    if (meta.badge) {
      badgeEl.textContent = meta.badge;
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }
  if (subtitleEl) {
    if (meta.subtitle) {
      subtitleEl.textContent = meta.subtitle;
      subtitleEl.classList.remove('hidden');
    } else {
      subtitleEl.classList.add('hidden');
    }
  }
  if (logoContainer) {
    if (meta.logoImageUrl) {
      logoContainer.innerHTML = `<img src="${meta.logoImageUrl}" alt="Logo" class="w-full h-full object-contain rounded-xl" />`;
    } else {
      logoContainer.innerHTML = `<span class="text-xl leading-none">${meta.logoEmoji || '📸'}</span>`;
    }
  }

  const countdownSec = Math.max(1, Number(capture.countdownSeconds) || 3);
  const captureBtnLabel = document.getElementById('captureBtnLabel');
  if (captureBtnLabel) {
    captureBtnLabel.textContent = `點擊拍照（${countdownSec}秒倒數）`;
  }
  const countdownHintEl = document.getElementById('countdownHint');
  if (countdownHintEl) {
    countdownHintEl.textContent = capture.countdownHint || '請看鏡頭，微笑一下！';
  }

  const resultTitleEl = document.getElementById('resultTitle');
  if (resultTitleEl) resultTitleEl.textContent = capture.resultTitle || '✨ 你的專屬活動紀念照';

  const qrTitleEl = document.getElementById('qrTitle');
  if (qrTitleEl) qrTitleEl.textContent = capture.qrTitle || '📱 手機掃碼直接帶走';

  if (replayVoiceBtn) {
    replayVoiceBtn.title = audioCfg.buttonTooltip || '播放迎賓語音';
    const span = replayVoiceBtn.querySelector('span');
    if (span) span.textContent = audioCfg.buttonLabel || '聆聽語音';
  }

  const noticeBox = document.getElementById('noticeCardBox');
  const noticeTitleEl = document.getElementById('noticeCardTitle');
  const noticeBodyEl = document.getElementById('noticeCardBody');
  if (noticeBox && noticeTitleEl && noticeBodyEl) {
    if (notice.title || notice.body) {
      noticeTitleEl.textContent = notice.title || '';
      noticeTitleEl.classList.toggle('hidden', !notice.title);
      noticeBodyEl.textContent = notice.body || '';
      noticeBox.classList.remove('hidden');
    } else {
      noticeBox.classList.add('hidden');
    }
  }
}

// 5. 音訊、動態偵測與相框管理器
const audioManager = createAudioManager(EVENT_CONFIG.audio);
const motionDetector = createMotionDetector();

function syncCanvasToActiveFrame() {
  const active = frameManager.getActiveFrame();
  const targetW = active?.width || EVENT_CONFIG.canvas?.defaultWidth || 1280;
  const targetH = active?.height || EVENT_CONFIG.canvas?.defaultHeight || 960;

  if (
    state.canvasWidth !== targetW ||
    state.canvasHeight !== targetH ||
    previewCanvas.width !== targetW ||
    previewCanvas.height !== targetH
  ) {
    state.canvasWidth = targetW;
    state.canvasHeight = targetH;
    previewCanvas.width = targetW;
    previewCanvas.height = targetH;
  }

  // 由 <canvas> 自身寬高比自然撐開容器，避免直式相框在窄螢幕出現黑邊
  if (stageContainer) {
    stageContainer.style.aspectRatio = `${targetW} / ${targetH}`;
  }
}

const frameManager = createFrameManager(EVENT_CONFIG, {
  onFrameUpdated(updatedFrame) {
    const active = frameManager.getActiveFrame();
    if (active && active.id === updatedFrame.id) {
      syncCanvasToActiveFrame();
    }
    renderFrameSelector();
  }
});

// 6. 語音／感應狀態燈更新（無音檔時自動隱藏）
function updateAudioAndSensorUI() {
  if (!state.hasAudio) {
    if (sensorBadge) sensorBadge.classList.add('hidden');
    if (replayVoiceBtn) replayVoiceBtn.classList.add('hidden');
    return;
  }

  if (sensorBadge) sensorBadge.classList.remove('hidden');
  if (replayVoiceBtn) replayVoiceBtn.classList.remove('hidden');

  if (!sensorDot || !sensorText) return;
  if (state.motionEnabled) {
    sensorDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse';
    sensorText.textContent = '語音感應待命中';
  } else {
    sensorDot.className = 'w-2.5 h-2.5 rounded-full bg-pb-muted/40';
    sensorText.textContent = '自動感應已關閉';
  }
}

function applyBackstageSettings({ restartCameraOnChange = false } = {}) {
  const settings = loadSettings();
  const thresholds = computeMotionThresholds(settings.motionSensitivity);
  const prevCameraId = state.cameraDeviceId;

  state.motionEnabled = settings.motionEnabled;
  state.motionThreshold = thresholds.motionThreshold;
  state.motionAreaThreshold = thresholds.motionAreaThreshold;
  state.cooldownSeconds = settings.cooldownSeconds;
  state.twoKeyClickerMode = settings.twoKeyClickerMode;
  state.cameraDeviceId = settings.cameraDeviceId || '';
  updateAudioAndSensorUI();

  if (restartCameraOnChange && prevCameraId !== state.cameraDeviceId) {
    startCamera();
  }
}

// 7. 相框選擇器渲染與無相框／載入失敗提醒狀態
function updateFrameEmptyState() {
  const status = frameManager.getStatus();
  const failedFrames = frameManager.getFailedFrames();
  const hasAnyFrame = status === 'ready';
  const noFrameOverlay = document.getElementById('noFrameOverlay');
  const overlayTitle = document.getElementById('noFrameOverlayTitle');
  const overlayBody = document.getElementById('noFrameOverlayBody');
  const captureBtn = document.getElementById('captureBtn');
  const captureBtnLabel = document.getElementById('captureBtnLabel');
  const countdownSec = Math.max(1, Number(EVENT_CONFIG.capture?.countdownSeconds) || 3);

  if (noFrameOverlay) {
    noFrameOverlay.classList.toggle('hidden', hasAnyFrame);
    if (!hasAnyFrame && overlayTitle && overlayBody) {
      if (status === 'loading') {
        overlayTitle.textContent = '⏳ 正在載入活動相框...';
        overlayBody.textContent = '請稍候，相框圖片載入完成後即可開始拍照。';
      } else if (status === 'failed') {
        const failedPaths = failedFrames.map((f) => f.imgSrc).join('、');
        overlayTitle.textContent = '⚠️ 相框圖片載入失敗';
        overlayBody.innerHTML = `找不到設定的相框檔案：<code class="text-amber-200">${failedPaths}</code>，請確認檔名與 <code class="text-pb-accent-light">public/frames/</code> 路徑是否正確。`;
      } else {
        overlayTitle.textContent = '🖼️ 尚未放入活動相框';
        overlayBody.innerHTML = `請先將相框 PNG（橫式／直式皆可）放入 <code class="text-pb-accent-light">public/frames/</code>，並在 <code class="text-pb-accent-light">public/config/event.js</code> 的 <code class="text-pb-accent-light">frames</code> 中設定後即可開始拍照。`;
      }
    }
  }
  if (captureBtn) {
    captureBtn.disabled = !hasAnyFrame;
    captureBtn.classList.toggle('opacity-50', !hasAnyFrame);
    captureBtn.classList.toggle('cursor-not-allowed', !hasAnyFrame);
  }
  if (captureBtnLabel) {
    captureBtnLabel.textContent = hasAnyFrame
      ? `點擊拍照（${countdownSec}秒倒數）`
      : status === 'loading'
        ? '相框載入中...'
        : '請先放入相框後再拍照';
  }
}

function renderFrameSelector() {
  const grid = document.getElementById('frameSelectorGrid');
  const countLabel = document.getElementById('frameCountLabel');
  const status = frameManager.getStatus();
  const validFrames = frameManager.getLoadedFrames();
  const failedFrames = frameManager.getFailedFrames();
  const active = frameManager.getActiveFrame();

  updateFrameEmptyState();

  if (!grid || !countLabel) return;

  if (!validFrames.length) {
    if (status === 'loading') {
      countLabel.textContent = '載入中...';
      grid.innerHTML = `
        <div class="col-span-full rounded-2xl border border-white/10 bg-pb-main/60 px-4 py-4 text-xs text-pb-muted/80 text-center">
          ⏳ 正在載入相框圖片...
        </div>
      `;
    } else if (status === 'failed') {
      countLabel.textContent = '載入失敗';
      const listHtml = failedFrames.map((f) => `<li><code>${f.imgSrc}</code></li>`).join('');
      grid.innerHTML = `
        <div class="col-span-full rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-4 text-xs text-rose-200 leading-relaxed space-y-1.5">
          <p class="font-bold text-rose-300">⚠️ 相框圖片載入失敗</p>
          <p>找不到以下檔案，請檢查 <code class="text-pb-accent-light">public/config/event.js</code> 的路徑與 <code class="text-pb-accent-light">public/frames/</code>：</p>
          <ul class="list-disc list-inside text-[11px] opacity-90">${listHtml}</ul>
        </div>
      `;
    } else {
      countLabel.textContent = '尚未放入相框';
      grid.innerHTML = `
        <div class="col-span-full rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-4 text-xs text-amber-200 leading-relaxed space-y-1.5">
          <p class="font-bold text-amber-300">⚠️ 尚未偵測到活動相框</p>
          <p>請將相框 PNG（支援橫式或直式）放進 <code class="px-1 py-0.5 rounded bg-black/30 text-pb-accent-light">public/frames/</code>，並在 <code class="px-1 py-0.5 rounded bg-black/30 text-pb-accent-light">public/config/event.js</code> 的 <code class="text-pb-accent-light">frames</code> 清單中填入檔案路徑。</p>
        </div>
      `;
    }
    return;
  }

  grid.innerHTML = '';
  countLabel.textContent = `共 ${validFrames.length} 款`;

  validFrames.forEach((frame) => {
    const isSelected = active && frame.id === active.id;
    const btn = document.createElement('button');
    if (isSelected) btn.dataset.selected = 'true';
    btn.className = `group relative rounded-2xl overflow-hidden border-2 transition text-left flex flex-col bg-pb-main cursor-pointer ${
      isSelected
        ? 'border-pb-accent-light ring-2 ring-pb-accent-light/40 scale-[1.02]'
        : 'border-white/10 hover:border-white/30 opacity-85 hover:opacity-100'
    }`;

    const orientationLabel = frame.orientation === 'portrait' ? '直式' : frame.orientation === 'square' ? '方形' : '橫式';

    btn.innerHTML = `
      <div class="relative w-full aspect-[4/3] bg-pb-surface overflow-hidden flex items-center justify-center">
        <img src="${frame.thumbUrl}" alt="${frame.name}" class="w-full h-full object-contain" />
        <span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-pb-deep/80 text-[10px] font-medium text-pb-accent-light border border-white/10">
          ${orientationLabel}
        </span>
      </div>
      <div class="px-2 py-1.5 text-[11px] font-medium truncate w-full ${
        isSelected ? 'bg-pb-accent text-pb-contrast font-bold' : 'text-pb-text'
      }">
        ${frame.name}
      </div>
    `;

    btn.addEventListener('click', () => {
      btn.blur();
      frameManager.selectFrame(frame.id);
      syncCanvasToActiveFrame();
      renderFrameSelector();
    });
    grid.appendChild(btn);
  });
}

function cycleFrameAndRender(step) {
  const next = frameManager.cycleFrame(step);
  if (!next) return;
  syncCanvasToActiveFrame();
  renderFrameSelector();
  document.querySelector('#frameSelectorGrid [data-selected="true"]')
    ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// 8. 攝影機啟動與主渲染迴圈
async function startCamera() {
  const fallbackEl = document.getElementById('cameraFallbackOverlay');
  await initCamera(videoEl, {
    deviceId: state.cameraDeviceId,
    onReady() {
      state.isMockMode = false;
      fallbackEl?.classList.add('hidden');
    },
    onError() {
      fallbackEl?.classList.remove('hidden');
    }
  });
}

let frameCounter = 0;
function renderLoop() {
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  ctx.clearRect(0, 0, w, h);

  drawCameraToCanvas(ctx, videoEl, w, h, {
    isMirror: state.isMirror,
    isMockMode: state.isMockMode,
    theme: EVENT_CONFIG.theme
  });

  frameManager.drawActiveFrame(ctx, w, h);

  frameCounter++;
  if (frameCounter % 15 === 0 && state.hasAudio) {
    motionDetector.check(videoEl, {
      enabled: state.motionEnabled,
      isMockMode: state.isMockMode,
      motionThreshold: state.motionThreshold,
      motionAreaThreshold: state.motionAreaThreshold,
      cooldownSeconds: state.cooldownSeconds,
      onTriggered() {
        audioManager.playWelcome({ force: false });
        if (sensorDot && sensorText) {
          sensorDot.className = 'w-2.5 h-2.5 rounded-full bg-pb-accent-light animate-ping';
          sensorText.textContent = '已感應到訪客 · 語音播放中';
        }
      },
      onIdle() {
        if (sensorDot && sensorText && state.motionEnabled) {
          sensorDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse';
          sensorText.textContent = '語音感應待命中';
        }
      }
    });
  }

  requestAnimationFrame(renderLoop);
}

// 9. 倒數拍照與 QR Code 上傳流程
async function uploadPhotoAndRenderQR(blob, filename) {
  if (state.isUploading) return;
  state.isUploading = true;

  const loadingEl = document.getElementById('qrLoadingState');
  const qrContainer = document.getElementById('qrCodeContainer');
  const errorEl = document.getElementById('qrErrorState');
  const errorTextEl = document.getElementById('qrErrorText');

  loadingEl.classList.remove('hidden');
  qrContainer.classList.add('hidden');
  qrContainer.innerHTML = '';
  errorEl.classList.add('hidden');

  try {
    if (!state.uploadUrl) {
      throw new Error('尚未設定 Vercel 上傳網址（請於正式網址開啟）');
    }
    const shareUrl = await uploadToVercel(blob, filename, state.uploadUrl);
    renderQrCode(qrContainer, shareUrl, EVENT_CONFIG.theme?.qrDark || '#131D17');
    loadingEl.classList.add('hidden');
    qrContainer.classList.remove('hidden');
  } catch (err) {
    console.error('QR Code 生成失敗:', err);
    loadingEl.classList.add('hidden');
    errorTextEl.textContent = state.uploadUrl
      ? '照片上傳失敗，請確認展場網路或點此重試'
      : '本地預覽模式未連線至 Vercel 上傳 API';
    errorEl.classList.remove('hidden');
  } finally {
    state.isUploading = false;
  }
}

function closeResultModal() {
  document.getElementById('resultModal')?.classList.add('hidden');
  if (state.resultAutoCloseTimer) {
    clearTimeout(state.resultAutoCloseTimer);
    state.resultAutoCloseTimer = null;
  }
}

function takeSnapshot() {
  const flash = document.getElementById('flashOverlay');
  if (flash) {
    flash.classList.remove('hidden', 'animate-flash');
    void flash.offsetWidth;
    flash.classList.add('animate-flash');
  }
  audioManager.playShutterSound();

  const imgPreview = document.getElementById('capturedImagePreview');
  const prefix = (EVENT_CONFIG.meta?.filenamePrefix || 'photobooth').replace(/[^a-zA-Z0-9._-]/g, '') || 'photobooth';
  const qrFilename = `${prefix}_${formatLocalTimestamp()}.jpg`;
  const jpegQuality = Number(EVENT_CONFIG.capture?.jpegQuality) || 0.92;

  // 只執行一次 toBlob 同時用於預覽與上傳，避免同步 toDataURL 造成快門微卡頓
  previewCanvas.toBlob(
    (blob) => {
      if (!blob) return;
      if (state.lastPreviewObjectUrl) {
        URL.revokeObjectURL(state.lastPreviewObjectUrl);
      }
      state.lastPreviewObjectUrl = URL.createObjectURL(blob);
      if (imgPreview) imgPreview.src = state.lastPreviewObjectUrl;

      state.lastSnapshotBlob = blob;
      state.lastSnapshotFilename = qrFilename;
      uploadPhotoAndRenderQR(blob, qrFilename);
    },
    'image/jpeg',
    jpegQuality
  );

  const lockSec = Math.max(0, Number(EVENT_CONFIG.capture?.resultLockSeconds) || 3);
  const autoCloseSec = Math.max(5, Number(EVENT_CONFIG.capture?.autoCloseSeconds) || 60);

  setTimeout(() => {
    const resultModal = document.getElementById('resultModal');
    resultModal?.classList.remove('hidden');
    state.resultLockUntil = Date.now() + lockSec * 1000;
    if (state.resultAutoCloseTimer) clearTimeout(state.resultAutoCloseTimer);
    state.resultAutoCloseTimer = setTimeout(() => {
      closeResultModal();
    }, autoCloseSec * 1000);
  }, 280);
}

function startCaptureSequence() {
  if (!frameManager.hasFrames()) {
    showToast('⚠️ 尚未放入相框，請先於 public/frames/ 與 event.js 設定相框');
    return;
  }
  if (state.isCountingDown) return;
  state.isCountingDown = true;

  const countdownOverlay = document.getElementById('countdownOverlay');
  const countdownNumber = document.getElementById('countdownNumber');
  let count = Math.max(1, Number(EVENT_CONFIG.capture?.countdownSeconds) || 3);

  countdownOverlay.classList.remove('hidden');
  countdownNumber.textContent = count;
  countdownNumber.classList.remove('animate-count');
  void countdownNumber.offsetWidth;
  countdownNumber.classList.add('animate-count');

  const timer = setInterval(() => {
    count--;
    if (count > 0) {
      countdownNumber.textContent = count;
      countdownNumber.classList.remove('animate-count');
      void countdownNumber.offsetWidth;
      countdownNumber.classList.add('animate-count');
    } else {
      clearInterval(timer);
      countdownOverlay.classList.add('hidden');
      takeSnapshot();
      state.isCountingDown = false;
    }
  }, 950);
}

// 10. 事件綁定
function bindEvents() {
  document.getElementById('captureBtn')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    startCaptureSequence();
  });

  document.getElementById('toggleMirrorBtn')?.addEventListener('click', (e) => {
    state.isMirror = !state.isMirror;
    const label = e.currentTarget.querySelector('span');
    if (label) label.textContent = `鏡像：${state.isMirror ? '開啟' : '關閉'}`;
  });

  replayVoiceBtn?.addEventListener('click', () => {
    const played = audioManager.playWelcome({
      force: true,
      onBlocked() {
        showToast('瀏覽器阻擋自動播音，請先點擊畫面任意處');
      }
    });
    if (played) showToast('正在播放迎賓語音...');
  });

  const fullscreenBtn = document.getElementById('toggleFullscreenBtn');
  if (fullscreenBtn) {
    const updateFullscreenLabel = () => {
      const span = fullscreenBtn.querySelector('span');
      if (span) span.textContent = document.fullscreenElement ? '退出全螢幕' : '全螢幕';
    };
    fullscreenBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_) {
        showToast('瀏覽器不支援全螢幕切換');
      }
      updateFullscreenLabel();
    });
    document.addEventListener('fullscreenchange', updateFullscreenLabel);
  }

  document.getElementById('retryCameraBtn')?.addEventListener('click', startCamera);
  document.getElementById('enableMockModeBtn')?.addEventListener('click', () => {
    state.isMockMode = true;
    document.getElementById('cameraFallbackOverlay')?.classList.add('hidden');
    showToast('已進入模擬預覽模式');
  });

  document.getElementById('closeResultModalBtn')?.addEventListener('click', closeResultModal);
  document.getElementById('retakeBtn')?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    closeResultModal();
  });

  document.getElementById('retryQrBtn')?.addEventListener('click', () => {
    if (state.lastSnapshotBlob) {
      uploadPhotoAndRenderQR(state.lastSnapshotBlob, state.lastSnapshotFilename);
    }
  });

  document.addEventListener('keydown', (e) => {
    const rawAction = getClickerRawAction(e);
    const intent = resolveClickerIntent(rawAction, state.twoKeyClickerMode);
    if (!intent) return;

    e.preventDefault();
    if (e.repeat || state.isCountingDown) return;

    const modalEl = document.getElementById('resultModal');
    const modalVisible = Boolean(modalEl && !modalEl.classList.contains('hidden'));

    if (modalVisible) {
      if (intent === 'shoot' && Date.now() >= state.resultLockUntil) {
        closeResultModal();
      }
      return;
    }

    if (intent === 'prev') {
      cycleFrameAndRender(-1);
    } else if (intent === 'next') {
      cycleFrameAndRender(1);
    } else if (intent === 'shoot') {
      startCaptureSequence();
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === SETTINGS_STORAGE_KEY || e.key === LEGACY_TWO_KEY_STORAGE_KEY) {
      applyBackstageSettings({ restartCameraOnChange: true });
    }
  });
}

// 11. 初始化啟動
async function bootstrap() {
  applyEventMetaToUI();
  bindEvents();
  syncCanvasToActiveFrame();
  renderFrameSelector();

  state.hasAudio = await audioManager.init();
  applyBackstageSettings();

  startCamera();
  requestAnimationFrame(renderLoop);
}

bootstrap();
