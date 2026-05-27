import type { ParsedSource } from './types.js';

export function parseOwnerRepo(ownerRepo: string): { owner: string; repo: string } | null {
  const match = ownerRepo.match(/^([^/]+)\/([^/]+)$/);
  if (match) {
    return { owner: match[1]!, repo: match[2]! };
  }
  return null;
}

export function parseSource(input: string, ref?: string, subpath?: string): ParsedSource {
  const clean = input.replace(/\.git$/, '');

  if (clean.includes('github.com')) {
    const m = clean.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (m) {
      return {
        type: 'github',
        url: `https://github.com/${m[1]}/${m[2]}.git`,
        ref,
        subpath,
      };
    }
  }

  const shorthandMatch = clean.match(/^([^/]+)\/([^/@]+)(?:@(.+))?$/);
  if (shorthandMatch && !clean.includes(':') && !clean.startsWith('.')) {
    return {
      type: 'github',
      url: `https://github.com/${shorthandMatch[1]}/${shorthandMatch[2]}.git`,
      ref,
      subpath,
      skillFilter: shorthandMatch[3],
    };
  }

  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return {
      type: 'well-known',
      url: clean,
    };
  }

  return {
    type: 'git',
    url: input,
    ref,
    subpath,
  };
}
