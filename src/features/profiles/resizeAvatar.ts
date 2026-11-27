import { centerSquare } from '@/lib/avatar';

export const AVATAR_SIZE = 256;
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
/** Must match the avatars bucket (supabase migration): 2 MB, these types. */
export const BUCKET_MAX_BYTES = 2 * 1024 * 1024;
export const BUCKET_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export type AvatarErrorReason = 'notImage' | 'tooLarge' | 'unreadable' | 'heic';

export class AvatarError extends Error {
  constructor(public readonly reason: AvatarErrorReason) {
    super(reason);
  }
}

function isHeic(file: File): boolean {
  return /^image\/hei[cf]/.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

async function drawSquare(file: File, size: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');

  const { sx, sy, size: crop } = centerSquare(bitmap.width, bitmap.height);
  ctx.fillStyle = '#141821'; // transparent PNGs get the surface colour, not black
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, crop, crop, 0, 0, size, size);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))),
      'image/jpeg',
      0.85,
    ),
  );
}

/**
 * Centre-crop and scale an image to a small square JPEG in the browser.
 * JPEG (not WebP) because Safari's canvas can't encode WebP. If the browser
 * can't decode or re-encode the image (e.g. strict anti-fingerprinting), fall
 * back to the original file when the bucket would accept it as-is.
 */
export async function resizeAvatar(file: File, size = AVATAR_SIZE): Promise<Blob> {
  if (isHeic(file)) {
    // Safari can decode HEIC; Chrome/Brave/Firefox can't.
    try {
      return await drawSquare(file, size);
    } catch {
      throw new AvatarError('heic');
    }
  }
  if (!file.type.startsWith('image/')) throw new AvatarError('notImage');
  if (file.size > MAX_SOURCE_BYTES) throw new AvatarError('tooLarge');

  try {
    return await drawSquare(file, size);
  } catch (err) {
    console.warn('[avatar] resize failed, trying original file', err);
    if (BUCKET_TYPES.includes(file.type) && file.size <= BUCKET_MAX_BYTES) return file;
    throw new AvatarError(file.size > BUCKET_MAX_BYTES ? 'tooLarge' : 'unreadable');
  }
}
