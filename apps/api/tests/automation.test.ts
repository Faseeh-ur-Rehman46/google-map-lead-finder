import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import {
  computeFollowUpDates,
  classifyInboundMessage,
} from '../src/modules/followups/followup.service.js';
import { generateAccessToken } from '../src/utils/jwt.util.js';
import { USER_ROLE } from '@leadfinder/shared';

describe('Phase 6 — Automation, Follow-ups, Multi-Location Discovery & Campaigns Tests', () => {
  const app = createApp();

  const mockToken = generateAccessToken({
    userId: 'auto-tester-id',
    email: 'auto@leadfinder.app',
    organizationId: 'auto-org-id',
    role: USER_ROLE.ADMIN,
  });

  describe('Follow-up Cadence Calculation (Day 3, Day 7, Day 14)', () => {
    it('Calculates default Day 3, Day 7, and Day 14 scheduled timestamps accurately', () => {
      const base = new Date('2026-06-01T09:00:00.000Z');
      const result = computeFollowUpDates(base);

      expect(result).toHaveLength(3);
      expect(result[0].stepNumber).toBe(1);
      expect(result[0].dayOffset).toBe(3);
      expect(result[0].scheduledAt.toISOString()).toBe('2026-06-04T09:00:00.000Z');

      expect(result[1].stepNumber).toBe(2);
      expect(result[1].dayOffset).toBe(7);
      expect(result[1].scheduledAt.toISOString()).toBe('2026-06-08T09:00:00.000Z');

      expect(result[2].stepNumber).toBe(3);
      expect(result[2].dayOffset).toBe(14);
      expect(result[2].scheduledAt.toISOString()).toBe('2026-06-15T09:00:00.000Z');
    });

    it('Sorts and deduplicates custom interval arrays', () => {
      const base = new Date('2026-06-01T09:00:00.000Z');
      const result = computeFollowUpDates(base, [10, 2, 10, 5]);
      expect(result.map((r) => r.dayOffset)).toEqual([2, 5, 10]);
      expect(result.map((r) => r.stepNumber)).toEqual([1, 2, 3]);
    });
  });

  describe('Inbound Reply / Opt-Out / Bounce Classifier', () => {
    it('Classifies unsubscribe and opt-out requests as OPT_OUT', () => {
      expect(
        classifyInboundMessage('owner@bistro.com', 'Re: Website idea', 'Please unsubscribe me from your list.')
      ).toBe('OPT_OUT');

      expect(
        classifyInboundMessage('owner@bistro.com', 'Re: Quick idea', 'Kindly remove me and do not contact again.')
      ).toBe('OPT_OUT');
    });

    it('Classifies mailer-daemon and 550 NDR notices as BOUNCE', () => {
      expect(
        classifyInboundMessage(
          'mailer-daemon@googlemail.com',
          'Delivery Status Notification (Failure)',
          '550 5.1.1 The email account does not exist.'
        )
      ).toBe('BOUNCE');
    });

    it('Classifies genuine prospect responses as REPLY', () => {
      expect(
        classifyInboundMessage(
          'owner@dallasbbq.com',
          'Re: Quick idea for North Texas BBQ',
          'Thanks for reaching out! Can we talk Thursday afternoon?'
        )
      ).toBe('REPLY');
    });
  });

  describe('Phase 6 API Validation Guards', () => {
    it('POST /api/v1/followups/schedule rejects non-UUID leadId', async () => {
      const res = await request(app)
        .post('/api/v1/followups/schedule')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ leadId: 'invalid-id', intervalsDays: [3, 7, 14] });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/discovery/multi-location rejects empty locationIds', async () => {
      const res = await request(app)
        .post('/api/v1/discovery/multi-location')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ category: 'Restaurants', locationIds: [] });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/campaigns validates campaign name and status', async () => {
      const res = await request(app)
        .post('/api/v1/campaigns')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ name: 'A', status: 'UNKNOWN' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/email/inbound validates required fromEmail, subject, bodyText', async () => {
      const res = await request(app)
        .post('/api/v1/email/inbound')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ fromEmail: 'not-email', subject: '', bodyText: '' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });
});
