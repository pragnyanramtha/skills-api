export interface SkillFile {
  path: string;
  contents?: string;
}

export interface SkillResult {
  name: string;
  description: string;
  slug: string;
  source: string;
  sourceUrl: string;
  files: SkillFile[];
  pluginName?: string;
}

export interface AddRequest {
  source: string;
  ref?: string;
  subpath?: string;
  skillFilter?: string;
  includeContents?: boolean;
}

export interface AddResponse {
  source: string;
  type: string;
  skills: SkillResult[];
}

export interface ParsedSource {
  type: 'github' | 'gitlab' | 'git' | 'well-known';
  url: string;
  subpath?: string;
  ref?: string;
  skillFilter?: string;
}

export interface FindResult {
  name: string;
  slug: string;
  source: string;
  installs: number;
  description?: string;
}

export interface FindResponse {
  query: string;
  total: number;
  results: FindResult[];
}

export interface RepoTree {
  sha: string;
  branch: string;
  tree: TreeEntry[];
}

export interface TreeEntry {
  path: string;
  type: 'blob' | 'tree';
  sha: string;
}
