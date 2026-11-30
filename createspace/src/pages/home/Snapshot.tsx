import { ArrowRight, FolderPlus, Inbox } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { useCloud } from '@/cloud/CloudProvider';
import { useSuggestionInbox } from '@/cloud/useCloudData';
import { formatMoney, summarize } from '@/tools/business-dashboard/model';
import type { BusinessData } from '@/tools/business-dashboard/useBusiness';
import type { SavedPalette } from '@/tools/color-studio/useSavedPalettes';
import { getTool } from '@/tools/registry';
import type { ToolDefinition } from '@/tools/types';

/** A snapshot card: the whole card is a link to where the information lives. */
export function SnapshotCard({ to, tool, title, children, label }: { to: string; tool?: ToolDefinition; title: string; children: ReactNode; label: string }) {
  const Icon = tool?.icon;
  return (
    <Link
      to={to}
      aria-label={label}
      style={{ '--accent': tool?.accent ?? '#8A8794' } as CSSProperties}
      className="panel group flex flex-col p-4 transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99] sm:p-5"
    >
      <span className="flex items-center gap-2.5">
        {Icon && (
          <span className="tile grid size-9 place-items-center rounded-xl tile-ink">
            <Icon className="size-[18px]" strokeWidth={2.3} aria-hidden="true" />
          </span>
        )}
        <span className="font-display text-base">{title}</span>
        <ArrowRight className="ml-auto size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
      <span className="mt-3 block">{children}</span>
    </Link>
  );
}

function Stat({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate text-xs font-bold text-muted">{label}</span>
      <span className="block truncate text-lg font-extrabold tabular-nums sm:text-xl">{value}</span>
      {note && <span className={warn ? 'block truncate text-xs font-bold text-amber-700 dark:text-amber-300' : 'block truncate text-xs font-bold text-muted'}>{note}</span>}
    </span>
  );
}

export function BusinessSnapshot({ data }: { data: BusinessData }) {
  const s = summarize(data.income, data.expenses);
  const money = (c: number) => formatMoney(c, data.currency);
  const active = data.contracts.filter((c) => c.status === 'signed' || c.status === 'sent').length;
  return (
    <SnapshotCard to="/tools/business-dashboard" tool={getTool('business-dashboard')} title="Business" label="Business snapshot: open Business Dashboard">
      <span className="grid grid-cols-3 gap-3">
        <Stat label="This month" value={money(s.earnedThisMonth)} />
        <Stat label="Waiting" value={money(s.outstanding)} note={s.overdue ? `${money(s.overdue)} overdue` : undefined} warn={!!s.overdue} />
        <Stat label="Profit this year" value={money(s.profitThisYear)} note={active ? `${active} active ${active === 1 ? 'contract' : 'contracts'}` : undefined} />
      </span>
    </SnapshotCard>
  );
}

export function PalettesSnapshot({ palettes }: { palettes: SavedPalette[] }) {
  return (
    <SnapshotCard to="/tools/color-studio?tab=saved" tool={getTool('color-studio')} title="Saved palettes" label="Saved palettes: open Color Studio">
      <span className="grid gap-2">
        {palettes.slice(0, 3).map((p) => (
          <span key={p.id} className="flex items-center gap-3">
            <span className="flex h-6 w-28 shrink-0 overflow-hidden rounded-lg shadow-card">
              {p.colors.map((c, i) => (
                <span key={i} className="flex-1" style={{ background: c }} />
              ))}
            </span>
            <span className="truncate text-sm font-bold">{p.name}</span>
          </span>
        ))}
        {palettes.length > 3 && <span className="text-xs font-bold text-muted">+{palettes.length - 3} more</span>}
      </span>
    </SnapshotCard>
  );
}

/** Site owner only: new messages from the Contact page. */
export function MessagesSnapshot() {
  const { isOwner } = useCloud();
  const { items } = useSuggestionInbox(isOwner);
  if (!isOwner) return null;
  const fresh = items.filter((i) => i.status === 'new');
  if (fresh.length === 0) return null;
  return (
    <SnapshotCard to="/suggest?view=inbox" title="Messages" label={`${fresh.length} new messages: open inbox`}>
      <span className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand/12 text-brand">
          <Inbox className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-extrabold">
            {fresh.length} new {fresh.length === 1 ? 'message' : 'messages'}
          </span>
          <span className="block truncate text-sm text-muted">Latest: {fresh[0].title}</span>
        </span>
      </span>
    </SnapshotCard>
  );
}

/** Shown when nothing has been filled in yet: shortcuts to get going (no made-up numbers). */
export function GetStarted({ cloud }: { cloud: boolean }) {
  const items: { to: string; id: string; title: string; text: string; cloudOnly?: boolean }[] = [
    { to: '/tools/business-dashboard', id: 'business-dashboard', title: 'Track your business', text: 'Income, expenses and contracts', cloudOnly: true },
    { to: '/tools/content-calendar', id: 'content-calendar', title: 'Plan your content', text: 'Posts, deadlines and shoots', cloudOnly: true },
    { to: '/projects/new', id: 'storyboard-studio', title: 'Start a project', text: 'Cloud folders from a template', cloudOnly: true },
    { to: '/tools/color-studio', id: 'color-studio', title: 'Make a palette', text: 'Colors, gradients and contrast' },
    { to: '/tools/background-remover', id: 'background-remover', title: 'Remove a background', text: 'Cut out any photo' },
  ];
  return (
    <section aria-labelledby="start-h" className="panel p-4 sm:p-6">
      <h2 id="start-h" className="font-display text-lg">
        Your snapshot
      </h2>
      <p className="mt-1 text-sm text-muted">Nothing here yet. As you use the tools, your numbers, plans, projects and palettes show up here.</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {items
          .filter((i) => cloud || !i.cloudOnly)
          .map((i) => {
            const tool = getTool(i.id)!;
            const Icon = i.to.startsWith('/projects') ? FolderPlus : tool.icon;
            return (
              <li key={i.to}>
                <Link
                  to={i.to}
                  style={{ '--accent': i.to.startsWith('/projects') ? '#8A8794' : tool.accent } as CSSProperties}
                  className="tile flex h-full flex-col gap-2 rounded-[20px] p-3.5 transition-transform hover:-translate-y-0.5"
                >
                  <Icon className="size-6 tile-ink" strokeWidth={2.3} aria-hidden="true" />
                  <span className="font-extrabold tile-ink">{i.title}</span>
                  <span className="text-xs font-bold tile-ink opacity-75">{i.text}</span>
                </Link>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
