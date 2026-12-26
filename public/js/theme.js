/**
 * 主題配色模組：將 EVENT_CONFIG.theme 注入 :root CSS 變數，
 * 讓主頁、手機下載頁與後台共享同一組配色與透明度支援。
 */

function hexToRgbTriplet(hex, fallback = '30 45 36') {
  if (typeof hex !== 'string') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  const full = cleaned.length === 3
    ? cleaned.split('').map((ch) => ch + ch).join('')
    : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r} ${g} ${b}`;
}

export function applyTheme(theme = {}) {
  const root = document.documentElement;
  const entries = {
    'bg-deep': theme.bgDeep || '#131D17',
    'bg-main': theme.bgMain || '#1E2D24',
    'bg-surface': theme.bgSurface || '#2A3F33',
    'bg-surface-hover': theme.bgSurfaceHover || '#3B5646',
    'text-light': theme.textLight || '#FDFBF7',
    'text-main': theme.textMain || '#FAF7F2',
    'text-muted': theme.textMuted || '#F0EAE0',
    'accent': theme.accent || '#C89B54',
    'accent-light': theme.accentLight || '#DFB673',
    'accent-dark': theme.accentDark || '#A87D3A',
    'accent-contrast': theme.accentContrast || '#131D17'
  };

  for (const [token, hex] of Object.entries(entries)) {
    root.style.setProperty(`--pb-${token}`, hex);
    root.style.setProperty(`--pb-${token}-rgb`, hexToRgbTriplet(hex));
  }
}
