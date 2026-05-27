import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOptions, setCors } from '../lib/cors.js';

const BASE = 'https://skills-api-one.vercel.app';

const usage = {
  name: 'skills-api',
  version: '1.0.0',
  description: 'Discover and search agent skills via HTTP API. No filesystem, no cloning — pure JSON.',
  endpoints: [
    {
      method: 'GET',
      path: '/api/help',
      description: 'This page. Returns API documentation.',
      example: `${BASE}/api/help`,
    },
    {
      method: 'GET',
      path: '/api/find',
      description: 'Search for skills by keyword. Proxies to skills.sh API, falls back to GitHub code search.',
      params: [
        { name: 'q', required: true, type: 'string', description: 'Search query (min 2 chars)' },
      ],
      response: `{\n  "query": "accessibility",\n  "total": 15,\n  "results": [\n    { "name": "...", "slug": "...", "source": "...", "installs": 1234 }\n  ]\n}`,
      example: `${BASE}/api/find?q=accessibility`,
    },
    {
      method: 'POST',
      path: '/api/add',
      description: 'Discover skills from a GitHub repository. Returns skill metadata + file contents.',
      body: {
        source: { required: true, type: 'string', description: 'GitHub owner/repo or URL' },
        ref: { required: false, type: 'string', description: 'Branch/tag/commit (default: HEAD/main/master)' },
        subpath: { required: false, type: 'string', description: 'Subdirectory within repo to search' },
        skillFilter: { required: false, type: 'string', description: 'Filter by exact skill folder name. Returns empty [] if no match.' },
        includeContents: { required: false, type: 'boolean', description: 'false omits the contents key from files (metadata-only). Default: true.' },
      },
      example: `${BASE}/api/add`,
      example_body: `{ "source": "vercel-labs/agent-skills", "includeContents": false }`,
    },
  ],
  notes: [
    'The add endpoint uses GitHub Trees API + raw.githubusercontent.com — no git clone needed.',
    'The find endpoint returns a total count along with results.',
    'All endpoints return JSON with CORS headers. Errors return { "error": "..." } with appropriate HTTP status.',
  ],
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (handleOptions(req, res)) return;
  res.setHeader('content-type', 'application/json');
  return res.status(200).json(usage);
}
