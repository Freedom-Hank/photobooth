/**
 * 團隊後台控制器 (public/backstage.html)
 * 包含：鏡頭動態感應設定、翻頁器模式與測試、以及一鍵手動批次同步至 Google Drive。
 */

import { EVENT_CONFIG } from '../config/event.js';
import { applyTheme } from './theme.js';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings.js';
import { getClickerRawAction, resolveClickerIntent, getIntentLabel } from './clicker.js';

applyTheme(EVENT_CONFIG.theme);

const eventTitle = EVENT_CONFIG.meta?.title || '活動互動拍貼機';
document.title = `團隊後台設定｜${eventTitle}`;
const subtitleEl = document.getElementById('backstageSubtitle');
if (subtitleEl) {
  subtitleEl.textContent = `${eventTitle} · 修改後會自動儲存並即時同步至同電腦的拍貼機分頁`;
}

// 1. 感應與翻頁器設定
let settings = loadSettings();

const motionToggle = document.getElementById('motionToggle');
const motionSensitivity = document.getElementById('motionSensitivity');
const sensitivityVal = document.getElementById('sensitivityVal');
const motionCooldown = document.getElementById('motionCooldown');
const cooldownVal = document.getElementById('cooldownVal');
const twoKeyToggle = document.getElementById('twoKeyClickerToggle');
const syncStatusText = document.getElementById('syncStatusText');
const testOutput = document.getElementById('clickerKeyTestOutput');

function renderUI() {
  motionToggle.checked = Boolean(settings.motionEnabled);
  motionSensitivity.value = settings.motionSensitivity;
  sensitivityVal.textContent =
    settings.motionSensitivity >= 45 ? '高' : settings.motionSensitivity >= 30 ? '中' : '低';
  motionCooldown.value = settings.cooldownSeconds;
  cooldownVal.textContent = settings.cooldownSeconds;
  twoKeyToggle.checked = Boolean(settings.twoKeyClickerMode);
}

function persist(label) {
  settings = saveSettings(settings);
  const now = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  syncStatusText.textContent = `✓ ${label}（${now} 已儲存並同步至拍貼機）`;
}

motionToggle.addEventListener('change', (e) => {
  settings.motionEnabled = e.target.checked;
  persist(settings.motionEnabled ? '已開啟鏡頭自動感應' : '已關閉鏡頭自動感應');
});

motionSensitivity.addEventListener('input', (e) => {
  settings.motionSensitivity = parseInt(e.target.value, 10);
  renderUI();
  persist('已更新偵測靈敏度');
});

motionCooldown.addEventListener('input', (e) => {
  settings.cooldownSeconds = parseInt(e.target.value, 10);
  renderUI();
  persist('已更新冷卻時間');
});

twoKeyToggle.addEventListener('change', (e) => {
  settings.twoKeyClickerMode = e.target.checked;
  persist(settings.twoKeyClickerMode ? '已切換為兩鍵翻頁器模式' : '已切換為三鍵翻頁器模式');
});

document.getElementById('resetDefaultsBtn')?.addEventListener('click', () => {
  settings = { ...DEFAULT_SETTINGS };
  renderUI();
  persist('已恢復預設設定');
});

// 翻頁器按鍵測試（輸入框聚焦時不攔截，方便輸入 CRON_SECRET）
document.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  const rawAction = getClickerRawAction(e);
  const intent = resolveClickerIntent(rawAction, settings.twoKeyClickerMode);
  const keyDesc = e.code || e.key || 'Unknown';
  const status = intent ? `✓ 對應：${getIntentLabel(intent)}` : '⚠️ 未在支援清單內';
  testOutput.textContent = `收到按鍵：${keyDesc}（${status}）`;
});

renderUI();

// 2. 手動一鍵批次同步至 Google Drive
const SECRET_SESSION_KEY = 'photobooth_cron_secret_session';
const secretInput = document.getElementById('cronSecretInput');
const rememberSecretToggle = document.getElementById('rememberSecretToggle');
const ignoreRetentionToggle = document.getElementById('ignoreRetentionToggle');
const startSyncBtn = document.getElementById('startSyncBtn');
const stopSyncBtn = document.getElementById('stopSyncBtn');
const driveSyncLog = document.getElementById('driveSyncLog');

const savedSecret = sessionStorage.getItem(SECRET_SESSION_KEY);
if (savedSecret && secretInput) {
  secretInput.value = savedSecret;
  if (rememberSecretToggle) rememberSecretToggle.checked = true;
}

let isSyncing = false;
let shouldStopSync = false;

