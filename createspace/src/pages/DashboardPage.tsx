import { ArrowRight, Bookmark } from 'lucide-react';
import { Link } from 'react-router';
import { useCloud } from '@/cloud/CloudProvider';
import { useProjects } from '@/cloud/useCloudData';
import { ComingUp } from '@/components/cloud/ComingUp';
import { RecentProjects } from '@/components/cloud/RecentProjects';
import { NoResults } from '@/components/tools/NoResults';
import { ToolGrid } from '@/components/tools/ToolCard';
import { Panel } from '@/components/ui/Panel';
import { SectionHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useToolFilters } from '@/hooks/useToolFilters';
import { useFavorites } from '@/state/FavoritesProvider';
import { useBusiness } from '@/tools/business-dashboard/useBusiness';
import { useSavedPalettes } from '@/tools/color-studio/useSavedPalettes';
import { useCalendar } from '@/tools/content-calendar/useCalendar';
import { TOOLS } from '@/tools/registry';
import { BusinessSnapshot, GetStarted, MessagesSnapshot, PalettesSnapshot } from './home/Snapshot';

function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/**
 * Home: a quick snapshot of everything you've filled in (business, plans, projects, palettes,
 * messages). Every card opens the place the information lives. Search jumps to any tool.
 */
export function DashboardPage() {
  useDocumentTitle();
  const { query, setQuery, results } = useToolFilters();
  const searching = query.trim() !== '';

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="animate-fade-up px-1">
        <p className="text-sm font-bold text-muted">{greeting()}</p>
        <h1 className="font-display text-[1.75rem] leading-tight sm:text-[2rem]">What are you making today?</h1>
      </header>

      <SearchInput value={query} onChange={setQuery} shortcut placeholder={`Search ${TOOLS.length} tools`} />

      {searching ? (
        <Panel label="Search results" className="animate-fade-up">
          <SectionHeader title="Search results" count={results.length} />
          <div aria-live="polite" className="sr-only">
            {results.length} {results.length === 1 ? 'tool' : 'tools'} found
          </div>
          {results.length > 0 ? <ToolGrid tools={results} label="Search results" /> : <NoResults query={query} category={null} onClearQuery={() => setQuery('')} />}
        </Panel>
      ) : (
        <Snapshot />
      )}
    </div>
  );
}

function Snapshot() {
  const { status } = useCloud();
  const cloud = status === 'ready';
  const favorites = useFavorites();
  const business = useBusiness();
  const calendar = useCalendar();
  const { projects } = useProjects();
  const { palettes } = useSavedPalettes();
  const b = business.data;
  const hasBusiness = cloud && (b.income.length > 0 || b.expenses.length > 0 || b.contracts.length > 0);
  const nothingYet = !hasBusiness && !(cloud && calendar.events.length) && !(cloud && projects.length) && palettes.length === 0;
  const loading = cloud && (business.state === 'loading' || calendar.state === 'loading');

  return (
    <>
      {cloud && <ComingUp />}

      {(hasBusiness || palettes.length > 0 || cloud) && (
        <div className="grid gap-4 md:grid-cols-2 empty:hidden">
          {hasBusiness && <BusinessSnapshot data={b} />}
          {palettes.length > 0 && <PalettesSnapshot palettes={palettes} />}
          {cloud && <MessagesSnapshot />}
        </div>
      )}

      {cloud && projects.length > 0 && <RecentProjects />}

      {nothingYet && !loading && <GetStarted cloud={cloud} />}

      {favorites.tools.length > 0 ? (
        <Panel label="Favorites" className="animate-fade-up">
          <SectionHeader id="favorites-heading" title="Favorites" count={favorites.tools.length} />
          <ToolGrid tools={favorites.tools} label="Favorite tools" />
        </Panel>
      ) : (
        <p className="flex animate-fade-up items-center gap-2.5 rounded-full bg-surface/70 px-4 py-2.5 text-sm font-semibold text-muted shadow-card">
          <Bookmark className="size-4 shrink-0" aria-hidden="true" />
          Bookmark the tools you use most and they’ll appear here.
        </p>
      )}

      <Link
        to="/tools"
        className="group flex animate-fade-up items-center justify-between rounded-[22px] bg-surface px-5 py-4 font-extrabold shadow-card transition-transform active:scale-[0.99]"
      >
        Browse all {TOOLS.length} tools
        <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </>
  );
}
