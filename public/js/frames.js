/**
 * 相框管理模組：
 * - 支援從 public/frames/ 載入任意比例的橫式／直式 PNG 相框
 * - 自動偵測每張相框的實際長寬比，並計算最適合的輸出畫布尺寸
 * - 區分「尚未設定相框」、「載入中」與「路徑載入失敗」狀態，避免未載入完成就誤拍照
 */

function toEven(n) {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function computeCanvasSize(naturalW, naturalH, maxEdge = 1600) {
  if (!naturalW || !naturalH) {
    return { width: 1280, height: 960, orientation: 'landscape' };
  }
  const longest = Math.max(naturalW, naturalH);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const width = toEven(naturalW * scale);
  const height = toEven(naturalH * scale);
  const orientation = height > width ? 'portrait' : width === height ? 'square' : 'landscape';
  return { width, height, orientation };
}

export function createFrameManager(eventConfig, { onFrameUpdated } = {}) {
  const defaultWidth = eventConfig.canvas?.defaultWidth || 1280;
  const defaultHeight = eventConfig.canvas?.defaultHeight || 960;
  const maxEdge = eventConfig.canvas?.maxEdge || 1600;
  const configuredFrames = Array.isArray(eventConfig.frames)
    ? eventConfig.frames.filter((item) => item && item.src)
    : [];

  const frames = configuredFrames.map((item, idx) => {
    const img = new Image();
    const frameObj = {
      id: item.id ? String(item.id) : `frame-${idx + 1}`,
      name: item.name || `相框 ${idx + 1}`,
      type: 'image',
      imgSrc: item.src,
      imgElement: img,
      thumbUrl: item.src,
      width: item.width || defaultWidth,
      height: item.height || defaultHeight,
      orientation: (item.height || defaultHeight) > (item.width || defaultWidth) ? 'portrait' : 'landscape',
      loaded: false,
      failed: false
    };

    img.onload = () => {
      frameObj.loaded = true;
      frameObj.failed = false;
      if (!item.width || !item.height) {
        const sized = computeCanvasSize(img.naturalWidth, img.naturalHeight, maxEdge);
        frameObj.width = sized.width;
        frameObj.height = sized.height;
        frameObj.orientation = sized.orientation;
      }
      if (typeof onFrameUpdated === 'function') {
        onFrameUpdated(frameObj);
      }
    };

    img.onerror = () => {
      frameObj.loaded = false;
      frameObj.failed = true;
      console.warn(`相框圖片載入失敗: ${item.src}`);
      if (typeof onFrameUpdated === 'function') {
        onFrameUpdated(frameObj);
      }
    };

    img.src = item.src;
    return frameObj;
  });

  let selectedFrameId = frames[0]?.id || '';

  function getFrames() {
    return frames;
  }

  function getLoadedFrames() {
    return frames.filter((f) => f.loaded && !f.failed);
  }

  function getFailedFrames() {
    return frames.filter((f) => f.failed);
  }

  function getPendingFrames() {
    return frames.filter((f) => !f.loaded && !f.failed);
  }

  function getStatus() {
    if (frames.length === 0) return 'empty';
    if (getLoadedFrames().length > 0) return 'ready';
    if (getPendingFrames().length > 0) return 'loading';
    return 'failed';
  }

  function hasFrames() {
    return getLoadedFrames().length > 0;
  }

  function getActiveFrame() {
    const valid = getLoadedFrames();
    if (!valid.length) return null;
    return valid.find((f) => f.id === selectedFrameId) || valid[0];
  }

  function selectFrame(id) {
    const found = getLoadedFrames().find((f) => f.id === id);
    if (!found) return null;
    selectedFrameId = found.id;
    return found;
  }

  function cycleFrame(step) {
    const valid = getLoadedFrames();
    if (!valid.length) return null;
    const idx = valid.findIndex((f) => f.id === selectedFrameId);
    const currentIdx = idx >= 0 ? idx : 0;
    const nextIdx = (currentIdx + step + valid.length) % valid.length;
    selectedFrameId = valid[nextIdx].id;
    return valid[nextIdx];
  }

  function drawActiveFrame(ctx, canvasW, canvasH) {
    const active = getActiveFrame();
    if (!active) return;
    if (
      active.imgElement &&
      active.imgElement.complete &&
      active.imgElement.naturalWidth > 0
    ) {
      ctx.drawImage(active.imgElement, 0, 0, canvasW, canvasH);
    }
  }

  return {
    getFrames,
    getLoadedFrames,
    getFailedFrames,
    getStatus,
    hasFrames,
    getActiveFrame,
    selectFrame,
    cycleFrame,
    drawActiveFrame
  };
}
