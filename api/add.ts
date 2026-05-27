import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { AddRequest, AddResponse, SkillResult } from '../lib/types.js';
import { parseSource } from '../lib/source-parser.js';
import { discoverSkillsFromRepo, fetchAdditionalFiles } from '../lib/blob.js';
import { discoverFromWellKnown } from '../lib/wellknown.js';
import { handleOptions, setCors } from '../lib/cors.js';

async function resolveGitHubSource(
  ownerRepo: string,
  options: { ref?: string; subpath?: string; skillFilter?: string; includeContents?: boolean; token?: string }
): Promise<SkillResult[]> {
  const skills = await discoverSkillsFromRepo(ownerRepo, options);
  if (skills.length === 0) return [];

  const branch = options.ref || 'HEAD';

  const results: SkillResult[] = await Promise.all(
    skills.map(async (skill) => {
      if (options.includeContents === false) {
        return {
          name: skill.name,
          description: skill.description,
          slug: skill.slug,
          source: ownerRepo,
          sourceUrl: skill.sourceUrl,
          files: [{ path: 'SKILL.md' }],
        };
      }

      let files = [{ path: 'SKILL.md', contents: skill.content }];

      if (skill.additionalFiles.length > 0) {
        const extra = await fetchAdditionalFiles(ownerRepo, branch, skill.additionalFiles);
        files = [...files, ...extra];
      }

      return {
        name: skill.name,
        description: skill.description,
        slug: skill.slug,
        source: ownerRepo,
        sourceUrl: skill.sourceUrl,
        files,
      };
    })
  );

  return results;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (handleOptions(req, res)) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const body = req.body as AddRequest;
  if (!body?.source) {
    return res.status(400).json({ error: 'Missing required field: source' });
  }

  const ghToken = process.env.GITHUB_TOKEN || null;

  try {
    const parsed = parseSource(body.source, body.ref, body.subpath);
    let skills: SkillResult[] = [];
    let resolvedType = parsed.type;

    if (parsed.type === 'github') {
      const ownerRepo = parsed.url
        .replace(/^https?:\/\/github\.com\//, '')
        .replace(/\.git$/, '');
      skills = await resolveGitHubSource(ownerRepo, {
        ref: body.ref || parsed.ref,
        subpath: body.subpath || parsed.subpath,
        skillFilter: body.skillFilter || parsed.skillFilter,
        includeContents: body.includeContents,
        token: ghToken || undefined,
      });
    } else if (parsed.type === 'well-known') {
      skills = await discoverFromWellKnown(parsed.url);
    } else if (parsed.type === 'gitlab' || parsed.type === 'git') {
      return res.status(400).json({
        error: `Source type "${parsed.type}" is not supported yet. Only GitHub repos and well-known URLs are supported.`,
      });
    }

    const response: AddResponse = {
      source: body.source,
      type: resolvedType,
      skills,
    };

    return res.status(200).json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return res.status(500).json({ error: message, source: body.source });
  }
}
