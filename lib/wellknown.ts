import type { SkillResult } from './types.js';

const WELL_KNOWN_PATHS = ['.well-known/agent-skills', '.well-known/skills'];

interface WellKnownEntry {
  name: string;
  description: string;
  type?: string;
  files?: string[];
  url?: string;
}

interface WellKnownIndex {
  $schema?: string;
  skills: WellKnownEntry[];
}

export async function discoverFromWellKnown(url: string): Promise<SkillResult[]> {
  const parsed = new URL(url);
  const basePath = parsed.pathname.replace(/\/$/, '');

  for (const wkPath of WELL_KNOWN_PATHS) {
    const urlsToTry = [
      `${parsed.origin}${basePath}/${wkPath}/index.json`,
    ];
    if (basePath) {
      urlsToTry.push(`${parsed.origin}/${wkPath}/index.json`);
    }

    for (const indexUrl of urlsToTry) {
      try {
        const res = await fetch(indexUrl);
        if (!res.ok) continue;

        const raw = (await res.json()) as WellKnownIndex;
        if (!Array.isArray(raw.skills) || raw.skills.length === 0) continue;

        const results: SkillResult[] = [];

        for (const entry of raw.skills) {
          if (!entry.name || !entry.description) continue;

          const skillUrl = entry.url
            ? new URL(entry.url, indexUrl).toString()
            : `${parsed.origin}${basePath}/${wkPath}/${entry.name}/SKILL.md`;

          try {
            const skillRes = await fetch(skillUrl);
            if (!skillRes.ok) continue;
            const content = await skillRes.text();

            results.push({
              name: entry.name,
              description: entry.description,
              slug: entry.name,
              source: parsed.hostname,
              sourceUrl: skillUrl,
              files: [{ path: 'SKILL.md', contents: content }],
            });
          } catch {
            continue;
          }
        }

        if (results.length > 0) return results;
      } catch {
        continue;
      }
    }
  }

  return [];
}
