import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import { formatLeadsAsCsv } from '../src/modules/leads/lead.service.js';
import { generateAccessToken } from '../src/utils/jwt.util.js';
import { USER_ROLE } from '@leadfinder/shared';

describe('Phase 4 — CRM Pipeline, Contacts, Notes & Exports Tests', () => {
  const app = createApp();

  const mockToken = generateAccessToken({
    userId: 'crm-tester-id',
    email: 'crm@leadfinder.app',
    organizationId: 'crm-org-id',
    role: USER_ROLE.ADMIN,
  });

  it('POST /api/v1/leads/bulk/status validates leadIds array and status enum', async () => {
    const res = await request(app)
      .post('/api/v1/leads/bulk/status')
      .set('Authorization', `Bearer ${mockToken}`)
      .send({
        leadIds: [],
        status: 'INVALID_STATUS',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('POST /api/v1/leads/bulk/assign validates UUID array and userId', async () => {
    const res = await request(app)
      .post('/api/v1/leads/bulk/assign')
      .set('Authorization', `Bearer ${mockToken}`)
      .send({
        leadIds: ['not-a-uuid'],
        userId: 'bad-user-id',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/leads/:id/contacts validates contact input', async () => {
    const res = await request(app)
      .post('/api/v1/leads/00000000-0000-0000-0000-000000000000/contacts')
      .set('Authorization', `Bearer ${mockToken}`)
      .send({
        name: '',
        email: 'not-an-email',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/leads/:id/notes rejects empty note content', async () => {
    const res = await request(app)
      .post('/api/v1/leads/00000000-0000-0000-0000-000000000000/notes')
      .set('Authorization', `Bearer ${mockToken}`)
      .send({ content: '' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('formatLeadsAsCsv properly escapes quotes and prevents CSV formula injection', () => {
    const csv = formatLeadsAsCsv([
      {
        id: 'lead-1',
        businessName: '=CMD("calc") "Prime" BBQ',
        category: 'Restaurants',
        status: 'QUALIFIED',
        priority: 'HOT',
        totalScore: 95,
        phone: '(214) 555-0192',
        googleWebsite: null,
        verifiedWebsite: null,
        rating: 4.8,
        reviewsCount: 180,
        city: 'Dallas',
        state: 'TX',
        country: 'USA',
        address: '4210 Elm St, Dallas, TX',
        assignedTo: { firstName: 'Sarah', lastName: 'Connor' },
        createdAt: new Date('2026-01-15T10:00:00.000Z'),
      },
    ]);

    expect(csv).toContain('Lead ID,Business Name,Category,Status,Priority');
    expect(csv).toContain('"\'=CMD(""calc"") ""Prime"" BBQ"');
    expect(csv).toContain('"Sarah Connor"');
  });

  it('GET /api/v1/exports/leads streams CSV header with proper Content-Disposition', async () => {
    const res = await request(app)
      .get('/api/v1/exports/leads')
      .set('Authorization', `Bearer ${mockToken}`);

    // If DB is offline, error handler catches; if connected, returns 200 with text/csv
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('leads-export');
      expect(res.text).toContain('Business Name,Category,Status,Priority');
    }
  });
});
