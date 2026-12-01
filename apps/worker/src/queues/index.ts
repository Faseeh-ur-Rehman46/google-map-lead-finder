import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis.js';

export const QUEUE_NAMES = {
  DISCOVERY: 'discovery-queue',
  PLACES_DETAILS: 'places-details-queue',
  WEBSITE_CHECK: 'website-check-queue',
  SCORING: 'scoring-queue',
  AI_ANALYSIS: 'ai-analysis-queue',
  EMAIL_DRAFT: 'email-draft-queue',
  EMAIL_SEND: 'email-send-queue',
  FOLLOWUP: 'followup-queue',
  MAIL_SYNC: 'mail-sync-queue',
  EXPORT: 'export-queue',
} as const;

export const defaultJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 2000,
  },
  removeOnComplete: {
    age: 3600 * 24, // Keep for 24h
    count: 1000,
  },
  removeOnFail: {
    age: 3600 * 24 * 7, // Keep failed jobs for 7 days
  },
};

export function createQueue(name: string): Queue {
  return new Queue(name, {
    connection: redisConnection,
    defaultJobOptions,
  });
}
