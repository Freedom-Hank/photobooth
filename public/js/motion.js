/**
 * 輕量動態偵測模組：鎖定畫面中央 60% × 70% 區域（適配超廣角鏡頭）
 * 偵測到訪客走近時回呼觸發迎賓語音。
 */

export function createMotionDetector() {
  const motionCanvas = document.createElement('canvas');
  motionCanvas.width = 96;
  motionCanvas.height = 72;
  const motionCtx = motionCanvas.getContext('2d', { willReadFrequently: true });

  let prevMotionFrame = null;
  let lastTriggeredTime = 0;

  function reset() {
    prevMotionFrame = null;
  }

  function check(videoEl, options) {
    const {
      enabled,
      isMockMode,
      motionThreshold = 30,
      motionAreaThreshold = 0.035,
      cooldownSeconds = 20,
      onTriggered,
      onIdle
    } = options;

    if (!enabled || isMockMode || !videoEl || videoEl.readyState < 2) return;

    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh) return;

    const roiX = vw * 0.2;
    const roiY = vh * 0.15;
    const roiW = vw * 0.6;
    const roiH = vh * 0.7;

    motionCtx.drawImage(videoEl, roiX, roiY, roiW, roiH, 0, 0, motionCanvas.width, motionCanvas.height);
    const currData = motionCtx.getImageData(0, 0, motionCanvas.width, motionCanvas.height).data;

    if (prevMotionFrame) {
      let diffPixels = 0;
      const totalPixels = motionCanvas.width * motionCanvas.height;
      for (let i = 0; i < currData.length; i += 4) {
        const colorDiff = Math.max(
          Math.abs(currData[i] - prevMotionFrame[i]),
          Math.abs(currData[i + 1] - prevMotionFrame[i + 1]),
          Math.abs(currData[i + 2] - prevMotionFrame[i + 2])
        );
        if (colorDiff > motionThreshold) {
          diffPixels++;
        }
      }

      const motionRatio = diffPixels / totalPixels;
      const now = Date.now();

      if (motionRatio > motionAreaThreshold) {
        if (now - lastTriggeredTime > cooldownSeconds * 1000) {
          lastTriggeredTime = now;
          if (typeof onTriggered === 'function') onTriggered();
        }
      } else if (now - lastTriggeredTime > 4000) {
        if (typeof onIdle === 'function') onIdle();
      }
    }

    prevMotionFrame = new Uint8ClampedArray(currData);
  }

  return { check, reset };
}
