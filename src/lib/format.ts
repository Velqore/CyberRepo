/** Compact count formatting: 999 → "999", 12_400 → "12.4k", 26_218_900 → "26.2M". */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toLocaleString();
}

export function formatStars(stars: number): string {
  return formatCount(stars);
}

export function getLanguageColor(language: string | null): string {
  const colors: Record<string, string> = {
    Python: '#3572A5',
    C: '#555555',
    'C++': '#f34b7d',
    Java: '#b07219',
    Go: '#00ADD8',
    Rust: '#dea584',
    Ruby: '#701516',
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    Shell: '#89e051',
    HTML: '#e34c26',
    Markdown: '#083fa1',
    'C#': '#178600',
    PHP: '#4F5D95',
    Kotlin: '#A97BFF',
    Swift: '#F05138',
    Scala: '#c22d40',
    Lua: '#000080',
    Perl: '#0298c3',
    R: '#198CE7',
    Dart: '#00B4AB',
    Elixir: '#6e4a7e',
    Haskell: '#5e5086',
    Clojure: '#db5855',
  };
  return colors[language ?? ''] ?? '#8b949e';
}
