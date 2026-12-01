export interface IWebsiteSearchProvider {
  searchOfficialWebsite(businessName: string, city: string, state?: string): Promise<string | null>;
}

export class IndependentWebsiteSearchProvider implements IWebsiteSearchProvider {
  // Directory & social domains that should NOT be considered official standalone business websites
  private directoryBlacklist = [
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

  async searchOfficialWebsite(businessName: string, city: string, state?: string): Promise<string | null> {
    const query = `${businessName} ${city} ${state || ''} official website`.trim();

    // 1. If Bing Search API key is configured, use it first
    const searchApiKey = process.env.WEBSITE_SEARCH_API_KEY;
    if (searchApiKey) {
      try {
        const endpoint = `https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=5`;
        const res = await fetch(endpoint, {
          headers: { 'Ocp-Apim-Subscription-Key': searchApiKey },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data: any = await res.json();
          const items = data.webPages?.value || [];
          for (const item of items) {
            if (item.url && !this.isDirectoryDomain(item.url)) {
              return item.url;
            }
          }
        }
      } catch (e) {
        console.warn('Bing website search failed, trying fallback:', e);
      }
    }

    // 2. Free live web search fallback via DuckDuckGo HTML (skip in unit tests)
    if (process.env.NODE_ENV === 'test') {
      return null;
    }

    try {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${businessName} ${city} ${state || ''}`.trim())}`;
      const res = await fetch(ddgUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const html = await res.text();
        const links = [...html.matchAll(/uddg=([^&"']+)/g)].map((m) => {
          try {
            return decodeURIComponent(m[1]);
          } catch {
            return '';
          }
        });

        for (const candidate of links) {
          if (candidate.startsWith('http') && !this.isDirectoryDomain(candidate)) {
            return candidate;
          }
        }
      }
    } catch {
      // Ignore network/rate-limit errors gracefully
    }

    return null;
  }

  private isDirectoryDomain(url: string): boolean {
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      return this.directoryBlacklist.some((d) => hostname === d || hostname.endsWith(`.${d}`));
    } catch {
      return true;
    }
  }
}

export const websiteSearchProvider = new IndependentWebsiteSearchProvider();
