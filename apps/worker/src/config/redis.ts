import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const useTls =
  (process.env.REDIS_TLS || '').toLowerCase() === 'true' ||
  (process.env.REDIS_HOST || '').includes('upstash.io');

export const redisConnection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379', 10),
  password: process.env.REDIS_PASSWORD || undefined,
  ...(useTls ? { tls: {} } : {}),
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  retryStrategy: (times: number) => {
    return Math.min(times * 100, 3000);
  },
};
