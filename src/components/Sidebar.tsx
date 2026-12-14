import { useEffect, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { ViewId, Zone } from '../types/cadence';
import { selectNotesForZone, zoneToAppMode } from '../utils/zoneFirewall';
import { NavIcon, PlusIcon, SearchIcon, VeeOsMark } from './Icons';
import { NewSpaceModal } from './NewSpaceModal';
import {
  MODE_ALLOWED_VIEWS,
  PARTNER_ALLOWED_VIEWS,
  type SidebarDisplayMode,
} from './TopHeader';

interface SidebarProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  onOpenSearch: () => void;
  sidebarMode: SidebarDisplayMode;
  sidebarWidth: number;
  onChangeSidebarMode: (mode: SidebarDisplayMode) => void;
  onChangeSidebarWidth: (width: number) => void;
}

const ZONE_OPTIONS: {
  zone: Zone;
  label: string;
  activeClass: string;
}[] = [
  { zone: 'Work', label: 'Work', activeClass: 'bg-[#2563EB] text-white' },
  { zone: 'Projects', label: 'Projects', activeClass: 'bg-[#059669] text-white' },
  { zone: 'Personal', label: 'Personal', activeClass: 'bg-[#D97706] text-white' },
];

interface NavGroup {
  label: string;
  items: {
    id: ViewId;
    label: string;
    shortcut: string;
    activeBg: string;
    activeText: string;
    iconColor: string;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Daily',
    items: [
      {
        id: 'dashboard',
        label: 'Home',
        shortcut: '1',
        activeBg: 'bg-[#ECFDF5]',
        activeText: 'text-[#065F46]',
        iconColor: 'text-[#059669]',
      },
      {
        id: 'calendar',
        label: 'Calendar',
        shortcut: 'C',
        activeBg: 'bg-[#EFF6FF]',
        activeText: 'text-[#1E40AF]',
        iconColor: 'text-[#2563EB]',
      },
      {
        id: 'notes',
        label: 'Notes',
        shortcut: 'N',
        activeBg: 'bg-[#ECEEFE]',
        activeText: 'text-[#4338CA]',
        iconColor: 'text-[#4F46E5]',
      },
      {
        id: 'reports',
        label: 'Reports',
        shortcut: 'R',
        activeBg: 'bg-[#ECFDF5]',
        activeText: 'text-[#065F46]',
        iconColor: 'text-[#059669]',
      },
    ],
  },
  {
    label: 'Work & Projects',
    items: [
      {
        id: 'startups',
        label: 'Projects',
        shortcut: '2',
        activeBg: 'bg-[#ECFDF5]',
        activeText: 'text-[#065F46]',
        iconColor: 'text-[#059669]',
      },
      {
        id: 'career',
        label: 'Work & Career',
        shortcut: '3',
        activeBg: 'bg-[#EFF6FF]',
        activeText: 'text-[#1E40AF]',
        iconColor: 'text-[#2563EB]',
      },
    ],
  },
  {
    label: 'Finances & Vault',
    items: [
      {
        id: 'finance',
        label: 'Finances',
        shortcut: '4',
        activeBg: 'bg-[#ECFDF5]',
        activeText: 'text-[#065F46]',
        iconColor: 'text-[#059669]',
      },
      {
        id: 'assets',
        label: 'Assets & Property',
        shortcut: '5',
        activeBg: 'bg-[#F5F3FF]',
        activeText: 'text-[#5B21B6]',
        iconColor: 'text-[#6D28D9]',
      },
      {
        id: 'vault',
        label: 'Vault & Docs',
        shortcut: 'V',
        activeBg: 'bg-[#F5F3FF]',
        activeText: 'text-[#5B21B6]',
        iconColor: 'text-[#6D28D9]',
      },
    ],
  },
  {
    label: 'Life & Family',
    items: [
      {
        id: 'life',
        label: 'Family & Travel',
        shortcut: '6',
        activeBg: 'bg-[#FFFBEB]',
        activeText: 'text-[#92400E]',
        iconColor: 'text-[#D97706]',
      },
    ],
  },
  {
    label: 'Planning',
    items: [
      {
        id: 'blueprint',
        label: 'Weekly Plan',
        shortcut: '8',
        activeBg: 'bg-[#F1F5F9]',
        activeText: 'text-[#0F172A]',
        iconColor: 'text-[#475569]',
      },
      {
        id: 'reset',
        label: 'Weekly Review',
        shortcut: '9',
        activeBg: 'bg-[#ECFDF5]',
        activeText: 'text-[#065F46]',
        iconColor: 'text-[#059669]',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        id: 'integrations',
        label: 'Connected Apps',
        shortcut: '0',
        activeBg: 'bg-[#F5F3FF]',
        activeText: 'text-[#5B21B6]',
        iconColor: 'text-[#6D28D9]',
      },
      {
        id: 'settings',
        label: 'Settings',
        shortcut: 'S',
        activeBg: 'bg-[#F1F5F9]',
        activeText: 'text-[#0F172A]',
        iconColor: 'text-[#475569]',
      },
    ],
  },
];

