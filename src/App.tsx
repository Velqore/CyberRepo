import React, { useEffect, useState, useMemo, useRef, useCallback, useDeferredValue, Suspense, lazy } from 'react';
import { supabase } from '@/lib/supabase';
import type { Category, Repository } from '@/lib/supabase';
import { formatStars, formatCount, getLanguageColor } from '@/lib/format';
import {
  searchGitHubRepos,
  fetchGitHubRepoDetails,
  fetchRepoReadme,
  fetchLatestRelease,
  type GitHubSearchResult,
  type TechCommunity,
  type LiveSort,
} from '@/lib/github';
import { computeHealth, repoShareText, repoDeepLink } from '@/lib/repoUtils';
import {
  loadCollections, saveCollections, decodeCollectionShare, type Collection,
} from '@/lib/collections';
import { authConfigured, useAuth, useLibrarySync } from '@/lib/authSync';
import {
  FALLBACK_CATEGORIES,
  FALLBACK_REPOSITORIES,
  TECH_COMMUNITIES,
  CURATED_DATA_UPDATED_LABEL,
} from '@/lib/curatedData';
import { Card3D } from '@/components/Card3D';
import { Icon3D } from '@/components/Icon3D';
import { CyberRepoLogoAnimation, CyberRepoCodeCore } from '@/components/CyberRepoLogo';
import type { CompareEntry, FeatureRepoHandlers } from '@/components/Features';

// Code-split heavy / below-fold views so first paint stays light & smooth.
const CreatorDashboard = lazy(() =>
  import('@/components/CreatorDashboard').then((m) => ({ default: m.CreatorDashboard }))
);
const ApiModal = lazy(() =>
  import('@/components/ApiModal').then((m) => ({ default: m.ApiModal }))
);
const TrendingView = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.TrendingView }))
);
const LearningPathsView = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.LearningPathsView }))
);
const CollectionsView = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.CollectionsView }))
);
const CompareView = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.CompareView }))
);
const SubmitReportSection = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.SubmitReportSection }))
);
const CommandPalette = lazy(() =>
  import('@/components/Features').then((m) => ({ default: m.CommandPalette }))
);

/** Ecosystems = named communities (excludes the "All" selector). One truth. */
const ECOSYSTEM_COUNT = TECH_COMMUNITIES.filter((c) => c.id !== 'all').length;

/** Phone layout (<=640px): page-wise, calm browsing — 10 repos/page. */
function useIsPhone(): boolean {
  // Start false so first render matches the prerendered HTML (hydration),
  // then adopt the real phone state on mount.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    setIsPhone(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsPhone(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isPhone;
}

