import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { getMaxUploadSizeBytes } from '../config/storage.js';

const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'taxora-uploads');

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });
    cb(null, TEMP_UPLOAD_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').replace(/[^a-z0-9.]/gi, '').toLowerCase();
    cb(null, `tx-${crypto.randomUUID()}${ext}`);
  },
});

const uploadSingle = multer({
  storage,
  limits: {
    fileSize: getMaxUploadSizeBytes(),
    files: 1,
  },
}).single('file');

export function handleSingleFileUpload(req, res, next) {
  uploadSingle(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const maxMb = Math.round(getMaxUploadSizeBytes() / (1024 * 1024));
        return res.status(400).json({
          success: false,
          message: `File exceeds the maximum allowed size of ${maxMb} MB.`,
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'Invalid file upload request.',
      });
    }

    return next(err);
  });
}

export async function cleanupTempFile(filePath) {
  if (!filePath) return;
  try {
    await fsPromises.unlink(filePath);
  } catch {
    // Ignore if already removed
  }
}
