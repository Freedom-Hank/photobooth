/**
 * 攝影機與畫面合成模組：
 * - 支援指定 deviceId 切換鏡頭（例如區分筆電內建鏡頭與 Insta360 等外接鏡頭）
 * - 自動依據目前畫布比例（橫式 4:3 / 16:9 或直式 3:4 / 9:16）置中裁切填滿鏡頭畫面
 * - 提供無鏡頭時的模擬預覽背景
 */

export function stopCameraStream(videoEl) {
  if (!videoEl || !videoEl.srcObject) return;
  const tracks = videoEl.srcObject.getTracks?.() || [];
  tracks.forEach((track) => track.stop());
  videoEl.srcObject = null;
}

export async function listVideoDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === 'videoinput');
}

export async function initCamera(videoEl, { deviceId = '', onReady, onError } = {}) {
  try {
    stopCameraStream(videoEl);

    const baseVideo = {
      width: { ideal: 1280 },
      height: { ideal: 960 }
    };

    const constraints = {
      video: deviceId
        ? { ...baseVideo, deviceId: { exact: deviceId } }
        : { ...baseVideo, facingMode: 'user' },
      audio: false
    };

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (firstErr) {
      // 若指定的 deviceId 已拔除或找不到，自動退回預設鏡頭
      if (deviceId) {
        console.warn('指定鏡頭無法使用，已自動退回預設鏡頭:', firstErr);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...baseVideo, facingMode: 'user' },
          audio: false
        });
      } else {
        throw firstErr;
      }
    }

    videoEl.srcObject = stream;
    await videoEl.play();

    const activeTrack = stream.getVideoTracks()[0];
    const activeDeviceId = activeTrack?.getSettings?.().deviceId || '';
    if (typeof onReady === 'function') onReady(activeDeviceId);
    return true;
  } catch (err) {
    console.warn('無法取得攝影機:', err);
    if (typeof onError === 'function') onError(err);
    return false;
  }
}

export function drawMockBackground(ctx, w, h, theme = {}) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, theme.bgSurface || '#2A3F33');
  grad.addColorStop(0.5, theme.bgSurfaceHover || '#3B5646');
  grad.addColorStop(1, theme.bgMain || '#1E2D24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(223, 182, 115, 0.14)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.42, Math.min(w, h) * 0.24, 0, Math.PI * 2);
  ctx.fill();

  const fontSize = Math.max(20, Math.round(Math.min(w, h) * 0.03));
  ctx.fillStyle = 'rgba(250, 247, 242, 0.78)';
  ctx.font = `bold ${fontSize}px "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('📷 模擬預覽模式', w / 2, h * 0.44);

  ctx.fillStyle = 'rgba(240, 234, 224, 0.65)';
  ctx.font = `500 ${Math.round(fontSize * 0.72)}px "Noto Sans TC", sans-serif`;
  ctx.fillText('接上視訊鏡頭即可顯示即時畫面', w / 2, h * 0.44 + fontSize * 1.6);
}

export function drawCameraToCanvas(ctx, videoEl, canvasW, canvasH, { isMirror = true, isMockMode = false, theme = {} } = {}) {
  if (!isMockMode && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
    ctx.save();
    if (isMirror) {
      ctx.translate(canvasW, 0);
      ctx.scale(-1, 1);
    }

    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const targetRatio = canvasW / canvasH;
    const videoRatio = vw / vh;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    // 置中裁切填滿（object-cover），支援任何直式或橫式畫布
    if (videoRatio > targetRatio) {
      sw = vh * targetRatio;
      sx = (vw - sw) / 2;
    } else {
      sh = vw / targetRatio;
      sy = (vh - sh) / 2;
    }

    ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, canvasW, canvasH);
    ctx.restore();
  } else {
    drawMockBackground(ctx, canvasW, canvasH, theme);
  }
}
