import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { organizationRoutes } from './modules/organizations/organization.routes.js';
import { userRoutes } from './modules/users/user.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { locationRoutes } from './modules/locations/location.routes.js';
import { discoveryRoutes } from './modules/discovery/discovery.routes.js';
import { leadRoutes } from './modules/leads/lead.routes.js';
import { websiteCheckerRoutes } from './modules/website-checker/website-checker.routes.js';
import { scoringRoutes } from './modules/scoring/scoring.routes.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { exportRoutes } from './modules/exports/export.routes.js';
import { emailRoutes } from './modules/email/email.routes.js';
import { followUpRoutes } from './modules/followups/followup.routes.js';
import { campaignRoutes } from './modules/campaigns/campaign.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { demoSiteRoutes } from './modules/demo-site/demo-site.routes.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { requestIdMiddleware } from './middlewares/request-id.middleware.js';
import { apiRateLimiter, authRateLimiter } from './middlewares/rate-limit.middleware.js';
import { NotFoundError } from './utils/errors.util.js';

export function createApp() {
  const app = express();

  // Trust first reverse proxy hop (Nginx/Caddy/Cloudflare/Vercel)
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Correlation ID & Hardened Security Headers
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
      noSniff: true,
    })
  );

  const allowedOrigins = new Set(
    [env.APP_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'].filter(Boolean)
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  // Base API routes
  const apiPrefix = env.API_PREFIX;
  app.use(`${apiPrefix}/health`, healthRoutes);

  // Rate limiting on API and Auth endpoints
  app.use(apiPrefix, apiRateLimiter);
  app.use(`${apiPrefix}/auth/login`, authRateLimiter);
  app.use(`${apiPrefix}/auth/register`, authRateLimiter);

  app.use(`${apiPrefix}/auth`, authRoutes);
  app.use(`${apiPrefix}/organizations`, organizationRoutes);
  app.use(`${apiPrefix}/users`, userRoutes);
  app.use(`${apiPrefix}/locations`, locationRoutes);
  app.use(`${apiPrefix}/discovery`, discoveryRoutes);
  app.use(`${apiPrefix}/leads`, leadRoutes);
  app.use(`${apiPrefix}/website-checks`, websiteCheckerRoutes);
  app.use(`${apiPrefix}/scoring`, scoringRoutes);
  app.use(`${apiPrefix}/ai`, aiRoutes);
  app.use(`${apiPrefix}/exports`, exportRoutes);
  app.use(`${apiPrefix}/email`, emailRoutes);
  app.use(`${apiPrefix}/followups`, followUpRoutes);
  app.use(`${apiPrefix}/campaigns`, campaignRoutes);
  app.use(`${apiPrefix}/analytics`, analyticsRoutes);
  app.use(`${apiPrefix}/audit-logs`, auditRoutes);
  app.use(`${apiPrefix}/demo-sites`, demoSiteRoutes);

  // 404 handler
  app.use((_req, _res, next) => {
    next(new NotFoundError('API endpoint not found'));
  });

  // Global Error Handler
  app.use(errorHandler);

  return app;
}
