/**
 * 照片上傳至 Vercel Blob 與 QR Code 渲染模組。
 */

export function resolveUploadUrl(configuredUrl = '') {
  const trimmed = String(configuredUrl || '').trim();
  if (trimmed) return trimmed;

  const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  return isHttp && !isLocalhost ? '/api/upload' : '';
}

export async function uploadToVercel(blob, filename, endpointUrl) {
  const sep = endpointUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${endpointUrl}${sep}filename=${encodeURIComponent(filename)}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'image/jpeg' },
    body: blob
  });
  if (!res.ok) {
    throw new Error(`Vercel 上傳失敗 (${res.status})`);
  }
  const json = await res.json();
  if (json.status !== 'success' || !(json.pageUrl || json.imageUrl)) {
    throw new Error(json.message || 'Vercel 回傳格式異常');
  }
  return json.pageUrl || json.imageUrl;
}

export function renderQrCode(containerEl, text, darkColor = '#131D17') {
  if (typeof window.QRCode === 'undefined') {
    throw new Error('QR Code 元件尚未載入，請確認網路連線');
  }
  containerEl.innerHTML = '';
  new window.QRCode(containerEl, {
    text,
    width: 168,
    height: 168,
    colorDark: darkColor,
    colorLight: '#FFFFFF',
    correctLevel: window.QRCode.CorrectLevel.M
  });
}
