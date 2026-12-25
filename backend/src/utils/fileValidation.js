import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { getMaxUploadSizeBytes } from '../config/storage.js';

export const EXTENSION_MIME_MAP = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

function matchesPrefix(buf, bytes) {
  if (buf.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buf[i] !== bytes[i]) return false;
  }
  return true;
}

function isDangerousSignature(buf) {
  // PE/DOS executable (MZ), ELF (\x7fELF), Shebang (#!), Mach-O
  if (matchesPrefix(buf, [0x4d, 0x5a])) return true;
  if (matchesPrefix(buf, [0x7f, 0x45, 0x4c, 0x46])) return true;
  if (matchesPrefix(buf, [0x23, 0x21])) return true;
  if (
    matchesPrefix(buf, [0xcf, 0xfa, 0xed, 0xfe]) ||
    matchesPrefix(buf, [0xfe, 0xed, 0xfa, 0xce])
  ) {
    return true;
  }
  return false;
}

function validateSignature(ext, buf) {
  if (isDangerousSignature(buf)) return false;

  switch (ext) {
    case 'pdf':
      return matchesPrefix(buf, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case 'png':
      return matchesPrefix(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'jpg':
    case 'jpeg':
      return matchesPrefix(buf, [0xff, 0xd8, 0xff]);
    case 'doc':
    case 'xls':
      return matchesPrefix(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // OLE2
    case 'docx':
    case 'xlsx':
      return (
        matchesPrefix(buf, [0x50, 0x4b, 0x03, 0x04]) ||
        matchesPrefix(buf, [0x50, 0x4b, 0x05, 0x06])
      ); // ZIP/OOXML
    case 'csv': {
      // Reject binary null bytes and HTML/script content
      if (buf.includes(0x00)) return false;
      const head = buf.toString('utf8').trimStart().toLowerCase();
      if (
        head.startsWith('<!doctype') ||
        head.startsWith('<html') ||
        head.startsWith('<script') ||
        head.startsWith('<svg')
      ) {
        return false;
      }
      return true;
    }
    default:
      return false;
  }
}

export function sanitizeFileName(originalName = 'document') {
  const base = path.basename(String(originalName));
  const cleaned = base
    .replace(/[^\w.\-() ]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 140);
  return cleaned || 'document';
}

export async function computeSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function validateUploadedFile(filePath, originalName, fileSize) {
  if (!fileSize || fileSize <= 0) {
    const err = new Error('Uploaded file is empty.');
    err.statusCode = 400;
    throw err;
  }

  const maxBytes = getMaxUploadSizeBytes();
  if (fileSize > maxBytes) {
    const err = new Error(`File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`);
    err.statusCode = 400;
    throw err;
  }

  const sanitizedName = sanitizeFileName(originalName);
  const ext = path.extname(sanitizedName).replace('.', '').toLowerCase();

  if (!ext || !EXTENSION_MIME_MAP[ext]) {
    const err = new Error(
      'Unsupported file format. Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, JPEG, PNG.'
    );
    err.statusCode = 400;
    throw err;
  }

  const handle = await fs.open(filePath, 'r');
  let headerBuf;
  try {
    const buffer = Buffer.alloc(512);
    const { bytesRead } = await handle.read(buffer, 0, 512, 0);
    headerBuf = buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }

  if (!validateSignature(ext, headerBuf)) {
    const err = new Error(
      'File content does not match its extension or contains a disallowed format.'
    );
    err.statusCode = 400;
    throw err;
  }

  const checksum = await computeSha256(filePath);

  return {
    extension: ext,
    contentType: EXTENSION_MIME_MAP[ext],
    sanitizedName,
    checksum,
  };
}
