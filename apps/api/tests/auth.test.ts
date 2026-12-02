import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import { generateAccessToken, verifyAccessToken } from '../src/utils/jwt.util.js';
import { hashPassword, verifyPassword } from '../src/utils/password.util.js';
import { USER_ROLE } from '@leadfinder/shared';

describe('Auth & Security Unit Tests', () => {
  const app = createApp();

  it('Password utility hashes and verifies with Argon2id', async () => {
    const pass = 'LeadFinderSecure2026!';
    const hash = await hashPassword(pass);
    expect(hash).toContain('$argon2');

    const isValid = await verifyPassword(hash, pass);
    expect(isValid).toBe(true);

    const isInvalid = await verifyPassword(hash, 'WrongPassword');
    expect(isInvalid).toBe(false);
  });

  it('JWT utility generates and verifies access tokens', () => {
    const payload = {
      userId: 'test-user-uuid',
      email: 'test@leadfinder.app',
      organizationId: 'test-org-uuid',
      role: USER_ROLE.ADMIN,
    };

    const token = generateAccessToken(payload);
    expect(typeof token).toBe('string');

    const decoded = verifyAccessToken(token);
    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.email).toBe(payload.email);
    expect(decoded.organizationId).toBe(payload.organizationId);
    expect(decoded.role).toBe(payload.role);
  });

  it('POST /api/v1/auth/register rejects invalid email or missing fields', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'invalid-email',
        password: '123',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('GET /api/v1/organizations/current rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/v1/organizations/current');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
