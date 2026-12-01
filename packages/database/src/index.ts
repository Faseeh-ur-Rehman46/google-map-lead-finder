import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';

// Attempt to load .env if DATABASE_URL is not yet defined
if (!process.env.DATABASE_URL) {
  dotenv.config();
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
}

declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ??
  new PrismaClient({
    datasources: {
      db: {
        url:
          process.env.DATABASE_URL ||
          'postgresql://leadfinder:leadfinder_secret@localhost:5432/leadfinder_dev?schema=public',
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}

export * from '@prisma/client';
