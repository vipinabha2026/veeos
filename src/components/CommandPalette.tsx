import { useEffect, useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  formatPillarLabel,
  type ViewId,
} from '../types/cadence';
import {
  selectBrainDumpForZone,
  selectNotesForZone,
  selectProjectsForZone,
  selectRemindersForZone,
  selectTasksForZone,
  selectUpcomingForZone,
  zoneToAppMode,
} from '../utils/zoneFirewall';
import { CloseIcon, SearchIcon } from './Icons';
import { MODE_ALLOWED_VIEWS, PARTNER_ALLOWED_VIEWS } from './TopHeader';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  view: ViewId;
}

const VIEW_SHORTCUTS: SearchHit[] = [
  {
    id: 'v-dash',
    title: 'Home (Today & Focus)',
    subtitle: 'Daily tasks, schedule & summary',
    badge: 'View',
    view: 'dashboard',
  },
  {
    id: 'v-cal',
    title: 'Calendar',
    subtitle: 'Schedule, reminders & bills',
    badge: 'View',
    view: 'calendar',
  },
  {
    id: 'v-notes',
    title: 'Notes',
    subtitle: 'Work notes, personal journals & voice memos',
    badge: 'View',
    view: 'notes',
  },
  {
    id: 'v-startups',
    title: 'Projects & Side Business',
    subtitle: 'Projects, income goals & team tasks',
    badge: 'View',
    view: 'startups',
  },
  {
    id: 'v-career',
    title: 'Work & Career',
    subtitle: 'Work tasks & upcoming deadlines',
    badge: 'View',
    view: 'career',
  },
  {
    id: 'v-finance',
    title: 'Finances',
    subtitle: 'Expenses, salary, bank accounts & investments',
    badge: 'View',
    view: 'finance',
  },
  {
    id: 'v-assets',
    title: 'Assets & Property',
    subtitle: 'Land plots, property & equity holdings',
    badge: 'View',
    view: 'assets',
  },
  {
    id: 'v-vault',
    title: 'Vault & Docs',
    subtitle: 'PIN-locked logins, bank statements & agreements',
    badge: 'View',
    view: 'vault',
  },
  {
    id: 'v-life',
    title: 'Family & Travel',
    subtitle: 'Trips, routines & shared plans',
    badge: 'View',
    view: 'life',
  },
  {
    id: 'v-spaces',
    title: 'Spaces',
    subtitle: 'Home & Tenants, Trips, Gardening & Watchlist',
    badge: 'View',
    view: 'spaces',
  },
  {
    id: 'v-set',
    title: 'Settings',
    subtitle: 'Projects, Team, Priorities, Bank Accounts & Imports',
    badge: 'View',
    view: 'settings',
  },
];

