import type { RepoTree, TreeEntry } from './types.js';

const FETCH_TIMEOUT = 10_000;

async function fetchTreeBranch(
  ownerRepo: string,
  branch: string,
  token: string | null
): Promise<RepoTree | null> {
  try {
    const url = `https://api.github.com/repos/${ownerRepo}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'skills-api',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT) });
    if (!res.ok) return null;
    const data = (await res.json()) as { sha: string; tree: TreeEntry[] };
    return { sha: data.sha, branch, tree: data.tree };
  } catch {
    return null;
  }
}

export async function fetchRepoTree(
  ownerRepo: string,
  ref?: string,
  token?: string
): Promise<RepoTree | null> {
  const branches = ref ? [ref] : ['HEAD', 'main', 'master'];
  for (const branch of branches) {
    const result = await fetchTreeBranch(ownerRepo, branch, token ?? null);
    if (result) return result;
  }
  return null;
}

const PRIORITY_PREFIXES = [
  'skills/', 'skills/.curated/', 'skills/.experimental/', 'skills/.system/',
  '.agents/skills/', '.claude/skills/', '.cline/skills/', '.cursor/skills/',
  '.windsurf/skills/', '.github/skills/', '.opencode/skills/',
];

export function findSkillMdPaths(tree: RepoTree, subpath?: string): string[] {
  const prefix = subpath ? (subpath.endsWith('/') ? subpath : subpath + '/') : '';
  const all = tree.tree
    .filter(e => e.type === 'blob' && e.path.toLowerCase().endsWith('skill.md'))
    .map(e => e.path);

  const filtered = prefix
    ? all.filter(p => p.startsWith(prefix))
    : all;

  if (filtered.length === 0) return [];

  const priority: string[] = [];
  const seen = new Set<string>();

  for (const pp of PRIORITY_PREFIXES) {
    const fp = prefix + pp;
    for (const p of filtered) {
      if (!p.startsWith(fp)) continue;
      const rest = p.slice(fp.length);
      if (rest === 'SKILL.md' || rest === 'skill.md') {
        if (!seen.has(p)) { priority.push(p); seen.add(p); }
        continue;
      }
      const parts = rest.split('/');
      if (parts.length === 2 && (parts[1] === 'SKILL.md' || parts[1] === 'skill.md')) {
        if (!seen.has(p)) { priority.push(p); seen.add(p); }
      }
    }
  }

  if (priority.length > 0) return priority;

  return filtered.filter(p => p.split('/').length <= 6);
}

async function fetchRawContent(
  ownerRepo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  try {
    const url = `https://raw.githubusercontent.com/${ownerRepo}/${branch}/${filePath}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

export interface BlobSkillData {
  name: string;
  description: string;
  slug: string;
  content: string;
  sourceUrl: string;
  repoPath: string;
  additionalFiles: string[];
}

export async function discoverSkillsFromRepo(
  ownerRepo: string,
  options?: { ref?: string; subpath?: string; skillFilter?: string; token?: string }
): Promise<BlobSkillData[]> {
  const tree = await fetchRepoTree(ownerRepo, options?.ref, options?.token);
  if (!tree) return [];

  let mdPaths = findSkillMdPaths(tree, options?.subpath);
  if (mdPaths.length === 0) return [];

  if (options?.skillFilter) {
    const filterSlug = options.skillFilter.toLowerCase().replace(/[\s_-]+/g, '-');
    const filtered = mdPaths.filter(p => {
      const parts = p.split('/');
      const folder = parts.length >= 2 ? parts[parts.length - 2]! : '';
      return folder.toLowerCase().replace(/[\s_-]+/g, '-') === filterSlug;
    });
    mdPaths = filtered;
  }

  const fetches = await Promise.all(
    mdPaths.map(async (mdPath) => {
      const content = await fetchRawContent(ownerRepo, tree.branch, mdPath);
      return { mdPath, content };
    })
  );

  const results: BlobSkillData[] = [];

  for (const { mdPath, content } of fetches) {
    if (!content) continue;

    const { parseFrontmatter } = await import('./frontmatter.js');
    const { data } = parseFrontmatter(content);
    if (typeof data.name !== 'string' || typeof data.description !== 'string') continue;
    if ((data.metadata as Record<string, unknown>)?.internal === true) continue;

    const folderPath = mdPath
      .replace(/\/skill\.md$/i, '')
      .replace(/^skill\.md$/i, '');

    const treeFiles = tree.tree
      .filter(e => e.type === 'blob' && e.path.startsWith(folderPath + '/') && e.path.toLowerCase() !== mdPath.toLowerCase())
      .map(e => e.path);

    const slug = data.name
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    results.push({
      name: data.name,
      description: data.description,
      slug,
      content,
      sourceUrl: `https://raw.githubusercontent.com/${ownerRepo}/${tree.branch}/${mdPath}`,
      repoPath: mdPath,
      additionalFiles: treeFiles,
    });
  }

  return results;
}

export async function fetchAdditionalFiles(
  ownerRepo: string,
  branch: string,
  filePaths: string[]
): Promise<Array<{ path: string; contents: string }>> {
  const results = await Promise.all(
    filePaths.map(async (filePath) => {
      const contents = await fetchRawContent(ownerRepo, branch, filePath);
      return contents ? { path: filePath, contents } : null;
    })
  );
  return results.filter(Boolean) as Array<{ path: string; contents: string }>;
}
