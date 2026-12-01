import { describe, it, expect } from 'vitest';
import { validateUrlForSsrf } from '../src/utils/ssrf.util.js';
import { leadScoringService } from '../src/modules/scoring/scoring.service.js';
import { WebsiteStatus, LeadPriority } from '@leadfinder/database';
import { aiService } from '../src/modules/ai/ai.service.js';

describe('Phase 3 — SSRF Protection, Website Verification & Lead Scoring Tests', () => {
  describe('SSRF Protection Guard', () => {
    it('Blocks forbidden protocols like ftp, file, gopher', async () => {
      await expect(validateUrlForSsrf('file:///etc/passwd')).rejects.toThrow(/Forbidden URL protocol/);
      await expect(validateUrlForSsrf('ftp://example.com')).rejects.toThrow(/Forbidden URL protocol/);
    });

    it('Blocks internal names and loopback addresses', async () => {
      await expect(validateUrlForSsrf('http://localhost:4000')).rejects.toThrow(/SSRF Protection/);
      await expect(validateUrlForSsrf('http://127.0.0.1:8080')).rejects.toThrow(/SSRF Protection/);
    });

    it('Blocks AWS/cloud metadata address 169.254.169.254', async () => {
      await expect(validateUrlForSsrf('http://169.254.169.254/latest/meta-data')).rejects.toThrow(/SSRF Protection/);
    });

    it('Blocks private RFC1918 subnets', async () => {
      await expect(validateUrlForSsrf('http://10.0.0.5/admin')).rejects.toThrow(/SSRF Protection/);
      await expect(validateUrlForSsrf('http://192.168.1.1/setup')).rejects.toThrow(/SSRF Protection/);
      await expect(validateUrlForSsrf('http://172.16.0.1/dashboard')).rejects.toThrow(/SSRF Protection/);
    });
  });

  describe('Deterministic Lead Scoring Engine (Section 6)', () => {
    it('Accurately computes score for a HOT lead with Missing Website', () => {
      const mockLead = {
        businessName: 'Texas Prime BBQ',
        rating: 4.8,
        reviewsCount: 120, // 100+ -> +25 pts
        phone: '(214) 555-1234', // -> +10 pts
      };

      const mockWebsiteCheck = {
        status: WebsiteStatus.VERIFIED_MISSING, // -> +35 pts
      };

      const breakdown = leadScoringService.computeDeterministicBreakdown(mockLead, mockWebsiteCheck);

      // 35 (missing) + 20 (rating >= 4.0) + 25 (reviews 100+) + 10 (phone) + 10 (active) = 100
      expect(breakdown.websiteScore).toBe(35);
      expect(breakdown.ratingScore).toBe(20);
      expect(breakdown.reviewsScore).toBe(25);
      expect(breakdown.contactScore).toBe(10);
      expect(breakdown.activeScore).toBe(10);
      expect(breakdown.totalScore).toBe(100);
      expect(breakdown.priority).toBe(LeadPriority.HOT);
    });

    it('Accurately computes score for a WARM lead with Basic Free Website', () => {
      const mockLead = {
        businessName: 'Oak Lawn Dental',
        rating: 4.5, // -> +20 pts
        reviewsCount: 60, // 50-99 -> +15 pts
        phone: '(214) 555-9988', // -> +10 pts
      };

      const mockWebsiteCheck = {
        status: WebsiteStatus.BASIC, // -> +15 pts
      };

      const breakdown = leadScoringService.computeDeterministicBreakdown(mockLead, mockWebsiteCheck);

      // 15 (basic) + 20 (rating) + 15 (reviews 50-99) + 10 (contact) + 10 (active) = 70
      expect(breakdown.websiteScore).toBe(15);
      expect(breakdown.totalScore).toBe(70);
      expect(breakdown.priority).toBe(LeadPriority.WARM);
    });

    it('Accurately computes score for COLD lead with Modern Professional Website', () => {
      const mockLead = {
        businessName: 'Modern MedSpa',
        rating: 4.9, // +20
        reviewsCount: 30, // <50 -> +0
        phone: null, // +0
      };

      const mockWebsiteCheck = {
        status: WebsiteStatus.PROFESSIONAL, // -> +0 pts
      };

      const breakdown = leadScoringService.computeDeterministicBreakdown(mockLead, mockWebsiteCheck);

      // 0 (professional) + 20 (rating) + 0 (reviews <50) + 0 (contact) + 10 (active) = 30
      expect(breakdown.websiteScore).toBe(0);
      expect(breakdown.totalScore).toBe(30);
      expect(breakdown.priority).toBe(LeadPriority.COLD);
    });
  });

  describe('AI Opportunity Report Generator', () => {
    it('Generates structured commercial report with correct project tier and weaknesses', () => {
      const mockLead = {
        id: 'test-lead-id',
        businessName: 'Downtown Dallas Bistro',
        category: 'Restaurants',
        city: 'Dallas',
        state: 'TX',
        country: 'United States',
        rating: 4.7,
        reviewsCount: 140,
        googleWebsite: null,
      };

      const score = {
        totalScore: 100,
        priority: LeadPriority.HOT,
      };

      // Call internal report generator
      const report = (aiService as any).generateDeterministicReport(
        mockLead,
        score,
        WebsiteStatus.VERIFIED_MISSING,
        null
      );

      expect(report.leadId).toBe(mockLead.id);
      expect(report.totalScore).toBe(100);
      expect(report.priority).toBe(LeadPriority.HOT);
      expect(report.estimatedProjectTier).toBe('PREMIUM');
      expect(report.websiteWeaknesses.length).toBeGreaterThan(0);
      expect(report.commercialPitchAngle).toContain('Dallas');
    });
  });
});
