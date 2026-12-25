import { useMemo, useState } from 'react';
import {
  RiNotification3Line as Bell,
  RiCheckLine as Check,
  RiDeleteBin6Line as Trash2,
  RiCloseLine as X,
} from 'react-icons/ri';
import { motion } from 'framer-motion';
import { useCadence } from '../context/CadenceContext';
import { getTodayIndianHoliday } from '../data/indianHolidays';
import type { AppMode, ViewId, Zone } from '../types/cadence';
import { computeProactiveSignals } from '../utils/aiIntelligence';
import { zoneToAppMode } from '../utils/zoneFirewall';
import { PlusIcon, SearchIcon } from './Icons';

export type SidebarDisplayMode = 'expanded' | 'minimized' | 'hidden';

interface TopHeaderProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  onOpenSearch: () => void;
  onOpenAi: () => void;
  onOpenQuickAdd: () => void;
  sidebarMode?: SidebarDisplayMode;
  onChangeSidebarMode?: (mode: SidebarDisplayMode) => void;
}

const ZONE_OPTIONS: {
  zone: Zone;
  modeId: AppMode;
  label: string;
  pillColor: string;
  dotColor: string;
}[] = [
  {
    zone: 'Work',
    modeId: 'office',
    label: 'Work',
    pillColor: '#4F46E5',
    dotColor: '#6366F1',
  },
  {
    zone: 'Projects',
    modeId: 'startup',
    label: 'Projects',
    pillColor: '#0D9488',
    dotColor: '#14B8A6',
  },
  {
    zone: 'Personal',
    modeId: 'personal',
    label: 'Personal',
    pillColor: '#D97706',
    dotColor: '#FBBF24',
  },
];

export const PARTNER_ALLOWED_VIEWS: ViewId[] = [
  'dashboard',
  'calendar',
  'notes',
  'reports',
  'finance',
  'assets',
  'life',
  'spaces',
  'reset',
];

export const MODE_ALLOWED_VIEWS: Record<AppMode, ViewId[]> = {
  all: [
    'dashboard',
    'calendar',
    'notes',
    'reports',
    'startups',
    'finance',
    'assets',
    'vault',
    'life',
    'spaces',
    'wishlist',
    'blueprint',
    'reset',
    'integrations',
    'settings',
  ],
  office: [
    'dashboard',
    'calendar',
    'notes',
    'reports',
    'startups',
    'blueprint',
    'integrations',
    'settings',
  ],
  startup: [
    'dashboard',
    'calendar',
    'notes',
    'reports',
    'startups',
    'assets',
    'vault',
    'blueprint',
    'reset',
    'integrations',
    'settings',
  ],
  personal: [
    'dashboard',
    'calendar',
    'notes',
    'reports',
    'life',
    'spaces',
    'wishlist',
    'finance',
    'assets',
    'vault',
    'reset',
    'integrations',
    'settings',
  ],
  travel: ['dashboard', 'calendar', 'notes', 'life', 'spaces', 'wishlist', 'settings'],
};

