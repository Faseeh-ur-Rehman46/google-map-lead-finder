import { PlaceResult } from '@leadfinder/shared';

const DIRECTORY_DOMAINS = [
  'facebook.com',
  'instagram.com',
  'yelp.com',
  'tripadvisor.com',
  'yellowpages.com',
  'mapquest.com',
  'bbb.org',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'tiktok.com',
  'groupon.com',
  'zoominfo.com',
  'manta.com',
  'doordash.com',
  'ubereats.com',
  'grubhub.com',
  'seamless.com',
  'postmates.com',
  'opentable.com',
  'zomato.com',
  'foursquare.com',
  'duckduckgo.com',
  'google.com',
  'bing.com',
  'wikipedia.org',
];

const IGNORED_EMAIL_DOMAINS = [
  'example.com',
  'sentry.io',
  'wixpress.com',
  'squarespace.com',
  'wordpress.com',
  'schema.org',
  'w3.org',
  'googleapis.com',
  'gstatic.com',
];

function isDirectoryUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return DIRECTORY_DOMAINS.some((d) => hostname === d || hostname.endsWith(`.${d}`));
  } catch {
    return true;
  }
}

export function extractContactsFromText(htmlOrText: string): { email?: string; phone?: string } {
  const emails = new Set<string>();

  for (const m of htmlOrText.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
    emails.add(m[1].toLowerCase());
  }
  for (const m of htmlOrText.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g)) {
    const candidate = m[1].toLowerCase();
    if (!/\.(png|jpg|jpeg|gif|svg|webp|css|js|woff|woff2)$/i.test(candidate)) {
      emails.add(candidate);
    }
  }

  const validEmail = Array.from(emails).find((e) => {
    const domain = e.split('@')[1] || '';
    return domain.length > 3 && !IGNORED_EMAIL_DOMAINS.some((d) => domain.includes(d));
  });

  let phone: string | undefined;
  const telMatch = htmlOrText.match(/tel:([+\d()\s.-]{7,20})/i);
  if (telMatch) {
    phone = telMatch[1].trim();
  } else {
    const phoneMatch = htmlOrText.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
    if (phoneMatch) {
      phone = phoneMatch[0].trim();
    }
  }

  return { email: validEmail, phone };
}

function extractRatingAndReviews(text: string): { rating?: number; reviewsCount?: number } {
  // Match patterns like "4.6 (312 reviews)", "4.5 stars · 120 reviews", "4.7/5 (85)"
  const patterns = [
    /([1-5]\.\d)\s*(?:stars?|\/\s*5)?\s*[·•(\s-]+\s*(\d[\d,]*)\s*(?:reviews?|ratings?|votes?)/i,
    /Rating:\s*([1-5]\.\d)\s*[·•(\s-]+\s*(\d[\d,]*)\s*(?:reviews?|votes?)/i,
    /([1-5]\.\d)\s*\((\d[\d,]*)\)/,
  ];

  for (const rx of patterns) {
    const m = text.match(rx);
    if (m) {
      const rating = parseFloat(m[1]);
      const reviewsCount = parseInt(m[2].replace(/,/g, ''), 10);
      if (!Number.isNaN(rating) && rating >= 1 && rating <= 5 && !Number.isNaN(reviewsCount)) {
        return { rating, reviewsCount };
      }
    }
  }
  return {};
}

async function fetchTextSafe(url: string, timeoutMs = 3000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 200_000);
  } catch {
    return null;
  }
}

