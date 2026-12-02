import { prisma, EmailDraftStatus } from '@leadfinder/database';
import { NotFoundError, BadRequestError } from '../../utils/errors.util.js';
import { emailService } from '../email/email.service.js';
import { env } from '../../config/env.js';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCategoryTheme(category: string): { accent: string; services: [string, string, string]; tagline: string } {
  const c = category.toLowerCase();
  if (c.includes('restaurant') || c.includes('food') || c.includes('cafe')) {
    return {
      accent: '#ea580c',
      tagline: 'Fresh Ingredients, Unforgettable Flavors & Online Table Booking',
      services: ['Signature Dine-In Menu', 'Fast Online Ordering & Pickup', 'Private Events & Catering'],
    };
  }
  if (c.includes('dental') || c.includes('clinic') || c.includes('health')) {
    return {
      accent: '#0284c7',
      tagline: 'Trusted Modern Care with Seamless 24/7 Online Appointment Booking',
      services: ['New Patient Consultations', 'Preventive & Family Care', 'Instant Online Scheduling'],
    };
  }
  if (c.includes('car') || c.includes('auto') || c.includes('dealer')) {
    return {
      accent: '#dc2626',
      tagline: 'Certified Inventory, Transparent Pricing & Instant Test-Drive Booking',
      services: ['Verified Vehicle Inventory', 'Flexible Financing Options', 'Schedule a Test Drive Online'],
    };
  }
  return {
    accent: '#4f46e5',
    tagline: `Trusted Local ${category} Serving ${'Your Community'} with Excellence`,
    services: ['Top-Rated Local Service', 'Fast Quote & Inquiry Form', 'Verified Customer Reviews'],
  };
}

export class DemoSiteService {
  async renderLeadDemoHtml(leadId: string): Promise<string> {
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundError('Demo site lead not found');
    }

