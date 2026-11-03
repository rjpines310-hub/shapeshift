import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { del, put } from '@vercel/blob';
import { badRequest } from './http';

export const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

/** On Vercel the filesystem is read-only, so uploads go to Vercel Blob when its token is configured. */
const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

// Files stay in memory until storeUpload() decides where they go. Vercel caps request bodies at 4.5 MB.
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(badRequest('Only JPG, PNG, WEBP or GIF images are allowed'));
  },
});

/** Saves an uploaded image and returns the URL to store in the database. */
export const storeUpload = async (file: Express.Multer.File): Promise<string> => {
  const filename = `${uuid()}${path.extname(file.originalname).toLowerCase() || '.png'}`;
  if (useBlob()) {
    const blob = await put(`uploads/${filename}`, file.buffer, { access: 'public', contentType: file.mimetype });
    return blob.url;
  }
  await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(UPLOAD_DIR, filename), file.buffer);
  return `/uploads/${filename}`;
};

const isBlobUrl = (url: string) => /^https:\/\/[^/]+\.blob\.vercel-storage\.com\//.test(url);

/** Best-effort removal of a previously uploaded file. External URLs are left alone. */
export const removeUpload = (url?: string | null) => {
  if (!url) return;
  if (isBlobUrl(url)) {
    if (useBlob()) del(url).catch(() => undefined);
    return;
  }
  if (url.startsWith('/uploads/')) fs.unlink(path.join(UPLOAD_DIR, path.basename(url)), () => undefined);
};
