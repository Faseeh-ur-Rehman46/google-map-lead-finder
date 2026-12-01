import { prisma, WebsiteStatus } from '@leadfinder/database';
import { env } from '../../config/env.js';
import { AppError, NotFoundError } from '../../utils/errors.util.js';
import { leadScoringService } from '../scoring/scoring.service.js';

export interface OpportunityReport {
  leadId: string;
  businessName: string;
  category: string;
  totalScore: number;
  priority: string;
  executiveSummary: string;
  websiteWeaknesses: string[];
  commercialPitchAngle: string;
  recommendedOffering: string;
  estimatedProjectTier: 'STARTER' | 'STANDARD' | 'PREMIUM';
  generatedAt: string;
  aiModelUsed: string;
}

export interface GeneratePersonalizedEmailParams {
  businessName: string;
  category: string;
  city: string;
  state?: string | null;
  rating?: number | null;
  reviewsCount?: number | null;
  websiteStatus: WebsiteStatus;
  currentWebsite?: string | null;
  contactName?: string | null;
  senderOrgName: string;
  tone: 'PROFESSIONAL' | 'FRIENDLY' | 'DIRECT';
  customInstructions?: string;
  allowTemplateFallback?: boolean;
}

export interface GeneratedEmailContent {
  subject: string;
  bodyText: string;
  bodyHtml: string;
  mode: 'real' | 'template_fallback';
  model: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textToSimpleHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para.trim()).replace(/\n/g, '<br />')}</p>`)
    .join('\n');
}

export class AiService {
  private async callGeminiJson(prompt: string, temperature = 0.5): Promise<{ parsed: any; model: string }> {
    const apiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY;
    const primaryModel = process.env.GEMINI_MODEL || env.GEMINI_MODEL || 'gemini-flash-lite-latest';
    const candidateModels = [...new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite-preview', 'gemini-flash-latest'])];

    let lastErr = 'Gemini API request failed';

    for (const model of candidateModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature,
          },
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (res.ok) {
        const data: any = await res.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        return { parsed: JSON.parse(cleaned), model };
      }

      lastErr = `HTTP ${res.status} (${model}): ${(await res.text()).slice(0, 200)}`;
      // Retry next candidate on 503/404/429
      if (![404, 429, 503].includes(res.status)) {
        break;
      }
    }

    throw new AppError(`Gemini AI generation failed: ${lastErr}`, 502, 'GEMINI_GENERATION_FAILED');
  }

  async generateOpportunityReport(organizationId: string, leadId: string): Promise<OpportunityReport> {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, organizationId },
      include: {
        websiteChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
        score: true,
      },
    });

    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }

    // Ensure deterministic score breakdown exists
    let score = lead.score;
    if (!score) {
      score = await leadScoringService.calculateLeadScore(organizationId, lead.id);
    }

    const latestCheck = lead.websiteChecks[0];
    const websiteStatus =
      latestCheck?.status || (lead.googleWebsite ? WebsiteStatus.UNVERIFIED : WebsiteStatus.VERIFIED_MISSING);

    const openaiKey = process.env.OPENAI_API_KEY || env.OPENAI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY;

    const prompt = `You are a senior agency strategist for LeadFinder, specializing in B2B web design, local SEO, and digital transformation.
Analyze this local business prospect and produce a high-converting lead qualification report:

Business: "${lead.businessName}"
Category: "${lead.category}"
Location: "${lead.city}, ${lead.state || lead.country}"
Rating: ${lead.rating || 'N/A'} (${lead.reviewsCount || 0} reviews)
Website Status: ${websiteStatus}
Current URL: ${lead.verifiedWebsite || lead.googleWebsite || 'None (Missing)'}
Deterministic Lead Score: ${score.totalScore}/100 (Priority: ${score.priority})

Important Rule: Do NOT modify or recalculate the numerical score (${score.totalScore}). Use it as given.