export function TopHeader({
  activeView,
  onSelectView,
  onOpenSearch,
  onOpenAi,
  onOpenQuickAdd,
  sidebarMode = 'expanded',
  onChangeSidebarMode,
}: TopHeaderProps) {
  const {
    state,
    setActiveZone,
    setPartnerMode,
    calendarNeedsReconnect,
    connectGoogleCalendarOAuth,
    markNotificationRead,
    dismissNotification,
    clearAllNotifications,
    setCopilotFocusTarget,
  } = useCadence();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifications = state.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;
  const proactiveSignals = useMemo(() => computeProactiveSignals(state), [state]);
  const urgentSignal = proactiveSignals.find((s) => s.urgency === 'urgent');
  const totalNotifBadge = unreadCount + proactiveSignals.length;

  const handleZoneChange = (zone: Zone) => {
    setActiveZone(zone);
    const mode = zoneToAppMode(zone);
    if (!MODE_ALLOWED_VIEWS[mode].includes(activeView)) {
      onSelectView('dashboard');
    }
  };

  const handlePartnerToggle = () => {
    const next = !state.partnerMode;
    setPartnerMode(next);
    if (next && !PARTNER_ALLOWED_VIEWS.includes(activeView)) {
      onSelectView('dashboard');
    }
  };

  const todayHoliday = getTodayIndianHoliday();

  return (
    <header className="sticky top-0 z-20 hidden border-b border-[#E5E7EB] bg-white/95 px-4 py-2.5 backdrop-blur-sm 2xl:px-6 lg:flex lg:items-center lg:justify-between lg:gap-2">
      {/* Left: Sidebar Toggle + Mode Switcher + Partner View Toggle */}
      <div className="flex shrink-0 items-center gap-2">
        {onChangeSidebarMode && (
          <button
            type="button"
            onClick={() =>
              onChangeSidebarMode(
                sidebarMode === 'expanded'
                  ? 'minimized'
                  : sidebarMode === 'minimized'
                    ? 'hidden'
                    : 'expanded'
              )
            }
            title="Cycle Sidebar (Expanded / Minimized / Hidden) · Cmd+B"
            aria-label={
              sidebarMode === 'hidden'
                ? 'Show Sidebar'
                : sidebarMode === 'minimized'
                  ? 'Hide Sidebar'
                  : 'Minimize Sidebar'
            }
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
              sidebarMode === 'hidden'
                ? 'border-[#18191B] bg-[#18191B] text-white'
                : 'border-[#E5E7E0] bg-white text-[#6C6E68] hover:bg-[#FAFBF8] hover:text-[#18191B]'
            }`}
          >
            <span className="flex flex-col gap-[2.5px]" aria-hidden="true">
              <span className="block h-[1.5px] w-3 bg-current" />
              <span className="block h-[1.5px] w-2 bg-current" />
              <span className="block h-[1.5px] w-3 bg-current" />
            </span>
            <span>
              {sidebarMode === 'hidden'
                ? 'Show Sidebar'
                : sidebarMode === 'minimized'
                  ? 'Compact'
                  : 'Sidebar'}
            </span>
          </button>
        )}
        <div
          role="group"
          aria-label="Zone Switcher"
          className="relative inline-flex items-center gap-0.5 rounded-full border border-[#E5E7E0] bg-white p-1"
        >
          {ZONE_OPTIONS.map((z) => {
            const active = !state.partnerMode && state.activeZone === z.zone;
            return (
              <button
                key={z.zone}
                type="button"
                onClick={() => handleZoneChange(z.zone)}
                className={`relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  active ? 'text-white' : 'text-[#6C6E68] hover:text-[#18191B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activeModePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    style={{ backgroundColor: z.pillColor }}
                    className="absolute inset-0 -z-10 rounded-full"
                  />
                )}
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: active ? '#FFFFFF' : z.dotColor,
                  }}
                />
                <span>{z.label}</span>
              </button>
            );
          })}
        </div>

        {state.partnerMode && (
          <button
            type="button"
            onClick={handlePartnerToggle}
            aria-pressed={state.partnerMode}
            title="Click to exit Shared View"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-[12px] font-medium text-[#92400E] transition-colors hover:bg-[#FEF3C7]"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]" />
            <span>Shared View</span>
          </button>
        )}
      </div>

      {/* Center: Indian Holiday ONLY if enabled & today is a holiday */}
      {state.settings.showHolidayInHeader && todayHoliday && (
        <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11.5px] xl:inline-flex">
          <span className="font-semibold text-[#D97706]">
            {todayHoliday}
          </span>
        </div>
      )}

      {/* Right: Reconnect Calendar (only when needed) + Search + Ask AI + Unified Capture */}
      <div className="flex shrink-0 items-center gap-2">
        {calendarNeedsReconnect && (
          <button
            type="button"
            onClick={() => void connectGoogleCalendarOAuth()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-medium text-[#92400E] transition-colors hover:bg-[#FEF3C7]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
            <span>Reconnect Calendar</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-medium text-[#64748B] transition-all hover:border-[#CBD5E1] hover:bg-white hover:text-[#111827] 2xl:w-44"
        >
          <SearchIcon className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
          <span className="hidden xl:inline">Search</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Notifications"
            className="relative inline-flex items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F8FAFC] p-2 text-[#64748B] transition-all hover:border-[#CBD5E1] hover:bg-white hover:text-[#111827]"
          >
            <Bell className="h-3.5 w-3.5" />
            {totalNotifBadge > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold text-white tabular-nums">
                {totalNotifBadge > 9 ? '9+' : totalNotifBadge}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Notifications {totalNotifBadge > 0 ? `(${totalNotifBadge})` : ''}
                </span>
                <div className="flex items-center gap-2">
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllNotifications}
                      className="text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {proactiveSignals.length > 0 && (
                  <div className="bg-[#F8FAFC] p-2 space-y-1.5">
                    <div className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4F46E5]">
                      Live AI Reminders ({proactiveSignals.length})
                    </div>
                    {proactiveSignals.map((sig) => (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => {
                          if (sig.focusTarget) {
                            setCopilotFocusTarget(sig.focusTarget);
                          }
                          onSelectView(sig.targetView);
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-start justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-left transition-colors hover:border-[#C7D2FE] hover:bg-[#EEF2FF]/40"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                sig.urgency === 'urgent'
                                  ? 'bg-[#EF4444]'
                                  : sig.urgency === 'soon'
                                    ? 'bg-[#F59E0B]'
                                    : 'bg-[#10B981]'
                              }`}
                            />
                            <span className="truncate text-[11.5px] font-semibold text-[#0F172A]">
                              {sig.title}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[10.5px] text-[#64748B]">
                            {sig.detail}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                          {sig.actionLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {notifications.length === 0 && proactiveSignals.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    All caught up — no new notifications.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-3 flex items-start justify-between gap-2 ${
                        n.read ? 'bg-white' : 'bg-indigo-50/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {!n.read && (
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                          )}
                          <p className="text-xs font-medium text-slate-900 truncate">
                            {n.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {n.message}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className="p-1 text-slate-400 hover:text-emerald-600"
                            title="Mark read"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => dismissNotification(n.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Dismiss"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAi}
          title={urgentSignal ? `AI Alert: ${urgentSignal.title}` : 'Open VeeOS Co-Pilot'}
          className="group relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#C7D2FE] bg-gradient-to-r from-[#EEF2FF] via-[#F5F3FF] to-[#EEF2FF] px-3 py-1.5 text-[12px] font-semibold text-[#4338CA] shadow-[0_1px_2px_rgba(79,70,229,0.08)] transition-all hover:border-[#A5B4FC] hover:from-[#E0E7FF] hover:to-[#EDE9FE] hover:shadow-[0_2px_6px_rgba(79,70,229,0.16)]"
        >
          <span className="text-[15px] leading-none transition-transform duration-150 group-hover:scale-110" aria-hidden="true">
            🪄
          </span>
          <span>Ask AI</span>
          {urgentSignal && (
            <span
              className="h-2 w-2 animate-pulse rounded-full bg-[#EF4444]"
              aria-label="Urgent AI reminder"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#111827] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1F2937]"
        >
          <PlusIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Capture</span>
        </button>
      </div>
    </header>
  );
}