import {
  Search,
  Star,
  Github,
  ExternalLink,
  Shield,
  Menu,
  X,
  TrendingUp,
  Code2,
  Filter,
  LayoutGrid,
  Bomb,
  Bug,
  Cloud,
  Eye,
  Fish,
  Flag,
  Globe,
  GraduationCap,
  KeyRound,
  Lock,
  Network,
  Sword,
  Wifi,
  Folder,
  Loader2,
  Database,
  Zap,
  Cpu,
  Terminal,
  Bookmark,
  BookmarkCheck,
  GitFork,
  AlertCircle,
  Calendar,
  BarChart3,
  Tag,
  ChevronRight,
  ChevronLeft,
  Award,
  Copy,
  Check,
  Radio,
  Sparkles,
  Layers,
  Compass,
  UserCheck,
  Brain,
  Rocket,
  Bot,
  Server,
  Scale,
  GraduationCap as GraduationCapIcon,
  Share2,
  HeartPulse,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type SortOption = 'stars' | 'gems' | 'name' | 'category';
type SearchMode = 'curated' | 'github';
type ActiveView = 'browse' | 'creator' | 'favorites' | 'stats' | 'trending' | 'paths' | 'compare';

const iconMap: Record<string, LucideIcon> = {
  Bomb,
  Bug,
  Cloud,
  Eye,
  Fish,
  Flag,
  Globe,
  GraduationCap,
  KeyRound,
  Lock,
  Network,
  Search,
  Shield,
  Sword,
  Wifi,
  Folder,
  Cpu,
  Database,
  Zap,
  Brain,
  Layers,
  Rocket,
  Bot,
  Sparkles,
  Compass,
  Radio,
};

const colorClasses: Record<string, { badge: string; glow: string; border: string; text: string; bg: string }> = {
  red: { badge: 'bg-red-500/10 text-red-400 border-red-500/30', glow: 'shadow-[0_0_15px_rgba(239,68,68,0.2)]', border: 'border-red-500/30', text: 'text-red-400', bg: 'bg-red-500/20' },
  orange: { badge: 'bg-orange-500/10 text-orange-400 border-orange-500/30', glow: 'shadow-[0_0_15px_rgba(249,115,22,0.2)]', border: 'border-orange-500/30', text: 'text-orange-400', bg: 'bg-orange-500/20' },
  amber: { badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30', glow: 'shadow-[0_0_15px_rgba(245,158,11,0.2)]', border: 'border-amber-500/30', text: 'text-amber-400', bg: 'bg-amber-500/20' },
  yellow: { badge: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30', glow: 'shadow-[0_0_15px_rgba(234,179,8,0.2)]', border: 'border-yellow-500/30', text: 'text-yellow-400', bg: 'bg-yellow-500/20' },
  rose: { badge: 'bg-rose-500/10 text-rose-400 border-rose-500/30', glow: 'shadow-[0_0_15px_rgba(244,63,94,0.2)]', border: 'border-rose-500/30', text: 'text-rose-400', bg: 'bg-rose-500/20' },
  cyan: { badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30', glow: 'shadow-[0_0_15px_rgba(6,182,212,0.25)]', border: 'border-cyan-500/30', text: 'text-cyan-400', bg: 'bg-cyan-500/20' },
  blue: { badge: 'bg-blue-500/10 text-blue-400 border-blue-500/30', glow: 'shadow-[0_0_15px_rgba(59,130,246,0.2)]', border: 'border-blue-500/30', text: 'text-blue-400', bg: 'bg-blue-500/20' },
  purple: { badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30', glow: 'shadow-[0_0_15px_rgba(168,85,247,0.2)]', border: 'border-purple-500/30', text: 'text-purple-400', bg: 'bg-purple-500/20' },
  green: { badge: 'bg-green-500/10 text-green-400 border-green-500/30', glow: 'shadow-[0_0_15px_rgba(34,197,94,0.2)]', border: 'border-green-500/30', text: 'text-green-400', bg: 'bg-green-500/20' },
  pink: { badge: 'bg-pink-500/10 text-pink-400 border-pink-500/30', glow: 'shadow-[0_0_15px_rgba(236,72,153,0.2)]', border: 'border-pink-500/30', text: 'text-pink-400', bg: 'bg-pink-500/20' },
  sky: { badge: 'bg-sky-500/10 text-sky-400 border-sky-500/30', glow: 'shadow-[0_0_15px_rgba(14,165,233,0.2)]', border: 'border-sky-500/30', text: 'text-sky-400', bg: 'bg-sky-500/20' },
  emerald: { badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30', glow: 'shadow-[0_0_15px_rgba(16,185,129,0.2)]', border: 'border-emerald-500/30', text: 'text-emerald-400', bg: 'bg-emerald-500/20' },
  indigo: { badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30', glow: 'shadow-[0_0_15px_rgba(99,102,241,0.2)]', border: 'border-indigo-500/30', text: 'text-indigo-400', bg: 'bg-indigo-500/20' },
  teal: { badge: 'bg-teal-500/10 text-teal-400 border-teal-500/30', glow: 'shadow-[0_0_15px_rgba(20,184,166,0.2)]', border: 'border-teal-500/30', text: 'text-teal-400', bg: 'bg-teal-500/20' },
};

function useBookmarks() {
  // Bookmarks are keyed by repository full_name (owner/repo) so curated and
  // live-radar bookmarks resolve to the same entry. Legacy id-based entries
  // that don't look like owner/repo are dropped on load.
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const stored = localStorage.getItem('cyberrepo_bookmarks');
      if (stored) {
        const parsed = JSON.parse(stored) as string[];
        setBookmarks(new Set(parsed.filter((v) => typeof v === 'string' && v.includes('/'))));
      }
    } catch {
      setBookmarks(new Set());
    }
  }, []);

  const toggle = useCallback((fullName: string) => {
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      try {
        localStorage.setItem('cyberrepo_bookmarks', JSON.stringify([...next]));
      } catch { /* private mode */ }
      return next;
    });
  }, []);

  const replaceAll = useCallback((next: Set<string>) => {
    setBookmarks(next);
    try { localStorage.setItem('cyberrepo_bookmarks', JSON.stringify([...next])); } catch { /* private mode */ }
  }, []);

  return { bookmarks, toggle, replaceAll };
}

interface ModalRepo {
  id: string;
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks?: number | null;
  language: string | null;
  topics: string[];
  categoryName: string;
  categoryColor: string;
  watchers?: number;
  openIssues?: number;
  license?: string | null;
  updatedAt?: string;
  homepage?: string | null;
  ownerAvatar?: string | null;
  archived?: boolean;
  pushedAt?: string;
  readme?: string | null;
  latestRelease?: { tag: string; publishedAt: string; url: string } | null;
}

export default function App() {
  const [categories, setCategories] = useState<Category[]>(FALLBACK_CATEGORIES);
  const [repositories, setRepositories] = useState<Repository[]>(FALLBACK_REPOSITORIES);
  const [loading, setLoading] = useState(false);

  // Multi-Community State
  const [activeCommunity, setActiveCommunity] = useState<string>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  // Curated and Live Radar keep SEPARATE search/filter state — a live query
  // or category can never leak into the curated vault (false "0 repos" bug).
  const [curatedQuery, setCuratedQuery] = useState('');
  const [liveQuery, setLiveQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('stars');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<SearchMode>('curated');
  const [activeView, setActiveView] = useState<ActiveView>('browse');
  const [activeTopics, setActiveTopics] = useState<Set<string>>(new Set());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);

  // GitHub live radar community filter
  const [githubCommunity, setGithubCommunity] = useState<TechCommunity>('all');

  const searchQuery = searchMode === 'curated' ? curatedQuery : liveQuery;
  const setSearchQuery = useCallback(
    (value: string) => {
      if (searchMode === 'curated') setCuratedQuery(value);
      else setLiveQuery(value);
    },
    [searchMode]
  );
  // Deferred curated query keeps typing at 60fps while the vault re-filters.
  const deferredCuratedQuery = useDeferredValue(curatedQuery);

  // Pagination states
  const [page, setPage] = useState(1);
  const [githubPage, setGithubPage] = useState(1);
  const isPhone = useIsPhone();
  const PAGE_SIZE = isPhone ? 10 : 12;

  // GitHub live search state
  const [githubResults, setGithubResults] = useState<GitHubSearchResult[]>([]);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [githubTotal, setGithubTotal] = useState(0);
  const [githubFromFallback, setGithubFromFallback] = useState(false);
  const [liveSort, setLiveSort] = useState<LiveSort>('relevance');
  const [liveLanguage, setLiveLanguage] = useState('all');
  const [liveMinStars, setLiveMinStars] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Compare (max 3 full_names), collections, command palette, shared import
  const [compareList, setCompareList] = useState<string[]>([]);
  const [collections, setCollectionsState] = useState<Collection[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const [sharedImport, setSharedImport] = useState<{ name: string; repos: string[] } | null>(null);

  useEffect(() => {
    setCollectionsState(loadCollections());
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('collection');
    if (shared) {
      const decoded = decodeCollectionShare(shared);
      if (decoded) {
        setSharedImport(decoded);
        setActiveView('favorites');
      }
    }
  }, []);

  const setCollections = useCallback((next: Collection[]) => {
    setCollectionsState(next);
    saveCollections(next);
  }, []);

  const toggleCompare = useCallback((fullName: string) => {
    setCompareList((prev) => {
      if (prev.includes(fullName)) return prev.filter((f) => f !== fullName);
      if (prev.length >= 3) return prev;
      return [...prev, fullName];
    });
  }, []);

  // Modal state
  const [modalRepo, setModalRepo] = useState<ModalRepo | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const { bookmarks, toggle: toggleBookmark, replaceAll: replaceBookmarks } = useBookmarks();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  }, []);

  useEffect(() => {
    async function loadData(client: NonNullable<typeof supabase>) {
      try {
        const [catRes, repoRes] = await Promise.all([
          client.from('categories').select('*').order('sort_order'),
          client.from('repositories').select('*').order('stars', { ascending: false }),
        ]);

        if (catRes.data && catRes.data.length > 0) {
          const mergedCategories = [...catRes.data];
          const existingSlugs = new Set(catRes.data.map((c: Category) => c.slug));
          for (const fallbackCat of FALLBACK_CATEGORIES) {
            if (!existingSlugs.has(fallbackCat.slug)) {
              mergedCategories.push(fallbackCat);
            }
          }
          setCategories(mergedCategories);
        } else {
          setCategories(FALLBACK_CATEGORIES);
        }

        if (repoRes.data && repoRes.data.length > 0) {
          const mergedRepos = [...repoRes.data];
          const existingNames = new Set(repoRes.data.map((r: Repository) => r.full_name.toLowerCase()));
          for (const fallbackRepo of FALLBACK_REPOSITORIES) {
            if (!existingNames.has(fallbackRepo.full_name.toLowerCase())) {
              mergedRepos.push(fallbackRepo);
            }
          }
          setRepositories(mergedRepos);
        } else {
          setRepositories(FALLBACK_REPOSITORIES);
        }
      } catch {
        // Safe fallback already loaded
      } finally {
        setLoading(false);
      }
    }

    if (supabase) void loadData(supabase);
  }, []);

  // Universal Debounced GitHub search (live state only)
  useEffect(() => {
    if (searchMode !== 'github') return;
    if (!liveQuery.trim()) {
      setGithubResults([]);
      setGithubTotal(0);
      setGithubError(null);
      return;
    }
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setGithubLoading(true);
      setGithubError(null);
      try {
        const page = await searchGitHubRepos(liveQuery, githubCommunity, controller.signal, 1, liveSort);
        setGithubResults(page.items);
        setGithubTotal(page.totalCount);
        setGithubFromFallback(page.fromFallback);
        setGithubPage(1);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setGithubError(err instanceof Error ? err.message : 'Search failed');
        setGithubResults([]);
      } finally {
        setGithubLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [liveQuery, searchMode, githubCommunity, liveSort]);

  const loadMoreLive = useCallback(async () => {
    if (loadingMore || !liveQuery.trim()) return;
    setLoadingMore(true);
    try {
      const nextPage = Math.floor(githubResults.length / 36) + 1;
      const page = await searchGitHubRepos(liveQuery, githubCommunity, undefined, nextPage, liveSort);
      setGithubResults((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...page.items.filter((r) => !seen.has(r.id))];
      });
      setGithubTotal(page.totalCount);
    } catch {
      setGithubError('Could not load more results');
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, liveQuery, githubCommunity, liveSort, githubResults.length]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
          return;
        }
        if (modalRepo) {
          setModalRepo(null);
          return;
        }
        setSearchQuery('');
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        e.preventDefault();
        document.getElementById('main-search')?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalRepo, paletteOpen, setSearchQuery]);

  // Active Community object
  const activeCommunityObj = useMemo(() => {
    return TECH_COMMUNITIES.find((c) => c.id === activeCommunity) ?? TECH_COMMUNITIES[0];
  }, [activeCommunity]);

  // Active Community matching category IDs (by ID or Slug)
  const activeCommunityCategoryIds = useMemo(() => {
    if (activeCommunity === 'all') return new Set<string>();
    const comm = activeCommunityObj;
    const slugs = new Set(comm.categorySlugs || []);
    const directIds = new Set(comm.categoryIds || []);

    const matchingIds = new Set<string>();
    for (const cat of categories) {
      if (directIds.has(cat.id) || slugs.has(cat.slug)) {
        matchingIds.add(cat.id);
      }
    }
    for (const id of directIds) matchingIds.add(id);
    return matchingIds;
  }, [activeCommunity, activeCommunityObj, categories]);

  // Categories filtered by active community
  const communityCategories = useMemo(() => {
    if (activeCommunity === 'all') {
      return categories;
    }
    return categories.filter((c) => activeCommunityCategoryIds.has(c.id) || activeCommunityObj.categorySlugs?.includes(c.slug));
  }, [categories, activeCommunity, activeCommunityObj, activeCommunityCategoryIds]);

  const repoCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of repositories) {
      counts[r.category_id] = (counts[r.category_id] ?? 0) + 1;
      const cat = categories.find((c) => c.id === r.category_id);
      if (cat) {
        counts[cat.slug] = (counts[cat.slug] ?? 0) + 1;
      }
    }
    return counts;
  }, [repositories, categories]);

  // Unique topics across curated repositories
  const allTopics = useMemo(() => {
    const topicCount: Record<string, number> = {};
    for (const r of repositories) {
      for (const t of r.topics ?? []) {
        topicCount[t] = (topicCount[t] ?? 0) + 1;
      }
    }
    return Object.entries(topicCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 24)
      .map(([t]) => t);
  }, [repositories]);

  const filteredRepos = useMemo(() => {
    let result = repositories;

    // Filter by community first
    if (activeCommunity !== 'all') {
      result = result.filter((r) => {
        if (activeCommunityCategoryIds.has(r.category_id)) return true;
        const cat = categories.find((c) => c.id === r.category_id);
        if (cat && activeCommunityObj.categorySlugs?.includes(cat.slug)) return true;
        return false;
      });
    }

    // Filter by specific sub-category
    if (activeCategory !== 'all') {
      const cat = categories.find((c) => c.slug === activeCategory);
      if (cat) result = result.filter((r) => r.category_id === cat.id);
    }

    if (deferredCuratedQuery.trim()) {
      const q = deferredCuratedQuery.toLowerCase();
      result = result.filter(
        (r) =>
          r.full_name.toLowerCase().includes(q) ||
          r.description?.toLowerCase().includes(q) ||
          r.topics?.some((t) => t.toLowerCase().includes(q)) ||
          r.language?.toLowerCase().includes(q)
      );
    }
    if (activeTopics.size > 0) {
      result = result.filter((r) => r.topics?.some((t) => activeTopics.has(t)));
    }
    const sorted = [...result];
    if (sortBy === 'stars') sorted.sort((a, b) => b.stars - a.stars);
    else if (sortBy === 'gems') {
      sorted.sort((a, b) => {
        const isGemA = a.topics?.includes('gem') || (a.stars <= 5000 && a.stars >= 100) ? 1 : 0;
        const isGemB = b.topics?.includes('gem') || (b.stars <= 5000 && b.stars >= 100) ? 1 : 0;
        if (isGemA !== isGemB) return isGemB - isGemA;
        return a.stars - b.stars;
      });
    }
    else if (sortBy === 'name') sorted.sort((a, b) => a.full_name.localeCompare(b.full_name));
    else {
      sorted.sort((a, b) => {
        const catA = categories.find((c) => c.id === a.category_id)?.sort_order ?? 0;
        const catB = categories.find((c) => c.id === b.category_id)?.sort_order ?? 0;
        if (catA !== catB) return catA - catB;
        return b.stars - a.stars;
      });
    }
    return sorted;
  }, [repositories, categories, activeCommunity, activeCommunityObj, activeCommunityCategoryIds, activeCategory, deferredCuratedQuery, sortBy, activeTopics]);

  useEffect(() => {
    setPage(1);
  }, [activeCommunity, activeCategory, deferredCuratedQuery, sortBy, activeTopics, searchMode]);
  useEffect(() => {
    setGithubPage(1);
  }, [githubResults]);
  useEffect(() => { setPage(1); setGithubPage(1); }, [isPhone]);
  // Phone: keep the active ecosystem pill centered in the swipe bar.
  useEffect(() => {
    if (!isPhone) return;
    document
      .querySelector('#eco-bar [data-eco-active="true"]')
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeCommunity, githubCommunity, searchMode, isPhone]);

  const totalPages = Math.max(1, Math.ceil(filteredRepos.length / PAGE_SIZE));
  const pagedRepos = filteredRepos.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // True ecosystem size, independent of search/category/topic filters —
  // the spotlight must never claim an ecosystem has 0 repos when filtered.
  const communityRepoCount = useMemo(() => {
    if (activeCommunity === 'all') return repositories.length;
    return repositories.filter((r) => {
      if (activeCommunityCategoryIds.has(r.category_id)) return true;
      const cat = categories.find((c) => c.id === r.category_id);
      return !!cat && !!activeCommunityObj.categorySlugs?.includes(cat.slug);
    }).length;
  }, [repositories, categories, activeCommunity, activeCommunityObj, activeCommunityCategoryIds]);

  const liveLanguages = useMemo(
    () => [...new Set(githubResults.map((r) => r.language).filter(Boolean) as string[])].sort(),
    [githubResults]
  );
  const filteredLiveResults = useMemo(
    () =>
      githubResults.filter(
        (r) =>
          (liveLanguage === 'all' || r.language === liveLanguage) &&
          r.stargazers_count >= liveMinStars
      ),
    [githubResults, liveLanguage, liveMinStars]
  );


  const githubTotalPages = Math.max(1, Math.ceil(filteredLiveResults.length / PAGE_SIZE));
  const pagedGithubResults = filteredLiveResults.slice((githubPage - 1) * PAGE_SIZE, githubPage * PAGE_SIZE);

  const totalRepos = repositories.length;
  const activeCatObj = categories.find((c) => c.slug === activeCategory);

  const openModal = useCallback(async (repo: ModalRepo) => {
    setModalRepo(repo);
    setModalLoading(true);
    const repoFullName = repo.url.replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '').replace(/\.git$/, '');
    const fullName = repoFullName || repo.name;
    // Live metadata refresh on detail open only (rate-limit friendly):
    // stars/forks/issues/license/archived + README preview + latest release.
    const [details, readme, latestRelease] = await Promise.all([
      fetchGitHubRepoDetails(fullName),
      fetchRepoReadme(fullName),
      fetchLatestRelease(fullName),
    ]);
    setModalRepo((prev) =>
      prev && prev.name === repo.name
        ? {
            ...prev,
            ...(details
              ? {
                  stars: details.stargazers_count,
                  forks: details.forks_count,
                  watchers: details.watchers_count,
                  openIssues: details.open_issues_count,
                  license: details.license?.name ?? null,
                  updatedAt: details.updated_at,
                  homepage: details.homepage,
                  ownerAvatar: details.owner?.avatar_url ?? null,
                  archived: details.archived,
                  pushedAt: details.pushed_at,
                }
              : {}),
            readme,
            latestRelease,
          }
        : prev
    );
    setModalLoading(false);
  }, []);

  const openCuratedRepo = useCallback(
    (repo: Repository) => {
      const cat = categories.find((c) => c.id === repo.category_id);
      void openModal({
        id: repo.id,
        name: repo.full_name,
        description: repo.description,
        url: repo.url,
        stars: repo.stars,
        language: repo.language,
        topics: repo.topics ?? [],
        categoryName: cat?.name ?? 'General',
        categoryColor: cat?.color ?? 'blue',
      });
    },
    [categories, openModal]
  );

  // Deep link: ?repo=owner/name opens the detail view (share cards).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('repo');
    if (!param) return;
    const found = repositories.find((r) => r.full_name.toLowerCase() === param.toLowerCase());
    if (found) openCuratedRepo(found);
    else if (param.includes('/')) {
      void openModal({
        id: param, name: param, description: null,
        url: `https://github.com/${param}`, stars: 0, language: null,
        topics: [], categoryName: 'GitHub Live', categoryColor: 'cyan',
      });
    }
    // Run once on mount with the initial catalogue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { user: authUser, authLoading, signInWithGoogle, signOut } = useAuth();

  // Phone sign-in popup (bottom sheet): signed-out phone users get one
  // dismissible prompt; "Later" is remembered for a day. Header button stays.
  const [signInPopupOpen, setSignInPopupOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dismissSignInPopup = useCallback(() => {
    try { localStorage.setItem('cyberrepo:signinPopupDismissedAt', String(Date.now())); } catch { /* private mode */ }
    setSignInPopupOpen(false);
  }, []);
  useEffect(() => {
    if (!isPhone || authUser || authLoading) { setSignInPopupOpen(false); return; }
    let dismissedAt = 0;
    try { dismissedAt = Number(localStorage.getItem('cyberrepo:signinPopupDismissedAt') ?? 0); } catch { /* ignore */ }
    if (Date.now() - dismissedAt < 24 * 60 * 60 * 1000) return;
    const t = window.setTimeout(() => setSignInPopupOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, [isPhone, authUser, authLoading]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);
  useEffect(() => {
    if (!signInPopupOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismissSignInPopup(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [signInPopupOpen, dismissSignInPopup]);
  useLibrarySync({
    user: authUser,
    bookmarks,
    collections,
    applyMerged: (mergedBookmarks, mergedCollections) => {
      replaceBookmarks(mergedBookmarks);
      setCollections(mergedCollections);
    },
    onSynced: () => showToast('Bookmarks & collections synced to your account'),
  });

  const featureHandlers: FeatureRepoHandlers = useMemo(
    () => ({
      onOpenRepo: openCuratedRepo,
      bookmarks,
      onToggleBookmark: toggleBookmark,
      compare: compareList,
      onToggleCompare: (fullName: string) => {
        if (!compareList.includes(fullName) && compareList.length >= 3) {
          showToast('Compare holds max 3 repos — remove one first');
          return;
        }
        toggleCompare(fullName);
      },
      onToast: showToast,
    }),
    [openCuratedRepo, bookmarks, toggleBookmark, compareList, toggleCompare, showToast]
  );

  const compareEntries: CompareEntry[] = useMemo(
    () =>
      compareList.map((fullName) => {
        const curated = repositories.find((r) => r.full_name === fullName);
        if (curated) {
          const cat = categories.find((c) => c.id === curated.category_id);
          return {
            fullName, description: curated.description, url: curated.url,
            stars: curated.stars, language: curated.language,
            categoryName: cat?.name,
          };
        }
        const live = githubResults.find((r) => r.full_name === fullName);
        return {
          fullName,
          description: live?.description ?? null,
          url: live?.html_url ?? `https://github.com/${fullName}`,
          stars: live?.stargazers_count ?? 0,
          forks: live?.forks_count,
          openIssues: live?.open_issues_count,
          language: live?.language ?? null,
          license: live?.license?.name ?? null,
          updatedAt: live?.updated_at,
        };
      }),
    [compareList, repositories, categories, githubResults]
  );

  const handleQuickSearch = (term: string, mode: SearchMode = 'github') => {
    setSearchMode(mode);
    if (mode === 'github') setLiveQuery(term);
    else setCuratedQuery(term);
  };

  const clearCuratedFilters = useCallback(() => {
    setCuratedQuery('');
    setActiveCategory('all');
    setActiveTopics(new Set());
    setActiveCommunity('all');
  }, []);

  const clearLiveFilters = useCallback(() => {
    setLiveQuery('');
    setGithubCommunity('all');
    setLiveLanguage('all');
    setLiveMinStars(0);
    setLiveSort('relevance');
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06080d] flex items-center justify-center relative overflow-hidden font-sans">
        <div className="flex flex-col items-center gap-5 z-10">
          <CyberRepoCodeCore size={64} />
          <div className="text-center">
            <h3 className="text-sm font-bold text-white tracking-widest uppercase font-mono">
              INITIALIZING ECOSYSTEM RADAR
            </h3>
            <p className="text-cyan-400/60 text-xs mt-1 font-mono">Loading developer communities...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell min-h-screen bg-[#06080d] text-zinc-100 overflow-x-hidden font-sans relative selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* 3D Cinematic interactive canvas background */}
      <CinematicBackground />

      {/* Cyber Toast Notification */}
      {toastMessage && (
        <div role="status" aria-live="polite" className="fixed bottom-6 right-6 z-[120] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-zinc-950/95 border border-cyan-500/50 shadow-[0_0_25px_rgba(34,211,238,0.35)] backdrop-blur-xl animate-fade-up text-xs font-mono text-cyan-300">
          <Check className="w-4 h-4 text-cyan-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Phone Google sign-in popup (bottom sheet, dismissible) */}
      {signInPopupOpen && !authUser && (
        <div className="fixed inset-0 z-[130] md:hidden" role="dialog" aria-modal="true" aria-label="Sign in with Google">
          <button aria-label="Dismiss sign-in popup" onClick={dismissSignInPopup} className="absolute inset-0 w-full h-full bg-black/60 backdrop-blur-[2px] cursor-default" />
          <div className="signin-sheet absolute left-0 right-0 bottom-0 mx-3 mb-[calc(12px+env(safe-area-inset-bottom))] rounded-3xl border border-cyan-500/30 bg-[#0a0e17]/97 backdrop-blur-xl p-5 shadow-[0_0_40px_rgba(34,211,238,0.25)]">
            <div className="flex items-start gap-3">
              <CyberRepoCodeCore size={52} />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-white font-display">CyberRepo Hub</h2>
                <p className="text-sm text-zinc-300 mt-1 leading-snug">
                  {authConfigured
                    ? 'Sign in with Google to sync bookmarks & collections across your devices.'
                    : 'Bookmarks are saved on this device only for now — Google sign-in sync is not configured yet.'}
                </p>
              </div>
              <button onClick={dismissSignInPopup} aria-label="Close" className="shrink-0 p-2 -m-1 rounded-lg text-zinc-400 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <button
              onClick={() => void signInWithGoogle()}
              disabled={!authConfigured}
              className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-sm font-bold text-zinc-900 min-h-[48px] shadow-[0_0_18px_rgba(255,255,255,0.25)] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span aria-hidden="true" className="font-black">G</span>
              Sign in with Google
            </button>
            <button onClick={dismissSignInPopup} className="mt-2 w-full px-4 py-3 rounded-xl text-sm font-semibold text-zinc-300 border border-zinc-700 min-h-[48px]">
              Later
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {modalRepo && (
        <RepoModal
          repo={modalRepo}
          loading={modalLoading}
          isBookmarked={bookmarks.has(modalRepo.name)}
          onBookmark={() => toggleBookmark(modalRepo.name)}
          onClose={() => setModalRepo(null)}
          onToast={showToast}
          onOpenApi={() => setIsApiModalOpen(true)}
          similarRepos={repositories
            .filter(
              (r) =>
                r.full_name !== modalRepo.name &&
                (r.topics?.some((t) => modalRepo.topics.includes(t)) ||
                  categories.find((c) => c.id === r.category_id)?.name === modalRepo.categoryName)
            )
            .sort((a, b) => b.stars - a.stars)
            .slice(0, 4)}
          onOpenSimilar={openCuratedRepo}
          inCompare={compareList.includes(modalRepo.name)}
          onToggleCompare={() => featureHandlers.onToggleCompare(modalRepo.name)}
        />
      )}

      {/* Developer API Modal (code-split) */}
      {isApiModalOpen && (
        <Suspense fallback={null}>
          <ApiModal
            isOpen={isApiModalOpen}
            onClose={() => setIsApiModalOpen(false)}
            initialRepoName={modalRepo?.name}
          />
        </Suspense>
      )}

      {/* Ctrl+K Command Palette (code-split) */}
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            repositories={repositories}
            onOpenRepo={openCuratedRepo}
            actions={[
              { id: 'browse', label: 'Go to Ecosystems vault', hint: 'view', run: () => setActiveView('browse') },
              { id: 'trending', label: 'Go to Trending Radar', hint: 'view', run: () => setActiveView('trending') },
              { id: 'paths', label: 'Go to Learning Paths', hint: 'view', run: () => setActiveView('paths') },
              { id: 'bookmarks', label: 'Go to Bookmarks & Collections', hint: 'view', run: () => setActiveView('favorites') },
              { id: 'compare', label: 'Go to Compare', hint: 'view', run: () => setActiveView('compare') },
              { id: 'creator', label: 'Go to Creator Dashboard', hint: 'view', run: () => setActiveView('creator') },
              { id: 'stats', label: 'Go to Analytics', hint: 'view', run: () => setActiveView('stats') },
              { id: 'api', label: 'Open Developer REST API', hint: 'action', run: () => setIsApiModalOpen(true) },
              { id: 'live', label: 'Switch to GitHub Live Radar', hint: 'action', run: () => { setActiveView('browse'); setSearchMode('github'); } },
              { id: 'clear', label: 'Clear all filters', hint: 'action', run: () => { clearCuratedFilters(); clearLiveFilters(); } },
            ]}
          />
        </Suspense>
      )}

      {/* Compare floating bar */}
      {compareList.length > 0 && activeView !== 'compare' && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] flex items-center gap-3 px-4 py-3 rounded-2xl bg-zinc-950/95 border border-purple-500/50 shadow-[0_0_25px_rgba(168,85,247,0.35)] backdrop-blur-xl text-xs font-mono text-purple-200 max-w-[94vw]">
          <Scale className="w-4 h-4 flex-shrink-0" />
          <span className="truncate">{compareList.join(' vs ')}</span>
          <button
            onClick={() => setActiveView('compare')}
            disabled={compareList.length < 2}
            className="px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 text-white font-bold disabled:opacity-40 flex-shrink-0 min-h-[40px]"
          >
            Compare ({compareList.length}/3)
          </button>
          <button onClick={() => setCompareList([])} aria-label="Clear compare selection" className="p-2 rounded-lg border border-zinc-700 text-zinc-400 flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Cyber Telemetry Status Bar */}
      <div className="telemetry-bar relative z-50 border-b border-white/[0.06] bg-[#06080d]/90 backdrop-blur-md text-[11px] font-mono text-zinc-400">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 h-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-cyan-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              GLOBAL RADAR
            </span>
            <span className="text-zinc-700 hidden sm:inline">|</span>
            <span className="hidden sm:inline text-zinc-400">
              ECOSYSTEMS: <span className="text-zinc-200">{ECOSYSTEM_COUNT} · {categories.length} CATEGORIES</span>
            </span>
            <span className="text-zinc-700 hidden sm:inline">|</span>
            <span className="hidden sm:inline text-emerald-400 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              CURATED {totalRepos.toLocaleString()} REPOS · UPDATED {CURATED_DATA_UPDATED_LABEL.toUpperCase()}
            </span>
            <span className="text-zinc-700 hidden md:inline">|</span>
            <span className="hidden md:inline text-zinc-400">
              CREATOR: <span className="text-cyan-300 font-bold">@Velqore (Ayush Tyagi)</span>
            </span>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-zinc-500">
            <a
              href="https://github.com/Velqore/CyberRepo"
              className="hidden md:flex items-center gap-1 text-amber-300/90 hover:text-amber-200 font-semibold whitespace-nowrap transition-colors"
              title="Star CyberRepo on GitHub"
            >
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              Star on GitHub
            </a>
            <span className="flex items-center gap-1 text-cyan-400/80">
              <Radio className="w-3 h-3 text-cyan-400 animate-pulse" />
              LIVE TELEMETRY
            </span>
            <span className="hidden md:inline text-zinc-600">SEC_LEVEL: 0xALPHA</span>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#06080d]/80 backdrop-blur-2xl transition-all">
        <div className="max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-6">
          <div className="flex items-center justify-between gap-2 h-16 min-w-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden p-2 -ml-2 text-zinc-300 hover:text-cyan-400 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Open navigation menu"
                aria-expanded={drawerOpen}
              >
                <Menu className="w-6 h-6" />
              </button>

              {/* Animated CyberRepo Logo */}
              <div
                className="flex items-center gap-3 cursor-pointer group"
                onClick={() => {
                  setActiveView('browse');
                  setActiveCommunity('all');
                  setActiveCategory('all');
                }}
              >
                <CyberRepoLogoAnimation size="header" />
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 min-w-0">
              <nav className="hidden lg:flex items-center gap-1.5 p-1 rounded-xl bg-zinc-950/80 border border-zinc-800/90 backdrop-blur-md shadow-inner">
                {[
                  { id: 'browse' as ActiveView, label: 'Ecosystems', icon: Compass, count: totalRepos },
                  { id: 'trending' as ActiveView, label: 'Trending', icon: TrendingUp },
                  { id: 'paths' as ActiveView, label: 'Paths', icon: GraduationCapIcon },
                  { id: 'favorites' as ActiveView, label: 'Bookmarks', icon: Bookmark, count: bookmarks.size },
                  {
                    id: 'creator' as ActiveView,
                    label: 'Creator',
                    icon: UserCheck,
                    badge: 'VELQORE',
                  },
                  { id: 'stats' as ActiveView, label: 'Analytics', icon: BarChart3 },
                ].map(({ id, label, icon: Icon, count, badge }) => (
                  <button
                    key={id}
                    onClick={() => setActiveView(id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      activeView === id
                        ? 'bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-cyan-300 border border-cyan-400/40 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="hidden 2xl:inline">{label}</span>
                    {count !== undefined && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                          activeView === id ? 'bg-cyan-500/30 text-cyan-200' : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                    {badge && (
                      <span className="hidden 2xl:inline text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-gradient-to-r from-purple-500/30 to-pink-500/30 text-purple-300 border border-purple-500/40 animate-pulse">
                        {badge}
                      </span>
                    )}
                  </button>
                ))}
              </nav>

              <button
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette (Ctrl K)"
                className="hidden 2xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-850 text-xs font-mono text-zinc-300 transition-all border border-zinc-800 hover:border-cyan-500/40"
              >
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <kbd className="whitespace-nowrap">Ctrl K</kbd>
              </button>

              {authConfigured ? (
                authUser ? (
                  <button
                    onClick={() => void signOut()}
                    title={`Signed in as ${authUser.email ?? 'Google user'} — tap to sign out`}
                    className="flex shrink-0 whitespace-nowrap items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-xs font-medium text-emerald-300 border border-emerald-500/40 min-h-[44px]"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="hidden sm:inline max-w-[140px] truncate">{authUser.email ?? 'Signed in'}</span>
                    <span className="sm:hidden">Synced</span>
                  </button>
                ) : (
                  <button
                    onClick={() => void signInWithGoogle()}
                    className="flex shrink-0 whitespace-nowrap items-center gap-2 px-3.5 py-2 rounded-xl bg-white text-xs sm:text-sm font-bold text-zinc-900 border border-zinc-300 min-h-[44px] shadow-[0_0_18px_rgba(255,255,255,0.25)]"
                  >
                    <span aria-hidden="true" className="font-black">G</span>
                    <span className="hidden sm:inline">Sign in with Google</span>
                    <span className="sm:hidden">Sign in</span>
                  </button>
                )
              ) : (
                <button
                  disabled
                  title="Sign-in is coming soon — bookmarks are saved on this device for now"
                  className="flex shrink-0 whitespace-nowrap items-center gap-2 px-3.5 py-2 rounded-xl bg-white/70 text-xs sm:text-sm font-bold text-zinc-700 border border-zinc-400 min-h-[44px] opacity-70 cursor-not-allowed"
                >
                  <span aria-hidden="true" className="font-black">G</span>
                  <span className="hidden sm:inline">Sign in with Google</span>
                  <span className="sm:hidden">Sign in</span>
                </button>
              )}

              <button
                onClick={() => setActiveView('creator')}
                className="hidden sm:flex shrink-0 items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-850 text-xs font-medium text-zinc-200 transition-all border border-zinc-800 hover:border-cyan-500/40 shadow-sm"
              >
                <div className="w-5 h-5 rounded-full overflow-hidden border border-cyan-400/60">
                  <img
                    src="https://avatars.githubusercontent.com/u/102029388?v=4"
                    alt="Velqore"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="font-mono text-cyan-300 font-bold hidden 2xl:inline">Velqore</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Phone/tablet navigation drawer (hamburger) — no bottom panel */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[125] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)} className="absolute inset-0 w-full h-full bg-black/60 backdrop-blur-[2px] cursor-default" />
          <nav aria-label="Primary" className="drawer-panel absolute left-0 top-0 bottom-0 w-[82vw] max-w-[320px] bg-[#0a0e17]/98 backdrop-blur-xl border-r border-cyan-500/25 p-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))] flex flex-col gap-1 overflow-y-auto shadow-[0_0_40px_rgba(34,211,238,0.2)]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <CyberRepoCodeCore size={40} />
                <span className="font-bold text-white font-display">CyberRepo Hub</span>
              </div>
              <button onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="p-2 rounded-lg text-zinc-400 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            {[
              { id: 'browse' as ActiveView, label: 'Ecosystems', icon: Compass },
              { id: 'trending' as ActiveView, label: 'Trending', icon: TrendingUp },
              { id: 'paths' as ActiveView, label: 'Paths', icon: GraduationCapIcon },
              { id: 'favorites' as ActiveView, label: 'Bookmarks', icon: Bookmark },
              { id: 'creator' as ActiveView, label: 'Creator', icon: UserCheck },
              { id: 'stats' as ActiveView, label: 'Analytics', icon: BarChart3 },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => { setActiveView(id); setDrawerOpen(false); if (id === 'favorites' && !authUser) setSignInPopupOpen(true); }}
                className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold min-h-[48px] transition-colors ${
                  activeView === id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
                }`}
              >
                <Icon className="w-[18px] h-[18px] text-cyan-400" />
                <span>{label}</span>
                {id === 'favorites' && bookmarks.size > 0 && (
                  <span className="ml-auto text-[11px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">{bookmarks.size}</span>
                )}
              </button>
            ))}
            <button
              onClick={() => { setDrawerOpen(false); setIsApiModalOpen(true); }}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-cyan-300 hover:bg-cyan-500/10 border border-cyan-500/30 min-h-[48px] transition-colors"
            >
              <Server className="w-[18px] h-[18px] text-cyan-400" />
              <span>Developer REST API</span>
            </button>
            <button
              onClick={() => { setActiveView('browse'); setDrawerOpen(false); setSidebarOpen(true); }}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-zinc-900 border border-transparent min-h-[48px] transition-colors"
            >
              <LayoutGrid className="w-[18px] h-[18px] text-cyan-400" />
              <span>Categories</span>
            </button>
            <div className="mt-auto pt-4 border-t border-zinc-800">
              {authUser ? (
                <>
                  <p className="text-xs text-zinc-400 mb-2 truncate">Signed in as <span className="text-cyan-300">{authUser.email}</span></p>
                  <button onClick={() => { setDrawerOpen(false); void signOut(); }} className="w-full px-4 py-3 rounded-xl bg-zinc-900 text-zinc-200 text-sm font-semibold border border-zinc-700 min-h-[48px]">
                    Sign out
                  </button>
                </>
              ) : (
                <button
                  onClick={() => void signInWithGoogle()}
                  disabled={!authConfigured}
                  title={authConfigured ? 'Sign in with Google' : 'Google sign-in not configured yet — bookmarks saved on this device only'}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-sm font-bold text-zinc-900 min-h-[48px] shadow-[0_0_18px_rgba(255,255,255,0.25)] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span aria-hidden="true" className="font-black">G</span>
                  Sign in with Google
                </button>
              )}
            </div>
          </nav>
        </div>
      )}

      {activeView === 'creator' ? (
        <Suspense fallback={<ViewSkeleton />}>
          <CreatorDashboard onToast={showToast} />
        </Suspense>
      ) : activeView === 'stats' ? (
        <StatsDashboard repositories={repositories} categories={categories} />
      ) : activeView === 'trending' ? (
        <Suspense fallback={<ViewSkeleton />}>
          <TrendingView repositories={repositories} categories={categories} handlers={featureHandlers} />
        </Suspense>
      ) : activeView === 'paths' ? (
        <Suspense fallback={<ViewSkeleton />}>
          <LearningPathsView repositories={repositories} categories={categories} handlers={featureHandlers} />
        </Suspense>
      ) : activeView === 'compare' ? (
        <Suspense fallback={<ViewSkeleton />}>
          <CompareView
            entries={compareEntries}
            onRemove={(fullName) => setCompareList((prev) => prev.filter((f) => f !== fullName))}
            onClear={() => setCompareList([])}
            onToast={showToast}
          />
        </Suspense>
      ) : activeView === 'favorites' ? (
        <>
        <div className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 pt-6">
          <div className="auth-banner flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl dark-minimal-panel border border-cyan-500/25">
            <p className="text-sm text-zinc-300">
              {authUser
                ? <>Signed in as <strong className="text-cyan-300">{authUser.email}</strong> — bookmarks &amp; collections sync across your devices.</>
                : authConfigured
                  ? 'Sign in with Google to sync bookmarks & collections across devices. Until then they live on this device.'
                  : 'Bookmarks & collections are saved on this device. Sign in with Google to sync them across your devices.'}
            </p>
            {!authUser && (
              <button
                onClick={() => void signInWithGoogle()}
                disabled={!authConfigured}
                title={authConfigured ? undefined : 'Sign-in is coming soon — bookmarks stay on this device for now'}
                className="shrink-0 px-4 py-2.5 rounded-xl bg-white text-zinc-900 text-sm font-bold min-h-[44px] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Sign in with Google
              </button>
            )}
            {authUser && (
              <button onClick={() => void signOut()} className="px-4 py-2.5 rounded-xl bg-zinc-900 text-zinc-300 text-sm font-semibold border border-zinc-700 min-h-[44px]">
                Sign out
              </button>
            )}
          </div>
        </div>
        <Suspense fallback={<ViewSkeleton />}>
          <CollectionsView
            repositories={repositories}
            categories={categories}
            handlers={featureHandlers}
            collections={collections}
            setCollections={setCollections}
            sharedImport={sharedImport}
          />
        </Suspense>
        </>
      ) : (
        <>
          {/* Cinematic 3D Hero Section */}
          <HeroSection
            totalRepos={totalRepos}
            categoriesCount={categories.length}
            onOpenCreator={() => setActiveView('creator')}
            onOpenApi={() => setIsApiModalOpen(true)}
            onSearchJump={() => {
              document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              setTimeout(() => document.getElementById('main-search')?.focus({ preventScroll: true }), 450);
            }}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenTrending={() => setActiveView('trending')}
          />

          {/* ──────────────── Multi-Community Ecosystem Tabs ──────────────── */}
          <div id="vault" className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 mb-6 scroll-mt-24">
            <div className="eco-panel p-4 rounded-2xl dark-minimal-panel border border-cyan-500/20 cyber-hud-corner shadow-lg">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-300">
                  <Globe className="w-4 h-4 text-cyan-400" />
                  <span>SELECT TECH ECOSYSTEM COMMUNITY:</span>
                </div>
                <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
                  {activeCommunityObj.name}
                </span>
              </div>

              <div id="eco-bar" className="eco-bar grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5" role="tablist" aria-label="Ecosystems">
                {TECH_COMMUNITIES.map((comm) => {
                  const Icon = iconMap[comm.icon] ?? Compass;
                  const isActive = searchMode === 'curated' && activeCommunity === comm.id;
                  return (
                    <button
                      key={comm.id}
                      role="tab"
                      aria-selected={isActive}
                      aria-pressed={isActive}
                      data-eco-active={isActive ? 'true' : undefined}
                      onClick={() => {
                        // Ecosystem selection is per-mode: live radar gets its
                        // topic filter, curated gets its community filter.
                        // Neither touches the other mode's state.
                        if (searchMode === 'github') {
                          setGithubCommunity(
                            comm.id === 'cybersecurity'
                              ? 'cybersecurity'
                              : comm.id === 'forensics'
                              ? 'forensics'
                              : comm.id === 'ai-ml'
                              ? 'ai'
                              : comm.id === 'web-fullstack'
                              ? 'web'
                              : comm.id === 'devops-cloud'
                              ? 'devops'
                              : comm.id === 'mobile-systems'
                              ? 'mobile'
                              : 'all'
                          );
                        } else {
                          setActiveCommunity(comm.id);
                          setActiveCategory('all');
                        }
                      }}
                      className={`eco-btn flex flex-col items-start p-3 rounded-xl border text-left transition-all relative overflow-hidden group ${
                        isActive
                          ? 'bg-gradient-to-br from-cyan-500/20 via-blue-600/15 to-transparent border-cyan-400 text-cyan-200 shadow-[0_0_15px_rgba(34,211,238,0.25)]'
                          : 'bg-zinc-950/60 border-zinc-850 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <div className="eco-btn-icon flex items-center justify-between w-full mb-1.5">
                        <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-zinc-400 group-hover:text-cyan-300'}`} />
                        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />}
                      </div>
                      <span className="eco-btn-label text-xs font-bold font-display leading-tight line-clamp-2 min-h-[2rem] w-full">
                        {comm.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Community Spotlight Banner */}
              {activeCommunity !== 'all' && (
                <div className="eco-spotlight mt-4 pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/40 p-3 rounded-xl border border-cyan-500/15">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
                      {(() => {
                        const CommIcon = iconMap[activeCommunityObj.icon] ?? Compass;
                        return <CommIcon className="w-5 h-5" />;
                      })()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white font-display">{activeCommunityObj.name}</h4>
                        <span className="px-2 py-0.2 rounded-full text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {communityRepoCount} Curated Repos
                          {filteredRepos.length !== communityRepoCount &&
                            ` · ${filteredRepos.length} after filters`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 font-sans mt-0.5 line-clamp-1">
                        {activeCommunityObj.description}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      if (searchMode === 'github') setGithubCommunity('all');
                      else {
                        setActiveCommunity('all');
                        setActiveCategory('all');
                      }
                    }}
                    className="self-start sm:self-auto px-3 py-1 rounded-lg text-xs font-mono text-zinc-400 hover:text-cyan-300 hover:bg-zinc-900 border border-zinc-800 transition-all shrink-0"
                  >
                    ✕ View All Ecosystems
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ──────────────── Search Controls Bar ──────────────── */}
          <div className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 mb-5">
            <div className="search-panel p-4 rounded-2xl dark-minimal-panel shadow-[0_10px_35px_rgba(0,0,0,0.6)] border border-cyan-500/20 cyber-hud-corner">
              <div className="flex flex-col gap-3">
                {/* Search mode toggle buttons & Quick Presets */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-950 border border-zinc-800/90 w-full sm:w-fit">
                    <button
                      onClick={() => setSearchMode('curated')}
                      className={`flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-all ${
                        searchMode === 'curated'
                          ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 border border-cyan-500/40 shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Database className="w-3.5 h-3.5 text-cyan-400" />
                      Curated Stack ({filteredRepos.length === totalRepos ? totalRepos : `${filteredRepos.length} filtered`})
                    </button>
                    <button
                      onClick={() => setSearchMode('github')}
                      className={`flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-all ${
                        searchMode === 'github'
                          ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 border border-cyan-500/40 shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 text-cyan-400" />
                      GitHub Live Radar (Universal Search)
                    </button>
                    <button
                      onClick={() => setIsApiModalOpen(true)}
                      className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap text-cyan-300 hover:text-white hover:bg-cyan-500/20 border border-cyan-500/40 transition-colors shadow-[0_0_10px_rgba(34,211,238,0.15)]"
                      title="Fetch data programmatically via REST API"
                    >
                      <Server className="w-3.5 h-3.5 text-cyan-400" />
                      <span>DEVELOPER API</span>
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-cyan-500/25 text-cyan-200 border border-cyan-400/50">
                        JSON
                      </span>
                    </button>
                  </div>

                  {searchMode === 'github' && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono text-zinc-400">FILTER:</span>
                      {[
                        { id: 'all' as TechCommunity, label: 'All Repos' },
                        { id: 'forensics' as TechCommunity, label: 'Forensics' },
                        { id: 'cybersecurity' as TechCommunity, label: 'Security' },
                        { id: 'ai' as TechCommunity, label: 'AI/ML' },
                        { id: 'web' as TechCommunity, label: 'Web/React' },
                        { id: 'devops' as TechCommunity, label: 'DevOps' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          aria-pressed={githubCommunity === f.id}
                          onClick={() => setGithubCommunity(f.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold transition-all border ${
                            githubCommunity === f.id
                              ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Radar extra filters: sort / language / min stars */}
                {searchMode === 'github' && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-400">
                    <label className="flex items-center gap-1.5" htmlFor="live-sort">
                      SORT
                      <select
                        id="live-sort" value={liveSort}
                        onChange={(e) => setLiveSort(e.target.value as LiveSort)}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400 min-h-[40px]"
                      >
                        <option value="relevance">Best match (exact first)</option>
                        <option value="stars">Most starred</option>
                        <option value="updated">Recently updated</option>
                        <option value="forks">Most forked</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5" htmlFor="live-language">
                      LANGUAGE
                      <select
                        id="live-language" value={liveLanguage}
                        onChange={(e) => setLiveLanguage(e.target.value)}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400 min-h-[40px]"
                      >
                        <option value="all">All languages</option>
                        {liveLanguages.map((lang) => (
                          <option key={lang} value={lang}>{lang}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5" htmlFor="live-min-stars">
                      MIN STARS
                      <select
                        id="live-min-stars" value={liveMinStars}
                        onChange={(e) => setLiveMinStars(Number(e.target.value))}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400 min-h-[40px]"
                      >
                        <option value={0}>Any</option>
                        <option value={100}>100+</option>
                        <option value={1000}>1k+</option>
                        <option value={10000}>10k+</option>
                      </select>
                    </label>
                  </div>
                )}

                {/* Active filter chips + Clear all (per mode, never mixed) */}
                {(() => {
                  const chips: { label: string; clear: () => void }[] =
                    searchMode === 'curated'
                      ? [
                          ...(activeCommunity !== 'all'
                            ? [{ label: `Ecosystem: ${activeCommunityObj.name}`, clear: () => { setActiveCommunity('all'); setActiveCategory('all'); } }]
                            : []),
                          ...(activeCategory !== 'all'
                            ? [{ label: `Category: ${activeCatObj?.name ?? activeCategory}`, clear: () => setActiveCategory('all') }]
                            : []),
                          ...(curatedQuery
                            ? [{ label: `Search: "${curatedQuery}"`, clear: () => setCuratedQuery('') }]
                            : []),
                          ...[...activeTopics].map((t) => ({
                            label: `#${t}`,
                            clear: () =>
                              setActiveTopics((prev) => {
                                const next = new Set(prev);
                                next.delete(t);
                                return next;
                              }),
                          })),
                        ]
                      : [
                          ...(githubCommunity !== 'all'
                            ? [{ label: `Topic filter: ${githubCommunity}`, clear: () => setGithubCommunity('all') }]
                            : []),
                          ...(liveQuery
                            ? [{ label: `Search: "${liveQuery}"`, clear: () => setLiveQuery('') }]
                            : []),
                          ...(liveLanguage !== 'all'
                            ? [{ label: `Language: ${liveLanguage}`, clear: () => setLiveLanguage('all') }]
                            : []),
                          ...(liveMinStars > 0
                            ? [{ label: `Stars ≥ ${formatCount(liveMinStars)}`, clear: () => setLiveMinStars(0) }]
                            : []),
                        ];
                  if (chips.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
                      <span className="text-[11px] font-mono text-zinc-400">ACTIVE FILTERS:</span>
                      {chips.map((chip) => (
                        <button
                          key={chip.label}
                          onClick={chip.clear}
                          aria-label={`Remove filter ${chip.label}`}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-cyan-500/15 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/25 min-h-[36px]"
                        >
                          {chip.label} <X className="w-3 h-3" />
                        </button>
                      ))}
                      <button
                        onClick={searchMode === 'curated' ? clearCuratedFilters : clearLiveFilters}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold text-red-300 border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 min-h-[36px]"
                      >
                        Clear all
                      </button>
                    </div>
                  );
                })()}

                {/* Main Search Input */}
                <label className="text-xs font-mono font-bold text-zinc-300" htmlFor="main-search">
                  {searchMode === 'curated'
                    ? `Search ${totalRepos.toLocaleString()} curated repositories`
                    : 'Search all of GitHub (live)'}
                  <span className="text-zinc-500 font-normal"> · press / to focus · Ctrl+K for command palette</span>
                </label>
                <div className="relative group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-cyan-400/70 group-focus-within:text-cyan-400 transition-colors" />
                  <input
                    id="main-search"
                    type="search"
                    aria-label={searchMode === 'curated' ? 'Search curated repositories' : 'Search GitHub live radar'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      searchMode === 'curated'
                        ? 'Filter curated repositories... (e.g. react, phantomtrace, langchain, pytorch, metasploit, ghidra)'
                        : 'Search any project globally on GitHub... (e.g. react, nextjs, langchain, pytorch, django, rust, velqore, linux)'
                    }
                    className="w-full bg-zinc-950/90 border border-zinc-800 rounded-xl pl-12 pr-12 py-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-500/20 transition-all font-sans shadow-inner"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
                      title="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  {searchMode === 'github' && githubLoading && (
                    <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-cyan-400 animate-spin" />
                  )}
                </div>

                {/* Quick 1-Click Search Presets */}
                <div className="try-search-row flex items-center gap-1.5 flex-wrap text-[11px] font-mono text-zinc-400">
                  <span className="text-cyan-400 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> TRY SEARCH:
                  </span>
                  {['react', 'langchain', 'pytorch', 'researchmind-ai', 'phantomtrace', 'next.js', 'fastapi', 'kubernetes', 'ghidra'].map(
                    (kw) => (
                      <button
                        key={kw}
                        onClick={() => handleQuickSearch(kw, 'github')}
                        className="px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 hover:border-cyan-500/40 transition-all"
                      >
                        {kw}
                      </button>
                    )
                  )}
                </div>

                {searchMode === 'github' && githubError && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{githubError} — displaying cached global match index.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Topic filter pills for curated mode */}
          {searchMode === 'curated' && (
            <div className="topic-row relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 mb-6">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono font-semibold flex-shrink-0">
                  <Tag className="w-3.5 h-3.5 text-cyan-400" /> TAGS:
                </span>
                {allTopics.map((topic) => (
                  <button
                    key={topic}
                    onClick={() => {
                      setActiveTopics((prev) => {
                        const next = new Set(prev);
                        if (next.has(topic)) next.delete(topic);
                        else next.add(topic);
                        return next;
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium transition-all border ${
                      activeTopics.has(topic)
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.3)]'
                        : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:border-cyan-500/40 hover:text-zinc-200 hover:bg-zinc-850'
                    }`}
                  >
                    #{topic}
                  </button>
                ))}
                {activeTopics.size > 0 && (
                  <button
                    onClick={() => setActiveTopics(new Set())}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold text-red-400 border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 transition-all flex items-center gap-1"
                  >
                    <X className="w-3 h-3" /> Reset Filter
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Phone: compact category chips (one ecosystem page at a time) */}
          {searchMode === 'curated' && (
            <div className="category-chips" role="tablist" aria-label="Categories in this ecosystem">
              <button
                role="tab" aria-selected={activeCategory === 'all'}
                onClick={() => setActiveCategory('all')}
                className={activeCategory === 'all' ? 'chip chip-active' : 'chip'}
              >
                All · {communityRepoCount}
              </button>
              {communityCategories.map((cat) => (
                <button
                  key={cat.id} role="tab" aria-selected={activeCategory === cat.slug}
                  onClick={() => setActiveCategory(cat.slug)}
                  className={activeCategory === cat.slug ? 'chip chip-active' : 'chip'}
                >
                  {cat.name} · {repoCountByCategory[cat.id] ?? repoCountByCategory[cat.slug] ?? 0}
                </button>
              ))}
            </div>
          )}

          {/* Main Grid Content */}
          <div className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 flex gap-6 lg:gap-8 pb-16">
            {/* Sidebar Categories */}
            {searchMode === 'curated' && (
              <aside
                className={`${sidebarOpen ? 'fixed inset-0 z-50 lg:static lg:z-auto' : 'hidden lg:block'} lg:w-64 lg:flex-shrink-0`}
              >
                {sidebarOpen && (
                  <div
                    className="absolute inset-0 bg-black/80 backdrop-blur-sm lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                  />
                )}
                <div
                  className={`${
                    sidebarOpen
                      ? 'fixed left-0 top-16 bottom-0 w-72 overflow-y-auto bg-[#06080d] border-r border-zinc-800 p-4'
                      : ''
                  } lg:static lg:w-full lg:p-0`}
                >
                  <div className="lg:sticky lg:top-24 space-y-1">
                    <div className="flex items-center justify-between mb-3 px-2">
                      <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-mono flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" /> CATEGORIES
                      </h3>
                      <Filter className="w-3.5 h-3.5 text-zinc-500" />
                    </div>

                    <CategoryButton
                      active={activeCategory === 'all'}
                      onClick={() => {
                        setActiveCategory('all');
                        setSidebarOpen(false);
                      }}
                      icon={<LayoutGrid className="w-4 h-4" />}
                      label={`All in ${activeCommunityObj.name}`}
                      count={filteredRepos.length}
                    />

                    <div className="h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent my-2.5" />

                    {communityCategories.map((cat) => {
                      const Icon = iconMap[cat.icon] ?? Folder;
                      return (
                        <CategoryButton
                          key={cat.id}
                          active={activeCategory === cat.slug}
                          onClick={() => {
                            setActiveCategory(cat.slug);
                            setSidebarOpen(false);
                          }}
                          icon={<Icon className="w-4 h-4" />}
                          label={cat.name}
                          count={repoCountByCategory[cat.id] ?? repoCountByCategory[cat.slug] ?? 0}
                          color={cat.color}
                        />
                      );
                    })}
                  </div>
                </div>
              </aside>
            )}

            {/* Repositories Main List */}
            <main className="flex-1 min-w-0">
              {searchMode === 'curated' ? (
                <>
                  {/* Results Sub-bar with pagination indicator */}
                  <div className="results-bar flex items-center justify-between mb-5 flex-wrap gap-3 p-3 rounded-xl dark-minimal-panel border border-zinc-800">
                    <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
                      <span className="text-zinc-400">ECOSYSTEM:</span>
                      <span className="text-cyan-300 font-bold px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30">
                        {activeCommunityObj.name}
                      </span>
                      <span className="text-zinc-600">|</span>
                      <span className="text-zinc-300">{filteredRepos.length} REPOSITORIES</span>
                      <span className="text-zinc-600">|</span>
                      <span className="text-cyan-400/90 font-bold">
                        PAGE {page} OF {totalPages}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-mono text-zinc-400" htmlFor="curated-sort">SORT BY:</label>
                      <select
                        id="curated-sort"
                        aria-label="Sort curated repositories"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400 font-mono cursor-pointer"
                      >
                        <option value="stars">★ Most Starred</option>
                        <option value="gems">💎 Hidden & Underrated Gems</option>
                        <option value="name">A-Z Name</option>
                        <option value="category">Category</option>
                      </select>
                    </div>
                  </div>

                  {activeCatObj?.description && (
                    <div className="mb-5 p-4 rounded-xl dark-minimal-panel border border-cyan-500/15">
                      <p className="text-xs text-zinc-300 leading-relaxed font-mono">{activeCatObj.description}</p>
                    </div>
                  )}

                  {filteredRepos.length === 0 ? (
                    <EmptyState onClear={clearCuratedFilters} />
                  ) : (
                    <>
                      <div key={`${activeCommunity}-${activeCategory}-${page}`} className="repo-grid page-enter grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {pagedRepos.map((repo, i) => {
                          const cat = categories.find((c) => c.id === repo.category_id);
                          return (
                            <RepoCard3D
                              key={repo.id}
                              index={i}
                              repoId={repo.id}
                              name={repo.full_name}
                              description={repo.description}
                              url={repo.url}
                              stars={repo.stars}
                              language={repo.language}
                              topics={repo.topics}
                              categoryName={cat?.name ?? 'General'}
                              categoryColor={cat?.color ?? 'blue'}
                              isBookmarked={bookmarks.has(repo.full_name)}
                              onBookmark={() => toggleBookmark(repo.full_name)}
                              inCompare={compareList.includes(repo.full_name)}
                              onToggleCompare={() => featureHandlers.onToggleCompare(repo.full_name)}
                              onToast={showToast}
                              onOpenModal={() =>
                                openModal({
                                  id: repo.id,
                                  name: repo.full_name,
                                  description: repo.description,
                                  url: repo.url,
                                  stars: repo.stars,
                                  language: repo.language,
                                  topics: repo.topics ?? [],
                                  categoryName: cat?.name ?? 'General',
                                  categoryColor: cat?.color ?? 'blue',
                                })
                              }
                            />
                          );
                        })}
                      </div>

                      {/* Pagination Tab Bars (Tab 1, 2, 3, 4...) */}
                      {totalPages > 1 && (
                        <Pagination
                          current={page}
                          total={totalPages}
                          onChange={(p) => {
                            setPage(p);
                            document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                        />
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* GitHub live search results */}
                  <div className="flex items-center justify-between mb-5 p-3 rounded-xl dark-minimal-panel border border-zinc-800">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <Zap className="w-4 h-4 text-cyan-400 animate-pulse" />
                      <span className="text-cyan-300 font-bold">GITHUB LIVE SEARCH RADAR</span>
                      <span className="text-zinc-600">|</span>
                      <span className="text-zinc-300" role="status" aria-live="polite">
                        {githubLoading
                          ? 'Executing live GitHub query...'
                          : githubResults.length > 0
                            ? `Showing first ${filteredLiveResults.length} of ${githubTotal.toLocaleString()} matches${githubFromFallback ? ' (offline fallback catalog — GitHub rate limit or network)' : ''}`
                            : 'No live results yet'}
                      </span>
                    </div>
                  </div>

                  {!searchQuery.trim() ? (
                    <GitHubPromptState onQuickSearch={(t) => handleQuickSearch(t, 'github')} />
                  ) : githubLoading && githubResults.length === 0 ? (
                    <div aria-label="Loading live results" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="skeleton rounded-2xl border border-zinc-800 h-44" />
                      ))}
                    </div>
                  ) : filteredLiveResults.length === 0 && !githubError ? (
                    <EmptyState onClear={clearLiveFilters} />
                  ) : (
                    <>
                      <div key={`live-${githubPage}`} className="repo-grid page-enter grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {pagedGithubResults.map((repo, i) => (
                          <RepoCard3D
                            key={repo.id}
                            index={i}
                            repoId={String(repo.id)}
                            name={repo.full_name}
                            description={repo.description}
                            url={repo.html_url}
                            stars={repo.stargazers_count}
                            forks={repo.forks_count}
                            language={repo.language}
                            topics={repo.topics ?? []}
                            categoryName="Live GitHub"
                            categoryColor="cyan"
                            isBookmarked={bookmarks.has(repo.full_name)}
                            onBookmark={() => toggleBookmark(repo.full_name)}
                            inCompare={compareList.includes(repo.full_name)}
                            onToggleCompare={() => featureHandlers.onToggleCompare(repo.full_name)}
                            onToast={showToast}
                            onOpenModal={() =>
                              openModal({
                                id: String(repo.id),
                                name: repo.full_name,
                                description: repo.description,
                                url: repo.html_url,
                                stars: repo.stargazers_count,
                                language: repo.language,
                                topics: repo.topics ?? [],
                                categoryName: 'GitHub Live',
                                categoryColor: 'cyan',
                                forks: repo.forks_count,
                                watchers: repo.watchers_count,
                                openIssues: repo.open_issues_count,
                                license: repo.license?.name ?? null,
                                updatedAt: repo.updated_at,
                                homepage: repo.homepage,
                                ownerAvatar: repo.owner?.avatar_url ?? null,
                              })
                            }
                          />
                        ))}
                      </div>

                      {githubTotalPages > 1 && (
                        <Pagination
                          current={githubPage}
                          total={githubTotalPages}
                          onChange={(p) => {
                            setGithubPage(p);
                            document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                        />
                      )}
                      {!githubFromFallback && githubResults.length < githubTotal && (
                        <div className="flex justify-center mt-6">
                          <button
                            onClick={loadMoreLive}
                            disabled={loadingMore}
                            className="px-5 py-3 rounded-xl bg-zinc-900 border border-cyan-500/40 text-cyan-300 text-sm font-mono font-bold hover:bg-cyan-500/10 disabled:opacity-50 min-h-[48px]"
                          >
                            {loadingMore
                              ? 'Loading…'
                              : `Load more from GitHub (${githubResults.length} of ${githubTotal.toLocaleString()} loaded)`}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </main>
          </div>

          {/* Submit / Report (opens pre-filled GitHub issue) */}
          {mounted && (
            <div className="cv-auto">
              <Suspense fallback={null}>
                <SubmitReportSection onToast={showToast} />
              </Suspense>
            </div>
          )}

          {/* Footer */}
          <footer className="relative z-20 border-t border-white/[0.08] bg-[#05070c] mt-4 py-10">
            <div className="max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                <div className="md:col-span-2">
                  <div className="flex items-center gap-3 mb-3">
                    <CyberRepoCodeCore size={28} />
                    <p className="text-sm font-bold text-white font-display">CyberRepo Hub</p>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
                    The multi-ecosystem developer vault &amp; GitHub intelligence radar —{' '}
                    {totalRepos.toLocaleString()} curated repositories across {ECOSYSTEM_COUNT} ecosystems
                    and {categories.length} categories. Curated by{' '}
                    <a href="https://github.com/Velqore" className="text-cyan-400 hover:underline">
                      @Velqore (Ayush Tyagi)
                    </a>.
                  </p>
                  <p className="text-xs font-mono text-zinc-500 mt-3">
                    Curated data updated {CURATED_DATA_UPDATED_LABEL} · live stars refresh when you open a repo ·
                    health scores are a heuristic, not an audit
                  </p>
                </div>
                <nav aria-label="Explore" className="text-sm">
                  <p className="font-bold text-white font-display mb-3">Explore</p>
                  <ul className="space-y-2 text-zinc-400">
                    <li><button className="hover:text-cyan-300" onClick={() => setActiveView('browse')}>Ecosystems vault</button></li>
                    <li><button className="hover:text-cyan-300" onClick={() => setActiveView('trending')}>Trending Radar</button></li>
                    <li><button className="hover:text-cyan-300" onClick={() => setActiveView('paths')}>Learning Paths</button></li>
                    <li><button className="hover:text-cyan-300" onClick={() => setActiveView('favorites')}>Bookmarks &amp; Collections</button></li>
                    <li><button className="hover:text-cyan-300" onClick={() => setActiveView('stats')}>Analytics</button></li>
                  </ul>
                </nav>
                <nav aria-label="Project" className="text-sm">
                  <p className="font-bold text-white font-display mb-3">Project</p>
                  <ul className="space-y-2 text-zinc-400">
                    <li>
                      <a className="hover:text-cyan-300" href="https://github.com/Velqore/CyberRepo">
                        GitHub repository
                      </a>
                    </li>
                    <li>
                      <button className="hover:text-cyan-300" onClick={() => setIsApiModalOpen(true)}>
                        Developer REST API (v1.0)
                      </button>
                    </li>
                    <li>
                      <a className="hover:text-cyan-300" href="https://github.com/Velqore/CyberRepo/issues/new">
                        Submit / report a repo
                      </a>
                    </li>
                    <li>
                      <a className="hover:text-cyan-300" href="https://github.com/Velqore/CyberRepo#license">
                        License (MIT, per README)
                      </a>
                    </li>
                    <li>
                      <button className="hover:text-cyan-300" onClick={() => setActiveView('creator')}>
                        About the creator
                      </button>
                    </li>
                    <li>
                      <a className="hover:text-cyan-300" href="/privacy.html">
                        Privacy Policy
                      </a>
                    </li>
                    <li>
                      <a className="hover:text-cyan-300" href="/terms.html">
                        Terms of Service
                      </a>
                    </li>
                  </ul>
                </nav>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-8 pt-5 border-t border-zinc-900 text-xs font-mono text-zinc-500">
                <span>{totalRepos.toLocaleString()} CURATED REPOS</span>
                <span>{ECOSYSTEM_COUNT} ECOSYSTEMS</span>
                <span>{categories.length} CATEGORIES</span>
                <span className="text-cyan-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> 3D CINEMATIC PERSPECTIVE
                </span>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}

// ─── 3D Interactive Canvas Background ─────────────────────────────────────────
function CinematicBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Mobile tier: fewer particles (desktop keeps the full effect).
    const particleCap = window.innerWidth < 768 ? 28 : 60;
    const particleCount = reducedMotion ? 0 : Math.min(Math.floor(window.innerWidth / 22), particleCap);
    const particles: { x: number; y: number; vx: number; vy: number; radius: number; alpha: number }[] = [];

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        radius: Math.random() * 1.5 + 0.5,
        alpha: Math.random() * 0.45 + 0.15,
      });
    }

    let mouseX = width / 2;
    let mouseY = height / 2;

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };
    window.addEventListener('mousemove', onMouseMove);

    const render = () => {
      if (document.hidden) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];
        p1.x += p1.vx;
        p1.y += p1.vy;

        if (p1.x < 0 || p1.x > width) p1.vx *= -1;
        if (p1.y < 0 || p1.y > height) p1.vy *= -1;

        ctx.beginPath();
        ctx.arc(p1.x, p1.y, p1.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(34, 211, 238, ${p1.alpha})`;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 125) {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(34, 211, 238, ${0.1 * (1 - dist / 125)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }

        const mdx = p1.x - mouseX;
        const mdy = p1.y - mouseY;
        const mdist = Math.sqrt(mdx * mdx + mdy * mdy);
        if (mdist < 170) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(mouseX, mouseY);
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.18 * (1 - mdist / 170)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    if (!reducedMotion) render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', onMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
      {/* Dark Minimal Ambient Canvas */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#06080d] via-[#090d16] to-[#06080d]" />

      {/* Interactive Laser Vector Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 opacity-45" />

      {/* Chromatic Neon Orbs */}
      <div className="absolute top-[8%] left-[10%] w-[450px] h-[450px] rounded-full bg-cyan-500/10 blur-[130px] animate-float-orb" />
      <div
        className="absolute top-[35%] right-[8%] w-[400px] h-[400px] rounded-full bg-purple-600/10 blur-[120px] animate-float-orb"
        style={{ animationDelay: '6s' }}
      />
      <div
        className="absolute bottom-[15%] left-[30%] w-[360px] h-[360px] rounded-full bg-emerald-500/10 blur-[110px] animate-float-orb"
        style={{ animationDelay: '12s' }}
      />

      {/* 3D Perspective Grid Floor */}
      <div className="absolute bottom-0 left-0 right-0 h-[40vh] overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.09]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(34,211,238,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.7) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            transform: 'perspective(450px) rotateX(65deg) scale(2.2)',
            transformOrigin: 'center bottom',
            maskImage: 'linear-gradient(to top, black 0%, transparent 80%)',
            WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 80%)',
          }}
        />
      </div>

      {/* Laser Scan Line */}
      <div className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent animate-scan-line shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
    </div>
  );
}

// ─── 3D Cinematic Hero Section ────────────────────────────────────────────────
function HeroSection({
  totalRepos,
  categoriesCount,
  onOpenCreator,
  onOpenApi,
  onSearchJump,
  onOpenPalette,
  onOpenTrending,
}: {
  totalRepos: number;
  categoriesCount: number;
  onOpenCreator: () => void;
  onOpenApi: () => void;
  onSearchJump: () => void;
  onOpenPalette: () => void;
  onOpenTrending: () => void;
}) {
  return (
    <section className="hero-section relative z-10 overflow-hidden pt-8 pb-10 lg:pt-10 lg:pb-12">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Hero Left Content */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-medium mb-5 shadow-[0_0_15px_rgba(34,211,238,0.2)]">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>MULTI-COMMUNITY ARSENAL</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-300">UNIVERSAL GITHUB RADAR</span>
            </div>

            <h1 className="hero-title text-4xl sm:text-5xl font-black text-white tracking-tight leading-[1.08] font-display mb-4">
              The Multi-Ecosystem{' '}
              <span className="hologram-gradient-text drop-shadow-[0_0_25px_rgba(34,211,238,0.4)]">
                Developer Vault
              </span>{' '}
              & Intelligence Radar
            </h1>

            <p className="hero-copy text-zinc-300 text-base leading-relaxed max-w-2xl font-sans mb-5">
              Curated repositories + live GitHub radar across <strong>AI</strong>, <strong>Security</strong>, <strong>Forensics</strong>, <strong>Web</strong>, <strong>DevOps</strong> &amp; <strong>Systems</strong><span className="hidden sm:inline"> — explore top-tier repos and live searches in every ecosystem</span>.
            </p>

            <div className="hero-pills flex flex-wrap items-center gap-4 text-xs font-mono text-zinc-300 mb-6">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl dark-minimal-panel border border-zinc-800">
                <Code2 className="w-4 h-4 text-cyan-400" />
                <span>{ECOSYSTEM_COUNT} Ecosystems · {categoriesCount} Categories</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl dark-minimal-panel border border-zinc-800">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>Universal GitHub Live Radar</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl dark-minimal-panel border border-zinc-800">
                <Shield className="w-4 h-4 text-indigo-400" />
                <span>Open Source · Updated {CURATED_DATA_UPDATED_LABEL}</span>
              </div>
            </div>

            {/* Primary discovery actions */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <button
                onClick={onSearchJump}
                className="flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-mono font-extrabold text-sm hover:brightness-110 shadow-[0_0_25px_rgba(34,211,238,0.35)] transition-all min-h-[52px]"
              >
                <Search className="w-4 h-4" />
                Search {totalRepos.toLocaleString()} repositories
              </button>
              <button
                onClick={onOpenPalette}
                className="hidden sm:flex items-center gap-2 px-4 py-3.5 rounded-2xl bg-zinc-900 border border-zinc-700 text-zinc-200 font-mono font-bold text-sm hover:border-cyan-400 transition-colors min-h-[52px]"
              >
                Command palette <kbd className="text-[10px] border border-zinc-600 rounded px-1.5 py-0.5">Ctrl K</kbd>
              </button>
              <button
                onClick={onOpenTrending}
                className="flex items-center gap-2 px-4 py-3.5 rounded-2xl bg-zinc-900 border border-amber-500/40 text-amber-300 font-mono font-bold text-sm hover:border-amber-400 transition-colors min-h-[52px]"
              >
                <TrendingUp className="w-4 h-4" /> Trending
              </button>
            </div>

            {/* Direct Creator Callout */}
            <div className="hero-creator p-3.5 rounded-2xl dark-minimal-panel border border-cyan-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 w-full max-w-2xl shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl overflow-hidden border border-cyan-400/60 flex-shrink-0 shadow-[0_0_15px_rgba(34,211,238,0.25)]">
                  <img
                    src="https://avatars.githubusercontent.com/u/102029388?v=4"
                    alt="Velqore"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white font-mono flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">Curated & Maintained by Velqore</span>
                    <span className="text-[10px] text-cyan-400 font-bold px-1.5 py-0.2 rounded bg-cyan-500/15 border border-cyan-500/30">
                      ROOT
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono truncate">
                    Code Ronin · Full Stack & Offensive Systems Architect
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={onOpenApi}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-cyan-500/40 text-cyan-300 font-mono font-bold text-xs shadow-md transition-all flex-shrink-0 hover:text-white hover:border-cyan-400"
                  title="Explore REST API endpoints"
                >
                  <Server className="w-3.5 h-3.5 text-cyan-400" />
                  <span>REST API</span>
                </button>
                <button
                  onClick={onOpenCreator}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-mono font-bold text-xs hover:brightness-110 shadow-md transition-all flex-shrink-0"
                >
                  <span>CREATOR DASHBOARD</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Hero Right: Animated CyberRepo Logo */}
          <div className="hero-logo lg:col-span-5 flex justify-center items-center perspective-1000">
            <CyberRepoLogoAnimation size="hero" />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 3D Holographic Repo Card ─────────────────────────────────────────────────
const RepoCard3D = React.memo(function RepoCard3D({
  index,
  name,
  description,
  url,
  stars,
  forks,
  language,
  topics,
  categoryName,
  categoryColor,
  isBookmarked,
  onBookmark,
  inCompare,
  onToggleCompare,
  onOpenModal,
  onToast,
}: {
  index: number;
  repoId: string;
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks?: number | null;
  language: string | null;
  topics: string[];
  categoryName: string;
  categoryColor: string;
  isBookmarked: boolean;
  onBookmark: () => void;
  inCompare?: boolean;
  onToggleCompare?: () => void;
  onOpenModal: () => void;
  onToast: (msg: string) => void;
}) {
  const colorSpec = colorClasses[categoryColor] ?? colorClasses['blue'];

  const handleCopyClone = (e: React.MouseEvent) => {
    e.stopPropagation();
    const cleanUrl = url.replace(/\/+$/, '').replace(/\.git$/, '');
    const cloneCmd = `git clone ${cleanUrl}.git`;
    navigator.clipboard.writeText(cloneCmd);
    onToast(`Copied clone command to clipboard: ${name}`);
  };

  const getCategoryIcon = (catName: string) => {
    const c = catName.toLowerCase();
    if (c.includes('pentest') || c.includes('offensive')) return Sword;
    if (c.includes('osint') || c.includes('recon')) return Eye;
    if (c.includes('forensic') || c.includes('dfir')) return Search;
    if (c.includes('malware') || c.includes('threat')) return Bug;
    if (c.includes('reverse') || c.includes('compiler') || c.includes('systems')) return Cpu;
    if (c.includes('web') || c.includes('frontend')) return Globe;
    if (c.includes('llm') || c.includes('ai') || c.includes('learning')) return Brain;
    if (c.includes('cloud') || c.includes('devops')) return Cloud;
    if (c.includes('mobile') || c.includes('network') || c.includes('wifi')) return Wifi;
    if (c.includes('crypto')) return Lock;
    return Shield;
  };

  const IconComponent = getCategoryIcon(categoryName);

  return (
    <div style={{ animation: `fade-up 0.4s ease-out ${Math.min(index * 0.03, 0.6)}s both` }}>
      <Card3D
        maxTilt={10}
        depth={20}
        onClick={onOpenModal}
        className="repo-card dark-minimal-panel p-5 border border-zinc-800/90 hover:border-cyan-500/40 cursor-pointer flex flex-col justify-between h-full overflow-hidden min-w-0"
      >
        <div>
          {/* Top Bar: row 1 = icon + category (truncate) + stars;
              row 2 = badges + actions. Nothing overflows the card. */}
          <div className="card-top relative mb-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="shrink-0"><Icon3D icon={IconComponent} color="cyan" size="sm" /></span>
              <span
                title={categoryName}
                className={`card-cat card-badge inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold tracking-wider uppercase border whitespace-nowrap overflow-hidden text-ellipsis min-w-0 ${colorSpec.badge}`}
              >
                {categoryName}
              </span>
              <span className="ml-auto shrink-0">
            <div className="hidden sm:flex items-center gap-1 text-xs font-mono text-amber-400 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 shrink-0" title={`${stars.toLocaleString()} stars`}>
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <span>{formatStars(stars)}</span>
              {forks != null && (
                <span className="flex items-center gap-1 text-cyan-300" title={`${forks.toLocaleString()} forks`}>
                  <GitFork className="w-3 h-3" />{formatStars(forks)}
                </span>
              )}
            </div>
              </span>
            </div>
            <div className="card-actions flex items-center gap-1.5 mt-2 min-w-0">
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 card-badge card-badge-extra rounded-md text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {categoryName === 'Live GitHub' ? 'LIVE' : 'CURATED'}
              </span>
              {(topics?.includes('gem') || (stars <= 3500 && stars > 0)) && (
                <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 card-badge card-badge-extra rounded-md text-[9px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 shadow-[0_0_8px_rgba(245,158,11,0.2)] whitespace-nowrap shrink-0">
                  💎 GEM
                </span>
              )}
              <div className="flex items-center gap-1 ml-auto shrink-0">
            <button
              onClick={handleCopyClone}
              aria-label={`Copy git clone command for ${name}`} data-phone-hide="true"
              className="p-1.5 shrink-0 rounded-lg bg-zinc-900 text-zinc-400 hover:text-cyan-300 hover:bg-zinc-800 border border-zinc-800 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
              title="Copy git clone command"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {onToggleCompare && (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleCompare(); }}
                aria-pressed={!!inCompare}
                aria-label={inCompare ? `Remove ${name} from compare` : `Add ${name} to compare`}
                title="Add to compare"
                className={`p-2 rounded-lg border transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center ${
                  inCompare
                    ? 'bg-purple-500/20 text-purple-300 border-purple-400'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-purple-300'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(repoShareText(name, description, repoDeepLink(name)));
                onToast(`Share text copied for ${name}`);
              }}
              aria-label={`Copy share text for ${name}`}
              title="Share" data-phone-hide="true"
              className="p-1.5 shrink-0 rounded-lg bg-zinc-900 text-zinc-400 hover:text-cyan-300 hover:bg-zinc-800 border border-zinc-800 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onBookmark();
              }}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? `Remove bookmark for ${name}` : `Bookmark ${name}`}
              className={`p-2 rounded-lg border transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center ${
                isBookmarked
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.3)]'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-cyan-300'
              }`}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark repository'}
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-3.5 h-3.5" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
            </button>
              </div>
            </div>
          </div>

          {/* Repository Title */}
          <div className="flex items-center gap-2 mb-2 min-w-0">
            <Github className="w-4 h-4 text-cyan-400/80 flex-shrink-0" />
            <h3 className="font-bold text-white group-hover:text-cyan-300 transition-colors text-sm font-display leading-tight truncate min-w-0">
              {name}
            </h3>
          </div>

          {/* Description */}
          <p className="card-desc text-xs text-zinc-300 leading-relaxed line-clamp-2 mb-4 font-sans break-words min-w-0">
            {description ?? 'No description provided by author.'}
          </p>
        </div>

        {/* Bottom Meta */}
        <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono pt-2 border-t border-zinc-850 min-w-0 overflow-hidden">
          {language && (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: getLanguageColor(language) }} />
              <span className="text-xs text-zinc-300">{language}</span>
            </div>
          )}
          <div className="flex sm:hidden items-center gap-1 text-xs font-mono text-amber-400 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 shrink-0" title={`${stars.toLocaleString()} stars`}>
            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
            <span>{formatStars(stars)}</span>
            {forks != null && (
              <span className="flex items-center gap-1 text-cyan-300" title={`${forks.toLocaleString()} forks`}>
                <GitFork className="w-3 h-3" />{formatStars(forks)}
              </span>
            )}
          </div>
          {topics && topics.length > 0 && (
            <div className="card-topics flex items-center gap-1 overflow-hidden min-w-0">
              {topics.slice(0, 2).map((t) => (
                <span
                  key={t}
                  className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 text-[9px] font-mono truncate max-w-[72px]"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
          <a
            href={`?repo=${encodeURIComponent(name)}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenModal();
            }}
            aria-label={`Explore ${name} details`}
            className="flex items-center gap-1 ml-auto text-cyan-400 font-mono text-xs font-bold hover:text-cyan-200 transition-colors min-h-[44px] px-2 -mr-2"
          >
            <span>EXPLORE</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </Card3D>
    </div>
  );
});

// ─── Futuristic Pagination Tab Bar (Tab 1, 2, 3...) ───────────────────────────
function Pagination({
  current,
  total,
  onChange,
}: {
  current: number;
  total: number;
  onChange: (page: number) => void;
}) {
  function getPages(): (number | '...')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | '...')[] = [];
    const left = Math.max(2, current - 1);
    const right = Math.min(total - 1, current + 1);
    pages.push(1);
    if (left > 2) pages.push('...');
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < total - 1) pages.push('...');
    pages.push(total);
    return pages;
  }

  const pages = getPages();

  return (
    <div className="pagination-bar flex flex-col sm:flex-row items-center justify-between gap-4 mt-10 p-4 rounded-2xl dark-minimal-panel border border-cyan-500/20">
      <div className="text-xs font-mono text-zinc-400">
        PAGE <span className="text-cyan-400 font-bold">{current}</span> OF{' '}
        <span className="text-zinc-200">{total}</span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          onClick={() => onChange(current - 1)}
          disabled={current === 1}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold transition-all border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-cyan-300 hover:border-cyan-500/40 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>PREV</span>
        </button>

        <div className="flex items-center gap-1">
          {pages.map((p, idx) =>
            p === '...' ? (
              <span key={`ellipsis-${idx}`} className="px-2 py-1 text-zinc-600 text-xs font-mono select-none">
                …
              </span>
            ) : (
              <button
                key={p}
                aria-label={`Go to page ${p}`}
                aria-current={current === p ? 'page' : undefined}
                onClick={() => onChange(p as number)}
                className={`min-w-[36px] h-9 px-2.5 rounded-xl text-xs font-mono font-bold transition-all border ${
                  current === p
                    ? 'bg-gradient-to-r from-cyan-500/30 to-blue-600/30 text-cyan-200 border-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.35)]'
                    : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-white hover:border-cyan-500/30 hover:bg-zinc-850'
                }`}
              >
                {p}
              </button>
            )
          )}
        </div>

        <button
          onClick={() => onChange(current + 1)}
          disabled={current === total}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold transition-all border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-cyan-300 hover:border-cyan-500/40 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <span>NEXT</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Category Button ──────────────────────────────────────────────────────────
function CategoryButton({
  active,
  onClick,
  icon,
  label,
  count,
  color,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
  color?: string;
}) {
  const colorSpec = color ? colorClasses[color] : null;

  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
        active
          ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/10 text-cyan-200 border border-cyan-500/40 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-transparent'
      }`}
    >
      <span className={active ? 'text-cyan-400' : colorSpec ? colorSpec.text : 'text-zinc-400'}>
        {icon}
      </span>
      <span className="flex-1 text-left truncate font-sans">{label}</span>
      <span
        className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-bold ${
          active ? 'bg-cyan-500/30 text-cyan-200' : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
        }`}
      >
        {count}
      </span>
    </button>
  );
}

// ─── Repo Detail Modal ────────────────────────────────────────────────────────
function RepoModal({
  repo,
  loading,
  isBookmarked,
  onBookmark,
  onClose,
  onToast,
  onOpenApi,
  similarRepos,
  onOpenSimilar,
  inCompare,
  onToggleCompare,
}: {
  repo: ModalRepo;
  loading: boolean;
  isBookmarked: boolean;
  onBookmark: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  onOpenApi: () => void;
  similarRepos: Repository[];
  onOpenSimilar: (repo: Repository) => void;
  inCompare: boolean;
  onToggleCompare: () => void;
}) {
  const colorSpec = colorClasses[repo.categoryColor] ?? colorClasses['blue'];
  const health = computeHealth({
    stars: repo.stars, forks: repo.forks, openIssues: repo.openIssues,
    license: repo.license, updatedAt: repo.pushedAt ?? repo.updatedAt, archived: repo.archived,
  });

  const copyClone = () => {
    const cleanUrl = repo.url.replace(/\/+$/, '').replace(/\.git$/, '');
    navigator.clipboard.writeText(`git clone ${cleanUrl}.git`);
    onToast(`Clone command copied!`);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={`Repository details for ${repo.name}`} className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#090e1a] border border-cyan-500/30 shadow-[0_0_50px_rgba(34,211,238,0.2)] animate-modal-in">
        {/* Modal Header */}
        <div className="detail-header sticky top-0 z-10 flex items-start justify-between gap-4 p-6 bg-[#090e1a]/95 backdrop-blur-md border-b border-zinc-800">
          <div className="detail-head-main flex items-start gap-3.5 min-w-0">
            {repo.ownerAvatar ? (
              <img
                src={repo.ownerAvatar}
                alt=""
                className="w-12 h-12 rounded-2xl border border-cyan-500/30 flex-shrink-0 shadow-md"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Github className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${colorSpec.badge}`}
                >
                  {repo.categoryName}
                </span>
                {repo.archived ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-red-500/15 text-red-300 border border-red-500/40">
                    ARCHIVED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                    <HeartPulse className="w-3 h-3" />
                    HEALTH {health.score}/100 · {health.label.toUpperCase()}
                  </span>
                )}
                {repo.latestRelease && (
                  <a
                    href={repo.latestRelease.url}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/40 hover:bg-purple-500/25"
                  >
                    RELEASE {repo.latestRelease.tag}
                  </a>
                )}
                {repo.license && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700">
                    {repo.license}
                  </span>
                )}
              </div>
              <h2 className="detail-title text-xl font-bold text-white font-display leading-tight truncate">
                {repo.name.replace('/', '/\u200b')}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={onOpenApi}
              aria-label="View REST API JSON for this repository"
              className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 hover:text-cyan-200 border border-cyan-500/30 hover:border-cyan-400 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
              title="View REST API JSON"
            >
              <Server className="w-4 h-4" />
            </button>
            <button
              onClick={onBookmark}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? `Remove bookmark for ${repo.name}` : `Bookmark ${repo.name}`}
              className={`p-2.5 rounded-xl border transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center ${
                isBookmarked
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.3)]'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-cyan-300'
              }`}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark repository'}
            >
              {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              aria-label="Close repository details"
              className="p-2.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          <p className="text-zinc-300 leading-relaxed text-sm">
            {repo.description ?? 'No description available.'}
          </p>

          {/* Stats matrix */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 gap-2">
              <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
              <span className="text-xs font-mono text-zinc-500">Fetching extended GitHub metadata...</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <ModalStatCard icon={Star} label="STARS" value={formatStars(repo.stars)} color="amber" />
              <ModalStatCard
                icon={GitFork}
                label="FORKS"
                value={repo.forks != null ? formatStars(repo.forks) : '—'}
                color="cyan"
              />
              <ModalStatCard
                icon={Eye}
                label="WATCHERS"
                value={repo.watchers != null ? formatStars(repo.watchers) : '—'}
                color="blue"
              />
              <ModalStatCard
                icon={AlertCircle}
                label="OPEN ISSUES"
                value={repo.openIssues != null ? String(repo.openIssues) : '—'}
                color="orange"
              />
            </div>
          )}

          {/* Language & Timestamp */}
          <div className="flex flex-wrap gap-4 text-xs font-mono text-zinc-400">
            {repo.language && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: getLanguageColor(repo.language) }}
                />
                <span>PRIMARY: {repo.language}</span>
              </div>
            )}
            {repo.updatedAt && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                <span>UPDATED: {new Date(repo.updatedAt).toLocaleDateString()}</span>
              </div>
            )}
          </div>

          {/* Topics tag cluster */}
          {repo.topics.length > 0 && (
            <div>
              <p className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider mb-2.5">
                ASSOCIATED TAGS
              </p>
              <div className="flex flex-wrap gap-1.5">
                {repo.topics.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-1 rounded-lg text-xs font-mono bg-zinc-900 text-cyan-300 border border-zinc-800"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Quick Clone box */}
          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
            <div className="font-mono text-xs text-zinc-400 truncate flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="truncate">git clone {repo.url.replace(/\/+$/, '').replace(/\.git$/, '')}.git</span>
            </div>
            <button
              onClick={copyClone}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold hover:bg-cyan-500/30 transition-all flex-shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>COPY</span>
            </button>
          </div>

          {/* Health heuristic (transparent, not an audit) */}
          <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800">
            <div className="flex items-center justify-between gap-3 mb-2">
              <p className="text-xs font-mono font-bold text-zinc-300 flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-emerald-400" /> HEALTH SCORE (HEURISTIC)
              </p>
              <span className="text-sm font-mono font-bold text-emerald-300">{health.score}/100 · {health.label}</span>
            </div>
            <div className="h-2 rounded-full bg-zinc-900 overflow-hidden border border-zinc-800" role="progressbar" aria-valuenow={health.score} aria-valuemin={0} aria-valuemax={100} aria-label="Repository health score">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-[width] duration-500"
                style={{ width: `${health.score}%` }}
              />
            </div>
            <p className="text-[11px] font-mono text-zinc-400 mt-2 leading-relaxed">
              {health.reasons.join(' · ')}. Heuristic from public GitHub metadata — not a security audit.
            </p>
          </div>

          {/* README preview */}
          {repo.readme ? (
            <div>
              <p className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider mb-2.5">README PREVIEW</p>
              <pre className="max-h-64 overflow-auto rounded-2xl bg-zinc-950 border border-zinc-800 p-4 text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap font-mono">
                {repo.readme}
              </pre>
            </div>
          ) : !loading ? (
            <p className="text-xs font-mono text-zinc-500">README preview unavailable (no README or GitHub rate limit).</p>
          ) : null}

          {/* Similar repos */}
          {similarRepos.length > 0 && (
            <div>
              <p className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider mb-2.5">SIMILAR IN THE VAULT</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {similarRepos.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onOpenSimilar(r)}
                    className="text-left p-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-cyan-500/40 transition-colors min-h-[52px]"
                  >
                    <span className="block text-xs font-bold text-white font-display truncate">{r.full_name}</span>
                    <span className="block text-[11px] text-zinc-400 truncate mt-0.5">
                      ★ {formatCount(r.stars)} · {r.description ?? ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Share + Compare */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => {
                navigator.clipboard.writeText(repoShareText(repo.name, repo.description, repoDeepLink(repo.name)));
                onToast(`Share text copied for ${repo.name}`);
              }}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-xs font-mono font-bold text-zinc-200 hover:border-cyan-400 transition-colors min-h-[48px]"
            >
              <Share2 className="w-4 h-4 text-cyan-400" /> COPY SHARE TEXT
            </button>
            <button
              onClick={onToggleCompare}
              aria-pressed={inCompare}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl border text-xs font-mono font-bold transition-colors min-h-[48px] ${
                inCompare
                  ? 'bg-purple-500/20 text-purple-200 border-purple-400'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-purple-400'
              }`}
            >
              <Scale className="w-4 h-4" /> {inCompare ? 'IN COMPARE ✓' : 'ADD TO COMPARE'}
            </button>
          </div>

          {/* Action links */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={onOpenApi}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-zinc-900 border border-cyan-500/40 text-xs font-mono font-bold text-cyan-300 hover:bg-cyan-500/10 transition-all shadow-sm"
            >
              <Server className="w-4 h-4 text-cyan-400" />
              <span>FETCH VIA API</span>
            </button>
            {repo.homepage && (
              <a
                href={repo.homepage}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-xs font-mono font-bold text-zinc-200 hover:border-cyan-400 transition-all"
              >
                <Globe className="w-4 h-4 text-cyan-400" />
                PROJECT HOMEPAGE
              </a>
            )}
            <a
              href={repo.url}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-xs font-mono font-extrabold hover:brightness-110 shadow-[0_0_20px_rgba(34,211,238,0.4)] transition-all"
            >
              <Github className="w-4 h-4" />
              VIEW ON GITHUB
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function ModalStatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  color: string;
}) {
  const colorMap: Record<string, string> = {
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    cyan: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30',
    blue: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
    orange: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
  };
  return (
    <div className={`flex flex-col items-center gap-1 p-3 rounded-2xl border ${colorMap[color] ?? 'border-zinc-800'}`}>
      <Icon className="w-4 h-4" />
      <span className="text-base font-bold text-white font-mono">{value}</span>
      <span className="text-[10px] font-mono text-zinc-400">{label}</span>
    </div>
  );
}

// ─── Stats Dashboard View ─────────────────────────────────────────────────────
function StatsDashboard({
  repositories,
  categories,
}: {
  repositories: Repository[];
  categories: Category[];
}) {
  const totalStars = useMemo(() => repositories.reduce((s, r) => s + r.stars, 0), [repositories]);

  const langDist = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of repositories) {
      if (r.language) counts[r.language] = (counts[r.language] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [repositories]);

  const maxLangCount = langDist[0]?.[1] ?? 1;

  const catDist = useMemo(() => {
    return categories
      .map((cat) => ({
        cat,
        count: repositories.filter((r) => r.category_id === cat.id).length,
      }))
      .sort((a, b) => b.count - a.count);
  }, [repositories, categories]);

  const maxCatCount = catDist[0]?.count ?? 1;

  return (
    <div className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 py-12 space-y-10">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono mb-3">
          <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
          <span>GLOBAL ECOSYSTEM TELEMETRY & ANALYTICS</span>
        </div>
        <h2 className="text-3xl font-extrabold text-white font-display">Directory Intelligence & Metrics</h2>
        <p className="text-zinc-400 text-sm mt-1">Breakdown across {repositories.length.toLocaleString()} curated repositories · {ECOSYSTEM_COUNT} ecosystems · {categories.length} categories · data updated {CURATED_DATA_UPDATED_LABEL}</p>
      </div>

      {/* Top Counter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Curated Repos', value: repositories.length, icon: Database, color: 'cyan', exact: true },
          { label: 'Cumulative Stars', value: totalStars, icon: Star, color: 'amber' },
          { label: 'Ecosystems', value: ECOSYSTEM_COUNT, icon: Globe, color: 'purple', exact: true },
          { label: 'Categories', value: categories.length, icon: LayoutGrid, color: 'green', exact: true },
        ].map(({ label, value, icon: Icon, color, exact }) => (
          <AnimatedCounter key={label} label={label} value={value} icon={Icon} color={color} exact={exact} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Language Distribution */}
        <div className="rounded-3xl dark-minimal-panel p-6 border border-cyan-500/20">
          <h3 className="text-sm font-bold text-white font-display mb-5 flex items-center gap-2">
            <Code2 className="w-4 h-4 text-cyan-400" />
            Top Primary Programming Languages
          </h3>
          <div className="space-y-3">
            {langDist.map(([lang, count]) => (
              <div key={lang} className="flex items-center gap-3">
                <div className="flex items-center gap-2 w-28 flex-shrink-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: getLanguageColor(lang) }}
                  />
                  <span className="text-xs font-mono text-zinc-300 truncate">{lang}</span>
                </div>
                <div className="flex-1 bg-zinc-950 rounded-full h-2.5 overflow-hidden border border-zinc-800">
                  <div
                    className="h-full rounded-full transition-all duration-1000 shadow-sm"
                    style={{
                      width: `${(count / maxLangCount) * 100}%`,
                      backgroundColor: getLanguageColor(lang),
                    }}
                  />
                </div>
                <span className="text-xs font-mono text-zinc-400 w-8 text-right">{count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="rounded-3xl dark-minimal-panel p-6 border border-cyan-500/20">
          <h3 className="text-sm font-bold text-white font-display mb-5 flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-cyan-400" />
            Repositories by Category
          </h3>
          <div className="space-y-3">
            {catDist.map(({ cat, count }) => {
              const colorSpec = colorClasses[cat.color] ?? colorClasses['blue'];
              return (
                <div key={cat.id} className="flex items-center gap-3">
                  <span
                    className={`flex-shrink-0 px-2 py-1 rounded-md text-[10px] font-mono font-bold border ${colorSpec.badge} w-40 sm:w-48 leading-tight text-center`}
                  >
                    {cat.name}
                  </span>
                  <div className="flex-1 bg-zinc-950 rounded-full h-2.5 overflow-hidden border border-zinc-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-1000"
                      style={{ width: `${(count / maxCatCount) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-zinc-400 w-8 text-right">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top 10 Starred Repos */}
      <div className="rounded-3xl dark-minimal-panel p-6 border border-cyan-500/20">
        <h3 className="text-sm font-bold text-white font-display mb-5 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-400" />
          Top 10 Most Starred Open-Source Projects
        </h3>
        <div className="space-y-2">
          {[...repositories]
            .sort((a, b) => b.stars - a.stars)
            .slice(0, 10)
            .map((repo, i) => {
              const cat = categories.find((c) => c.id === repo.category_id);
              const colorSpec = colorClasses[cat?.color ?? 'blue'];
              return (
                <a
                  key={repo.id}
                  href={repo.url}
                  className="flex items-center gap-3 p-3.5 rounded-2xl hover:bg-zinc-900 transition-all group border border-transparent hover:border-cyan-500/30"
                >
                  <span className="text-sm font-mono font-bold text-zinc-500 w-6 text-center flex-shrink-0">
                    #{i + 1}
                  </span>
                  <span
                    className={`flex-shrink-0 px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${colorSpec.badge} hidden sm:block`}
                  >
                    {cat?.name ?? 'General'}
                  </span>
                  <span className="flex-1 text-sm font-bold text-zinc-200 group-hover:text-cyan-300 transition-colors truncate font-display">
                    {repo.full_name}
                  </span>
                  <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 flex-shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {formatStars(repo.stars)}
                  </div>
                  <ExternalLink className="w-4 h-4 text-zinc-600 group-hover:text-cyan-400 transition-colors flex-shrink-0" />
                </a>
              );
            })}
        </div>
      </div>
    </div>
  );
}

function AnimatedCounter({
  label,
  value,
  icon: Icon,
  color,
  exact,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  color: string;
  exact?: boolean;
}) {
  const [display, setDisplay] = useState(0);
  const colorMap: Record<string, string> = {
    cyan: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    purple: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
    green: 'text-green-400 bg-green-500/10 border-green-500/30',
  };

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }
    let start = 0;
    const duration = 1000;
    const step = 16;
    const increment = value / (duration / step);
    const timer = setInterval(() => {
      start += increment;
      if (start >= value) {
        setDisplay(value);
        clearInterval(timer);
      } else setDisplay(Math.floor(start));
    }, step);
    return () => clearInterval(timer);
  }, [value]);

  return (
    <div className={`rounded-3xl border p-5 dark-minimal-panel ${colorMap[color] ?? 'border-zinc-800'}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800">
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="text-3xl font-extrabold text-white mb-1 font-display tracking-tight">
        {exact ? display.toLocaleString() : formatCount(display)}
      </div>
      <div className="text-xs font-mono text-zinc-400 uppercase tracking-wider">{label}</div>
    </div>
  );
}

function EmptyState({ onClear }: { onClear?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center px-4">
      <div className="w-16 h-16 rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-500 shadow-md">
        <Search className="w-7 h-7" />
      </div>
      <h3 className="text-lg font-bold text-white mb-1 font-display">No repositories match your search query</h3>
      <p className="text-xs text-zinc-400 font-mono mb-5">
        This is a filtered result — the ecosystem itself is not empty. Try another keyword or clear filters.
      </p>
      {onClear && (
        <button
          onClick={onClear}
          className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-sm font-mono font-extrabold min-h-[48px]"
        >
          Clear all filters
        </button>
      )}
    </div>
  );
}

function ViewSkeleton() {
  return (
    <div className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-5 lg:px-6 py-10" aria-label="Loading view">
      <div className="skeleton rounded-2xl border border-zinc-800 h-10 w-72 mb-4" />
      <div className="skeleton rounded-2xl border border-zinc-800 h-6 w-full max-w-xl mb-8" />
      <div className="repo-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton rounded-2xl border border-zinc-800 h-44" />
        ))}
      </div>
    </div>
  );
}

function GitHubPromptState({ onQuickSearch }: { onQuickSearch: (t: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center p-8 rounded-3xl dark-minimal-panel border border-cyan-500/20 max-w-xl mx-auto">
      <Icon3D icon={Zap} color="cyan" size="lg" />
      <h3 className="text-xl font-bold text-white mb-2 font-display mt-4">Universal GitHub Live Radar</h3>
      <p className="text-xs text-zinc-400 font-mono leading-relaxed mb-6">
        Search any repository or framework across worldwide GitHub repositories in real-time.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {['react', 'langchain', 'pytorch', 'researchmind-ai', 'phantomtrace', 'next.js', 'fastapi', 'kubernetes'].map((q) => (
          <button
            key={q}
            onClick={() => onQuickSearch(q)}
            className="px-3 py-1 rounded-lg bg-zinc-900 hover:bg-cyan-500/20 text-xs font-mono text-cyan-300 border border-zinc-800 hover:border-cyan-400 transition-all shadow-sm"
          >
            🔎 {q}
          </button>
        ))}
      </div>
    </div>
  );
}
