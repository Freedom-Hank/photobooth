/**
 * Vercel Serverless Function: 分批將 Vercel Blob 中超過保留時間的照片搬移至 Google Drive
 * 確認 Google Drive 上傳成功後，才從 Vercel Blob 刪除原檔以釋放空間。
 */
const crypto = require('crypto');
const { Readable } = require('stream');

const DEFAULT_RETENTION_MINUTES = 30;
const DEFAULT_BATCH_LIMIT = 30;
const CONCURRENCY_LIMIT = 5;

function isAuthorized(authHeader, secret) {
  if (!secret || !authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function getRequiredConfig() {
  const required = [
    'BLOB_READ_WRITE_TOKEN',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_REFRESH_TOKEN',
    'GOOGLE_DRIVE_FOLDER_ID'
  ];
  const missing = required.filter((key) => !process.env[key]);
  return { missing };
}

async function listAllPhotoBlobs(listFn) {
  const allBlobs = [];
  let cursor;
  do {
    const page = await listFn({
      prefix: 'photos/',
      limit: 1000,
      cursor
    });
    allBlobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return allBlobs;
}

async function uploadBlobToDrive(blob, drive, folderId) {
  const response = await fetch(blob.url);
  if (!response.ok || !response.body) {
    throw new Error(`無法讀取 Blob 檔案 (${response.status})`);
  }

  const fileName = (blob.pathname || '').split('/').pop() || `photobooth_${Date.now()}.jpg`;
  const mediaStream = Readable.fromWeb(response.body);

  const driveRes = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId]
    },
    media: {
      mimeType: 'image/jpeg',
      body: mediaStream
    },
    fields: 'id, name',
    supportsAllDrives: true
  });

  if (!driveRes.data || !driveRes.data.id) {
    throw new Error('Google Drive 未回傳檔案 ID，已中止刪除');
  }

  return {
    pathname: blob.pathname,
    url: blob.url,
    driveFileId: driveRes.data.id
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: '僅支援 GET 或 POST 請求' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(500).json({
      status: 'error',
      message: '伺服器尚未設定 CRON_SECRET 環境變數'
    });
  }

  if (!isAuthorized(req.headers.authorization, cronSecret)) {
    return res.status(401).json({ status: 'error', message: '未授權的請求' });
  }

  const { missing } = getRequiredConfig();
  if (missing.length > 0) {
    return res.status(500).json({
      status: 'error',
      message: `缺少必要環境變數: ${missing.join(', ')}`
    });
  }

  const rawIgnoreRetention =
    (req.query && req.query.ignoreRetention) ??
    (req.body && typeof req.body === 'object' ? req.body.ignoreRetention : undefined);
  const ignoreRetention = rawIgnoreRetention === true || String(rawIgnoreRetention).toLowerCase() === 'true';

  const retentionMinutes = ignoreRetention
    ? 0
    : Math.max(
        1,
        parseInt(process.env.BLOB_RETENTION_MINUTES || String(DEFAULT_RETENTION_MINUTES), 10) || DEFAULT_RETENTION_MINUTES
      );
  const batchLimit = Math.min(
    50,
    Math.max(1, parseInt(process.env.SYNC_BATCH_LIMIT || String(DEFAULT_BATCH_LIMIT), 10) || DEFAULT_BATCH_LIMIT)
  );

  try {
    const [{ list, del }, { google }] = await Promise.all([
      import('@vercel/blob'),
      import('googleapis')
    ]);

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET
    );
    oauth2Client.setCredentials({
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN
    });

    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID.trim();

    const allBlobs = await listAllPhotoBlobs(list);
    const cutoffMs = Date.now() - retentionMinutes * 60 * 1000;

    // 篩選超過保留時間的照片，並依上傳時間由舊到新排序
    const eligibleBlobs = allBlobs
      .filter((b) => new Date(b.uploadedAt).getTime() <= cutoffMs)
      .sort((a, b) => new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime());

    const batch = eligibleBlobs.slice(0, batchLimit);
    const synced = [];
    const failures = [];

    // 限制每組最多 5 張並發上傳，確認寫入 Google Drive 後再整組批次刪除 Blob 以節省 Advanced Operations 額度
    for (let i = 0; i < batch.length; i += CONCURRENCY_LIMIT) {
      const chunk = batch.slice(i, i + CONCURRENCY_LIMIT);
      const results = await Promise.allSettled(
        chunk.map((blob) => uploadBlobToDrive(blob, drive, folderId))
      );

      const chunkUploaded = [];
      results.forEach((result, idx) => {
        const target = chunk[idx];
        if (result.status === 'fulfilled') {
          chunkUploaded.push(result.value);
        } else {
          console.error(`Sync failed for ${target.pathname}:`, result.reason);
          failures.push({
            pathname: target.pathname,
            error: result.reason?.message || '未知錯誤'
          });
        }
      });

      if (chunkUploaded.length > 0) {
        try {
          // 確認 Google Drive 已經成功寫入，才批次刪除 Vercel Blob 釋放空間
          await del(chunkUploaded.map((item) => item.url));
          chunkUploaded.forEach((item) => {
            synced.push({
              pathname: item.pathname,
              driveFileId: item.driveFileId
            });
          });
        } catch (delErr) {
          console.error('Batch delete failed:', delErr);
          chunkUploaded.forEach((item) => {
            failures.push({
              pathname: item.pathname,
              error: `已上傳至 Google Drive，但批次刪除 Blob 失敗: ${delErr?.message || '未知錯誤'}`
            });
          });
        }
      }
    }

    return res.status(200).json({
      status: 'ok',
      retentionMinutes,
      totalInBlob: allBlobs.length,
      eligibleCount: eligibleBlobs.length,
      processedCount: batch.length,
      syncedCount: synced.length,
      failedCount: failures.length,
      remainingEligible: Math.max(0, eligibleBlobs.length - synced.length),
      failures
    });
  } catch (err) {
    console.error('Drive sync error:', err);
    return res.status(500).json({
      status: 'error',
      message: err.message || '同步作業執行失敗'
    });
  }
};
