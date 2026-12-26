/**
 * 共用設定模組：統一管理 /backstage 與主頁之間的 localStorage 設定同步。
 */

export const SETTINGS_STORAGE_KEY = 'photobooth_settings_v1';
export const LEGACY_TWO_KEY_STORAGE_KEY = 'photobooth_two_key_mode';

export const DEFAULT_SETTINGS = {
  motionEnabled: true,
  motionSensitivity: 30,
  cooldownSeconds: 20,
  twoKeyClickerMode: false,
  cameraDeviceId: ''
};

export function loadSettings() {
  const legacyTwoKey = localStorage.getItem(LEGACY_TWO_KEY_STORAGE_KEY) === 'true';
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS, twoKeyClickerMode: legacyTwoKey };
    }
    const parsed = JSON.parse(raw) || {};
    return {
      motionEnabled: parsed.motionEnabled !== undefined ? Boolean(parsed.motionEnabled) : DEFAULT_SETTINGS.motionEnabled,
      motionSensitivity: typeof parsed.motionSensitivity === 'number' ? parsed.motionSensitivity : DEFAULT_SETTINGS.motionSensitivity,
      cooldownSeconds: typeof parsed.cooldownSeconds === 'number' ? parsed.cooldownSeconds : DEFAULT_SETTINGS.cooldownSeconds,
      twoKeyClickerMode: parsed.twoKeyClickerMode !== undefined ? Boolean(parsed.twoKeyClickerMode) : legacyTwoKey,
      cameraDeviceId: typeof parsed.cameraDeviceId === 'string' ? parsed.cameraDeviceId : ''
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS, twoKeyClickerMode: legacyTwoKey };
  }
}

export function saveSettings(settings) {
  const normalized = {
    motionEnabled: Boolean(settings.motionEnabled),
    motionSensitivity: Number(settings.motionSensitivity) || DEFAULT_SETTINGS.motionSensitivity,
    cooldownSeconds: Number(settings.cooldownSeconds) || DEFAULT_SETTINGS.cooldownSeconds,
    twoKeyClickerMode: Boolean(settings.twoKeyClickerMode),
    cameraDeviceId: typeof settings.cameraDeviceId === 'string' ? settings.cameraDeviceId : ''
  };
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  localStorage.setItem(LEGACY_TWO_KEY_STORAGE_KEY, String(normalized.twoKeyClickerMode));
  return normalized;
}

export function computeMotionThresholds(sensitivity = 30) {
  const t = Math.max(0, Math.min(1, (sensitivity - 15) / 45));
  // 靈敏度 15(低)→60(高)：像素色差門檻 38→14，中央區域變動面積門檻 6%→1.5%
  return {
    motionThreshold: Math.round(38 - t * 24),
    motionAreaThreshold: 0.06 - t * 0.045
  };
}
