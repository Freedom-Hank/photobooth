/**
 * 手機掃碼下載頁控制器 (public/p.html)
 * 讀取 EVENT_CONFIG.downloadPage 與 EVENT_CONFIG.theme，換活動免改 HTML。
 */

import { EVENT_CONFIG } from '../config/event.js';
import { applyTheme } from './theme.js';

applyTheme(EVENT_CONFIG.theme);

const cfg = EVENT_CONFIG.downloadPage || {};
const meta = EVENT_CONFIG.meta || {};

document.title = cfg.pageTitle || `${meta.title || '活動互動拍貼機'}｜你的專屬紀念照`;

const badgeEmojiEl = document.getElementById('dlBadgeEmoji');
const badgeTextEl = document.getElementById('dlBadgeText');
const headingEl = document.getElementById('dlHeading');
const subtitleEl = document.getElementById('dlSubtitle');
const downloadBtnText = document.getElementById('downloadBtnText');
const footerEl = document.getElementById('dlFooter');

if (badgeEmojiEl) badgeEmojiEl.textContent = cfg.badgeEmoji || '✨';
if (badgeTextEl) badgeTextEl.textContent = cfg.badgeText || meta.title || '活動紀念照';
if (headingEl) headingEl.textContent = cfg.heading || '你的專屬活動紀念照';
if (subtitleEl) subtitleEl.textContent = cfg.subtitle || '感謝參與！點擊下方按鈕或長按照片即可存入相簿';
if (downloadBtnText) downloadBtnText.textContent = cfg.downloadButtonText || '儲存紀念照到手機';
if (footerEl) footerEl.textContent = cfg.footerText || meta.badge || 'EVENT PHOTOBOOTH';

const params = new URLSearchParams(window.location.search);
const rawUrl = params.get('img') || '';

function isAllowedImageUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // 僅允許 Vercel Blob 公開網域或同網域圖片，防止嵌入任意外部圖片
    return (
      host === window.location.hostname.toLowerCase() ||
      host.endsWith('.public.blob.vercel-storage.com') ||
      host.endsWith('.blob.vercel-storage.com')
    );
  } catch (_) {
    return false;
  }
}

const safeUrl = isAllowedImageUrl(rawUrl) ? new URL(rawUrl).toString() : '';

const imgEl = document.getElementById('photoImg');
const loadingEl = document.getElementById('imgLoading');
const errorEl = document.getElementById('errorBox');
const downloadBtn = document.getElementById('downloadBtn');
const iosHint = document.getElementById('iosHint');

if (!safeUrl) {
  document.getElementById('photoCard')?.classList.add('hidden');
  errorEl?.classList.remove('hidden');
} else {
  imgEl.onload = () => {
    loadingEl?.classList.add('hidden');
    imgEl.classList.remove('hidden');
    downloadBtn?.classList.remove('hidden');
    iosHint?.classList.remove('hidden');
  };

  imgEl.onerror = () => {
    document.getElementById('photoCard')?.classList.add('hidden');
    errorEl?.classList.remove('hidden');
  };

  imgEl.src = safeUrl;

  const defaultBtnLabel = cfg.downloadButtonText || '儲存紀念照到手機';
  const filename = cfg.downloadFilename || '活動紀念照.jpg';
  const shareTitle = cfg.shareTitle || meta.title || '活動紀念照';

  downloadBtn?.addEventListener('click', async () => {
    downloadBtn.disabled = true;
    if (downloadBtnText) downloadBtnText.textContent = '準備下載中...';
    try {
      const res = await fetch(safeUrl);
      if (!res.ok) throw new Error('Fetch failed');
      const blob = await res.blob();

      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS && navigator.canShare) {
        const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: shareTitle });
          if (downloadBtnText) downloadBtnText.textContent = defaultBtnLabel;
          downloadBtn.disabled = false;
          return;
        }
      }

      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 2000);

      if (downloadBtnText) downloadBtnText.textContent = '✓ 已開始下載！';
      setTimeout(() => {
        if (downloadBtnText) downloadBtnText.textContent = defaultBtnLabel;
        downloadBtn.disabled = false;
      }, 2200);
    } catch (_) {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
      if (downloadBtnText) downloadBtnText.textContent = defaultBtnLabel;
      downloadBtn.disabled = false;
    }
  });
}
