import { prisma, WebsiteStatus } from '@leadfinder/database';
import { validateUrlForSsrf } from '../../utils/ssrf.util.js';
import { websiteSearchProvider } from './website-search.provider.js';
import { NotFoundError } from '../../utils/errors.util.js';
import { leadScoringService } from '../scoring/scoring.service.js';

export interface WebsiteCheckResult {
  requestedUrl?: string;
  resolvedUrl?: string;
  domain?: string;
  status: WebsiteStatus;
  httpStatus?: number;
  sslValid?: boolean;
  hasCustomDomain?: boolean;
  discoveredEmails?: string[];
  discoveredPhones?: string[];
  evidence: Record<string, unknown>;
}

const IGNORED_EMAIL_DOMAINS = [
  'example.com',
  'sentry.io',
  'wixpress.com',
  'squarespace.com',
  'wordpress.org',
  'w3.org',
  'schema.org',
];

function extractContactsFromHtml(html: string): { emails: string[]; phones: string[] } {
  const emailMatches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const emails = [...new Set(emailMatches.map((e) => e.toLowerCase()))]
    .filter(
      (e) =>
        !e.endsWith('.png') &&
        !e.endsWith('.jpg') &&
        !e.endsWith('.webp') &&
        !e.endsWith('.svg') &&
        !IGNORED_EMAIL_DOMAINS.some((d) => e.endsWith(`@${d}`) || e.includes(d))
    )
    .slice(0, 5);

  const telMatches = [...html.matchAll(/href=["']tel:([^"']+)["']/gi)].map((m) => m[1].trim());
  const phones = [...new Set(telMatches)].slice(0, 3);
  return { emails, phones };
}

