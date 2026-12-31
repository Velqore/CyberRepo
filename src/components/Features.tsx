import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TrendingUp, GraduationCap, Bookmark, BookmarkCheck, FolderPlus, Share2,
  Download, Trash2, X, Search, Star, Scale, Send, Flag, ChevronRight,
  Sparkles, Flame, Clock,
} from 'lucide-react';
import type { Category, Repository } from '@/lib/supabase';
import { formatCount, getLanguageColor } from '@/lib/format';
import {
  type Collection, encodeCollectionShare, exportCollectionMarkdown, downloadText,
} from '@/lib/collections';
import { computeHealth } from '@/lib/repoUtils';

export interface FeatureRepoHandlers {
  onOpenRepo: (repo: Repository) => void;
  bookmarks: Set<string>;
  onToggleBookmark: (fullName: string) => void;
  compare: string[];
  onToggleCompare: (fullName: string) => void;
  onToast: (msg: string) => void;
}

function RepoRow({ repo, categoryName, handlers, badge }: {
  repo: Repository;
  categoryName?: string;
  handlers: FeatureRepoHandlers;
  badge?: string;
}) {
  const bookmarked = handlers.bookmarks.has(repo.full_name);
  const inCompare = handlers.compare.includes(repo.full_name);
  return (
    <div className="flex items-center gap-3 p-3.5 rounded-2xl dark-minimal-panel border border-zinc-800 hover:border-cyan-500/40 transition-colors">
      <button onClick={() => handlers.onOpenRepo(repo)} className="flex-1 min-w-0 text-left">
        <span className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-sm text-white font-display truncate">{repo.full_name}</span>
          {badge && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">{badge}</span>
          )}
          {categoryName && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">{categoryName}</span>
          )}
        </span>
        <span className="block text-xs text-zinc-400 truncate mt-0.5">{repo.description ?? 'No description provided.'}</span>
      </button>
      <span className="hidden sm:flex items-center gap-1 text-xs font-mono text-amber-400 flex-shrink-0">
        <Star className="w-3.5 h-3.5 fill-amber-400" /> {formatCount(repo.stars)}
      </span>
      {repo.language && (
        <span className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-zinc-300 flex-shrink-0">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: getLanguageColor(repo.language) }} />
          {repo.language}
        </span>
      )}
      <button
        onClick={() => handlers.onToggleCompare(repo.full_name)}
        aria-pressed={inCompare}
        aria-label={inCompare ? `Remove ${repo.full_name} from compare` : `Add ${repo.full_name} to compare`}
        title="Compare"
        className={`p-2 rounded-lg border transition-colors flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center ${
          inCompare ? 'bg-purple-500/20 text-purple-300 border-purple-400' : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-purple-300'
        }`}
      >
        <Scale className="w-4 h-4" />
      </button>
      <button
        onClick={() => handlers.onToggleBookmark(repo.full_name)}
        aria-pressed={bookmarked}
        aria-label={bookmarked ? `Remove bookmark for ${repo.full_name}` : `Bookmark ${repo.full_name}`}
        className={`p-2 rounded-lg border transition-colors flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center ${
          bookmarked ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400' : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-cyan-300'
        }`}
      >
        {bookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
      </button>
    </div>
  );
}

function SectionShell({ icon: Icon, eyebrow, title, subtitle, children }: {
  icon: React.ElementType; eyebrow: string; title: string; subtitle: string; children: React.ReactNode;
}) {
  return (
    <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono mb-3">
        <Icon className="w-3.5 h-3.5 text-cyan-400" /> <span>{eyebrow}</span>
      </div>
      <h2 className="text-3xl font-extrabold text-white font-display">{title}</h2>
      <p className="text-zinc-400 text-sm mt-1 mb-8 max-w-3xl">{subtitle}</p>
      {children}
    </div>
  );
}

/* ─── Trending Radar ─────────────────────────────────────────────────────── */

