import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export const PRIVATE_TRACKING_DIR = path.resolve(
  process.cwd(),
  'private_uploads',
  'skin_tracking'
);

let runtimeFallbackSecret: Buffer | null = null;

function getPhotoEncryptionKey(): Buffer {
  const configured =
    (process.env.PHOTO_ENCRYPTION_KEY || '').trim() ||
    (process.env.SESSION_SECRET || '').trim();
  if (configured) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!runtimeFallbackSecret) {
    runtimeFallbackSecret = crypto.randomBytes(32);
  }
  return runtimeFallbackSecret;
}

/**
 * Encrypts raw image buffer with AES-256-GCM:
 * [12-byte IV][16-byte GCM auth tag][ciphertext]
 */
export function encryptPhotoBuffer(plain: Buffer): Buffer {
  const key = getPhotoEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]);
}

/**
 * Decrypts AES-256-GCM encrypted image buffer.
 */
export function decryptPhotoBuffer(encrypted: Buffer): Buffer {
  if (!Buffer.isBuffer(encrypted) || encrypted.length < 29) {
    throw new Error('Encrypted photo payload is corrupted or truncated');
  }
  const key = getPhotoEncryptionKey();
  const iv = encrypted.subarray(0, 12);
  const authTag = encrypted.subarray(12, 28);
  const ciphertext = encrypted.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function resolvePrivateTrackingPath(relativeRef: string): string {
  const cleaned = String(relativeRef || '').replace(/^\/+/, '');
  const resolved = path.resolve(PRIVATE_TRACKING_DIR, cleaned);
  if (!resolved.startsWith(PRIVATE_TRACKING_DIR + path.sep)) {
    throw new Error('Invalid tracking photo storage path');
  }
  return resolved;
}

export async function saveEncryptedTrackingPhoto(
  userId: number,
  plainBuffer: Buffer
): Promise<string> {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Invalid userId for tracking photo');
  }
  const relPath = path.join(String(userId), `${crypto.randomUUID()}.enc`);
  const absPath = resolvePrivateTrackingPath(relPath);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  const encrypted = encryptPhotoBuffer(plainBuffer);
  await fs.writeFile(absPath, encrypted);
  return relPath;
}

export async function readDecryptedTrackingPhoto(relativeRef: string): Promise<Buffer> {
  const absPath = resolvePrivateTrackingPath(relativeRef);
  const encrypted = await fs.readFile(absPath);
  return decryptPhotoBuffer(encrypted);
}

export async function deleteEncryptedTrackingPhoto(relativeRef: string): Promise<void> {
  try {
    const absPath = resolvePrivateTrackingPath(relativeRef);
    await fs.unlink(absPath);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code !== 'ENOENT') {
      console.warn('Could not delete tracking photo file:', err);
    }
  }
}

export async function deleteAllUserTrackingPhotos(userId: number): Promise<void> {
  if (!Number.isInteger(userId) || userId <= 0) return;
  const userDir = path.resolve(PRIVATE_TRACKING_DIR, String(userId));
  if (!userDir.startsWith(PRIVATE_TRACKING_DIR + path.sep)) return;
  try {
    await fs.rm(userDir, { recursive: true, force: true });
  } catch (err: unknown) {
    console.warn('Could not clean up user tracking photo directory:', err);
  }
}

