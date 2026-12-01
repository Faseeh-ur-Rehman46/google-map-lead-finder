import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const DEV_JWT_SECRET = 'dev-secret-leadfinder-jwt-key-minimum-32-chars-long';
const DEV_REFRESH_SECRET = 'dev-refresh-secret-leadfinder-minimum-32-chars-long';
const DEV_ENCRYPTION_KEY = 'dev-encryption-key-change-in-production-32bytes';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '4000', 10),
  API_PREFIX: process.env.API_PREFIX || '/api/v1',
  APP_URL: process.env.APP_URL || 'http://localhost:5173',
  API_URL: process.env.API_URL || 'http://localhost:4000',
  JWT_SECRET: process.env.JWT_SECRET || DEV_JWT_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || DEV_REFRESH_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1h',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || DEV_ENCRYPTION_KEY,
  DATABASE_URL:
    process.env.DATABASE_URL ||
    'postgresql://leadfinder:leadfinder_secret@localhost:5432/leadfinder_dev?schema=public',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-flash-lite-latest',
  GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID || '',
  GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET || '',
  GMAIL_REDIRECT_URI:
    process.env.GMAIL_REDIRECT_URI ||
    'http://localhost:4000/api/v1/email/oauth/google/callback',
  EMAIL_PROVIDER_MODE: (process.env.EMAIL_PROVIDER_MODE || 'real').toLowerCase(),
};

export function validateProductionEnv(config = env): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (config.NODE_ENV === 'production') {
    if (!config.JWT_SECRET || config.JWT_SECRET === DEV_JWT_SECRET || config.JWT_SECRET.length < 32) {
      errors.push('JWT_SECRET must be set to a unique secret of at least 32 characters in production');
    }
    if (
      !config.JWT_REFRESH_SECRET ||
      config.JWT_REFRESH_SECRET === DEV_REFRESH_SECRET ||
      config.JWT_REFRESH_SECRET.length < 32
    ) {
      errors.push('JWT_REFRESH_SECRET must be set to a unique secret of at least 32 characters in production');
    }
    if (
      !config.ENCRYPTION_KEY ||
      config.ENCRYPTION_KEY === DEV_ENCRYPTION_KEY ||
      config.ENCRYPTION_KEY.length < 32
    ) {
      errors.push('ENCRYPTION_KEY must be set to a unique secret of at least 32 characters in production');
    }
    if (!config.DATABASE_URL || config.DATABASE_URL.includes('leadfinder_secret@localhost')) {
      errors.push('DATABASE_URL must point to a production PostgreSQL instance');
    }
  }

  return { valid: errors.length === 0, errors };
}
