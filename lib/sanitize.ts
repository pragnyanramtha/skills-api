export function sanitizeMetadata(str: string): string {
  return str.replace(/[\r\n]+/g, ' ').trim();
}

export function toSkillSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