async function enrichFromWebsite(websiteUrl: string): Promise<{ email?: string; phone?: string }> {
  const normalized = websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`;
  const html = await fetchTextSafe(normalized, 2800);
  if (!html) return {};

  const primary = extractContactsFromText(html);
  if (primary.email) return primary;

  // Try /contact or /contact-us if email wasn't on homepage
  try {
    const origin = new URL(normalized).origin;
    const contactHtml = (await fetchTextSafe(`${origin}/contact`, 2200)) || (await fetchTextSafe(`${origin}/contact-us`, 2200));
    if (contactHtml) {
      const secondary = extractContactsFromText(contactHtml);
      return {
        email: secondary.email || primary.email,
        phone: primary.phone || secondary.phone,
      };
    }
  } catch {
    // Ignore invalid URL
  }

  return primary;
}

async function enrichViaSerper(place: PlaceResult): Promise<Partial<PlaceResult> | null> {
  const serperKey = process.env.SERPER_API_KEY;
  if (!serperKey) return null;

  try {
    const res = await fetch('https://google.serper.dev/maps', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: `${place.name} ${place.city || ''} ${place.state || ''}`.trim(),
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const match = data.places?.[0];
    if (!match) return null;

    return {
      rating: typeof match.rating === 'number' ? match.rating : place.rating,
      reviewsCount: typeof match.ratingCount === 'number' ? match.ratingCount : place.reviewsCount,
      googleWebsite: match.website || place.googleWebsite,
      nationalPhoneNumber: match.phoneNumber || place.nationalPhoneNumber,
    };
  } catch {
    return null;
  }
}

async function enrichSinglePlace(place: PlaceResult): Promise<PlaceResult> {
  const updated: PlaceResult = { ...place };

  // 1. Optional Serper.dev Google Maps enrichment (real Google rating + reviewCount + website + phone)
  const serperData = await enrichViaSerper(updated);
  if (serperData) {
    Object.assign(updated, serperData);
  }

  // 2. If website, email, or reviews are missing, run lightweight DuckDuckGo HTML search
  if (!updated.googleWebsite || !updated.email || !updated.reviewsCount) {
    const query = `${updated.name} ${updated.city || ''} ${updated.state || ''}`.trim();
    const ddgHtml = await fetchTextSafe(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, 3000);
    if (ddgHtml) {
      if (!updated.googleWebsite) {
        const links = [...ddgHtml.matchAll(/uddg=([^&"']+)/g)].map((m) => {
          try {
            return decodeURIComponent(m[1]);
          } catch {
            return '';
          }
        });
        const official = links.find((u) => u.startsWith('http') && !isDirectoryUrl(u));
        if (official) updated.googleWebsite = official;
      }

      if (!updated.reviewsCount || !updated.rating) {
        const plain = ddgHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const parsed = extractRatingAndReviews(plain);
        if (parsed.rating) updated.rating = parsed.rating;
        if (parsed.reviewsCount) updated.reviewsCount = parsed.reviewsCount;
      }

      if (!updated.email || !updated.nationalPhoneNumber) {
        const snippetContacts = extractContactsFromText(ddgHtml);
        if (!updated.email && snippetContacts.email) updated.email = snippetContacts.email;
        if (!updated.nationalPhoneNumber && snippetContacts.phone) updated.nationalPhoneNumber = snippetContacts.phone;
      }
    }
  }

  // 3. If we have a website and still need email or phone, scrape the website directly
  if (updated.googleWebsite && (!updated.email || !updated.nationalPhoneNumber)) {
    const siteContacts = await enrichFromWebsite(updated.googleWebsite);
    if (!updated.email && siteContacts.email) updated.email = siteContacts.email;
    if (!updated.nationalPhoneNumber && siteContacts.phone) updated.nationalPhoneNumber = siteContacts.phone;
  }

  return updated;
}

export async function enrichPlaces(places: PlaceResult[], maxEnrich = 12): Promise<PlaceResult[]> {
  if (process.env.NODE_ENV === 'test' || places.length === 0) {
    return places;
  }

  const head = places.slice(0, maxEnrich);
  const tail = places.slice(maxEnrich);
  const concurrency = 4;
  const enrichedHead: PlaceResult[] = new Array(head.length);

  for (let i = 0; i < head.length; i += concurrency) {
    const batch = head.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((p) => enrichSinglePlace(p)));
    results.forEach((res, idx) => {
      enrichedHead[i + idx] = res;
    });
  }

  return [...enrichedHead, ...tail];
}
