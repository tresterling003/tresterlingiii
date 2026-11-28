import { AlertCircle, ArrowRight, CalendarClock } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useCloud } from '@/cloud/CloudProvider';
import { SectionHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { cn } from '@/lib/cn';
import { useBusiness } from '@/tools/business-dashboard/useBusiness';
import { comingUp, formatTime, relativeDay } from '@/tools/content-calendar/model';
import { useCalendar } from '@/tools/content-calendar/useCalendar';

const MAX = 6;

/** Home dashboard: what's due soon or overdue across the calendar and business tools. */
export function ComingUp() {
  const { status } = useCloud();
  if (status !== 'ready') return null;
  return <Feed />;
}

function Feed() {
  const { events } = useCalendar();
  const { data } = useBusiness();
  const feed = useMemo(() => comingUp({ events, income: data.income, contracts: data.contracts }), [events, data.income, data.contracts]);
  if (feed.length === 0) return null;
  const overdue = feed.filter((f) => f.overdue).length;

  return (
    <Panel label="Coming up" className="animate-fade-up">
      <SectionHeader
        title={
          <span className="flex items-center gap-2">
            <CalendarClock className="size-5 text-muted" aria-hidden="true" /> Coming up
          </span>
        }
        count={feed.length}
        actions={
          <Link to="/tools/content-calendar" className="inline-flex items-center gap-1 rounded-full text-sm font-bold text-muted hover:text-fg">
            Open calendar <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />
      {overdue > 0 && (
        <p className="mb-2 px-1 text-sm font-bold text-amber-700 dark:text-amber-300">
          {overdue} overdue {overdue === 1 ? 'item' : 'items'}
        </p>
      )}
      <ul className="grid gap-2 md:grid-cols-2" aria-label="Coming up">
        {feed.slice(0, MAX).map((f) => (
          <li key={f.key}>
            <Link
              to={f.source === 'calendar' ? '/tools/content-calendar' : '/tools/business-dashboard'}
              className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-card transition-transform hover:-translate-y-0.5"
            >
              <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: f.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold">{f.title}</span>
                <span className="block truncate text-xs font-semibold text-muted">
                  {f.label}
                  {f.time && ` · ${formatTime(f.time)}`}
                </span>
              </span>
              <span className={cn('flex shrink-0 items-center gap-1 text-xs font-extrabold', f.overdue ? 'text-amber-700 dark:text-amber-300' : 'text-muted')}>
                {f.overdue && <AlertCircle className="size-3.5" aria-hidden="true" />}
                {f.overdue ? 'Overdue' : relativeDay(f.daysAway)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {feed.length > MAX && <p className="mt-2 px-1 text-xs font-bold text-muted">+{feed.length - MAX} more in the next two weeks</p>}
    </Panel>
  );
}
