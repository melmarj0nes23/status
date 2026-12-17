import { BETTERLGU_PROJECTS } from './betterlgu-seed.ts';

export interface ProjectSeed {
  name: string;
  url: string;
  category: string;
  description: string;
}

export const PROJECTS_INDEX_URL = 'https://about.bettergov.ph/projects/';

/**
 * Curated fallback list of BetterGov.ph projects so the monitor works
 * immediately on first boot and even if the projects page is client-rendered.
 */
export const SEED_PROJECTS: ProjectSeed[] = [
  {
    name: 'BetterGov.ph Portal',
    url: 'https://bettergov.ph',
    category: 'Core Portal',
    description: 'Open-source national portal for Philippine government services, directories, and citizen guides.',
  },
  {
    name: 'About BetterGov.ph',
    url: 'https://about.bettergov.ph',
    category: 'Organization',
    description: 'Volunteer-led civic technology movement hub, project catalog, and contributor guide.',
  },
  {
    name: 'Public Audits',
    url: 'https://audits.bettergov.ph',
    category: 'Transparency',
    description: 'Interactive Commission on Audit (COA) annual financial reports and audit findings explorer.',
  },
  {
    name: 'Salaries & Allowances',
    url: 'https://salaries.bettergov.ph',
    category: 'Transparency',
    description: 'COA-audited compensation, salaries, and allowances for government executives and board members.',
  },
  {
    name: 'PlaceCheck',
    url: 'https://placecheck.bettergov.ph',
    category: 'Public Utility',
    description: 'Address-level lookup for nearby schools, transport nodes, healthcare, and hazard context.',
  },
  {
    name: 'Budget Portal',
    url: 'https://budget.bettergov.ph',
    category: 'Transparency',
    description: 'National budget explorer tracking the General Appropriations Act and public spending.',
  },
  {
    name: 'Civic Tech Directory',
    url: 'https://civictech.ph',
    category: 'Community',
    description: 'Directory of Philippine civic tech projects, open data reporting, and civil society organizations.',
  },
  {
    name: 'Budget Data API',
    url: 'https://budget.bettergov.ph/api/v1',
    category: 'Public API',
    description: 'Public REST API for Philippine national budget data (GAA and NEP).',
  },
  {
    name: 'Political Dynasties API',
    url: 'https://dynasties.bettergov.ph/api/v1/persons',
    category: 'Public API',
    description: 'Read-only JSON API tracking Philippine election contests and political dynasties.',
  },
  {
    name: 'Open Data Portal API',
    url: 'https://data.bettergov.ph/api/v1/datasets',
    category: 'Public API',
    description: 'Public REST API for datasets published on data.bettergov.ph.',
  },
  {
    name: 'Philippine Statistics API',
    url: 'https://statistics.bettergov.ph/api/v1',
    category: 'Public API',
    description: 'Structured REST API for Philippine statistics datasets, topics, and dimensions.',
  },
  {
    name: 'Public Audits API',
    url: 'https://audits.bettergov.ph/api',
    category: 'Public API',
    description: 'REST API for Commission on Audit (COA) national and local financial reports.',
  },
  {
    name: 'Open Congress API',
    url: 'https://open-congress-api.bettergov.ph/api',
    category: 'Public API',
    description: 'REST API for Philippine congressional bills, resolutions, senators, and representatives.',
  },
  {
    name: 'BetterGov Weather API',
    url: 'https://bettergov.ph/api/weather',
    category: 'Public API',
    description: 'BetterGov.ph portal weather data endpoint.',
  },
];

const EXCLUDED_HOSTS = new Set([
  'github.com',
  'twitter.com',
  'x.com',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'youtube.com',
  'discord.gg',
  'discord.com',
  't.me',
  'tiktok.com',
  'threads.net',
]);

function normalizeUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (EXCLUDED_HOSTS.has(host)) {
      return null;
    }
    // Skip internal navigation pages on about.bettergov.ph itself
    if (host === 'about.bettergov.ph' && parsed.pathname !== '/' && parsed.pathname !== '') {
      return null;
    }
    // Normalize trailing slash on root paths
    const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${host}${cleanPath}`;
  } catch {
    return null;
  }
}

function stripTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/\(\s*opens in a new tab\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts BetterGov project URLs from the HTML of about.bettergov.ph/projects/.
 */
export function discoverProjectsFromHtml(html: string): ProjectSeed[] {
  const discovered = new Map<string, ProjectSeed>();
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(anchorRegex)) {
    const href = match[1];
    const label = stripTags(match[2]);
    const normalized = normalizeUrl(href);
    if (!normalized || normalized === 'https://about.bettergov.ph/projects') {
      continue;
    }
    if (!discovered.has(normalized)) {
      const host = new URL(normalized).hostname;
      discovered.set(normalized, {
        name: label && label.length >= 2 && label.length <= 80 ? label : host,
        url: normalized,
        category: 'Discovered',
        description: `Discovered from ${PROJECTS_INDEX_URL}`,
      });
    }
  }

  return Array.from(discovered.values());
}

/**
 * Fetches about.bettergov.ph/projects/ (best-effort) and upserts all seed + discovered projects into D1.
 */
export async function syncProjects(db: D1Database, fetchImpl: typeof fetch = fetch): Promise<number> {
  const merged = new Map<string, ProjectSeed>();

  for (const seed of SEED_PROJECTS) {
    merged.set(seed.url, seed);
  }
  for (const lgu of BETTERLGU_PROJECTS) {
    merged.set(lgu.url, lgu);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetchImpl(PROJECTS_INDEX_URL, {
      signal: controller.signal,
      headers: { 'User-Agent': 'BetterGov-Status-Monitor/1.0' },
    });
    clearTimeout(timer);

    if (res.ok) {
      const html = await res.text();
      for (const item of discoverProjectsFromHtml(html)) {
        if (!merged.has(item.url)) {
          merged.set(item.url, item);
        }
      }
    }
  } catch {
    // Non-fatal: fall back to curated seed list
  }

  const statements = Array.from(merged.values()).map((project) =>
    db
      .prepare(
        `INSERT INTO projects (name, url, category, description)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(url) DO UPDATE SET
           name = CASE WHEN projects.category = 'Discovered' THEN excluded.name ELSE projects.name END,
           updated_at = datetime('now')`
      )
      .bind(project.name, project.url, project.category, project.description)
  );

  for (let i = 0; i < statements.length; i += 50) {
    await db.batch(statements.slice(i, i + 50));
  }

  return merged.size;
}