    const name = escapeHtml(lead.businessName);
    const category = escapeHtml(lead.category);
    const location = escapeHtml([lead.city, lead.state].filter(Boolean).join(', ') || 'Your Area');
    const address = escapeHtml(lead.address || location);
    const phone = escapeHtml(lead.phone || 'Contact Us Online');
    const theme = getCategoryTheme(lead.category);
    const ratingText = lead.rating ? `${lead.rating.toFixed(1)} ★ (${lead.reviewsCount || 0} reviews)` : 'Top-Rated Local Business';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name} | Official Website Preview</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; background: #f8fafc; line-height: 1.6; }
    .banner { background: #0f172a; color: #e2e8f0; text-align: center; padding: 10px 16px; font-size: 13px; }
    .banner span { color: #818cf8; font-weight: 600; }
    header { background: #fff; border-bottom: 1px solid #e2e8f0; padding: 18px 32px; display: flex; justify-content: space-between; align-items: center; max-width: 1120px; margin: 0 auto; }
    .brand { font-size: 20px; font-weight: 800; color: #0f172a; }
    .cta-btn { background: ${theme.accent}; color: #fff; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block; }
    .hero { max-width: 1120px; margin: 48px auto; padding: 0 32px; display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 36px; align-items: center; }
    .badge { display: inline-block; background: #eef2ff; color: #4338ca; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 14px; }
    h1 { font-size: 42px; line-height: 1.15; margin-bottom: 16px; color: #0f172a; }
    .sub { font-size: 18px; color: #475569; margin-bottom: 24px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 10px 25px rgba(15,23,42,0.05); }
    .grid { max-width: 1120px; margin: 40px auto; padding: 0 32px; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 20px; }
    .service-title { font-size: 18px; font-weight: 700; margin-bottom: 8px; }
    footer { text-align: center; padding: 32px; color: #64748b; font-size: 13px; border-top: 1px solid #e2e8f0; margin-top: 48px; }
    @media (max-width: 768px) { .hero { grid-template-columns: 1fr; } h1 { font-size: 32px; } }
  </style>
</head>
<body>
  <div class="banner">Interactive Website Demo Sample built for <span>${name}</span></div>
  <header>
    <div class="brand">${name}</div>
    <a href="#contact" class="cta-btn">Call ${phone}</a>
  </header>
  <section class="hero">
    <div>
      <div class="badge">${category} • ${location}</div>
      <h1>Welcome to ${name}</h1>
      <p class="sub">${escapeHtml(theme.tagline)}. Built to turn local searches in ${location} into direct calls and bookings.</p>
      <a href="#contact" class="cta-btn">Book / Contact Today</a>
    </div>
    <div class="card">
      <div style="font-size:13px;font-weight:700;color:#64748b;margin-bottom:8px;">BUSINESS SNAPSHOT</div>
      <div style="font-size:16px;font-weight:700;margin-bottom:8px;">${ratingText}</div>
      <div style="font-size:14px;color:#475569;margin-bottom:6px;"><strong>Address:</strong> ${address}</div>
      <div style="font-size:14px;color:#475569;"><strong>Phone:</strong> ${phone}</div>
    </div>
  </section>
  <section class="grid">
    ${theme.services
      .map(
        (svc) => `
    <div class="card">
      <div class="service-title">${escapeHtml(svc)}</div>
      <p style="font-size:14px;color:#475569;">Designed for ${name} customers in ${location} with mobile-first speed and instant contact actions.</p>
    </div>`
      )
      .join('')}
  </section>
  <footer id="contact">
    © ${new Date().getFullYear()} ${name} • ${address} • ${phone}
  </footer>
</body>
</html>`;
  }

  async renderLeadDemoCardSvg(leadId: string): Promise<string> {
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      throw new NotFoundError('Demo site lead not found');
    }
    const name = escapeHtml(lead.businessName).slice(0, 34);
    const category = escapeHtml(lead.category).slice(0, 28);
    const location = escapeHtml([lead.city, lead.state].filter(Boolean).join(', ') || 'Local Area').slice(0, 32);
    const theme = getCategoryTheme(lead.category);

    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <rect width="640" height="360" rx="14" fill="#0f172a"/>
  <rect x="16" y="16" width="608" height="328" rx="10" fill="#ffffff"/>
  <rect x="16" y="16" width="608" height="36" rx="10" fill="#f1f5f9"/>
  <circle cx="36" cy="34" r="5" fill="#ef4444"/>
  <circle cx="54" cy="34" r="5" fill="#f59e0b"/>
  <circle cx="72" cy="34" r="5" fill="#10b981"/>
  <rect x="96" y="24" width="320" height="20" rx="5" fill="#e2e8f0"/>
  <text x="108" y="38" font-family="Arial, sans-serif" font-size="11" fill="#475569">https://${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.com</text>
  <text x="40" y="92" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="${theme.accent}">${category.toUpperCase()} • ${location.toUpperCase()}</text>
  <text x="40" y="128" font-family="Arial, sans-serif" font-size="26" font-weight="bold" fill="#0f172a">${name}</text>
  <text x="40" y="156" font-family="Arial, sans-serif" font-size="13" fill="#475569">Custom mobile-ready website preview built for ${name}</text>
  <rect x="40" y="178" width="160" height="36" rx="8" fill="${theme.accent}"/>
  <text x="64" y="201" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#ffffff">Book / Contact Now</text>
  <rect x="40" y="240" width="176" height="76" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="54" y="266" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">${escapeHtml(theme.services[0]).slice(0, 22)}</text>
  <text x="54" y="288" font-family="Arial, sans-serif" font-size="11" fill="#64748b">Fast local discovery</text>
  <rect x="232" y="240" width="176" height="76" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="246" y="266" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">${escapeHtml(theme.services[1]).slice(0, 22)}</text>
  <text x="246" y="288" font-family="Arial, sans-serif" font-size="11" fill="#64748b">Mobile-first design</text>
  <rect x="424" y="240" width="176" height="76" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="438" y="266" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">${escapeHtml(theme.services[2]).slice(0, 22)}</text>
  <text x="438" y="288" font-family="Arial, sans-serif" font-size="11" fill="#64748b">Direct customer calls</text>
</svg>`;
  }

  async createDemoPitchDraft(
    organizationId: string,
    userId: string,
    input: {
      leadId: string;
      toEmail?: string;
      autoSend?: boolean;
      emailAccountId?: string;
      baseUrl?: string;
    }
  ) {
    const lead = await prisma.lead.findFirst({
      where: { id: input.leadId, organizationId },
      include: { contacts: { orderBy: { isPrimary: 'desc' } } },
    });
    if (!lead) {
      throw new NotFoundError('Lead not found');
    }

    const toEmail = input.toEmail?.trim() || lead.contacts.find((c) => c.email)?.email || '';
    if (input.autoSend && !toEmail) {
      throw new BadRequestError('Recipient email is required to auto-send. Please add or provide an email address.');
    }

    const origin = (input.baseUrl || env.APP_URL || 'http://localhost:4000').replace(/\/$/, '');
    const demoUrl = `${origin}/api/v1/demo-sites/lead/${lead.id}`;
    const cardUrl = `${origin}/api/v1/demo-sites/lead/${lead.id}/card.svg`;

    const subject = `I built a quick website demo for ${lead.businessName}`;
    const bodyText = [
      `Hi ${lead.businessName} team,`,
      '',
      `I noticed ${lead.businessName} in ${lead.city} doesn't have an active modern website showing up for local customers yet, so I put together a quick custom website preview for you:`,
      '',
      `Live Website Sample: ${demoUrl}`,
      '',
      `It's mobile-ready and built specifically for your ${lead.category.toLowerCase()} business so local customers can view your services and contact you in one tap.`,
      '',
      `Would you be open to a quick 5-minute call this week to walk through it and see if you'd like to launch it?`,
      '',
      `Best regards,`,
      `LeadFinder Outreach`,
    ].join('\n');

    const bodyHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6; max-width: 600px;">
        <p>Hi <strong>${escapeHtml(lead.businessName)}</strong> team,</p>
        <p>I noticed <strong>${escapeHtml(lead.businessName)}</strong> in ${escapeHtml(lead.city)} doesn't have an active modern website showing up for local customers yet, so I put together a quick custom website sample for you:</p>
        <p style="margin: 18px 0;">
          <a href="${demoUrl}" target="_blank" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: bold;">
            View Your Live Website Demo →
          </a>
        </p>
        <p style="margin: 14px 0;">
          <a href="${demoUrl}" target="_blank">
            <img src="${cardUrl}" alt="Website Demo Preview for ${escapeHtml(lead.businessName)}" style="width: 100%; max-width: 560px; border-radius: 10px; border: 1px solid #e2e8f0;" />
          </a>
        </p>
        <p>Would you be open to a <strong>quick 5-minute call</strong> this week to walk through it?</p>
        <p>Best regards,<br/>LeadFinder Outreach</p>
      </div>
    `.trim();

    let accountId = input.emailAccountId;
    if (!accountId) {
      const defaultAcc = await prisma.emailAccount.findFirst({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      accountId = defaultAcc?.id;
    }

    const draft = await prisma.emailDraft.create({
      data: {
        organizationId,
        leadId: lead.id,
        emailAccountId: accountId || null,
        subject,
        bodyText,
        bodyHtml,
        status: EmailDraftStatus.APPROVED,
        approvedById: userId,
        approvedAt: new Date(),
        metadata: {
          recipientEmail: toEmail || null,
          tone: 'professional',
          demoUrl,
          cardUrl,
        },
      },
    });

    if (input.autoSend && accountId && toEmail) {
      const sent = await emailService.sendApprovedDraft(organizationId, draft.id, userId, {
        emailAccountId: accountId,
      });
      return {
        draft,
        sentMessage: sent.message,
        demoUrl,
        cardUrl,
        sent: true,
      };
    }

    return {
      draft,
      demoUrl,
      cardUrl,
      sent: false,
    };
  }
}

export const demoSiteService = new DemoSiteService();
