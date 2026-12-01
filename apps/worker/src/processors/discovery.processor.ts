import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import { QUEUE_NAMES } from '../queues/index.js';
import { prisma, JobStatus } from '@leadfinder/database';

export interface DiscoveryJobData {
  jobId: string;
  organizationId: string;
  category: string;
  locationName?: string;
  locationId?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  minRating?: number;
  minReviews?: number;
}

export function startDiscoveryWorker(): Worker {
  const worker = new Worker<DiscoveryJobData>(
    QUEUE_NAMES.DISCOVERY,
    async (job: Job<DiscoveryJobData>) => {
      const { jobId, organizationId, category } = job.data;
      console.log(`[Worker:Discovery] Starting job ${job.id} for Org ${organizationId} - Category: ${category}`);

      // Check cancellation status
      const existingJob = await prisma.discoveryJob.findUnique({
        where: { id: jobId },
      });

      if (!existingJob || existingJob.status === JobStatus.CANCELLED) {
        console.log(`[Worker:Discovery] Job ${jobId} was cancelled. Skipping.`);
        return { cancelled: true };
      }

      await prisma.discoveryJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.PROCESSING,
          startedAt: new Date(),
        },
      });

      // Update progress
      await job.updateProgress(25);

      // Finalize progress
      await job.updateProgress(100);
      return { success: true, jobId };
    },
    {
      connection: redisConnection,
      concurrency: 5,
    }
  );

  worker.on('completed', (job) => {
    console.log(`[Worker:Discovery] Job ${job.id} completed successfully.`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Worker:Discovery] Job ${job?.id} failed with error:`, err);
  });

  worker.on('error', (err) => {
    // Graceful error logging for Redis connection in dev
    console.warn(`[Worker:Discovery] Worker connection warning: ${err.message}`);
  });

  return worker;
}
