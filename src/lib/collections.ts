export interface Collection {
  id: string;
  name: string;
  /** Repository full_names (owner/repo) — stable across curated/live modes. */
  repos: string[];
  createdAt: number;
}

const KEY = 'cyberrepo_collections_v1';

export function loadCollections(): Collection[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Collection[];
    return Array.isArray(parsed) ? parsed.filter((c) => c && c.id && c.name && Array.isArray(c.repos)) : [];
  } catch {
    return [];
  }
}

export function saveCollections(collections: Collection[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(collections));
  } catch {
    /* storage unavailable (private mode) — collections stay in memory */
  }
}

/** Shareable URL encoding: ?collection=<base64url of {name, repos}> */
export function encodeCollectionShare(collection: Collection): string {
  const payload = JSON.stringify({ name: collection.name, repos: collection.repos });
  const b64 = btoa(unescape(encodeURIComponent(payload)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${window.location.origin}${window.location.pathname}?collection=${b64}`;
}

export function decodeCollectionShare(param: string): { name: string; repos: string[] } | null {
  try {
    const b64 = param.replace(/-/g, '+').replace(/_/g, '/');
    const payload = decodeURIComponent(escape(atob(b64)));
    const parsed = JSON.parse(payload) as { name?: unknown; repos?: unknown };
    if (typeof parsed.name !== 'string' || !Array.isArray(parsed.repos)) return null;
    return {
      name: parsed.name.slice(0, 80),
      repos: parsed.repos.filter((r): r is string => typeof r === 'string').slice(0, 200),
    };
  } catch {
    return null;
  }
}

export function exportCollectionMarkdown(collection: Collection): string {
  const lines = [`# ${collection.name}`, '', `Curated with CyberRepo Hub — ${collection.repos.length} repositories`, ''];
  for (const full of collection.repos) lines.push(`- [${full}](https://github.com/${full})`);
  return lines.join('\n');
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
