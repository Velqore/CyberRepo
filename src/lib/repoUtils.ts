export interface HealthInput {
  stars: number;
  forks?: number | null;
  openIssues?: number | null;
  license?: string | null;
  updatedAt?: string | null;
  archived?: boolean | null;
}

export interface HealthScore {
  score: number; // 0–100
  label: 'Excellent' | 'Healthy' | 'Fair' | 'Stale' | 'Archived';
  reasons: string[];
}

/**
 * Transparent health heuristic from public GitHub metadata.
 * Not a security audit — the UI labels it as a heuristic.
 */
export function computeHealth(input: HealthInput): HealthScore {
  const reasons: string[] = [];
  if (input.archived) {
    return { score: 5, label: 'Archived', reasons: ['Repository is archived on GitHub'] };
  }
  let score = 0;
  // Popularity (max 35)
  const starScore = Math.min(35, Math.log10(Math.max(1, input.stars)) * 7);
  score += starScore;
  reasons.push(`${input.stars.toLocaleString()} stars`);
  // Forks signal real usage (max 15)
  if (input.forks != null) {
    score += Math.min(15, Math.log10(Math.max(1, input.forks)) * 4);
    reasons.push(`${input.forks.toLocaleString()} forks`);
  }
  // Recency (max 30)
  if (input.updatedAt) {
    const days = (Date.now() - new Date(input.updatedAt).getTime()) / 86_400_000;
    if (days <= 30) { score += 30; reasons.push('Updated in the last 30 days'); }
    else if (days <= 90) { score += 24; reasons.push('Updated in the last 90 days'); }
    else if (days <= 365) { score += 15; reasons.push('Updated within a year'); }
    else if (days <= 730) { score += 6; reasons.push('No update in over a year'); }
    else reasons.push('No update in over 2 years');
  } else {
    score += 10;
    reasons.push('Last-update date not loaded yet');
  }
  // License clarity (max 10)
  if (input.license) { score += 10; reasons.push(`Licensed: ${input.license}`); }
  else reasons.push('No license detected');
  // Issue load vs popularity (max 10)
  if (input.openIssues != null) {
    const ratio = input.openIssues / Math.max(100, input.stars);
    if (ratio < 0.01) score += 10;
    else if (ratio < 0.05) score += 7;
    else if (ratio < 0.2) score += 4;
    reasons.push(`${input.openIssues.toLocaleString()} open issues`);
  } else {
    score += 5;
  }
  const rounded = Math.max(0, Math.min(100, Math.round(score)));
  const label = rounded >= 80 ? 'Excellent' : rounded >= 60 ? 'Healthy' : rounded >= 40 ? 'Fair' : 'Stale';
  return { score: rounded, label, reasons };
}

export function repoShareText(name: string, description: string | null, url: string): string {
  const desc = description ? ` — ${description}` : '';
  return `${name}${desc}\nFound on CyberRepo Hub: ${url}`;
}

export function repoDeepLink(fullName: string): string {
  return `${window.location.origin}${window.location.pathname}?repo=${encodeURIComponent(fullName)}`;
}
