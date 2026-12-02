import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/create-app.js';
import { encryptSecret, decryptSecret, encryptJson, decryptJson } from '../src/utils/crypto.util.js';
import { buildMimeMessage } from '../src/modules/email/adapters/gmail.adapter.js';
import { checkSuppressionMatch } from '../src/modules/email/email.service.js';
import { aiService } from '../src/modules/ai/ai.service.js';
import { generateAccessToken } from '../src/utils/jwt.util.js';
import { USER_ROLE } from '@leadfinder/shared';
import { WebsiteStatus, LeadStatus } from '@leadfinder/database';

describe('Phase 5 — AI Email, Encryption, Adapters & Approval Safeguards Tests', () => {
  const app = createApp();

  const mockToken = generateAccessToken({
    userId: 'email-tester-id',
    email: 'outreach@leadfinder.app',
    organizationId: 'email-org-id',
    role: USER_ROLE.ADMIN,
  });

  describe('AES-256-GCM Secret Encryption', () => {
    it('Encrypts and decrypts OAuth/SMTP credential JSON with unique random IVs', () => {
      const payload = {
        accessToken: 'ya29.sample_access_token',
        refreshToken: '1//0gSampleRefreshToken',
        expiresAt: 1800000000000,
      };

      const enc1 = encryptJson(payload);
      const enc2 = encryptJson(payload);

      expect(enc1).not.toBe(enc2); // Unique random IV every time
      expect(enc1).toMatch(/^v1:/);
      expect(enc1).not.toContain('ya29.sample_access_token');

      const decrypted = decryptJson<typeof payload>(enc1);
      expect(decrypted).toEqual(payload);
    });

    it('Rejects tampered ciphertext via GCM authentication tag', () => {
      const encrypted = encryptSecret('super-sensitive-oauth-token');
      const parts = encrypted.split(':');
      // Tamper with ciphertext
      parts[3] = Buffer.from('tampered-data').toString('base64');
      const tampered = parts.join(':');

      expect(() => decryptSecret(tampered)).toThrow();
    });
  });

  describe('Gmail MIME Builder & Suppression Policy', () => {
    it('Builds valid RFC 2822 multipart/alternative MIME message with List-Unsubscribe', () => {
      const mime = buildMimeMessage({
        fromEmail: 'outreach@leadfinder.app',
        fromName: 'LeadFinder',
        toEmail: 'owner@dallasbbq.com',
        subject: 'Quick idea for North Texas BBQ',
        bodyText: 'Hello team,\n\nWe can build a fast website.',
        bodyHtml: '<p>Hello team,</p><p>We can build a fast website.</p>',
        unsubscribeUrl: 'mailto:outreach@leadfinder.app?subject=unsubscribe',
      });

      expect(mime).toContain('From: "LeadFinder" <outreach@leadfinder.app>');
      expect(mime).toContain('To: owner@dallasbbq.com');
      expect(mime).toContain('Subject: Quick idea for North Texas BBQ');
      expect(mime).toContain('List-Unsubscribe: <mailto:outreach@leadfinder.app?subject=unsubscribe>');
      expect(mime).toContain('Content-Type: text/plain; charset="UTF-8"');
      expect(mime).toContain('Content-Type: text/html; charset="UTF-8"');
    });

    it('Blocks sending when lead is DO_NOT_CONTACT or email/domain is suppressed', () => {
      const dnc = checkSuppressionMatch('owner@shop.com', LeadStatus.DO_NOT_CONTACT, []);
      expect(dnc.suppressed).toBe(true);

      const emailSup = checkSuppressionMatch('Owner@Shop.com', LeadStatus.QUALIFIED, [
        { email: 'owner@shop.com', reason: 'UNSUBSCRIBED' },
      ]);
      expect(emailSup.suppressed).toBe(true);

      const domainSup = checkSuppressionMatch('sales@blocked-agency.com', LeadStatus.QUALIFIED, [
        { domain: 'blocked-agency.com', reason: 'MANUAL_DO_NOT_CONTACT' },
      ]);
      expect(domainSup.suppressed).toBe(true);

      const allowed = checkSuppressionMatch('hello@validbusiness.com', LeadStatus.QUALIFIED, [
        { email: 'other@validbusiness.com', reason: 'UNSUBSCRIBED' },
      ]);
      expect(allowed.suppressed).toBe(false);
    });
  });

  describe('AI Personalized Email Generation Policy', () => {
    it('Refuses silent mock fallback when OPENAI_API_KEY is absent unless explicitly requested', async () => {
      const originalOpenAi = process.env.OPENAI_API_KEY;
      const originalGemini = process.env.GEMINI_API_KEY;
      delete process.env.OPENAI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      await expect(
        aiService.generatePersonalizedEmail({
          businessName: 'North Texas Smokehouse',
          category: 'Restaurants',
          city: 'Dallas',
          state: 'TX',
          rating: 4.7,
          reviewsCount: 180,
          websiteStatus: WebsiteStatus.VERIFIED_MISSING,
          senderOrgName: 'LeadFinder',
          tone: 'PROFESSIONAL',
          allowTemplateFallback: false,
        })
      ).rejects.toThrow(/OPENAI_API_KEY is not configured/);

      if (originalOpenAi) process.env.OPENAI_API_KEY = originalOpenAi;
      if (originalGemini) process.env.GEMINI_API_KEY = originalGemini;
    });

    it('Produces clearly tagged template_fallback preview when explicitly requested', async () => {
      const originalOpenAi = process.env.OPENAI_API_KEY;
      const originalGemini = process.env.GEMINI_API_KEY;
      delete process.env.OPENAI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const result = await aiService.generatePersonalizedEmail({
        businessName: 'North Texas Smokehouse',
        category: 'Restaurants',
        city: 'Dallas',
        state: 'TX',
        rating: 4.7,
        reviewsCount: 180,
        websiteStatus: WebsiteStatus.VERIFIED_MISSING,
        senderOrgName: 'LeadFinder',
        tone: 'FRIENDLY',
        allowTemplateFallback: true,
      });

      expect(result.mode).toBe('template_fallback');
      expect(result.subject).toContain('North Texas Smokehouse');
      expect(result.bodyText).toContain('4.7-star');
      expect(result.bodyText).toContain('unsubscribe');
      expect(result.bodyHtml).toContain('<p>');

      if (originalOpenAi) process.env.OPENAI_API_KEY = originalOpenAi;
      if (originalGemini) process.env.GEMINI_API_KEY = originalGemini;
    });
  });

  describe('Email API Routes & Validation Guards', () => {
    it('GET /api/v1/email/status returns integration readiness without leaking secrets', async () => {
      const res = await request(app)
        .get('/api/v1/email/status')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('openai');
      expect(res.body.data).toHaveProperty('gmailOAuth');
      expect(res.body.data).toHaveProperty('smtp');
      expect(JSON.stringify(res.body.data)).not.toContain('ENCRYPTION_KEY');
    });

    it('POST /api/v1/email/accounts/smtp rejects invalid SMTP payload', async () => {
      const res = await request(app)
        .post('/api/v1/email/accounts/smtp')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ emailAddress: 'bad-email', host: '' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/email/suppressions requires either email or domain', async () => {
      const res = await request(app)
        .post('/api/v1/email/suppressions')
        .set('Authorization', `Bearer ${mockToken}`)
        .send({ reason: 'UNSUBSCRIBED' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('GET /api/v1/email/oauth/google/url returns safe setup error when Gmail OAuth env vars are missing', async () => {
      const res = await request(app)
        .get('/api/v1/email/oauth/google/url')
        .set('Authorization', `Bearer ${mockToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Gmail OAuth 2.0 is not configured');
    });
  });
});
