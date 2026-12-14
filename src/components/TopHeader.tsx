import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';
import { getTodayIndianHoliday } from '../data/indianHolidays';
import type { AppMode, ViewId, Zone } from '../types/cadence';
import { zoneToAppMode } from '../utils/zoneFirewall';
import { AiIcon, PlusIcon, SearchIcon } from './Icons';

export type SidebarDisplayMode = 'expanded' | 'minimized' | 'hidden';

interface TopHeaderProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  onOpenSearch: () => void;
  onOpenAi: () => void;
  onOpenQuickAdd: () => void;
  onOpenCloudSync?: () => void;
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
    'career',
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
    'career',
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
  onOpenCloudSync,
  sidebarMode = 'expanded',
  onChangeSidebarMode,
}: TopHeaderProps) {
  const { user } = useAuth();
  const { state, cloudSyncStatus, setActiveZone, setPartnerMode } = useCadence();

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

        <button
          type="button"
          onClick={handlePartnerToggle}
          aria-pressed={state.partnerMode}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
            state.partnerMode
              ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#E5E7E0] bg-white text-[#6C6E68] hover:bg-[#FAFBF8] hover:text-[#18191B]'
          }`}
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{
              backgroundColor: state.partnerMode ? '#D97706' : '#9CA3AF',
            }}
          />
          <span>Shared View</span>
        </button>
      </div>

      {/* Center: Indian Holiday ONLY if enabled & today is a holiday */}
      {state.settings.showHolidayInHeader && todayHoliday && (
        <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11.5px] xl:inline-flex">
          <span className="font-semibold text-[#D97706]">
            {todayHoliday}
          </span>
        </div>
      )}

      {/* Right: Cloud Sync + Search (⌘K) + Ask AI + Unified Capture */}
      <div className="flex shrink-0 items-center gap-1.5">
        {onOpenCloudSync && (
          <button
            type="button"
            onClick={onOpenCloudSync}
            title={user ? `Cloud sync: ${cloudSyncStatus}` : 'Sign in to sync with Supabase'}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#374151] transition-colors hover:bg-[#F9FAFB]"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{
                backgroundColor: !user
                  ? '#9CA3AF'
                  : cloudSyncStatus === 'synced'
                    ? '#10B981'
                    : cloudSyncStatus === 'error'
                      ? '#EF4444'
                      : '#F59E0B',
              }}
            />
            <span className="hidden xl:inline">
              {user
                ? cloudSyncStatus === 'syncing'
                  ? 'Syncing'
                  : cloudSyncStatus === 'error'
                    ? 'Sync Error'
                    : 'Synced'
                : 'Cloud Sync'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Global Search"
          className="inline-flex items-center justify-between gap-2 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[12px] text-[#6B7280] transition-colors hover:border-[#D1D5DB] hover:bg-white hover:text-[#111827] 2xl:w-44 2xl:px-3"
        >
          <span className="inline-flex items-center gap-1.5">
            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
            <span className="hidden xl:inline">Search</span>
          </span>
          <kbd className="hidden rounded border border-[#E5E7EB] bg-white px-1.5 py-0.2 text-[10px] font-medium text-[#6B7280] 2xl:inline">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenAi}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB]"
        >
          <AiIcon className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
          <span>Ask AI</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#111827] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1F2937]"
        >
          <PlusIcon className="h-3.5 w-3.5 shrink-0" />
          <span>
            Capture<span className="hidden 2xl:inline"> (Cmd+K)</span>
          </span>
        </button>
      </div>
    </header>
  );
}