export function TrendingView({ repositories, categories, handlers }: {
  repositories: Repository[]; categories: Category[]; handlers: FeatureRepoHandlers;
}) {
  const catName = (id: string) => categories.find((c) => c.id === id)?.name;
  // Honest signals only: the curated snapshot has no reliable star history,
  // so no fake "velocity" — most-starred, hidden gems, latest vault additions.
  const mostStarred = useMemo(
    () => [...repositories].sort((a, b) => b.stars - a.stars).slice(0, 10),
    [repositories]
  );
  const gems = useMemo(
    () =>
      repositories
        .filter((r) => r.stars >= 100 && r.stars <= 8000)
        .sort((a, b) => {
          const gemA = a.topics?.includes('gem') ? 1 : 0;
          const gemB = b.topics?.includes('gem') ? 1 : 0;
          if (gemA !== gemB) return gemB - gemA;
          return b.stars - a.stars;
        })
        .slice(0, 8),
    [repositories]
  );
  const recent = useMemo(
    () => [...repositories].sort((a, b) => b.sort_order - a.sort_order).slice(0, 8),
    [repositories]
  );

  return (
    <SectionShell
      icon={TrendingUp}
      eyebrow="TRENDING RADAR"
      title="What's Hot in the Vault"
      subtitle="Honest methodology: GitHub does not expose historical star counts without auth, and the curated snapshot carries no star history — so this radar shows most-starred repos, hidden gems, and the latest vault additions instead of inventing a velocity number."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section aria-label="Most starred repositories">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white font-display mb-4">
            <Flame className="w-4 h-4 text-amber-400" /> Most starred in the vault
          </h3>
          <div className="space-y-2.5">
            {mostStarred.map((r, i) => (
              <RepoRow key={r.id} repo={r} categoryName={catName(r.category_id)} handlers={handlers}
                badge={`#${i + 1}`} />
            ))}
          </div>
        </section>
        <div className="space-y-8">
          <section aria-label="Hidden gems">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white font-display mb-4">
              <Sparkles className="w-4 h-4 text-cyan-400" /> Hidden gems — underrated, worth a look
            </h3>
            <div className="space-y-2.5">
              {gems.map((r) => (
                <RepoRow key={r.id} repo={r} categoryName={catName(r.category_id)} handlers={handlers} badge="💎 GEM" />
              ))}
            </div>
          </section>
          <section aria-label="Recently added">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white font-display mb-4">
              <Clock className="w-4 h-4 text-purple-400" /> Latest additions to the vault
            </h3>
            <div className="space-y-2.5">
              {recent.map((r) => (
                <RepoRow key={r.id} repo={r} categoryName={catName(r.category_id)} handlers={handlers} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </SectionShell>
  );
}

/* ─── Learning Paths ─────────────────────────────────────────────────────── */

const PATHS: { id: string; name: string; tagline: string; steps: { slug: string; label: string }[] }[] = [
  {
    id: 'forensics', name: 'Digital Forensics Path',
    tagline: 'From evidence handling to memory forensics and reverse engineering — Ayush’s home turf.',
    steps: [
      { slug: 'digital-forensics', label: 'Start: DFIR fundamentals & disk artifacts' },
      { slug: 'multimedia-forensics', label: 'Then: media, metadata & steganography forensics' },
      { slug: 'osint', label: 'Next: OSINT & reconnaissance' },
      { slug: 'reverse-engineering', label: 'Advanced: reverse engineering binaries' },
      { slug: 'malware-analysis', label: 'Capstone: malware analysis & threat hunting' },
    ],
  },
  {
    id: 'redteam', name: 'Red Team Path',
    tagline: 'Offensive tooling in a safe order: recon, web exploitation, then post-exploitation research.',
    steps: [
      { slug: 'osint', label: 'Start: reconnaissance & footprinting' },
      { slug: 'penetration-testing', label: 'Then: penetration-testing frameworks' },
      { slug: 'web-security', label: 'Next: web application security' },
      { slug: 'cryptography', label: 'Next: cryptography & privacy primitives' },
      { slug: 'malware-analysis', label: 'Advanced: malware analysis (defensive lens)' },
    ],
  },
  {
    id: 'ai-agents', name: 'AI Agents Path',
    tagline: 'Models first, then agent frameworks, then the ML engineering underneath.',
    steps: [
      { slug: 'llms-models', label: 'Start: LLMs & foundation models' },
      { slug: 'ai-agents', label: 'Then: autonomous agents & copilots' },
      { slug: 'deep-learning', label: 'Next: deep learning & vision' },
      { slug: 'backend-apis', label: 'Ship it: high-performance APIs' },
    ],
  },
];

export function LearningPathsView({ repositories, categories, handlers }: {
  repositories: Repository[]; categories: Category[]; handlers: FeatureRepoHandlers;
}) {
  const [activePath, setActivePath] = useState(PATHS[0].id);
  const path = PATHS.find((p) => p.id === activePath) ?? PATHS[0];

  const steps = useMemo(() => {
    const used = new Set<string>();
    return path.steps.map((step) => {
      const cat = categories.find((c) => c.slug === step.slug);
      const repos = repositories
        .filter((r) => cat && r.category_id === cat.id && !used.has(r.full_name))
        .sort((a, b) => b.stars - a.stars)
        .slice(0, 2);
      repos.forEach((r) => used.add(r.full_name));
      return { ...step, categoryName: cat?.name, repos };
    });
  }, [path, repositories, categories]);

  return (
    <SectionShell
      icon={GraduationCap}
      eyebrow="LEARNING PATHS"
      title="Learn in Order, Not at Random"
      subtitle="Curated sequences built from the vault's own categories — top-starred repos per step, in the order you'd actually study them. Bookmark steps to build your own collection."
    >
      <div className="flex flex-wrap gap-2 mb-8" role="tablist" aria-label="Learning paths">
        {PATHS.map((p) => (
          <button
            key={p.id} role="tab" aria-selected={activePath === p.id}
            onClick={() => setActivePath(p.id)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors min-h-[44px] ${
              activePath === p.id
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                : 'bg-zinc-950/60 text-zinc-400 border-zinc-800 hover:text-zinc-200'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      <p className="text-sm text-zinc-300 mb-6">{path.tagline}</p>
      <ol className="space-y-6">
        {steps.map((step, i) => (
          <li key={step.slug} className="relative pl-12">
            <span className="absolute left-0 top-0 w-9 h-9 rounded-full bg-cyan-500/15 border border-cyan-400/50 text-cyan-300 font-mono font-bold flex items-center justify-center">
              {i + 1}
            </span>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="absolute left-[17px] top-10 bottom-[-24px] w-px bg-gradient-to-b from-cyan-500/40 to-transparent" />
            )}
            <h3 className="text-sm font-bold text-white font-display mb-2.5">{step.label}</h3>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
              {step.repos.map((r) => (
                <RepoRow key={r.id} repo={r} categoryName={step.categoryName} handlers={handlers} />
              ))}
              {step.repos.length === 0 && (
                <p className="text-xs font-mono text-zinc-500">No curated repos in this step yet.</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </SectionShell>
  );
}

/* ─── Bookmarks + Collections ────────────────────────────────────────────── */

export function CollectionsView({ repositories, categories, handlers, collections, setCollections, sharedImport }: {
  repositories: Repository[];
  categories: Category[];
  handlers: FeatureRepoHandlers;
  collections: Collection[];
  setCollections: (c: Collection[]) => void;
  sharedImport: { name: string; repos: string[] } | null;
}) {
  const [newName, setNewName] = useState('');
  const byFullName = useMemo(() => new Map(repositories.map((r) => [r.full_name, r])), [repositories]);
  const bookmarked = repositories.filter((r) => handlers.bookmarks.has(r.full_name));
  const catName = (id: string) => categories.find((c) => c.id === id)?.name;

  const create = (name: string, repos: string[] = []) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCollections([
      ...collections,
      { id: `col-${Date.now().toString(36)}`, name: trimmed, repos, createdAt: Date.now() },
    ]);
    setNewName('');
    handlers.onToast(`Collection "${trimmed}" created`);
  };

  return (
    <SectionShell
      icon={Bookmark}
      eyebrow="BOOKMARKS & COLLECTIONS"
      title="Your Saved Arsenal"
      subtitle="Bookmarks and collections live in your browser (localStorage) — they work offline and need no account. Share a collection with a link, or export it as Markdown."
    >
      {sharedImport && (
        <div className="mb-8 p-4 rounded-2xl border border-purple-500/40 bg-purple-500/10 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <p className="text-sm text-purple-200">
            Someone shared <strong>“{sharedImport.name}”</strong> ({sharedImport.repos.length} repos) with you.
          </p>
          <button
            onClick={() => create(sharedImport.name, sharedImport.repos)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white text-sm font-bold min-h-[44px]"
          >
            Save to my collections
          </button>
        </div>
      )}

      <section aria-label="Bookmarked repositories" className="mb-10">
        <h3 className="text-sm font-bold text-white font-display mb-4">
          Bookmarks <span className="text-cyan-300 font-mono">({bookmarked.length})</span>
        </h3>
        {bookmarked.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Nothing bookmarked yet — tap the bookmark icon on any repo card and it will appear here.
          </p>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            {bookmarked.map((r) => (
              <RepoRow key={r.id} repo={r} categoryName={catName(r.category_id)} handlers={handlers} />
            ))}
          </div>
        )}
      </section>

      <section aria-label="Collections">
        <h3 className="text-sm font-bold text-white font-display mb-4">
          Collections <span className="text-cyan-300 font-mono">({collections.length})</span>
        </h3>
        <form
          className="flex flex-col sm:flex-row gap-2 mb-6 max-w-xl"
          onSubmit={(e) => { e.preventDefault(); create(newName); }}
        >
          <label className="sr-only" htmlFor="new-collection-name">New collection name</label>
          <input
            id="new-collection-name" value={newName} onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. My Red Team Kit"
            className="flex-1 bg-zinc-950/90 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 min-h-[48px]"
          />
          <button type="submit" className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-sm font-bold min-h-[48px]">
            <FolderPlus className="w-4 h-4" /> Create collection
          </button>
        </form>

        <div className="space-y-6">
          {collections.map((col) => (
            <div key={col.id} className="p-4 rounded-2xl dark-minimal-panel border border-zinc-800">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <h4 className="font-bold text-white font-display mr-auto">
                  {col.name} <span className="text-zinc-500 font-mono text-xs">({col.repos.length})</span>
                </h4>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(encodeCollectionShare(col));
                    handlers.onToast(`Share link copied for "${col.name}"`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-cyan-300 min-h-[40px]"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share link
                </button>
                <button
                  onClick={() => downloadText(`${col.name.replace(/[^\w-]+/g, '-').toLowerCase()}.md`, exportCollectionMarkdown(col))}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" /> Export .md
                </button>
                <button
                  onClick={() => setCollections(collections.filter((c) => c.id !== col.id))}
                  aria-label={`Delete collection ${col.name}`}
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-300 min-w-[40px] min-h-[40px] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {bookmarked.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <label className="text-[11px] font-mono text-zinc-400" htmlFor={`add-${col.id}`}>ADD BOOKMARK:</label>
                  <select
                    id={`add-${col.id}`} defaultValue=""
                    onChange={(e) => {
                      const full = e.target.value;
                      if (full && !col.repos.includes(full)) {
                        setCollections(collections.map((c) => c.id === col.id ? { ...c, repos: [...c.repos, full] } : c));
                      }
                      e.target.value = '';
                    }}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200 font-mono min-h-[40px]"
                  >
                    <option value="">Choose a bookmarked repo…</option>
                    {bookmarked.filter((r) => !col.repos.includes(r.full_name)).map((r) => (
                      <option key={r.id} value={r.full_name}>{r.full_name}</option>
                    ))}
                  </select>
                </div>
              )}

              {col.repos.length === 0 ? (
                <p className="text-xs font-mono text-zinc-500">Empty — add bookmarked repos above.</p>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                  {col.repos.map((full) => {
                    const repo = byFullName.get(full);
                    return repo ? (
                      <RepoRow key={full} repo={repo} categoryName={catName(repo.category_id)} handlers={handlers} />
                    ) : (
                      <a key={full} href={`https://github.com/${full}`} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-2 p-3.5 rounded-2xl border border-zinc-800 text-sm text-cyan-300 font-mono">
                        {full} <ChevronRight className="w-4 h-4" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          {collections.length === 0 && (
            <p className="text-sm text-zinc-400">No collections yet — create your first kit above.</p>
          )}
        </div>
      </section>
    </SectionShell>
  );
}

/* ─── Compare ────────────────────────────────────────────────────────────── */

export interface CompareEntry {
  fullName: string;
  description: string | null;
  url: string;
  stars: number;
  forks?: number | null;
  openIssues?: number | null;
  language: string | null;
  license?: string | null;
  updatedAt?: string | null;
  categoryName?: string;
}

export function CompareView({ entries, onRemove, onClear, onToast }: {
  entries: CompareEntry[];
  onRemove: (fullName: string) => void;
  onClear: () => void;
  onToast: (msg: string) => void;
}) {
  const rows: { label: string; value: (e: CompareEntry) => React.ReactNode }[] = [
    { label: 'Stars', value: (e) => formatCount(e.stars) },
    { label: 'Forks', value: (e) => (e.forks != null ? formatCount(e.forks) : '— open detail to load') },
    { label: 'Open issues', value: (e) => (e.openIssues != null ? e.openIssues.toLocaleString() : '—') },
    { label: 'Language', value: (e) => e.language ?? '—' },
    { label: 'License', value: (e) => e.license ?? '— open detail to load' },
    { label: 'Category', value: (e) => e.categoryName ?? 'Live GitHub' },
    {
      label: 'Health (heuristic)',
      value: (e) => {
        const h = computeHealth({ stars: e.stars, forks: e.forks, openIssues: e.openIssues, license: e.license, updatedAt: e.updatedAt });
        return `${h.score}/100 · ${h.label}`;
      },
    },
    { label: 'Description', value: (e) => e.description ?? '—' },
  ];
  return (
    <SectionShell
      icon={Scale}
      eyebrow="COMPARE"
      title="Side-by-Side Comparison"
      subtitle="Pick 2–3 repos with the compare icon on any card. Forks/license load when you open a repo's detail — values marked “—” simply haven't been fetched yet."
    >
      {entries.length < 2 ? (
        <p className="text-sm text-zinc-400">
          Add at least 2 repositories to compare ({entries.length} selected). Use the ⚖ icon on repo cards.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 dark-minimal-panel">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="border-b border-zinc-800">
                  <th className="text-left p-4 text-zinc-400 font-mono text-xs">METRIC</th>
                  {entries.map((e) => (
                    <th key={e.fullName} className="text-left p-4">
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-bold text-white font-display hover:text-cyan-300">
                        {e.fullName}
                      </a>
                      <button
                        onClick={() => onRemove(e.fullName)}
                        aria-label={`Remove ${e.fullName} from compare`}
                        className="ml-2 p-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 align-middle"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-b border-zinc-900 last:border-0">
                    <th className="text-left p-4 text-zinc-400 font-mono text-xs font-medium">{row.label}</th>
                    {entries.map((e) => (
                      <td key={e.fullName} className="p-4 text-zinc-200 align-top">{row.value(e)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2 mt-5">
            <button
              onClick={() => {
                const text = entries.map((e) => `${e.fullName} — ★ ${formatCount(e.stars)} — ${e.url}`).join('\n');
                navigator.clipboard.writeText(`Comparing on CyberRepo Hub:\n${text}`);
                onToast('Comparison copied to clipboard');
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-cyan-300 font-mono min-h-[44px]"
            >
              <Share2 className="w-4 h-4" /> Copy comparison
            </button>
            <button onClick={onClear} className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-300 font-mono min-h-[44px]">
              Clear all
            </button>
          </div>
        </>
      )}
    </SectionShell>
  );
}

/* ─── Submit / Report ────────────────────────────────────────────────────── */

export function SubmitReportSection({ onToast }: { onToast: (msg: string) => void }) {
  const [mode, setMode] = useState<'submit' | 'report'>('submit');
  const [repoUrl, setRepoUrl] = useState('');
  const [note, setNote] = useState('');
  const issueUrl = useMemo(() => {
    const title = mode === 'submit' ? `Submit repository: ${repoUrl || '<repo url>'}` : `Report repository: ${repoUrl || '<repo url>'}`;
    const body = [
      mode === 'submit' ? 'Repository to add to CyberRepo Hub:' : 'Repository with an issue (stale, archived, wrong category…):',
      repoUrl, '', note,
    ].join('\n');
    return `https://github.com/Velqore/CyberRepo/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }, [mode, repoUrl, note]);

  return (
    <section aria-label="Submit or report a repository" className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
      <div className="p-5 sm:p-6 rounded-3xl dark-minimal-panel border border-cyan-500/20">
        <h3 className="text-lg font-bold text-white font-display mb-1">Grow the Vault</h3>
        <p className="text-sm text-zinc-400 mb-5">
          Suggest a repository or report a stale one. This opens a pre-filled GitHub issue on
          Velqore/CyberRepo — nothing is submitted until you press “Submit” on GitHub.
        </p>
        <div className="flex gap-2 mb-4">
          {([
            { id: 'submit' as const, label: 'Submit a repo', icon: Send },
            { id: 'report' as const, label: 'Report a repo', icon: Flag },
          ]).map(({ id, label, icon: Icon }) => (
            <button
              key={id} onClick={() => setMode(id)} aria-pressed={mode === id}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border min-h-[44px] ${
                mode === id ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400' : 'bg-zinc-950/60 text-zinc-400 border-zinc-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5" htmlFor="submit-repo-url">REPOSITORY URL</label>
            <input
              id="submit-repo-url" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="w-full bg-zinc-950/90 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 min-h-[48px]"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5" htmlFor="submit-note">WHY / WHAT'S WRONG</label>
            <input
              id="submit-note" value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={mode === 'submit' ? 'Category + why it belongs' : 'e.g. archived, wrong category, dead link'}
              className="w-full bg-zinc-950/90 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 min-h-[48px]"
            />
          </div>
        </div>
        <a
          href={issueUrl} target="_blank" rel="noopener noreferrer"
          onClick={() => onToast('Opening pre-filled GitHub issue…')}
          className="inline-flex items-center gap-2 mt-5 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-sm font-bold min-h-[48px]"
        >
          <Send className="w-4 h-4" /> Open GitHub issue
        </a>
      </div>
    </section>
  );
}

/* ─── Ctrl+K Command Palette ─────────────────────────────────────────────── */

export interface PaletteAction { id: string; label: string; hint?: string; run: () => void }

export function CommandPalette({ open, onClose, repositories, actions, onOpenRepo }: {
  open: boolean;
  onClose: () => void;
  repositories: Repository[];
  actions: PaletteAction[];
  onOpenRepo: (repo: Repository) => void;
}) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open ]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));
    const matchedRepos = q
      ? repositories
          .filter((r) => r.full_name.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q))
          .sort((a, b) => b.stars - a.stars)
          .slice(0, 8)
      : [...repositories].sort((a, b) => b.stars - a.stars).slice(0, 5);
    return { matchedActions, matchedRepos };
  }, [query, actions, repositories]);

  const flat: { key: string; run: () => void }[] = [
    ...results.matchedActions.map((a) => ({ key: `a-${a.id}`, run: () => { a.run(); onClose(); } })),
    ...results.matchedRepos.map((r) => ({ key: `r-${r.id}`, run: () => { onOpenRepo(r); onClose(); } })),
  ];

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[130] flex items-start justify-center p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose} />
      <div className="relative w-full max-w-xl rounded-3xl bg-[#090e1a] border border-cyan-500/40 shadow-[0_0_60px_rgba(34,211,238,0.25)] overflow-hidden animate-modal-in">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800">
          <Search className="w-5 h-5 text-cyan-400 flex-shrink-0" />
          <input
            ref={inputRef} value={query}
            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); flat[cursor]?.run(); }
            }}
            placeholder="Search repositories or jump to a view…"
            aria-label="Command palette search"
            className="flex-1 bg-transparent outline-none text-sm text-zinc-100 placeholder-zinc-500 min-h-[32px]"
          />
          <kbd className="text-[10px] font-mono text-zinc-500 border border-zinc-700 rounded px-1.5 py-0.5">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.matchedActions.map((a, i) => (
            <button
              key={a.id} onClick={() => flat[i]?.run()} onMouseEnter={() => setCursor(i)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-left text-sm min-h-[48px] ${
                cursor === i ? 'bg-cyan-500/15 text-cyan-100' : 'text-zinc-300'
              }`}
            >
              <span>{a.label}</span>
              {a.hint && <span className="text-[11px] font-mono text-zinc-500">{a.hint}</span>}
            </button>
          ))}
          {results.matchedRepos.length > 0 && (
            <p className="px-3.5 pt-3 pb-1 text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Repositories</p>
          )}
          {results.matchedRepos.map((r, i) => {
            const idx = results.matchedActions.length + i;
            return (
              <button
                key={r.id} onClick={() => flat[idx]?.run()} onMouseEnter={() => setCursor(idx)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-left min-h-[48px] ${
                  cursor === idx ? 'bg-cyan-500/15' : ''
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white font-display truncate">{r.full_name}</span>
                  <span className="block text-xs text-zinc-400 truncate">{r.description ?? ''}</span>
                </span>
                <span className="flex items-center gap-1 text-xs font-mono text-amber-400 flex-shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-400" /> {formatCount(r.stars)}
                </span>
              </button>
            );
          })}
          {flat.length === 0 && (
            <p className="px-3.5 py-6 text-sm text-zinc-400 text-center">No matches for “{query}”.</p>
          )}
        </div>
        <div className="px-5 py-2.5 border-t border-zinc-800 text-[11px] font-mono text-zinc-500">
          ↑↓ navigate · Enter open · Esc close
        </div>
      </div>
    </div>
  );
}

