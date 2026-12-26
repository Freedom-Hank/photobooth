/**
 * 共用 Tailwind CDN 主題設定（對應 theme.js 注入的 --pb-* CSS 變數）
 */
window.tailwind = window.tailwind || {};
window.tailwind.config = {
  theme: {
    extend: {
      colors: {
        pb: {
          deep: 'rgb(var(--pb-bg-deep-rgb, 19 29 23) / <alpha-value>)',
          main: 'rgb(var(--pb-bg-main-rgb, 30 45 36) / <alpha-value>)',
          surface: 'rgb(var(--pb-bg-surface-rgb, 42 63 51) / <alpha-value>)',
          hover: 'rgb(var(--pb-bg-surface-hover-rgb, 59 86 70) / <alpha-value>)',
          light: 'rgb(var(--pb-text-light-rgb, 253 251 247) / <alpha-value>)',
          text: 'rgb(var(--pb-text-main-rgb, 250 247 242) / <alpha-value>)',
          muted: 'rgb(var(--pb-text-muted-rgb, 240 234 224) / <alpha-value>)',
          accent: 'rgb(var(--pb-accent-rgb, 200 155 84) / <alpha-value>)',
          'accent-light': 'rgb(var(--pb-accent-light-rgb, 223 182 115) / <alpha-value>)',
          'accent-dark': 'rgb(var(--pb-accent-dark-rgb, 168 125 58) / <alpha-value>)',
          contrast: 'rgb(var(--pb-accent-contrast-rgb, 19 29 23) / <alpha-value>)'
        }
      },
      fontFamily: {
        sans: ['"Noto Sans TC"', 'sans-serif'],
        serif: ['"Noto Serif TC"', 'serif']
      }
    }
  }
};
