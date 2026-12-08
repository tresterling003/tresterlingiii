import { CalendarDays, ClipboardList } from 'lucide-react';

/** Schedule = two views of the same thing: today's list (hour by hour) and the calendar. */
export function ScheduleTabs({ current }: { current: 'today' | 'calendar' }) {
  return (
    <nav className="sub-tabs" aria-label="Schedule">
      <a href="#/today" className={current === 'today' ? 'active' : ''} aria-current={current === 'today' ? 'page' : undefined}>
        <ClipboardList size={18} />
        <span>Today's list</span>
      </a>
      <a href="#/calendar" className={current === 'calendar' ? 'active' : ''} aria-current={current === 'calendar' ? 'page' : undefined}>
        <CalendarDays size={18} />
        <span>Calendar</span>
      </a>
    </nav>
  );
}