export class WebsiteCheckerService {
  async verifyLeadWebsite(organizationId: string, leadId: string): Promise<WebsiteCheckResult> {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, organizationId },
    });

    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }

    let targetUrl = lead.googleWebsite || lead.verifiedWebsite;
    let foundViaSearch = false;

    // Never equate an empty Google website field with proof that no website exists!
    if (!targetUrl) {
      const searchedUrl = await websiteSearchProvider.searchOfficialWebsite(
        lead.businessName,
        lead.city,
        lead.state || undefined
      );

      if (searchedUrl) {
        targetUrl = searchedUrl;
        foundViaSearch = true;
      }
    }

    let checkResult: WebsiteCheckResult;

    if (!targetUrl) {
      // Verified missing through independent search
      checkResult = {
        status: WebsiteStatus.VERIFIED_MISSING,
        evidence: {
          reason: 'Independent multi-source web search confirmed no official business website exists',
          googleFieldEmpty: !lead.googleWebsite,
          independentSearchExecuted: true,
          checkedAt: new Date().toISOString(),
        },
      };
    } else {
      checkResult = await this.inspectUrl(targetUrl);
      if (foundViaSearch) {
        checkResult.evidence.foundViaIndependentSearch = true;
      }
    }

    // Persist check result to database
    try {
      await prisma.$transaction(async (tx) => {
        await tx.websiteCheck.create({
          data: {
            leadId: lead.id,
            requestedUrl: targetUrl || null,
            resolvedUrl: checkResult.resolvedUrl || null,
            domain: checkResult.domain || null,
            status: checkResult.status,
            httpStatus: checkResult.httpStatus || null,
            sslValid: checkResult.sslValid ?? null,
            hasCustomDomain: checkResult.hasCustomDomain ?? null,
            evidence: checkResult.evidence as any,
          },
        });

        // Update lead verifiedWebsite + phone if newly discovered
        await tx.lead.update({
          where: { id: lead.id },
          data: {
            verifiedWebsite: checkResult.resolvedUrl || targetUrl || null,
            ...(!lead.phone && checkResult.discoveredPhones?.length
              ? { phone: checkResult.discoveredPhones[0] }
              : {}),
          },
        });

        // Auto-save discovered public email/phone into LeadContact if not already saved
        const firstEmail = checkResult.discoveredEmails?.[0];
        const firstPhone = checkResult.discoveredPhones?.[0];
        if (firstEmail || firstPhone) {
          const existingContact = await tx.leadContact.findFirst({
            where: {
              leadId: lead.id,
              ...(firstEmail ? { email: firstEmail } : { phone: firstPhone }),
            },
          });
          if (!existingContact) {
            await tx.leadContact.create({
              data: {
                leadId: lead.id,
                name: `${lead.businessName} (Website Contact)`,
                role: 'Public Contact',
                email: firstEmail || null,
                phone: firstPhone || null,
                isPrimary: true,
              },
            });
          }
        }
      });

      // Automatically recalculate deterministic lead score with newly verified website status
      await leadScoringService.calculateLeadScore(organizationId, lead.id);
    } catch (e: any) {
      console.warn('[WebsiteChecker] Database update note:', e.message);
    }

    return checkResult;
  }

  async inspectUrl(rawUrl: string): Promise<WebsiteCheckResult> {
    let normalizedUrl = rawUrl.trim();
    if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    let parsedUrl: URL;
    try {
      // SSRF validation: validates protocol, resolves DNS, blocks private/local IP ranges
      parsedUrl = await validateUrlForSsrf(normalizedUrl);
    } catch (ssrfErr: any) {
      return {
        requestedUrl: normalizedUrl,
        status: WebsiteStatus.BROKEN,
        evidence: {
          error: ssrfErr.message,
          ssrfBlockedOrDnsFailed: true,
        },
      };
    }

    const domain = parsedUrl.hostname.toLowerCase();
    const isHttps = parsedUrl.protocol === 'https:';
    const isCustomDomain = !this.isFreeSubdomain(domain);

    // Fast check for known basic free builder subdomains
    if (this.isFreeSubdomain(domain)) {
      return {
        requestedUrl: normalizedUrl,
        resolvedUrl: parsedUrl.toString(),
        domain,
        status: WebsiteStatus.BASIC,
        sslValid: isHttps,
        hasCustomDomain: false,
        evidence: {
          freeSubdomainProvider: this.getFreeSubdomainProvider(domain),
          isHttps,
        },
      };
    }

    // Fetch site with timeout and safe abort signal
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(parsedUrl.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 (LeadFinder/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      });

      clearTimeout(timeoutId);

      const httpStatus = response.status;
      if (httpStatus >= 400) {
        return {
          requestedUrl: normalizedUrl,
          resolvedUrl: response.url,
          domain,
          status: WebsiteStatus.BROKEN,
          httpStatus,
          sslValid: isHttps,
          hasCustomDomain: isCustomDomain,
          evidence: {
            httpStatus,
            statusText: response.statusText,
          },
        };
      }

      const bodyText = await response.text();
      const lowerBody = bodyText.toLowerCase();
      const extracted = extractContactsFromHtml(bodyText);

      // Check for outdated indicators
      const isMissingViewport = !lowerBody.includes('name="viewport"') && !lowerBody.includes("name='viewport'");
      const hasOldCopyright = /copyright.*?20(0\d|1[0-9]|2[0-2])/.test(lowerBody);
      const isOutdated = isMissingViewport || (!isHttps && hasOldCopyright);

      // Check for basic site builder meta tags or signatures
      const isBasicBuilder =
        lowerBody.includes('wix.com') ||
        lowerBody.includes('weebly.com') ||
        lowerBody.includes('site123') ||
        lowerBody.includes('godaddy website builder');

      let status: WebsiteStatus = WebsiteStatus.PROFESSIONAL;
      if (isBasicBuilder) {
        status = WebsiteStatus.BASIC;
      } else if (isOutdated) {
        status = WebsiteStatus.OUTDATED;
      }

      return {
        requestedUrl: normalizedUrl,
        resolvedUrl: response.url,
        domain,
        status,
        httpStatus,
        sslValid: isHttps,
        hasCustomDomain: isCustomDomain,
        discoveredEmails: extracted.emails,
        discoveredPhones: extracted.phones,
        evidence: {
          httpStatus,
          isHttps,
          hasViewportMeta: !isMissingViewport,
          isBasicBuilder,
          isOutdated,
          discoveredEmailsCount: extracted.emails.length,
          discoveredPhonesCount: extracted.phones.length,
          contentLength: bodyText.length,
        },
      };
    } catch (fetchErr: any) {
      return {
        requestedUrl: normalizedUrl,
        domain,
        status: WebsiteStatus.BROKEN,
        sslValid: false,
        hasCustomDomain: isCustomDomain,
        evidence: {
          networkError: fetchErr.name === 'AbortError' ? 'Connection timed out' : fetchErr.message,
        },
      };
    }
  }

  private isFreeSubdomain(domain: string): boolean {
    const freeProviders = [
      '.wordpress.com',
      '.blogspot.com',
      '.wixsite.com',
      '.weebly.com',
      '.site123.me',
      '.freehosting.',
      '.carrd.co',
      '.squarespace.com',
    ];
    return freeProviders.some((p) => domain.includes(p));
  }

  private getFreeSubdomainProvider(domain: string): string {
    if (domain.includes('wixsite.com')) return 'Wix Free';
    if (domain.includes('wordpress.com')) return 'WordPress.com';
    if (domain.includes('weebly.com')) return 'Weebly';
    if (domain.includes('site123')) return 'Site123';
    return 'Free Subdomain Host';
  }
}

export const websiteCheckerService = new WebsiteCheckerService();
