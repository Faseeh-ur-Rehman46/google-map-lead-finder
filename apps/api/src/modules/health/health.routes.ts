import { Router } from 'express';
import { prisma } from '@leadfinder/database';
import { sendSuccess, sendError } from '../../utils/response.util.js';

const router = Router();

// General diagnostic health check
router.get('/', async (_req, res) => {
  let dbStatus = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {
    dbStatus = 'error';
  }

  const mem = process.memoryUsage();
  return sendSuccess(res, {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: dbStatus,
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
    },
    environment: process.env.NODE_ENV || 'development',
    version: '1.0.0',
    service: 'LeadFinder API',
  });
});

// Kubernetes / Docker liveness probe (fast, no external deps)
router.get('/live', (_req, res) => {
  return sendSuccess(res, {
    alive: true,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Readiness probe (verifies PostgreSQL connectivity; returns 503 if unavailable)
router.get('/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return sendSuccess(res, {
      ready: true,
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return sendError(
      res,
      'Database connectivity check failed',
      503,
      'SERVICE_UNAVAILABLE',
      { database: 'disconnected' }
    );
  }
});

export const healthRoutes = router;