Respond ONLY with valid JSON with this exact structure:
{
  "executiveSummary": "2-3 sentences explaining why this business is a prime client for web development or redesign",
  "websiteWeaknesses": ["Weakness 1", "Weakness 2", "Weakness 3"],
  "commercialPitchAngle": "Strategic value proposition and messaging angle to hook the owner",
  "recommendedOffering": "e.g. Modern Mobile-First Custom Web Development + Local SEO Foundation",
  "estimatedProjectTier": "STARTER" | "STANDARD" | "PREMIUM"
}`;

    if (openaiKey) {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: env.OPENAI_MODEL,
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
            temperature: 0.3,
          }),
        });

        if (res.ok) {
          const data: any = await res.json();
          const parsed = JSON.parse(data.choices[0].message.content);
          return {
            leadId: lead.id,
            businessName: lead.businessName,
            category: lead.category,
            totalScore: score.totalScore,
            priority: score.priority,
            executiveSummary: parsed.executiveSummary,
            websiteWeaknesses: parsed.websiteWeaknesses,
            commercialPitchAngle: parsed.commercialPitchAngle,
            recommendedOffering: parsed.recommendedOffering,
            estimatedProjectTier: parsed.estimatedProjectTier || 'STANDARD',
            generatedAt: new Date().toISOString(),
            aiModelUsed: `OpenAI ${env.OPENAI_MODEL}`,
          };
        }
      } catch (err) {
        console.warn('[AiService] OpenAI call fallback:', err);
      }
    } else if (geminiKey) {
      try {
        const { parsed, model } = await this.callGeminiJson(prompt, 0.3);
        return {
          leadId: lead.id,
          businessName: lead.businessName,
          category: lead.category,
          totalScore: score.totalScore,
          priority: score.priority,
          executiveSummary: parsed.executiveSummary,
          websiteWeaknesses: parsed.websiteWeaknesses,
          commercialPitchAngle: parsed.commercialPitchAngle,
          recommendedOffering: parsed.recommendedOffering,
          estimatedProjectTier: parsed.estimatedProjectTier || 'STANDARD',
          generatedAt: new Date().toISOString(),
          aiModelUsed: `Google Gemini (${model})`,
        };
      } catch (err) {
        console.warn('[AiService] Gemini call fallback to deterministic synthesis:', err);
      }
    }

    // Deterministic Rule-Based Opportunity Synthesis (Fallback / Test mode)
    return this.generateDeterministicReport(lead, score, websiteStatus, latestCheck);
  }

  async generatePersonalizedEmail(
    params: GeneratePersonalizedEmailParams
  ): Promise<GeneratedEmailContent> {
    const openaiKey = process.env.OPENAI_API_KEY || '';
    const geminiKey = process.env.GEMINI_API_KEY || '';

    if (!openaiKey && !geminiKey) {
      if (!params.allowTemplateFallback) {
        throw new AppError(
          'OPENAI_API_KEY is not configured (and GEMINI_API_KEY is not set). Add GEMINI_API_KEY or OPENAI_API_KEY to .env to generate AI emails, or enable template fallback explicitly for preview drafting.',
          422,
          'OPENAI_API_KEY_MISSING',
          {
            setupInstructions: [
              '1. Free option: Get a Gemini API key from https://aistudio.google.com/apikey and set GEMINI_API_KEY in .env',
              '2. Or get an OpenAI key from https://platform.openai.com/api-keys and set OPENAI_API_KEY in .env',
              '3. Restart the API server',
            ],
          }
        );
      }

      return this.buildTemplateEmail(params);
    }

    const websiteObservation = this.describeWebsiteObservation(
      params.websiteStatus,
      params.currentWebsite
    );

    const prompt = `You are a senior B2B outreach copywriter writing on behalf of ${params.senderOrgName}.
Write a concise, genuine, personalized cold outreach email (under 160 words) to a local business.

Prospect Details:
- Business Name: ${params.businessName}
- Contact Name: ${params.contactName || 'Business Owner / Team'}
- Category: ${params.category}
- Location: ${params.city}${params.state ? `, ${params.state}` : ''}
- Public Reputation: ${params.rating ? `${params.rating}-star rating` : 'Established local presence'}${params.reviewsCount ? ` (${params.reviewsCount} reviews)` : ''}
- Verified Website Observation: ${websiteObservation}
- Desired Tone: ${params.tone}
${params.customInstructions ? `- Additional Instructions: ${params.customInstructions}` : ''}

