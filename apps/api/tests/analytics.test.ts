import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import {
  safeRatePercent,
  computeConversionMetrics,
  computeEmailMetrics,
} from '../src/modules/analytics/analytics.service.js';

describe('Phase 7 — Analytics Aggregations & Audit Logs Tests', () => {
  const app = createApp();

  describe('Mathematical Rate & Conversion Formulas', () => {
    it('safeRatePercent avoids NaN/Infinity on zero denominator and rounds cleanly', () => {
      expect(safeRatePercent(10, 0)).toBe(0);
      expect(safeRatePercent(0, 0)).toBe(0);
      expect(safeRatePercent(1, 3)).toBe(33.3);
      expect(safeRatePercent(25, 100)).toBe(25);
    });

    it('computeConversionMetrics calculates funnel rates accurately', () => {
      const metrics = computeConversionMetrics({
        totalLeads: 200,
        hotLeads: 40,
        warmLeads: 60,
        contactedOrBeyond: 80,
        interestedOrBeyond: 20,
        meetingsOrBeyond: 10,
        wonLeads: 4,
      });

      expect(metrics.qualificationRate).toBe(50);
      expect(metrics.contactRate).toBe(40);
      expect(metrics.interestRate).toBe(25);
      expect(metrics.meetingRate).toBe(12.5);
      expect(metrics.winRate).toBe(2);
      expect(metrics.closeRateFromContacted).toBe(5);
    });

    it('computeEmailMetrics calculates reply, bounce, open, and delivery rates', () => {
      const metrics = computeEmailMetrics({
        outboundSent: 100,
        repliedCount: 14,
        bouncedCount: 3,
        openedCount: 52,
      });

      expect(metrics.replyRate).toBe(14);
      expect(metrics.bounceRate).toBe(3);
      expect(metrics.openRate).toBe(52);
      expect(metrics.deliveryRate).toBe(97);
    });
  });

  describe('Analytics & Audit Endpoints Authentication Guard', () => {
    it('Rejects unauthenticated requests to analytics and audit-logs with 401', async () => {
      const endpoints = [
        '/api/v1/analytics/overview',
        '/api/v1/analytics/discovery',
        '/api/v1/analytics/email',
        '/api/v1/analytics/campaigns',
        '/api/v1/audit-logs',
      ];

      for (const path of endpoints) {
        const res = await request(app).get(path);
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
      }
    });
  });
});
