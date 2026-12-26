/**
 * ============================================================================
 * ⭐ 活動互動拍貼機 — 單一活動設定檔 (EVENT_CONFIG)
 * ============================================================================
 * 未來舉辦新活動時，只需要修改這個檔案，並將素材放到對應資料夾：
 *   - 相框 PNG：放入 public/frames/，並在下方 frames 陣列填入路徑
 *   - 迎賓音檔：放入 public/audio/，並在下方 audio.files 陣列填入路徑
 *
 * 修改後，拍貼機主頁 (index.html)、手機下載頁 (p.html)、團隊後台 (backstage.html)
 * 都會自動套用新的文字、配色、相框與音檔設定。
 * ============================================================================
 */

export const EVENT_CONFIG = {
  // 1. 活動基本資訊與品牌文案
  meta: {
    pageTitle: '活動互動拍貼機',
    title: '活動互動拍貼機',
    badge: 'EVENT PHOTOBOOTH',
    subtitle: '挑選喜歡的相框，留下你的專屬紀念時刻！',
    // Logo 可填 Emoji，或填入圖片路徑（例如 'assets/logo.png'）
    logoEmoji: '📸',
    logoImageUrl: '',
    // 上傳至 Vercel Blob 與 Google Drive 的檔名前綴（建議用英文或數字）
    filenamePrefix: 'photobooth'
  },

  // 2. 全站主題配色（改這裡即可同時換掉主頁、手機下載頁、後台的配色）
  theme: {
    bgDeep: '#131D17',       // 最深底色（導覽列、Modal 底）
    bgMain: '#1E2D24',       // 主背景色
    bgSurface: '#2A3F33',    // 卡片／按鈕底色
    bgSurfaceHover: '#3B5646',
    textLight: '#FDFBF7',    // 最亮標題字色
    textMain: '#FAF7F2',     // 主要文字色
    textMuted: '#F0EAE0',    // 次要說明字色
    accent: '#C89B54',       // 主強調色（按鈕、框線）
    accentLight: '#DFB673',  // 亮強調色（標籤、Icon）
    accentDark: '#A87D3A',   // 深強調色
    accentContrast: '#131D17', // 強調色按鈕上的文字顏色
    qrDark: '#131D17'        // QR Code 前景色
  },

  // 3. 畫布與相框設定（自動支援橫式與直式相框混用！）
  canvas: {
    defaultWidth: 1280,
    defaultHeight: 960,
    // 輸出照片最長邊解析度上限（兼顧畫質與上傳速度，建議 1280 ~ 1920）
    maxEdge: 1600
  },

  // 活動相框清單：將 PNG 放進 public/frames/ 後填入下方陣列
  // - 系統會自動偵測每張 PNG 是「橫式」還是「直式」，並即時調整預覽與輸出比例
  // - id 為選填（可自訂不重複文字，或不寫讓系統自動產生），只需填 name 與 src 即可
  // - 若此陣列為空，畫面會顯示提醒，提示工作人員先放入相框
  // 範例：
  // frames: [
  //   { name: '經典橫式框', src: 'frames/1.png' },
  //   { name: '直式拍立得', src: 'frames/2.png' }
  // ],
  frames: [],

  // 4. 迎賓語音設定：將 MP3 / WAV 放進 public/audio/ 後填入下方陣列
  // 若留空 [] 或音檔不存在，系統會自動隱藏語音按鈕與感應狀態燈，不影響拍照！
  // 範例：
  // files: ['audio/welcome.mp3']
  // files: ['audio/welcome-1.mp3', 'audio/welcome-2.mp3']
  audio: {
    files: [],
    // 多段音檔播放模式：'random'（隨機）或 'sequential'（依序輪播）
    mode: 'random',
    buttonLabel: '聆聽語音',
    buttonTooltip: '播放迎賓語音'
  },

  // 5. 拍照與結果頁流程參數
  capture: {
    countdownSeconds: 3,
    countdownHint: '請看鏡頭，微笑一下！',
    autoCloseSeconds: 60,     // 拍完結果頁無操作幾秒後自動返回拍照畫面
    resultLockSeconds: 3,     // 拍完前幾秒鎖定按鍵，避免誤關 QR Code
    jpegQuality: 0.92,
    resultTitle: '✨ 你的專屬活動紀念照',
    qrTitle: '📱 手機掃碼直接帶走'
  },

  // 6. 側邊欄活動小提醒卡片（title 與 body 皆留空時會自動隱藏整張卡片）
  // 範例：
  // noticeCard: {
  //   title: '✨ 拍完照別忘了：',
  //   body: '掃描 QR Code 即可將紀念照直接存進手機相簿，歡迎分享給朋友！'
  // }
  noticeCard: {
    title: '',
    body: ''
  },

  // 7. 手機掃碼下載頁 (public/p.html) 客製化文字
  downloadPage: {
    pageTitle: '你的專屬紀念照',
    badgeEmoji: '✨',
    badgeText: '活動紀念照',
    heading: '你的專屬活動紀念照',
    subtitle: '感謝參與！點擊下方按鈕或長按照片即可存入相簿',
    downloadButtonText: '儲存紀念照到手機',
    downloadFilename: '活動紀念照.jpg',
    shareTitle: '活動紀念照',
    footerText: 'EVENT PHOTOBOOTH'
  },

  // 8. 後端 API 設定（部署在 Vercel 時留空即可自動啟用同網域 API）
  api: {
    uploadUrl: '',
    syncDriveUrl: '/api/sync-drive'
  }
};
