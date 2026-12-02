import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { demoSiteService } from './demo-site.service.js';

const router = Router();

// Public shareable demo website preview + SVG card image (for email links)
router.get('/lead/:leadId', async (req, res, next) => {
  try {
    const html = await demoSiteService.renderLeadDemoHtml(req.params.leadId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // Allow embedding/viewing cleanly
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' data:;");
    res.send(html);
  } catch (err) {
    next(err);
  }
});

router.get('/lead/:leadId/card.svg', async (req, res, next) => {
  try {
    const svg = await demoSiteService.renderLeadDemoCardSvg(req.params.leadId);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.send(svg);
  } catch (err) {
    next(err);
  }
});

// Authenticated endpoint to generate custom website demo + 5-min meeting email pitch (and optionally auto-send)
router.post('/pitch', requireAuth, async (req, res, next) => {
  try {
    const { leadId, toEmail, autoSend, emailAccountId } = req.body || {};
    const proto = req.get('x-forwarded-proto') || req.protocol;
    const host = req.get('host');
    const baseUrl = host ? `${proto}://${host}` : undefined;

    const result = await demoSiteService.createDemoPitchDraft(
      req.user!.organizationId,
      req.user!.userId,
      { leadId, toEmail, autoSend: Boolean(autoSend), emailAccountId, baseUrl }
    );

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export const demoSiteRoutes = router;
