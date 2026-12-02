import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';

describe('Health Check API', () => {
  const app = createApp();

  it('GET /api/v1/health should return 200 with service information', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('LeadFinder API');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.version).toBe('1.0.0');
  });

  it('GET /api/v1/unknown-endpoint should return 404', async () => {
    const res = await request(app).get('/api/v1/unknown-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
