import crypto from 'crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function deriveKey(rawSecret?: string): Buffer {
  const secret = rawSecret || env.ENCRYPTION_KEY;
  if (!secret || secret.length < 16) {
    throw new Error('ENCRYPTION_KEY must be at least 16 characters long');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSecret(plaintext: string, customKey?: string): string {
  const key = deriveKey(customKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Format: v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(encoded: string, customKey?: string): string {
  const parts = encoded.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted secret payload format');
  }

  const key = deriveKey(customKey);
  const iv = Buffer.from(parts[1], 'base64');
  const authTag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptJson<T extends Record<string, unknown>>(obj: T, customKey?: string): string {
  return encryptSecret(JSON.stringify(obj), customKey);
}

export function decryptJson<T = Record<string, unknown>>(encoded: string, customKey?: string): T {
  return JSON.parse(decryptSecret(encoded, customKey)) as T;
}