export function Sidebar({
  activeView,
  onSelectView,
  onOpenSearch,
  sidebarMode,
  sidebarWidth,
  onChangeSidebarMode,
  onChangeSidebarWidth,
}: SidebarProps) {
  const { state, activeSpaceId, setActiveSpaceId, setActiveZone, setPartnerMode } =
    useCadence();
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const draggingRef = useRef(false);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(340, Math.max(200, e.clientX));
      onChangeSidebarWidth(next);
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [onChangeSidebarWidth]);

  const enabledSpaces = state.spaces.filter((s) => {
    if (!s.enabled) return false;
    if (state.partnerMode) {
      return (
        s.id === 'space-home-tenants' || s.id === 'space-trips-travel'
      );
    }
    return true;
  });

  const allowedSet = new Set(
    state.partnerMode
      ? PARTNER_ALLOWED_VIEWS
      : MODE_ALLOWED_VIEWS[zoneToAppMode(state.activeZone)]
  );
  const spacesAllowed = allowedSet.has('spaces');

  const handleZoneChange = (zone: Zone) => {
    setActiveZone(zone);
    if (!MODE_ALLOWED_VIEWS[zoneToAppMode(zone)].includes(activeView)) {
      onSelectView('dashboard');
    }
  };

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => allowedSet.has(item.id)),
  })).filter((g) => g.items.length > 0);

  const allItems = visibleGroups.flatMap((g) => g.items);

  return (
    <>
      {/* Mobile / Tablet Top Nav */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7E0] bg-[#F3F4EE]/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white px-0.5">
              <VeeOsMark className="h-6 w-7" />
            </span>
            <div className="leading-tight">
              <div className="text-[14.5px] font-bold tracking-tight text-[#0F172A]">
                VeeOS
              </div>
              <div className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                Life &amp; Work OS
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search Life OS"
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-[#475569]"
            >
              <SearchIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              aria-label="Open Settings"
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-[#475569]"
            >
              <NavIcon view="settings" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <nav className="mt-2 flex items-center gap-1 overflow-x-auto pb-1">
          {ZONE_OPTIONS.map((z) => (
            <button
              key={z.zone}
              type="button"
              onClick={() => handleZoneChange(z.zone)}
              className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                !state.partnerMode && state.activeZone === z.zone
                  ? z.activeClass
                  : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280]'
              }`}
            >
              {z.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const next = !state.partnerMode;
              setPartnerMode(next);
              if (next && !PARTNER_ALLOWED_VIEWS.includes(activeView)) {
                onSelectView('dashboard');
              }
            }}
            className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${
              state.partnerMode
                ? 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280]'
            }`}
          >
            Partner View
          </button>
        </nav>

        <nav className="mt-1.5 flex gap-1 overflow-x-auto pb-1">
          {allItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium ${
                  active
                    ? `${item.activeBg} ${item.activeText}`
                    : 'text-[#64748B] hover:bg-[#F8FAFC]'
                }`}
              >
                <NavIcon view={item.id} className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
          {spacesAllowed &&
            enabledSpaces.map((sp) => {
              const active =
                activeView === 'spaces' && activeSpaceId === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    setActiveSpaceId(sp.id);
                    onSelectView('spaces');
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium ${
                    active
                      ? 'bg-[#FFFBEB] text-[#92400E]'
                      : 'text-[#64748B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sp.accentColor }}
                  />
                  {sp.name}
                </button>
              );
            })}
        </nav>
      </header>

      {/* Adjustable Desktop Left Sidebar (Expanded / Minimized / Hidden + Drag Resize) */}
      {sidebarMode !== 'hidden' && (
        <aside
          style={{
            width: sidebarMode === 'minimized' ? 72 : sidebarWidth,
          }}
          className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:flex-col lg:border-r lg:border-[#E5E7EB] lg:bg-white lg:transition-[width] lg:duration-150"
        >
          <div
            className={`border-b border-[#F3F4F6] py-3.5 ${
              sidebarMode === 'minimized' ? 'px-2' : 'px-4'
            }`}
          >
            {sidebarMode === 'minimized' ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeSidebarMode('expanded')}
                  title="Expand Sidebar"
                  aria-label="Expand Sidebar"
                  className="flex h-8 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-0.5 shadow-2xs hover:bg-[#F8FAFC]"
                >
                  <VeeOsMark className="h-6 w-7" />
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeSidebarMode('expanded')}
                    title="Expand"
                    aria-label="Expand sidebar"
                    className="rounded-full border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                  >
                    »
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSidebarMode('hidden')}
                    title="Hide Sidebar"
                    aria-label="Hide sidebar"
                    className="rounded-full border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6B7280] hover:text-[#111827]"
                  >
                    ×
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-0.5 shadow-2xs">
                    <VeeOsMark className="h-7 w-8" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-bold tracking-tight text-[#0F172A] leading-none">
                      VeeOS
                    </div>
                    <div className="mt-1 truncate text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                      Life &amp; Work OS
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeSidebarMode('minimized')}
                    title="Minimize Sidebar"
                    aria-label="Minimize sidebar"
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#6B7280] hover:text-[#111827]"
                  >
                    «
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSidebarMode('hidden')}
                    title="Hide Sidebar (Cmd+B)"
                    aria-label="Hide sidebar"
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#6B7280] hover:text-[#111827]"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}
          </div>

          <nav
            aria-label="Sidebar navigation"
            className={`flex-1 space-y-4 overflow-y-auto py-3 ${
              sidebarMode === 'minimized' ? 'px-2' : 'px-3'
            }`}
          >
            {visibleGroups.map((group) => (
              <div key={group.label}>
                {sidebarMode === 'expanded' && (
                  <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C8E87]">
                    {group.label}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = activeView === item.id;
                    const noteBadge =
                      item.id === 'notes'
                        ? selectNotesForZone(
                            state.notes,
                            state.activeZone,
                            state.partnerMode
                          ).filter((n) => !n.archived).length
                        : null;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectView(item.id)}
                          title={item.label}
                          aria-label={item.label}
                          aria-current={active ? 'page' : undefined}
                          className={`flex w-full items-center rounded-xl py-1.5 text-[12.5px] transition-all ${
                            sidebarMode === 'minimized'
                              ? 'justify-center px-0'
                              : 'justify-between gap-2 px-2.5'
                          } ${
                            active
                              ? 'bg-[#EEF2FF] font-semibold text-[#4338CA]'
                              : 'font-medium text-[#4B5563] hover:bg-[#F3F4F6]/70 hover:text-[#111827]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center transition-colors ${
                                active ? 'text-[#4F46E5]' : 'text-[#6B7280]'
                              }`}
                            >
                              <NavIcon view={item.id} className="h-4 w-4" />
                            </span>
                            {sidebarMode === 'expanded' && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {sidebarMode === 'expanded' && noteBadge !== null && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                active
                                  ? 'bg-[#E0E7FF] text-[#4338CA]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]'
                              }`}
                            >
                              {noteBadge}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {/* Dynamic Spaces under Life & Family */}
                {group.label === 'Life & Family' && spacesAllowed && (
                  <div className="mt-2.5 space-y-1 border-t border-[#E5E7E0] pt-2">
                    {sidebarMode === 'expanded' ? (
                      <div className="flex items-center justify-between px-2.5">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C8E87]">
                          Spaces
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewSpaceOpen(true)}
                          className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-[#4F46E5] hover:bg-white"
                        >
                          <PlusIcon className="h-3 w-3" />
                          <span>New Space</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setNewSpaceOpen(true)}
                        title="New Space"
                        className="mx-auto flex h-7 w-7 items-center justify-center rounded-full border border-[#E5E7E0] bg-white text-[#4F46E5] hover:bg-[#FAFBF8]"
                      >
                        <PlusIcon className="h-3 w-3" />
                      </button>
                    )}
                    <ul className="space-y-0.5">
                      {enabledSpaces.map((sp) => {
                        const active =
                          activeView === 'spaces' && activeSpaceId === sp.id;
                        const count = state.spaceEntries.filter(
                          (e) => e.spaceId === sp.id
                        ).length;
                        return (
                          <li key={sp.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSpaceId(sp.id);
                                onSelectView('spaces');
                              }}
                              title={sp.name}
                              aria-label={sp.name}
                              aria-current={active ? 'page' : undefined}
                              className={`flex w-full items-center rounded-full py-1.5 text-[12.5px] transition-all ${
                                sidebarMode === 'minimized'
                                  ? 'justify-center px-0'
                                  : 'justify-between gap-2 px-3'
                              } ${
                                active
                                  ? 'bg-white font-semibold text-[#18191B] ring-1 ring-[#E5E7E0]'
                                  : 'font-medium text-[#555752] hover:bg-white/60 hover:text-[#18191B]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: sp.accentColor }}
                                />
                                {sidebarMode === 'expanded' && (
                                  <span className="truncate">{sp.name}</span>
                                )}
                              </span>
                              {sidebarMode === 'expanded' && (
                                <span className="rounded-full bg-[#F3F4EE] px-1.5 py-0.5 text-[10px] text-[#6C6E68] tabular-nums">
                                  {count}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </nav>

          {sidebarMode === 'expanded' && (
            <div className="border-t border-[#F3F4F6] px-3 py-2.5">
              <button
                type="button"
                onClick={() => onSelectView('settings')}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#F3F4F6]/80"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">
                    {state.settings.userName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="truncate text-[12.5px] font-medium text-[#111827]">
                    {state.settings.userName}
                  </span>
                </div>
                <span className="text-[11px] text-[#9CA3AF]">↕</span>
              </button>
            </div>
          )}

          {sidebarMode === 'expanded' && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              onMouseDown={() => {
                draggingRef.current = true;
                document.body.style.cursor = 'col-resize';
              }}
              className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize hover:bg-[#4F46E5]/25"
            />
          )}
        </aside>
      )}

      <NewSpaceModal
        open={newSpaceOpen}
        onClose={() => setNewSpaceOpen(false)}
        onCreated={() => onSelectView('spaces')}
      />
    </>
  );
}