function setSyncLog(text, tone = 'info') {
  if (!driveSyncLog) return;
  const toneClasses = {
    info: 'text-pb-text',
    success: 'text-emerald-400',
    warn: 'text-pb-accent-light',
    error: 'text-rose-300'
  };
  driveSyncLog.className = `text-xs sm:text-sm font-mono whitespace-pre-line leading-relaxed ${toneClasses[tone] || toneClasses.info}`;
  driveSyncLog.textContent = text;
}

function setSyncButtonsBusy(busy) {
  if (startSyncBtn) {
    startSyncBtn.disabled = busy;
    startSyncBtn.textContent = busy ? '同步搬移中...' : '立即搬移至 Google Drive';
  }
  if (stopSyncBtn) {
    stopSyncBtn.classList.toggle('hidden', !busy);
  }
}

stopSyncBtn?.addEventListener('click', () => {
  shouldStopSync = true;
  setSyncLog('正在等待當前批次完成後停止...', 'warn');
});

startSyncBtn?.addEventListener('click', async () => {
  if (isSyncing) return;
  const secret = (secretInput?.value || '').trim();
  if (!secret) {
    setSyncLog('⚠️ 請先輸入 Vercel 環境變數中的 CRON_SECRET 密碼。', 'error');
    secretInput?.focus();
    return;
  }

  if (rememberSecretToggle?.checked) {
    sessionStorage.setItem(SECRET_SESSION_KEY, secret);
  } else {
    sessionStorage.removeItem(SECRET_SESSION_KEY);
  }

  const endpointBase = (EVENT_CONFIG.api?.syncDriveUrl || '/api/sync-drive').trim();
  const ignoreRetention = Boolean(ignoreRetentionToggle?.checked);
  const sep = endpointBase.includes('?') ? '&' : '?';
  const endpoint = ignoreRetention ? `${endpointBase}${sep}ignoreRetention=true` : endpointBase;

  isSyncing = true;
  shouldStopSync = false;
  setSyncButtonsBusy(true);

  let round = 0;
  let totalSynced = 0;
  let totalFailed = 0;
  const MAX_ROUNDS = 40;

  try {
    while (round < MAX_ROUNDS && !shouldStopSync) {
      round++;
      setSyncLog(`⏳ 第 ${round} 批搬移中...（目前累計已搬移 ${totalSynced} 張）`, 'warn');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json'
        }
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = res.status === 401
          ? '密碼驗證失敗（401），請確認 CRON_SECRET 是否與 Vercel 環境變數一致。'
          : payload.message || `伺服器回傳錯誤 (${res.status})`;
        setSyncLog(`❌ ${msg}`, 'error');
        return;
      }

      const syncedNow = Number(payload.syncedCount) || 0;
      const failedNow = Number(payload.failedCount) || 0;
      const remaining = Number(payload.remainingEligible) || 0;
      const totalInBlob = Number(payload.totalInBlob) || 0;

      totalSynced += syncedNow;
      totalFailed += failedNow;

      if (remaining <= 0 || syncedNow === 0) {
        const summaryLines = [
          `✓ 同步完成！共執行 ${round} 批，成功搬移 ${totalSynced} 張照片至 Google Drive。`
        ];
        if (totalFailed > 0) {
          summaryLines.push(`⚠️ 有 ${totalFailed} 張處理失敗（仍保留在 Vercel Blob 中，可稍後重試）。`);
        }
        const stillInBlob = Math.max(0, totalInBlob - syncedNow);
        if (stillInBlob > 0 && !ignoreRetention) {
          summaryLines.push(`ℹ️ 尚有約 ${stillInBlob} 張未超過 30 分鐘保留期；若活動已結束，可勾選「包含最新照片」立即搬完。`);
        }
        setSyncLog(summaryLines.join('\n'), totalFailed > 0 ? 'warn' : 'success');
        return;
      }

      setSyncLog(
        `⏳ 第 ${round} 批完成（本批 ${syncedNow} 張，累計 ${totalSynced} 張，剩餘約 ${remaining} 張）...`,
        'info'
      );
    }

    if (shouldStopSync) {
      setSyncLog(`⏹ 已手動中止同步。目前已成功搬移 ${totalSynced} 張照片。`, 'warn');
    } else {
      setSyncLog(`ℹ️ 已完成 ${MAX_ROUNDS} 批（累計搬移 ${totalSynced} 張），若仍有剩餘照片請再點一次繼續。`, 'warn');
    }
  } catch (err) {
    setSyncLog(`❌ 連線失敗：${err?.message || '請確認是否在 Vercel 正式網址操作'}`, 'error');
  } finally {
    isSyncing = false;
    shouldStopSync = false;
    setSyncButtonsBusy(false);
  }
});