export function CommandPalette({
  open,
  onClose,
  onNavigate,
}: CommandPaletteProps) {
  const { state } = useCadence();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const allHits = useMemo<SearchHit[]>(() => {
    const isPartner = state.partnerMode;
    const activeZone = isPartner ? 'Personal' : state.activeZone;
    const mode = zoneToAppMode(activeZone);

    const allowedViews = isPartner
      ? PARTNER_ALLOWED_VIEWS
      : MODE_ALLOWED_VIEWS[mode];

    const baseViews = VIEW_SHORTCUTS.filter((v) => allowedViews.includes(v.view));
    const items: SearchHit[] = [...baseViews];

    selectNotesForZone(state.notes, activeZone, isPartner).forEach((n) => {
      if (n.archived) return;
      items.push({
        id: n.id,
        title: n.title || 'Untitled Note',
        subtitle: `${n.scope} · ${n.folder}${n.tags.length ? ` · #${n.tags.join(' #')}` : ''}`,
        badge: 'Note',
        view: 'notes',
      });
    });

    selectTasksForZone(
      state.tasks,
      state.projects,
      activeZone,
      isPartner
    ).forEach((t) => {
      if (t.status === 'Deleted') return;
      items.push({
        id: t.id,
        title: t.title,
        subtitle: `${t.energy} · ${t.durationMinutes}m · ${t.status}`,
        badge: 'Task',
        view: 'dashboard',
      });
    });

    selectRemindersForZone(
      state.calendarReminders,
      activeZone,
      isPartner
    ).forEach((rem) => {
      items.push({
        id: rem.id,
        title: rem.title,
        subtitle: `${rem.date} · ${rem.time}${rem.location ? ` · ${rem.location}` : ''}`,
        badge: 'Event',
        view: 'calendar',
      });
    });

    selectUpcomingForZone(
      state.upcomingEvents,
      activeZone,
      isPartner
    ).forEach((ev) => {
      items.push({
        id: ev.id,
        title: ev.title,
        subtitle: `${ev.kind} · ${ev.date}`,
        badge: 'Reminder',
        view: 'dashboard',
      });
    });

    selectBrainDumpForZone(
      state.brainDump,
      activeZone,
      isPartner
    ).forEach((bd) => {
      items.push({
        id: bd.id,
        title: bd.text,
        subtitle: `Quick Note · ${activeZone}`,
        badge: 'Quick Note',
        view: 'dashboard',
      });
    });

    selectProjectsForZone(state.projects, activeZone, isPartner).forEach((p) => {
      const targetView: ViewId =
        p.pillar === 'Core Job & Ops'
          ? 'career'
          : p.isStartup || p.pillar === 'Startup Sprints'
            ? 'startups'
            : 'assets';
      items.push({
        id: p.id,
        title: p.name,
        subtitle: `${formatPillarLabel(p.pillar)} · ${p.status}`,
        badge: p.isStartup ? 'Side Project' : 'Project',
        view: targetView,
      });
    });

    const showPersonalFinance = activeZone === 'Personal';

    if (showPersonalFinance) {
      state.investments.forEach((i) =>
        items.push({
          id: i.id,
          title: i.name,
          subtitle: `${i.assetClass} · ${formatMoney(i.currentValue, state.currency)}`,
          badge: 'Investment',
          view: 'finance',
        })
      );

      state.trips.forEach((tr) =>
        items.push({
          id: tr.id,
          title: tr.destination,
          subtitle: `${tr.dates} · ${tr.status}`,
          badge: 'Trip',
          view: 'life',
        })
      );

      state.wishlist.forEach((w) =>
        items.push({
          id: w.id,
          title: w.title,
          subtitle: `${w.category} · ${formatMoney(w.targetAmount, state.currency)}`,
          badge: 'Wishlist',
          view: 'spaces',
        })
      );

      state.spaceEntries.forEach((se) =>
        items.push({
          id: se.id,
          title: se.title,
          subtitle: `${se.status ?? 'Space Card'}${se.contactName ? ` · ${se.contactName}` : ''}`,
          badge: 'Space',
          view: 'spaces',
        })
      );
    }

    if (activeZone === 'Projects' || activeZone === 'Personal') {
      state.ownedAssets.forEach((a) => {
        const isStartupAsset =
          a.category === 'Digital IP' || a.category === 'Equity';
        if (isPartner && isStartupAsset) return;
        if (!isPartner && activeZone === 'Projects' && !isStartupAsset) return;
        if (!isPartner && activeZone === 'Personal' && isStartupAsset) {
          return;
        }
        items.push({
          id: a.id,
          title: a.name,
          subtitle: `${a.category} · ${formatMoney(a.valuation, state.currency)}`,
          badge: 'Asset',
          view: 'assets',
        });
      });
    }

    return items;
  }, [state]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allHits.filter((h) => h.badge === 'View');
    }
    return allHits
      .filter(
        (h) =>
          h.title.toLowerCase().includes(q) ||
          h.subtitle.toLowerCase().includes(q) ||
          h.badge.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [query, allHits]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F172A]/25 px-4 pt-20 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3">
          <SearchIcon className="h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, startups, investments, trips, wishlist, or views..."
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <ul className="max-h-80 divide-y divide-[#F1F5F9] overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center text-[13px] text-[#64748B]">
              No matching items in your Life OS.
            </li>
          ) : (
            filtered.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(hit.view);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F8FAFC]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[#0F172A]">
                      {hit.title}
                    </div>
                    <div className="truncate text-[11.5px] text-[#64748B]">
                      {hit.subtitle}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-medium text-[#475569]">
                    {hit.badge}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
