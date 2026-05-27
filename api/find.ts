import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { FindResult } from '../lib/types.js';
import { handleOptions, setCors } from '../lib/cors.js';

const SEARCH_API = process.env.SEARCH_API_URL || 'https://skills.sh';

async function searchSkillsAPI(query: string): Promise<{ results: FindResult[]; total: number }> {
  try {
    const url = `${SEARCH_API}/api/search?q=${encodeURIComponent(query)}&limit=20`;
    const res = await fetch(url);
    if (!res.ok) return { results: [], total: 0 };

    const data = (await res.json()) as {
      skills: Array<{
        id: string;
        name: string;
        installs: number;
        source: string;
      }>;
    };

    const results = data.skills
      .map(s => ({
        name: s.name,
        slug: s.id,
        source: s.source || '',
        installs: s.installs || 0,
      }))
      .sort((a, b) => b.installs - a.installs);

    return { results, total: results.length };
  } catch {
    return { results: [], total: 0 };
  }
}

async function searchGitHubAPI(query: string): Promise<{ results: FindResult[]; total: number }> {
  try {
    const token = process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'skills-api',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(
      `https://api.github.com/search/code?q=${encodeURIComponent(`${query}+filename:SKILL.md+path:skills`)}&per_page=10`,
      { headers }
    );
    if (!res.ok) return { results: [], total: 0 };

    const data = (await res.json()) as {
      total_count: number;
      items: Array<{
        repository: { full_name: string; html_url: string };
        path: string;
      }>;
    };

    const results: FindResult[] = data.items.map(item => {
      const parts = item.path.split('/');
      const skillDir = parts.length >= 2 ? parts[parts.length - 2] : 'unknown';
      return {
        name: skillDir || 'unknown',
        slug: `${item.repository.full_name}/${skillDir}`,
        source: item.repository.full_name,
        installs: 0,
      };
    });

    return { results, total: data.total_count };
  } catch {
    return { results: [], total: 0 };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (handleOptions(req, res)) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  const query = (req.query.q as string) || '';
  if (!query || query.length < 2) {
    return res.status(400).json({ error: 'Query must be at least 2 characters' });
  }

  try {
    let { results, total } = await searchSkillsAPI(query);

    if (results.length === 0) {
      const gh = await searchGitHubAPI(query);
      results = gh.results;
      total = gh.total;
    }

    return res.status(200).json({ query, total, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
