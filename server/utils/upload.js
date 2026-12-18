import multer from 'multer';
import { HttpError } from './HttpError.js';

const storage = multer.memoryStorage();
const MAX = 5 * 1024 * 1024;

export const uploadImport = multer({ storage, limits: { fileSize: MAX, files: 51 } }).fields([
  { name: 'file', maxCount: 1 },
  { name: 'photos', maxCount: 50 },
]);
export const uploadPhotos = multer({ storage, limits: { fileSize: MAX, files: 100 } }).array('photos', 100);
export const uploadOnePhoto = multer({ storage, limits: { fileSize: MAX, files: 1 } }).single('photo');

const MAX_IMAGE_BYTES = 1024 * 1024;

/** Validates by magic bytes (not by client-supplied mimetype). Returns the real content type. */
export function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

export function toImage(file) {
  if (file.size > MAX_IMAGE_BYTES) throw new HttpError(400, 'Image must be 1 MB or smaller', 'IMAGE_TOO_LARGE');
  const contentType = detectImageType(file.buffer);
  if (!contentType) throw new HttpError(400, 'Only valid JPEG or PNG images are allowed', 'INVALID_IMAGE');
  return { data: file.buffer, contentType };
}