Strict Requirements:
- Be respectful, truthful, and non-spammy. Never fabricate metrics or fake audits.
- Reference their reputation and verified website observation naturally.
- Propose a brief, low-friction 10-minute call or mockup preview.
- End with a short, courteous opt-out line (e.g., "If you'd prefer not to hear from us, just reply and we won't reach out again.").

Respond ONLY with valid JSON:
{
  "subject": "Short, natural subject line (under 65 chars)",
  "bodyText": "Plain text email body with clear paragraph breaks"
}`;

    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          temperature: 0.6,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new AppError(
          `OpenAI email generation failed (${res.status}): ${errText}`,
          502,
          'OPENAI_GENERATION_FAILED'
        );
      }

      const data: any = await res.json();
      const parsed = JSON.parse(data.choices[0].message.content);
      const subject = String(parsed.subject || '').trim();
      const bodyText = String(parsed.bodyText || '').trim();

      if (!subject || !bodyText) {
        throw new AppError('OpenAI returned an incomplete email draft', 502, 'OPENAI_INVALID_RESPONSE');
      }

      return {
        subject,
        bodyText,
        bodyHtml: textToSimpleHtml(bodyText),
        mode: 'real',
        model: `OpenAI ${env.OPENAI_MODEL}`,
      };
    }

    // Use Google Gemini API
    const { parsed, model } = await this.callGeminiJson(prompt, 0.6);
    const subject = String(parsed.subject || '').trim();
    const bodyText = String(parsed.bodyText || '').trim();

    if (!subject || !bodyText) {
      throw new AppError('Gemini returned an incomplete email draft', 502, 'GEMINI_INVALID_RESPONSE');
    }

    return {
      subject,
      bodyText,
      bodyHtml: textToSimpleHtml(bodyText),
      mode: 'real',
      model: `Google Gemini (${model})`,
    };
  }

  private describeWebsiteObservation(status: WebsiteStatus, currentWebsite?: string | null): string {
    switch (status) {
      case WebsiteStatus.VERIFIED_MISSING:
        return 'Independent web search confirmed no dedicated official business website currently exists.';
      case WebsiteStatus.BROKEN:
        return `Their listed website (${currentWebsite || 'domain'}) appears unreachable or returns an error.`;
      case WebsiteStatus.OUTDATED:
        return `Their website (${currentWebsite || 'domain'}) shows outdated mobile/SSL issues.`;
      case WebsiteStatus.BASIC:
        return `Their website (${currentWebsite || 'domain'}) runs on a basic free builder/subdomain rather than a custom domain.`;
      case WebsiteStatus.PROFESSIONAL:
        return `They have an active website (${currentWebsite || 'domain'}) that may benefit from conversion and local SEO optimization.`;
      default:
        return currentWebsite
          ? `Listed website (${currentWebsite}) is pending deep verification.`
          : 'No official website was listed on their business profile.';
    }
  }

  public buildTemplateEmail(params: GeneratePersonalizedEmailParams): GeneratedEmailContent {
    const greeting = params.contactName ? `Hi ${params.contactName},` : `Hello ${params.businessName} team,`;
    const locationStr = `${params.city}${params.state ? `, ${params.state}` : ''}`;
    const ratingLine =
      params.rating && params.reviewsCount
        ? `I noticed ${params.businessName}'s strong ${params.rating}-star reputation across ${params.reviewsCount} reviews in ${locationStr}.`
        : `I came across ${params.businessName} while researching established ${params.category.toLowerCase()} businesses in ${locationStr}.`;

    let opportunityLine = '';
    if (params.websiteStatus === WebsiteStatus.VERIFIED_MISSING) {
      opportunityLine = `It looks like ${params.businessName} doesn't currently have a dedicated website, which often means high-intent local customers searching online end up calling competitors instead.`;
    } else if (params.websiteStatus === WebsiteStatus.BROKEN) {
      opportunityLine = `When I tried visiting your listed website (${params.currentWebsite || 'domain'}), it wasn't loading properly—potentially costing you local inquiries.`;
    } else if (params.websiteStatus === WebsiteStatus.OUTDATED || params.websiteStatus === WebsiteStatus.BASIC) {
      opportunityLine = `While your local reputation is impressive, upgrading your current web presence to a fast, mobile-first custom website could convert significantly more local searchers into booked customers.`;
    } else {
      opportunityLine = `We help established ${params.category.toLowerCase()} teams turn more local search traffic into direct inquiries through modern web design and local SEO.`;
    }

    const closingByTone =
      params.tone === 'DIRECT'
        ? `Would you be open to a quick 10-minute chat this week so I can share a complimentary concept tailored for ${params.businessName}?`
        : params.tone === 'FRIENDLY'
        ? `If you're open to it, I'd love to send over a quick, no-obligation preview of what a refreshed website could look like for ${params.businessName}.`
        : `Would you be open to a brief conversation this week to discuss how ${params.senderOrgName} could support ${params.businessName}'s online presence?`;

    const subject =
      params.websiteStatus === WebsiteStatus.VERIFIED_MISSING
        ? `Quick idea for ${params.businessName}'s online presence`
        : `Idea for ${params.businessName} in ${params.city}`;

    const bodyText = [
      greeting,
      ratingLine,
      opportunityLine,
      closingByTone,
      `Best regards,\n${params.senderOrgName} Team`,
      `If you'd prefer not to receive emails from us, just reply with "unsubscribe" and we'll remove your address immediately.`,
    ].join('\n\n');

    return {
      subject,
      bodyText,
      bodyHtml: textToSimpleHtml(bodyText),
      mode: 'template_fallback',
      model: 'LeadFinder Template Preview (OPENAI_API_KEY not configured)',
    };
  }

  private generateDeterministicReport(
    lead: any,
    score: any,
    websiteStatus: WebsiteStatus,
    _latestCheck: any
  ): OpportunityReport {
    const weaknesses: string[] = [];

    if (websiteStatus === WebsiteStatus.VERIFIED_MISSING) {
      weaknesses.push('No discoverable business website exists across multi-source queries');
      weaknesses.push('Losing significant local search volume and direct customer conversions to competitors');
      weaknesses.push('Relying solely on directory listings without branded digital ownership');
    } else if (websiteStatus === WebsiteStatus.BROKEN) {
      weaknesses.push('Existing website domain fails to resolve or returns HTTP error status');
      weaknesses.push('Damaging customer trust and paid advertising landing experience');
      weaknesses.push('Broken customer inquiry and contact channels');
    } else if (websiteStatus === WebsiteStatus.BASIC) {
      weaknesses.push('Built on free subdomain hosting without dedicated business branding');
      weaknesses.push('Restricted SEO customization and slow third-party template load speeds');
      weaknesses.push('Unprofessional appearance for high-ticket local transactions');
    } else if (websiteStatus === WebsiteStatus.OUTDATED) {
      weaknesses.push('Missing viewport mobile responsiveness for smartphone users');
      weaknesses.push('Insecure HTTP protocol (missing active SSL certificate)');
      weaknesses.push('Stale copyright and legacy styling outdated by 3+ years');
    } else {
      weaknesses.push('Modern site exists; opportunity focused on conversion rate optimization and SEO growth');
    }

    const executiveSummary = `${lead.businessName} is an established ${lead.category} in ${lead.city} with a stellar customer rating of ${lead.rating || '4.0+'} across ${lead.reviewsCount || 0} reviews. However, their digital footprint has a critical vulnerability (${websiteStatus.replace(/_/g, ' ')}), creating an exceptional opportunity for LeadFinder to deliver a high-converting web solution.`;

    const commercialPitchAngle = `Highlight that their ${lead.reviewsCount || 50}+ happy customers are driving demand, but they are leaking high-value leads every month because prospects searching for "${lead.category} in ${lead.city}" cannot view their menu/services on a professional website.`;

    const tier = (lead.reviewsCount || 0) >= 100 ? 'PREMIUM' : (lead.reviewsCount || 0) >= 50 ? 'STANDARD' : 'STARTER';

    return {
      leadId: lead.id,
      businessName: lead.businessName,
      category: lead.category,
      totalScore: score.totalScore,
      priority: score.priority,
      executiveSummary,
      websiteWeaknesses: weaknesses,
      commercialPitchAngle,
      recommendedOffering: 'LeadFinder Performance Web Engine + Local Map-Pack SEO',
      estimatedProjectTier: tier,
      generatedAt: new Date().toISOString(),
      aiModelUsed: 'LeadFinder Deterministic Intelligence Engine v1.0',
    };
  }
}

export const aiService = new AiService();
