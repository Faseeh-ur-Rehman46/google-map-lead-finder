import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import { createRateLimiter } from '../src/middlewares/rate-limit.middleware.js';
import { validateProductionEnv } from '../src/config/env.js';

describe('Phase 8 — Production Security, Rate Limiting & Health Probes Tests', () => {
  const app = createApp();

  describe('Security Headers & Request Correlation', () => {
    it('Sets hardened HTTP security headers and X-Request-Id, and hides X-Powered-By', async () => {
      const res = await request(app).get('/api/v1/health/live');

      expect(res.status).toBe(200);
      expect(res.body.data.alive).toBe(true);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['x-request-id']).toBeTruthy();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('Propagates caller-provided X-Request-Id header for distributed tracing', async () => {
      const customTraceId = 'trace-lf-prod-12345';
      const res = await request(app)
        .get('/api/v1/health/live')
        .set('X-Request-Id', customTraceId);

      expect(res.status).toBe(200);
      expect(res.headers['x-request-id']).toBe(customTraceId);
    });
  });

  describe('Sliding-Window Rate Limiter', () => {
    it('Returns 429 TOO_MANY_REQUESTS and Retry-After once threshold is exceeded', async () => {
      const testApp = express();
      testApp.use(
        createRateLimiter({
          windowMs: 60_000,
          maxRequests: 2,
          keyPrefix: 'unit-test',
        })
      );
      testApp.get('/ping', (_req, res) => res.status(200).json({ ok: true }));

      const r1 = await request(testApp).get('/ping');
      expect(r1.status).toBe(200);
      expect(r1.headers['ratelimit-limit']).toBe('2');
      expect(r1.headers['ratelimit-remaining']).toBe('1');

      const r2 = await request(testApp).get('/ping');
      expect(r2.status).toBe(200);
      expect(r2.headers['ratelimit-remaining']).toBe('0');

      const r3 = await request(testApp).get('/ping');
      expect(r3.status).toBe(429);
      expect(r3.headers['retry-after']).toBeTruthy();
      expect(r3.body.error.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('Production Environment Startup Guard', () => {
    it('Fails validation when default development secrets are left in NODE_ENV=production', () => {
      const check = validateProductionEnv({
        NODE_ENV: 'production',
        PORT: 4000,
        API_PREFIX: '/api/v1',
        APP_URL: 'https://leadfinder.leadfinder.app',
        API_URL: 'https://api.leadfinder.leadfinder.app',
        JWT_SECRET: 'dev-secret-leadfinder-jwt-key-minimum-32-chars-long',
        JWT_REFRESH_SECRET: 'short',
        JWT_EXPIRES_IN: '1h',
        JWT_REFRESH_EXPIRES_IN: '7d',
        ENCRYPTION_KEY: 'dev-encryption-key-change-in-production-32bytes',
        DATABASE_URL: 'postgresql://leadfinder:leadfinder_secret@localhost:5432/leadfinder_dev',
        OPENAI_API_KEY: '',
        OPENAI_MODEL: 'gpt-4o-mini',
        GMAIL_CLIENT_ID: '',
        GMAIL_CLIENT_SECRET: '',
        GMAIL_REDIRECT_URI: '',
        EMAIL_PROVIDER_MODE: 'real',
      });

      expect(check.valid).toBe(false);
      expect(check.errors.length).toBeGreaterThanOrEqual(4);
    });

    it('Passes validation when strong production secrets and database URL are supplied', () => {
      const check = validateProductionEnv({
        NODE_ENV: 'production',
        PORT: 4000,
        API_PREFIX: '/api/v1',
        APP_URL: 'https://leadfinder.leadfinder.app',
        API_URL: 'https://api.leadfinder.leadfinder.app',
        JWT_SECRET: 'prod_jwt_secret_9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d',
        JWT_REFRESH_SECRET: 'prod_refresh_secret_1f2e3d4c5b6a7f8e9d0c1b2a3f4e',
        JWT_EXPIRES_IN: '1h',
        JWT_REFRESH_EXPIRES_IN: '7d',
        ENCRYPTION_KEY: 'prod_aes256_gcm_key_7c8d9e0f1a2b3c4d5e6f7a8b9c0d',
        DATABASE_URL: 'postgresql://prod_user:strongpass@db.internal:5432/leadfinder_prod',
        OPENAI_API_KEY: 'sk-live',
        OPENAI_MODEL: 'gpt-4o-mini',
        GMAIL_CLIENT_ID: 'client-id',
        GMAIL_CLIENT_SECRET: 'client-secret',
        GMAIL_REDIRECT_URI: 'https://api.leadfinder.leadfinder.app/api/v1/email/oauth/google/callback',
        EMAIL_PROVIDER_MODE: 'real',
      });

      expect(check.valid).toBe(true);
      expect(check.errors).toHaveLength(0);
    });
  });

  describe('Readiness Probe', () => {
    it('GET /api/v1/health/ready returns 200 when DB is reachable or 503 SERVICE_UNAVAILABLE when offline', async () => {
      const res = await request(app).get('/api/v1/health/ready');
      expect([200, 503]).toContain(res.status);
      if (res.status === 503) {
        expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
      } else {
        expect(res.body.data.ready).toBe(true);
      }
    });
  });
});
