/**
 * 藍牙翻頁器與鍵盤統一按鍵對應模組（主頁與後台共用）。
 */

export const CLICKER_KEYMAP = {
  prev: ['PageUp', 'ArrowLeft', 'ArrowUp'],
  next: ['PageDown', 'ArrowRight', 'ArrowDown'],
  shoot: ['Enter', 'NumpadEnter', 'Space', 'F5', 'KeyB', 'Period']
};

export function getClickerRawAction(event) {
  for (const [action, codes] of Object.entries(CLICKER_KEYMAP)) {
    if (codes.includes(event.code) || codes.includes(event.key)) {
      return action;
    }
  }
  if (event.key === 'b' || event.key === 'B' || event.key === '.') {
    return 'shoot';
  }
  return null;
}

export function resolveClickerIntent(rawAction, twoKeyClickerMode = false) {
  if (!rawAction) return null;
  if (twoKeyClickerMode) {
    return rawAction === 'next' ? 'next' : 'shoot';
  }
  return rawAction;
}

export function getIntentLabel(intent) {
  if (intent === 'prev') return '上一個相框';
  if (intent === 'next') return '下一個相框';
  if (intent === 'shoot') return '拍照 / 關閉結果畫面';
  return '未對應';
}
