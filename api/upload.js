const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 單張上限 10 MB

/**
 * Vercel Serverless Function: 接收拍貼機 JPEG 圖片並快速存入 Vercel Blob
 * 回傳無廣告的圖片直連網址與專屬手機下載頁網址
 */
module.exports = async function handler(req, res) {
  // 允許跨來源請求（方便本地開啟 HTML 測試時也能呼叫）
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
    return res.status(200).json({
      status: 'ok',
      blobConfigured: hasToken,
      message: hasToken
        ? 'Vercel Blob 上傳服務已就緒'
        : '尚未連結 Vercel Blob Storage（請在 Vercel 專案 Storage 中建立 Blob）'
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: '僅支援 POST 上傳' });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({
      status: 'error',
      message: '尚未設定 BLOB_READ_WRITE_TOKEN，請先在 Vercel 專案的 Storage 分頁建立 Blob'
    });
  }

  try {
    let buffer;
    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
    } else {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      }
      buffer = Buffer.concat(chunks);
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ status: 'error', message: '未收到圖片資料' });
    }

    if (buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ status: 'error', message: '圖片檔案過大（單張上限 10 MB）' });
    }

    const rawName = (req.query && req.query.filename) ? String(req.query.filename) : '';
    const safeName = (rawName.replace(/[^a-zA-Z0-9._-]/g, '') || `photobooth_${Date.now()}.jpg`);

    const { put } = await import('@vercel/blob');
    const blob = await put(`photos/${safeName}`, buffer, {
      access: 'public',
      contentType: 'image/jpeg',
      addRandomSuffix: true
    });

    const proto = req.headers['x-forwarded-proto'] || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const pageUrl = `${proto}://${host}/p.html?img=${encodeURIComponent(blob.url)}`;

    return res.status(200).json({
      status: 'success',
      imageUrl: blob.url,
      pageUrl
    });
  } catch (err) {
    console.error('Vercel Blob upload error:', err);
    return res.status(500).json({
      status: 'error',
      message: err.message || '圖片上傳失敗'
    });
  }
};
