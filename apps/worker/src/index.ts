import dotenv from 'dotenv';
dotenv.config();
import { Worker } from 'bullmq';
import { startDiscoveryWorker } from './processors/discovery.processor.js';
import { startFollowUpWorker } from './processors/followup.processor.js';
import { startMailSyncWorker } from './processors/mail-sync.processor.js';
import { registerScheduledAutomations } from './processors/scheduled-discovery.processor.js';
import { QUEUE_NAMES } from './queues/index.js';

console.log('====================================================');
console.log('⚡ LeadFinder BullMQ Background Worker Service');
console.log('====================================================');
console.log(`Configured Queues:`);
Object.values(QUEUE_NAMES).forEach((q) => console.log(`  - ${q}`));

const activeWorkers: Worker[] = [];

try {
  activeWorkers.push(startDiscoveryWorker());
  activeWorkers.push(startFollowUpWorker());
  activeWorkers.push(startMailSyncWorker());
  console.log('🚀 Workers active: discovery-queue, followup-queue, mail-sync-queue');

  registerScheduledAutomations().catch((err) => {
    console.warn('Scheduler startup note:', err.message);
  });
} catch (e: any) {
  console.warn('Worker initialization note:', e.message);
}

async function shutdown() {
  console.log('Shutting down BullMQ workers gracefully...');
  await Promise.allSettled(activeWorkers.map((w) => w.close()));
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
