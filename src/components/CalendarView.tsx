import { AnimatePresence, motion } from 'framer-motion';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { INDIAN_PUBLIC_HOLIDAYS } from '../data/indianHolidays';
import {
  formatMoney,
  type CalendarReminder,
  type Zone,
} from '../types/cadence';
import {
  collectProjectTagsForProjects,
  inferProjectTagFromText,
  resolveReminderZone,
  resolveUpcomingEventZone,
} from '../utils/zoneFirewall';
import { formatTime12h, formatTimeRange12h } from '../utils/timeFormat';
import { CircularProgress } from './CircularProgress';
import { GoogleCalendarModal } from './GoogleCalendarModal';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  TrashIcon,
} from './Icons';
import { Modal } from './Modal';

type CalendarDisplayMode = 'month' | 'week' | 'day' | 'timeline';

type EventSource =
  | 'Reminder'
  | 'Couple & Travel'
  | 'Job Deliverable'
  | 'Bill / SIP'
  | 'Holiday';

interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  endTime?: string; // HH:MM
  location?: string;
  participants?: string[];
  tags?: string[];
  title: string;
  source: EventSource;
  modeGroup: 'office' | 'startup' | 'personal' | 'holiday';
  zone?: Zone;
  projectTag?: string;
  isGhost?: boolean;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  accentColor: string;
  reminderId?: string;
  reminderCategory?: CalendarReminder['category'];
  syncedToGoogle?: boolean;
  googleEventId?: string;
  notifyMinutesBefore?: number;
  notifyMethod?: CalendarReminder['notifyMethod'];
}

const WEEKDAYS_MON_FIRST = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const START_HOUR = 7;
const END_HOUR = 23;
const HOUR_HEIGHT = 60;
const HOURS = Array.from(
  { length: END_HOUR - START_HOUR + 1 },
  (_, i) => START_HOUR + i
);

const LAYER_ORDER: {
  source: EventSource;
  label: string;
  dotColor: string;
}[] = [
  { source: 'Reminder', label: 'My Schedule & Blocks', dotColor: '#4F46E5' },
  {
    source: 'Couple & Travel',
    label: 'Family & Travel',
    dotColor: '#DB2777',
  },
  { source: 'Bill / SIP', label: 'Bills & Savings', dotColor: '#D97706' },
  { source: 'Job Deliverable', label: 'Work Tasks & Deadlines', dotColor: '#2563EB' },
  { source: 'Holiday', label: 'Holidays & Birthdays', dotColor: '#059669' },
];

const CATEGORY_PRESETS: {
  value: CalendarReminder['category'];
  label: string;
  pillBg: string;
  pillText: string;
}[] = [
  {
    value: 'Couple & Personal',
    label: 'Personal & Family',
    pillBg: 'bg-[#FCE7F3]',
    pillText: 'text-[#9D174D]',
  },
  {
    value: 'Startup',
    label: 'Side Project',
    pillBg: 'bg-[#DCFCE7]',
    pillText: 'text-[#15803D]',
  },
  {
    value: 'Job',
    label: 'Work & Career',
    pillBg: 'bg-[#DBEAFE]',
    pillText: 'text-[#1E40AF]',
  },
  {
    value: 'Finance & Bills',
    label: 'Finance & Savings',
    pillBg: 'bg-[#FEF3C7]',
    pillText: 'text-[#92400E]',
  },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function addDays(dateStr: string, delta: number): string {
  const d = parseIsoDate(dateStr);
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

function getMondayOfWeek(dateStr: string): Date {
  const d = parseIsoDate(dateStr);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function parseMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const [hh, mm] = timeStr.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return hh * 60 + mm;
}

function minutesToTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 45, Math.round(totalMins)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

function addMinutesToTime(timeStr: string, mins: number): string {
  const base = parseMinutes(timeStr) ?? 9 * 60;
  return minutesToTime(base + mins);
}

function snapMinutes(totalMins: number, step = 15): number {
  return Math.round(totalMins / step) * step;
}

function formatHourLabel(hour: number): string {
  if (hour === 12) return '12 pm';
  if (hour === 0) return '12 am';
  return hour > 12 ? `${hour - 12} pm` : `${hour} am`;
}

function formatDurationLabel(start?: string, end?: string): string {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  if (s === null || e === null || e <= s) return '1h';
  const diff = e - s;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const AVATAR_TONES = [
  'bg-[#18191B] text-white',
  'bg-[#4F46E5] text-white',
  'bg-[#059669] text-white',
  'bg-[#D97706] text-white',
];

function getReminderPalette(cat: CalendarReminder['category']) {
  if (cat === 'Job') {
    return {
      cardBg: '#EFF6FF',
      cardBorder: '#BFDBFE',
      badgeBg: 'bg-[#DBEAFE]',
      badgeText: 'text-[#1E40AF]',
      accentColor: '#2563EB',
    };
  }
  if (cat === 'Startup') {
    return {
      cardBg: '#ECFDF5',
      cardBorder: '#A7F3D0',
      badgeBg: 'bg-[#DCFCE7]',
      badgeText: 'text-[#15803D]',
      accentColor: '#059669',
    };
  }
  if (cat === 'Finance & Bills') {
    return {
      cardBg: '#FFFBEB',
      cardBorder: '#FDE68A',
      badgeBg: 'bg-[#FEF3C7]',
      badgeText: 'text-[#92400E]',
      accentColor: '#D97706',
    };
  }
  return {
    cardBg: '#ECEEFE',
    cardBorder: '#C7D2FE',
    badgeBg: 'bg-[#E0E7FF]',
    badgeText: 'text-[#4338CA]',
    accentColor: '#4F46E5',
  };
}

interface PositionedEvent {
  ev: CalendarEvent;
  topPx: number;
  heightPx: number;
  colIndex: number;
  colCount: number;
}

function layoutTimedEvents(events: CalendarEvent[]): PositionedEvent[] {
  const sorted = [...events]
    .map((ev) => {
      const start = parseMinutes(ev.time) ?? 9 * 60;
      const endRaw = parseMinutes(ev.endTime);
      const end = endRaw && endRaw > start ? endRaw : start + 60;
      return { ev, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const clusters: {
    ev: CalendarEvent;
    start: number;
    end: number;
    colIndex: number;
  }[][] = [];

  for (const item of sorted) {
    const lastCluster = clusters[clusters.length - 1];
    if (
      lastCluster &&
      lastCluster.some((existing) => item.start < existing.end)
    ) {
      const usedCols = new Set(
        lastCluster
          .filter((existing) => item.start < existing.end)
          .map((existing) => existing.colIndex)
      );
      let col = 0;
      while (usedCols.has(col)) col++;
      lastCluster.push({ ...item, colIndex: col });
    } else {
      clusters.push([{ ...item, colIndex: 0 }]);
    }
  }

  return clusters.flatMap((cluster) => {
    const maxCol = Math.max(...cluster.map((c) => c.colIndex)) + 1;
    return cluster.map((item) => {
      const clampedStart = Math.max(
        START_HOUR * 60,
        Math.min(END_HOUR * 60, item.start)
      );
      const clampedEnd = Math.max(
        clampedStart + 30,
        Math.min((END_HOUR + 1) * 60, item.end)
      );
      const topPx = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT;
      const heightPx = Math.max(
        34,
        ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT - 2
      );
      return {
        ev: item.ev,
        topPx,
        heightPx,
        colIndex: item.colIndex,
        colCount: maxCol,
      };
    });
  });
}

export function CalendarView() {
  const {
    state,
    googleAccessToken,
    fetchGoogleCalendarNow,
    pushReminderToGoogle,
    addCalendarReminder,
    updateCalendarReminder,
    deleteCalendarReminder,
    toggleReminderGoogleSync,
  } = useCadence();

  const isPartner = state.partnerMode;
  const gridContainerRef = useRef<HTMLDivElement>(null);

  const [today] = useState(() => new Date());
  const todayStr = toIsoDate(today);

  const [displayMode, setDisplayMode] = useState<CalendarDisplayMode>('week');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [miniYear, setMiniYear] = useState(today.getFullYear());
  const [miniMonth, setMiniMonth] = useState(today.getMonth());

  // Toggleable My Calendars layers
  const [enabledLayers, setEnabledLayers] = useState<
    Record<EventSource, boolean>
  >({
    Reminder: true,
    'Couple & Travel': true,
    'Job Deliverable': true,
    'Bill / SIP': true,
    Holiday: true,
  });

  // Inline Floating Slot Composer + Drag-to-Create
  const [composerSlot, setComposerSlot] = useState<{
    date: string;
    hour: number;
    dayIndex: number;
  } | null>(null);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(
    null
  );

  const activeZone: Zone = isPartner ? 'Personal' : state.activeZone;
  const projectTags = useMemo(
    () => collectProjectTagsForProjects(state.projects),
    [state.projects]
  );
  const [projectTagFilter, setProjectTagFilter] = useState<string>('All');
  const activeProjectTagFilter =
    activeZone === 'Projects' &&
    (projectTagFilter === 'All' || projectTags.includes(projectTagFilter))
      ? projectTagFilter
      : 'All';

  const allowedCategories = useMemo<CalendarReminder['category'][]>(() => {
    if (isPartner || activeZone === 'Personal') {
      return ['Couple & Personal', 'Finance & Bills'];
    }
    if (activeZone === 'Work') return ['Job'];
    return ['Startup'];
  }, [isPartner, activeZone]);

  const defaultCategoryForMode: CalendarReminder['category'] = useMemo(() => {
    return allowedCategories[0] ?? 'Couple & Personal';
  }, [allowedCategories]);

  const [title, setTitle] = useState('');
  const [formDate, setFormDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [participantsText, setParticipantsText] = useState('Vipin, Abha');
  const [category, setCategory] = useState<CalendarReminder['category']>(
    defaultCategoryForMode
  );
  const effectiveCategory = allowedCategories.includes(category)
    ? category
    : defaultCategoryForMode;

  // Full Slide-Over Drawer for Creating or Editing Events
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [gcalModalOpen, setGcalModalOpen] = useState(false);
  const [isSyncingGcal, setIsSyncingGcal] = useState(false);
  const [notifyMinutesBefore, setNotifyMinutesBefore] = useState<number>(
    state.googleCalendarConfig?.defaultNotifyMinutes ?? 15
  );
  const [notifyMethod, setNotifyMethod] = useState<
    NonNullable<CalendarReminder['notifyMethod']>
  >(state.googleCalendarConfig?.defaultNotifyMethod ?? 'popup');

  // Selected event inspection
  const [inspectedEventId, setInspectedEventId] = useState<string | null>(null);

  // Google Calendar Drag-and-Drop (move) state
  const [draggedReminder, setDraggedReminder] = useState<{
    id: string;
    durationMin: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    date: string;
    startMin: number;
    durationMin: number;
  } | null>(null);
  const [monthDropDate, setMonthDropDate] = useState<string | null>(null);

  // Bottom-edge Resize state
  const [resizePreview, setResizePreview] = useState<{
    reminderId: string;
    endMin: number;
  } | null>(null);

  // Drag-to-Create selection state across hours
  const [dragCreate, setDragCreate] = useState<{
    date: string;
    dayIndex: number;
    anchorMin: number;
    currentMin: number;
  } | null>(null);

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const flash = (msg: string) => {
    setActionFeedback(msg);
    window.setTimeout(() => setActionFeedback(null), 2600);
  };

  const syncMiniToDate = (dateStr: string) => {
    const d = parseIsoDate(dateStr);
    setMiniYear(d.getFullYear());
    setMiniMonth(d.getMonth());
  };

  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!composerSlot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setComposerSlot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composerSlot]);

  // Global pointer handlers for Drag-to-Create
  useEffect(() => {
    if (!dragCreate) return;
    const handlePointerUp = () => {
      const minStart = Math.min(dragCreate.anchorMin, dragCreate.currentMin);
      const maxEnd = Math.max(dragCreate.anchorMin, dragCreate.currentMin);
      const startM = minStart;
      const endM = maxEnd - minStart >= 30 ? maxEnd : minStart + 60;

      setSelectedDate(dragCreate.date);
      syncMiniToDate(dragCreate.date);
      setEditingReminderId(null);
      setFormDate(dragCreate.date);
      setStartTime(minutesToTime(startM));
      setEndTime(minutesToTime(endM));
      setTitle('');
      setLocation('');
      setComposerSlot({
        date: dragCreate.date,
        hour: Math.floor(startM / 60),
        dayIndex: dragCreate.dayIndex,
      });
      setDragCreate(null);
    };
    window.addEventListener('pointerup', handlePointerUp);
    return () => window.removeEventListener('pointerup', handlePointerUp);
  }, [dragCreate]);

  const [yrPart, moPart] = selectedDate.split('-').map(Number);
  const displayedYear = yrPart || 2026;
  const displayedMonth = (moPart || 1) - 1;
  const selectedObj = parseIsoDate(selectedDate);

  // Build unified CalendarEvents across all Cadence modules
  const rawEvents = useMemo<CalendarEvent[]>(() => {
    const list: CalendarEvent[] = [];

    INDIAN_PUBLIC_HOLIDAYS.forEach((h) => {
      list.push({
        id: `hol-${h.date}`,
        date: h.date,
        title: h.name,
        source: 'Holiday',
        modeGroup: 'holiday',
        cardBg: '#FEF3C7',
        cardBorder: '#FDE68A',
        badgeBg: 'bg-[#FEF3C7]',
        badgeText: 'text-[#92400E]',
        accentColor: '#D97706',
      });
    });

    state.calendarReminders.forEach((r) => {
      const evZone = resolveReminderZone(r);
      const modeGroup =
        evZone === 'Work'
          ? 'office'
          : evZone === 'Projects'
            ? 'startup'
            : 'personal';
      const pal = getReminderPalette(r.category);
      const previewEnd =
        resizePreview && resizePreview.reminderId === r.id
          ? minutesToTime(resizePreview.endMin)
          : undefined;
      list.push({
        id: `rem-${r.id}`,
        date: r.date,
        time: r.time || '09:00',
        endTime: previewEnd ?? r.endTime ?? addMinutesToTime(r.time || '09:00', 60),
        location: r.location,
        participants: r.participants,
        tags: r.tags,
        title: r.title,
        source: 'Reminder',
        modeGroup,
        zone: evZone,
        projectTag: r.projectTag ?? inferProjectTagFromText(r.title, state.projects),
        ...pal,
        reminderId: r.id,
        reminderCategory: r.category,
        syncedToGoogle: r.syncedToGoogle,
        googleEventId: r.googleEventId,
        notifyMinutesBefore: r.notifyMinutesBefore,
        notifyMethod: r.notifyMethod,
      });
    });

    state.commitments.forEach((c) => {
      list.push({
        id: `com-${c.id}`,
        date: c.date,
        time: '19:00',
        endTime: '20:30',
        location: `${c.area} · ${c.status}`,
        participants: ['Vipin', 'Abha'],
        title: c.title,
        source: 'Couple & Travel',
        modeGroup: 'personal',
        zone: 'Personal',
        cardBg: '#FCE7F3',
        cardBorder: '#FBCFE8',
        badgeBg: 'bg-[#FCE7F3]',
        badgeText: 'text-[#9D174D]',
        accentColor: '#DB2777',
      });
    });

    state.proDeliverables.forEach((d) => {
      list.push({
        id: `pro-${d.id}`,
        date: d.dueDate,
        title: `Due: ${d.title}`,
        location: `Stakeholder: ${d.stakeholder}`,
        source: 'Job Deliverable',
        modeGroup: 'office',
        zone: 'Work',
        cardBg: '#EFF6FF',
        cardBorder: '#BFDBFE',
        badgeBg: 'bg-[#EFF6FF]',
        badgeText: 'text-[#1E40AF]',
        accentColor: '#2563EB',
      });
    });

    state.upcomingEvents.forEach((u) => {
      const evZone = resolveUpcomingEventZone(u);
      list.push({
        id: `up-${u.id}`,
        date: u.date,
        title: `${u.kind}: ${u.title}`,
        location: u.note,
        source: u.kind === 'Bill Due' ? 'Bill / SIP' : 'Couple & Travel',
        modeGroup: evZone === 'Projects' ? 'startup' : evZone === 'Work' ? 'office' : 'personal',
        zone: evZone,
        cardBg: '#FFFBEB',
        cardBorder: '#FDE68A',
        badgeBg: 'bg-[#FFFBEB]',
        badgeText: 'text-[#92400E]',
        accentColor: '#D97706',
      });
    });

    const daysInDisplayedMonth = new Date(
      displayedYear,
      displayedMonth + 1,
      0
    ).getDate();
    state.bills.forEach((b) => {
      const safeDay = Math.min(b.dueDay, daysInDisplayedMonth);
      const dateStr = `${displayedYear}-${pad2(displayedMonth + 1)}-${pad2(safeDay)}`;
      const evZone: Zone = b.category === 'Startup SaaS' ? 'Projects' : 'Personal';
      list.push({
        id: `bill-${b.id}-${displayedYear}-${monthPad(displayedMonth)}`,
        date: dateStr,
        title: `${b.title} (${formatMoney(b.amount, state.currency)})`,
        source: 'Bill / SIP',
        modeGroup: evZone === 'Projects' ? 'startup' : 'personal',
        zone: evZone,
        cardBg: '#FEF3C7',
        cardBorder: '#FDE68A',
        badgeBg: 'bg-[#FEF3C7]',
        badgeText: 'text-[#92400E]',
        accentColor: '#D97706',
      });
    });

    return list;
  }, [
    state.calendarReminders,
    state.projects,
    state.commitments,
    state.proDeliverables,
    state.upcomingEvents,
    state.bills,
    state.currency,
    displayedYear,
    displayedMonth,
    resizePreview,
  ]);

  function monthPad(m: number): string {
    return pad2(m + 1);
  }

  // Strict UI Zone Firewall + Anonymized "Busy" Ghost Blocks for the other two zones
  const modeFilteredEvents = useMemo(() => {
    const out: CalendarEvent[] = [];
    for (const ev of rawEvents) {
      if (ev.modeGroup === 'holiday') {
        out.push(ev);
        continue;
      }
      const evZone: Zone =
        ev.zone ??
        (ev.modeGroup === 'office'
          ? 'Work'
          : ev.modeGroup === 'startup'
            ? 'Projects'
            : 'Personal');
      if (evZone === activeZone) {
        out.push(ev);
      } else if (ev.time) {
        // Render timed events from the other two zones ONLY as anonymized, non-clickable "Busy" blocks
        out.push({
          id: `ghost-${ev.id}`,
          date: ev.date,
          time: ev.time,
          endTime: ev.endTime,
          title: 'Busy',
          source: ev.source,
          modeGroup: ev.modeGroup,
          zone: evZone,
          isGhost: true,
          cardBg: '#F3F4F6',
          cardBorder: '#D1D5DB',
          badgeBg: 'bg-[#F3F4F6]',
          badgeText: 'text-[#6B7280]',
          accentColor: '#9CA3AF',
        });
      }
    }
    return out;
  }, [rawEvents, activeZone]);

  const visibleEvents = useMemo(
    () =>
      modeFilteredEvents.filter((ev) => {
        if (ev.isGhost) return true;
        if (!enabledLayers[ev.source]) return false;
        if (
          activeZone === 'Projects' &&
          activeProjectTagFilter !== 'All' &&
          ev.modeGroup !== 'holiday'
        ) {
          return ev.projectTag === activeProjectTagFilter;
        }
        return true;
      }),
    [modeFilteredEvents, enabledLayers, activeZone, activeProjectTagFilter]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    visibleEvents.forEach((ev) => {
      const arr = map.get(ev.date) ?? [];
      arr.push(ev);
      map.set(ev.date, arr);
    });
    return map;
  }, [visibleEvents]);

  const layerCounts = useMemo(() => {
    const counts: Record<EventSource, number> = {
      Reminder: 0,
      'Couple & Travel': 0,
      'Job Deliverable': 0,
      'Bill / SIP': 0,
      Holiday: 0,
    };
    modeFilteredEvents.forEach((ev) => {
      if (!ev.isGhost) counts[ev.source] += 1;
    });
    return counts;
  }, [modeFilteredEvents]);

  const categoryBreakdown = useMemo(() => {
    const defs = [
      {
        label: 'Personal & Family',
        color: '#4F46E5',
        match: (e: CalendarEvent) =>
          !e.isGhost &&
          (e.reminderCategory === 'Couple & Personal' ||
            e.source === 'Couple & Travel'),
      },
      {
        label: 'Work & Career',
        color: '#2563EB',
        match: (e: CalendarEvent) =>
          !e.isGhost &&
          (e.reminderCategory === 'Job' || e.source === 'Job Deliverable'),
      },
      {
        label: 'Side Projects',
        color: '#059669',
        match: (e: CalendarEvent) =>
          !e.isGhost && e.reminderCategory === 'Startup',
      },
      {
        label: 'Bills & Money',
        color: '#D97706',
        match: (e: CalendarEvent) =>
          !e.isGhost &&
          (e.reminderCategory === 'Finance & Bills' || e.source === 'Bill / SIP'),
      },
    ].filter((d) => {
      if (isPartner || activeZone === 'Personal') {
        return d.label === 'Personal & Family' || d.label === 'Bills & Money';
      }
      if (activeZone === 'Work') return d.label === 'Work & Career';
      return d.label === 'Side Projects' || d.label === 'Bills & Money';
    });

    const rows = defs.map((def) => {
      const matching = visibleEvents.filter(def.match);
      const mins = matching.reduce((sum, ev) => {
        const s = parseMinutes(ev.time);
        const e = parseMinutes(ev.endTime);
        return sum + (s !== null && e !== null && e > s ? e - s : 45);
      }, 0);
      return {
        label: def.label,
        color: def.color,
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });
    const maxHours = Math.max(1, ...rows.map((r) => r.hours));
    return rows.map((r) => ({
      ...r,
      pct: Math.round((r.hours / maxHours) * 100),
    }));
  }, [visibleEvents, isPartner, activeZone]);

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      const iso = toIsoDate(d);
      return {
        iso,
        dayNum: d.getDate(),
        weekdayShort: WEEKDAYS_SHORT[i],
        isToday: iso === todayStr,
        isSelected: iso === selectedDate,
        isWeekend: i >= 5,
      };
    });
  }, [selectedDate, todayStr]);

  const monthHeaderLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(selectedObj);

  const weekRangeLabel = `${parseIsoDate(weekDays[0].iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })} – ${parseIsoDate(weekDays[6].iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;

  const navigatePeriod = (dir: -1 | 1) => {
    setComposerSlot(null);
    let next = selectedDate;
    if (displayMode === 'week') {
      next = addDays(selectedDate, dir * 7);
    } else if (displayMode === 'day') {
      next = addDays(selectedDate, dir);
    } else {
      next = toIsoDate(new Date(displayedYear, displayedMonth + dir, 1));
    }
    setSelectedDate(next);
    syncMiniToDate(next);
  };

  const goToday = () => {
    setComposerSlot(null);
    setSelectedDate(todayStr);
    syncMiniToDate(todayStr);
  };

  const miniCalendarCells = useMemo(() => {
    const first = new Date(miniYear, miniMonth, 1);
    const totalDays = new Date(miniYear, miniMonth + 1, 0).getDate();
    const startOffset = first.getDay() === 0 ? 6 : first.getDay() - 1;
    const prevMonthTotal = new Date(miniYear, miniMonth, 0).getDate();
    const arr: { day: number; iso: string; inMonth: boolean; col: number }[] =
      [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(miniYear, miniMonth - 1, prevMonthTotal - i);
      arr.push({
        day: dt.getDate(),
        iso: toIsoDate(dt),
        inMonth: false,
        col: arr.length % 7,
      });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dt = new Date(miniYear, miniMonth, d);
      arr.push({ day: d, iso: toIsoDate(dt), inMonth: true, col: arr.length % 7 });
    }
    let nextDay = 1;
    while (arr.length < 42) {
      const dt = new Date(miniYear, miniMonth + 1, nextDay++);
      arr.push({
        day: dt.getDate(),
        iso: toIsoDate(dt),
        inMonth: false,
        col: arr.length % 7,
      });
    }
    return arr;
  }, [miniYear, miniMonth]);

  const monthGridCells = useMemo(() => {
    const first = new Date(displayedYear, displayedMonth, 1);
    const totalDays = new Date(displayedYear, displayedMonth + 1, 0).getDate();
    const startOffset = first.getDay() === 0 ? 6 : first.getDay() - 1;
    const arr: { day: number | null; iso: string; colIdx: number }[] = [];
    for (let i = 0; i < startOffset; i++) {
      arr.push({ day: null, iso: `m-start-${i}`, colIdx: i % 7 });
    }
    for (let d = 1; d <= totalDays; d++) {
      arr.push({
        day: d,
        iso: `${displayedYear}-${pad2(displayedMonth + 1)}-${pad2(d)}`,
        colIdx: (startOffset + d - 1) % 7,
      });
    }
    while (arr.length % 7 !== 0) {
      arr.push({
        day: null,
        iso: `m-end-${arr.length}`,
        colIdx: arr.length % 7,
      });
    }
    return arr;
  }, [displayedYear, displayedMonth]);

  const nextUpcomingEvent = useMemo(() => {
    const activeVisible = visibleEvents.filter((e) => !e.isGhost);
    const timed = activeVisible
      .filter((e) => e.time && e.date >= todayStr)
      .sort((a, b) =>
        a.date === b.date
          ? (a.time ?? '').localeCompare(b.time ?? '')
          : a.date.localeCompare(b.date)
      );
    return timed[0] ?? activeVisible[0] ?? null;
  }, [visibleEvents, todayStr]);

  const inspectedEvent = useMemo(() => {
    if (inspectedEventId) {
      const found = visibleEvents.find(
        (e) => e.id === inspectedEventId && !e.isGhost
      );
      if (found) return found;
    }
    return (
      (eventsByDate.get(selectedDate) ?? []).find((e) => !e.isGhost) ??
      nextUpcomingEvent
    );
  }, [inspectedEventId, visibleEvents, eventsByDate, selectedDate, nextUpcomingEvent]);

  const openEditDrawer = (ev: CalendarEvent) => {
    if (!ev.reminderId) return;
    setEditingReminderId(ev.reminderId);
    setTitle(ev.title);
    setFormDate(ev.date);
    setStartTime(ev.time ?? '09:00');
    setEndTime(ev.endTime ?? addMinutesToTime(ev.time ?? '09:00', 60));
    setLocation(ev.location ?? '');
    setParticipantsText(
      (
        ev.participants ??
        (state.appMode === 'office' && !isPartner ? ['Vipin'] : ['Vipin', 'Abha'])
      ).join(', ')
    );
    setCategory(
      ev.reminderCategory && allowedCategories.includes(ev.reminderCategory)
        ? ev.reminderCategory
        : defaultCategoryForMode
    );
    setNotifyMinutesBefore(
      ev.notifyMinutesBefore ??
        state.googleCalendarConfig?.defaultNotifyMinutes ??
        15
    );
    setNotifyMethod(
      ev.notifyMethod ??
        state.googleCalendarConfig?.defaultNotifyMethod ??
        'popup'
    );
    setComposerSlot(null);
    setDrawerOpen(true);
  };

  const openCreateDrawer = (dateOverride?: string) => {
    setEditingReminderId(null);
    setTitle('');
    setFormDate(dateOverride ?? selectedDate);
    setStartTime('10:00');
    setEndTime('11:00');
    setLocation('');
    setParticipantsText(
      state.appMode === 'office' && !isPartner ? 'Vipin' : 'Vipin, Abha'
    );
    setCategory(defaultCategoryForMode);
    setNotifyMinutesBefore(
      state.googleCalendarConfig?.defaultNotifyMinutes ?? 15
    );
    setNotifyMethod(
      state.googleCalendarConfig?.defaultNotifyMethod ?? 'popup'
    );
    setComposerSlot(null);
    setDrawerOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const targetDate = composerSlot?.date ?? formDate ?? selectedDate;
    const parsedParticipants = participantsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingReminderId) {
      updateCalendarReminder(editingReminderId, {
        title: title.trim(),
        date: targetDate,
        time: startTime || '09:00',
        endTime: endTime || addMinutesToTime(startTime || '09:00', 60),
        location: location.trim() || undefined,
        participants:
          parsedParticipants.length > 0 ? parsedParticipants : undefined,
        category: effectiveCategory,
        notifyMinutesBefore,
        notifyMethod,
      });
      if (googleAccessToken && state.googleCalendarConfig?.autoPushWithNotification) {
        void pushReminderToGoogle(editingReminderId);
      }
      flash(`Updated "${title.trim()}"`);
    } else {
      addCalendarReminder({
        title: title.trim(),
        date: targetDate,
        time: startTime || '09:00',
        endTime: endTime || addMinutesToTime(startTime || '09:00', 60),
        location: location.trim() || undefined,
        participants:
          parsedParticipants.length > 0 ? parsedParticipants : undefined,
        category: effectiveCategory,
        syncedToGoogle: false,
        notifyMinutesBefore,
        notifyMethod,
      });
      flash(
        googleAccessToken && state.googleCalendarConfig?.autoPushWithNotification
          ? `Scheduled "${title.trim()}" & sent Google alert`
          : `Scheduled "${title.trim()}"`
      );
    }
    setTitle('');
    setLocation('');
    setEditingReminderId(null);
    setComposerSlot(null);
    setDrawerOpen(false);
  };

  // Drag-and-Drop handlers (Week & Day Columns)
  const computeDropMinutesFromPointer = (
    e: React.DragEvent<HTMLDivElement>
  ): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const rawMins = START_HOUR * 60 + (relY / HOUR_HEIGHT) * 60;
    const snapped = snapMinutes(rawMins, 15);
    const dur = draggedReminder?.durationMin ?? 60;
    return Math.max(
      START_HOUR * 60,
      Math.min((END_HOUR + 1) * 60 - dur, snapped)
    );
  };

  const handleColumnDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    dateIso: string
  ) => {
    if (!draggedReminder) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const startMin = computeDropMinutesFromPointer(e);
    setDropTarget({
      date: dateIso,
      startMin,
      durationMin: draggedReminder.durationMin,
    });
  };

  const handleColumnDrop = (
    e: React.DragEvent<HTMLDivElement>,
    dateIso: string
  ) => {
    e.preventDefault();
    if (!draggedReminder) return;
    const startMin = computeDropMinutesFromPointer(e);
    const nextStart = minutesToTime(startMin);
    const nextEnd = minutesToTime(startMin + draggedReminder.durationMin);
    updateCalendarReminder(draggedReminder.id, {
      date: dateIso,
      time: nextStart,
      endTime: nextEnd,
    });
    setSelectedDate(dateIso);
    syncMiniToDate(dateIso);
    flash(`Moved to ${dateIso} (${nextStart}–${nextEnd})`);
    setDraggedReminder(null);
    setDropTarget(null);
  };

  // Bottom-edge Resize handler
  const startResize = (
    e: React.PointerEvent<HTMLDivElement>,
    ev: CalendarEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!ev.reminderId) return;
    const reminderId = ev.reminderId;
    const startMin = parseMinutes(ev.time) ?? 9 * 60;
    const initialEndMin = parseMinutes(ev.endTime) ?? startMin + 60;
    const startY = e.clientY;
    let latestEndMin = initialEndMin;

    const onMove = (moveEv: PointerEvent) => {
      const deltaY = moveEv.clientY - startY;
      const deltaMins = (deltaY / HOUR_HEIGHT) * 60;
      latestEndMin = Math.max(
        startMin + 30,
        Math.min((END_HOUR + 1) * 60, snapMinutes(initialEndMin + deltaMins, 15))
      );
      setResizePreview({ reminderId, endMin: latestEndMin });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const nextEnd = minutesToTime(latestEndMin);
      updateCalendarReminder(reminderId, { endTime: nextEnd });
      setResizePreview(null);
      flash(`Resized to ${formatTimeRange12h(ev.time, nextEnd)}`);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const toggleLayer = (src: EventSource) => {
    setEnabledLayers((prev) => ({ ...prev, [src]: !prev[src] }));
  };

  const nowIndicatorTop =
    nowMinutes >= START_HOUR * 60 && nowMinutes <= (END_HOUR + 1) * 60
      ? ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT
      : null;

  // Timeline Gantt items (inspired by BEGL /DEALS: CALENDAR)
  const timelineDays = useMemo(() => {
    const count = new Date(displayedYear, displayedMonth + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [displayedYear, displayedMonth]);

  const timelineItems = useMemo(() => {
    const list: {
      id: string;
      title: string;
      sub: string;
      startDay: number;
      endDay: number;
      statusLabel: string;
      pillBg: string;
      pillText: string;
      progress: number;
    }[] = [];

    visibleEvents
      .filter((e) => {
        if (e.isGhost) return false;
        const [y, m] = e.date.split('-').map(Number);
        return y === displayedYear && m === displayedMonth + 1;
      })
      .slice(0, 8)
      .forEach((ev) => {
        const day = Number(ev.date.split('-')[2]) || 1;
        list.push({
          id: ev.id,
          title: ev.title,
          sub: `${ev.date}${ev.time ? ` · ${formatTime12h(ev.time)}` : ''}`,
          startDay: day,
          endDay: Math.min(timelineDays.length, day + (ev.time ? 1 : 2)),
          statusLabel: ev.source,
          pillBg: ev.badgeBg,
          pillText: ev.badgeText,
          progress: ev.syncedToGoogle ? 100 : 55,
        });
      });

    state.assetPipeline
      .filter((p) => {
        if (isPartner || activeZone === 'Personal') {
          return p.category === 'Real Estate';
        }
        if (activeZone === 'Work') return false;
        return p.category !== 'Real Estate';
      })
      .forEach((p, idx) => {
        const startDay = Math.min(20, 4 + idx * 6);
        list.push({
          id: `tl-pipe-${p.id}`,
          title: p.name,
          sub: p.nextAction,
          startDay,
          endDay: Math.min(timelineDays.length, startDay + 8),
          statusLabel: p.category,
          pillBg: 'bg-[#ECEEFE]',
          pillText: 'text-[#4338CA]',
          progress: p.progressPct,
        });
      });

    return list;
  }, [
    visibleEvents,
    displayedYear,
    displayedMonth,
    timelineDays.length,
    state.assetPipeline,
    isPartner,
    activeZone,
  ]);

  return (
    <div className="space-y-4">
      {/* Unified Two-Pane Calendar Studio Shell */}
      <div className="flex flex-col overflow-hidden rounded-[22px] border border-[#E5E7E0] bg-white lg:flex-row">
        {/* LEFT STUDIO RAIL */}
        <aside className="flex w-full shrink-0 flex-col justify-between gap-4 border-b border-[#E5E7E0] bg-[#F3F4EE]/80 p-4 lg:w-[242px] lg:border-r lg:border-b-0 xl:w-[264px]">
          <div className="space-y-4">
            {/* Profile & Quick Add */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#18191B] text-[12px] font-semibold text-white">
                  {isPartner
                    ? 'VA'
                    : getInitials(state.settings.userName || 'Vipin')}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-semibold text-[#18191B]">
                    {isPartner
                      ? 'Shared Household'
                      : state.settings.userName || 'Vipin'}
                  </div>
                  <div className="truncate text-[11px] text-[#6C6E68]">
                    {isPartner ? 'Partner View' : 'Drag & drop · 15m snap'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openCreateDrawer()}
                aria-label="Add Calendar Event"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#18191B] text-white transition-colors hover:bg-[#2A2C30]"
              >
                <PlusIcon className="h-4 w-4" />
              </button>
            </div>

            {actionFeedback && (
              <div className="rounded-full border border-[#A7F3D0] bg-[#DCFCE7] px-3 py-1 text-center text-[11px] font-medium text-[#15803D]">
                {actionFeedback}
              </div>
            )}

            {/* Upcoming Event Compact Strip */}
            {nextUpcomingEvent && (
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-[#6C6E68]">
                  Upcoming event
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(nextUpcomingEvent.date);
                    syncMiniToDate(nextUpcomingEvent.date);
                    setInspectedEventId(nextUpcomingEvent.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#E5E7E0] bg-white px-3 py-2 text-left transition-colors hover:border-[#C7D2FE]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: nextUpcomingEvent.accentColor }}
                    />
                    <span className="truncate text-[12px] font-medium text-[#18191B]">
                      {nextUpcomingEvent.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-[#6C6E68] tabular-nums">
                    {nextUpcomingEvent.date === todayStr
                      ? formatTime12h(nextUpcomingEvent.time) || 'Today'
                      : new Date(
                          `${nextUpcomingEvent.date}T12:00:00`
                        ).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                  </span>
                </button>
              </div>
            )}

            {/* Interactive Mini Month Picker */}
            <div className="rounded-2xl border border-[#E5E7E0] bg-white p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#18191B]">
                  {new Intl.DateTimeFormat('en-US', {
                    month: 'long',
                    year: 'numeric',
                  }).format(new Date(miniYear, miniMonth, 1))}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (miniMonth === 0) {
                        setMiniMonth(11);
                        setMiniYear((y) => y - 1);
                      } else {
                        setMiniMonth((m) => m - 1);
                      }
                    }}
                    aria-label="Mini calendar previous month"
                    className="rounded-full p-1 text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
                  >
                    <ChevronLeftIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (miniMonth === 11) {
                        setMiniMonth(0);
                        setMiniYear((y) => y + 1);
                      } else {
                        setMiniMonth((m) => m + 1);
                      }
                    }}
                    aria-label="Mini calendar next month"
                    className="rounded-full p-1 text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
                  >
                    <ChevronRightIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center text-[10.5px] font-medium">
                {WEEKDAYS_MON_FIRST.map((wd, idx) => (
                  <div
                    key={wd}
                    className={idx >= 5 ? 'text-[#E11D48]/75' : 'text-[#8C8E87]'}
                  >
                    {wd[0]}
                  </div>
                ))}
                {miniCalendarCells.map((cell) => {
                  const isSel = cell.iso === selectedDate;
                  const isTod = cell.iso === todayStr;
                  const hasEv = (eventsByDate.get(cell.iso) ?? []).some(
                    (e) => !e.isGhost
                  );
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        setSelectedDate(cell.iso);
                        syncMiniToDate(cell.iso);
                        setComposerSlot(null);
                      }}
                      className="relative mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors"
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full ${
                          isSel
                            ? 'bg-[#18191B] font-semibold text-white'
                            : isTod
                              ? 'border border-[#4F46E5] bg-[#ECEEFE] font-semibold text-[#4F46E5]'
                              : !cell.inMonth
                                ? 'text-[#D1D5DB]'
                                : cell.col >= 5
                                  ? 'text-[#E11D48]/85 hover:bg-[#F3F4EE]'
                                  : 'text-[#18191B] hover:bg-[#F3F4EE]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {hasEv && !isSel && cell.inMonth && (
                        <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#4F46E5]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected / Inspected Event Detail Card */}
            {inspectedEvent ? (
              <div className="rounded-2xl border border-[#E5E7E0] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#6C6E68] tabular-nums">
                  <span>
                    {inspectedEvent.time
                      ? formatTimeRange12h(
                          inspectedEvent.time,
                          inspectedEvent.endTime ??
                            addMinutesToTime(inspectedEvent.time, 60)
                        )
                      : inspectedEvent.date}
                  </span>
                  <span className="rounded-full bg-[#F3F4EE] px-2 py-0.5 font-medium text-[#18191B]">
                    {formatDurationLabel(
                      inspectedEvent.time,
                      inspectedEvent.endTime
                    )}
                  </span>
                </div>

                <div className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#18191B]">
                  {inspectedEvent.title}
                </div>

                {inspectedEvent.location && (
                  <div className="mt-1 truncate text-[11.5px] text-[#6C6E68]">
                    {inspectedEvent.location}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {inspectedEvent.reminderId ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditDrawer(inspectedEvent)}
                        className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                      >
                        Edit
                      </button>
                      {googleAccessToken ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!inspectedEvent.reminderId) return;
                            setIsSyncingGcal(true);
                            const res = await pushReminderToGoogle(
                              inspectedEvent.reminderId
                            );
                            setIsSyncingGcal(false);
                            flash(
                              res.ok
                                ? 'Sent to Google Calendar with alert'
                                : res.error || 'Google push failed'
                            );
                          }}
                          disabled={isSyncingGcal}
                          className="flex-1 rounded-full bg-[#4F46E5] px-2.5 py-1 text-center text-[11.5px] font-medium text-white hover:bg-[#4338CA] disabled:opacity-60"
                        >
                          {inspectedEvent.googleEventId
                            ? 'Update Alert'
                            : 'Send Alert'}
                        </button>
                      ) : (
                        <a
                          href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(inspectedEvent.title)}&dates=${inspectedEvent.date.replace(/-/g, '')}T${(inspectedEvent.time ?? '09:00').replace(':', '')}00/${inspectedEvent.date.replace(/-/g, '')}T${(inspectedEvent.endTime ?? '10:00').replace(':', '')}00`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            if (
                              !inspectedEvent.syncedToGoogle &&
                              inspectedEvent.reminderId
                            ) {
                              toggleReminderGoogleSync(inspectedEvent.reminderId);
                            }
                          }}
                          className="flex-1 rounded-full bg-[#18191B] px-2.5 py-1 text-center text-[11.5px] font-medium text-white hover:bg-[#2A2C30]"
                        >
                          {inspectedEvent.syncedToGoogle
                            ? 'Saved to Google'
                            : 'Add to Google'}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (inspectedEvent.reminderId) {
                            deleteCalendarReminder(inspectedEvent.reminderId);
                            setInspectedEventId(null);
                            flash('Deleted event');
                          }
                        }}
                        aria-label={`Delete ${inspectedEvent.title}`}
                        className="rounded-full border border-[#E5E7E0] bg-white p-1.5 text-[#6C6E68] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${inspectedEvent.badgeBg} ${inspectedEvent.badgeText}`}
                    >
                      {inspectedEvent.source}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E5E7E0] bg-white p-3.5 text-[12px] text-[#6C6E68]">
                Click or drag across hours to create, or drag any block to reschedule.
              </div>
            )}

            {/* My Calendars Toggle Checklist */}
            <div>
              <div className="mb-2 text-[11.5px] font-semibold text-[#18191B]">
                My Calendars
              </div>
              <div className="space-y-1">
                {LAYER_ORDER.filter((l) => {
                  if (isPartner || activeZone === 'Personal') {
                    return l.source !== 'Job Deliverable';
                  }
                  if (activeZone === 'Work') {
                    return (
                      l.source === 'Reminder' ||
                      l.source === 'Job Deliverable' ||
                      l.source === 'Holiday'
                    );
                  }
                  return (
                    l.source === 'Reminder' ||
                    l.source === 'Bill / SIP' ||
                    l.source === 'Holiday'
                  );
                }).map((layer) => {
                  const displayLabel =
                    layer.source === 'Holiday' &&
                    !isPartner &&
                    activeZone === 'Work'
                      ? 'Public Holidays'
                      : layer.label;
                  const checked = enabledLayers[layer.source];
                  const count = layerCounts[layer.source];
                  return (
                    <button
                      key={layer.source}
                      type="button"
                      onClick={() => toggleLayer(layer.source)}
                      className="flex w-full items-center justify-between gap-2 rounded-full px-2 py-1 text-left transition-colors hover:bg-white"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                            checked
                              ? 'border-transparent'
                              : 'border-[#D1D5DB] bg-white'
                          }`}
                          style={
                            checked
                              ? { backgroundColor: layer.dotColor }
                              : undefined
                          }
                        >
                          {checked && (
                            <span className="h-1.5 w-2 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                          )}
                        </span>
                        <span className="truncate text-[12px] text-[#374151]">
                          {displayLabel}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#6C6E68] ring-1 ring-[#E5E7E0] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Time Breakdown Progress Bars */}
          <div className="border-t border-[#E5E7E0] pt-4">
            <div className="mb-2.5 flex items-center justify-between text-[11.5px] font-semibold text-[#18191B]">
              <span>Time breakdown</span>
              <span className="text-[10.5px] font-normal text-[#6C6E68] tabular-nums">
                Est. hours
              </span>
            </div>
            <div className="space-y-2.5">
              {categoryBreakdown.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 text-[#4B5563]">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      {row.label}
                    </span>
                    <span className="font-medium text-[#18191B] tabular-nums">
                      {row.hours}h
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7E0]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, row.pct)}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT MAIN SCHEDULE CANVAS */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          {/* Top Studio Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7E0] px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h1 className="text-[16px] font-semibold tracking-[-0.02em] text-[#18191B] xl:text-[18px]">
                {monthHeaderLabel}
              </h1>
              {displayMode === 'week' && (
                <span className="hidden text-[11.5px] font-medium text-[#6C6E68] tabular-nums xl:inline">
                  {weekRangeLabel}
                </span>
              )}
              {isPartner && (
                <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#92400E]">
                  Partner View
                </span>
              )}
              {activeZone === 'Projects' && projectTags.length > 0 && (
                <select
                  aria-label="Filter Calendar by Project"
                  value={activeProjectTagFilter}
                  onChange={(e) => setProjectTagFilter(e.target.value)}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-0.5 text-[11px] font-medium text-[#18191B]"
                >
                  <option value="All">All Projects</option>
                  {projectTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Month | Week | Day | Timeline Pill Control */}
            <div
              role="group"
              aria-label="Calendar View Mode"
              className="inline-flex rounded-full border border-[#E5E7E0] bg-[#F3F4EE] p-0.5"
            >
              {(
                [
                  { id: 'month', label: 'Month' },
                  { id: 'week', label: 'Week' },
                  { id: 'day', label: 'Day' },
                  { id: 'timeline', label: 'Timeline' },
                ] as const
              ).map((modeOption) => {
                const active = displayMode === modeOption.id;
                return (
                  <button
                    key={modeOption.id}
                    type="button"
                    onClick={() => {
                      setComposerSlot(null);
                      setDisplayMode(modeOption.id);
                    }}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[#18191B] text-white'
                        : 'text-[#6C6E68] hover:text-[#18191B]'
                    }`}
                  >
                    {modeOption.label}
                  </button>
                );
              })}
            </div>

            {/* Date Navigation + Add CTA */}
            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center rounded-full border border-[#E5E7E0] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => navigatePeriod(-1)}
                  aria-label="Previous period"
                  className="rounded-full p-1 text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="px-2.5 py-0.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => navigatePeriod(1)}
                  aria-label="Next period"
                  className="rounded-full p-1 text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
                >
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setGcalModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                  googleAccessToken
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                    : 'border-[#E5E7E0] bg-white text-[#18191B] hover:bg-[#F3F4EE]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    googleAccessToken ? 'bg-[#10B981]' : 'bg-[#4F46E5]'
                  }`}
                />
                <span>
                  {googleAccessToken ? 'Google Connected' : 'Google Sync'}
                </span>
              </button>

              {googleAccessToken && (
                <button
                  type="button"
                  disabled={isSyncingGcal}
                  onClick={async () => {
                    setIsSyncingGcal(true);
                    const res = await fetchGoogleCalendarNow();
                    setIsSyncingGcal(false);
                    flash(
                      res.ok
                        ? `Fetched Google: ${res.imported} new, ${res.updated} updated`
                        : res.error || 'Could not fetch Google events'
                    );
                  }}
                  className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE] disabled:opacity-50"
                >
                  {isSyncingGcal ? 'Fetching...' : 'Fetch'}
                </button>
              )}

              <button
                type="button"
                onClick={() => openCreateDrawer()}
                className="inline-flex items-center gap-1 rounded-full bg-[#18191B] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#2A2C30]"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Add Event</span>
              </button>
            </div>
          </div>

          {/* VIEW 1: WEEK TIME-GRID (WITH DRAG & DROP, RESIZE, DRAG-TO-CREATE) */}
          {displayMode === 'week' && (
            <div className="relative flex flex-1 flex-col overflow-x-auto">
              <div className="min-w-[640px] flex-1 lg:min-w-0">
                {/* Sticky Column Headers */}
                <div className="grid grid-cols-[46px_repeat(7,minmax(0,1fr))] border-b border-[#E5E7E0] bg-[#FAFBF8]">
                  <div className="flex items-center justify-center px-1 py-2 text-[9.5px] font-medium text-[#8C8E87] tabular-nums">
                    IST
                  </div>
                  {weekDays.map((wd) => (
                    <button
                      key={wd.iso}
                      type="button"
                      onClick={() => {
                        setSelectedDate(wd.iso);
                        syncMiniToDate(wd.iso);
                      }}
                      className="flex items-center justify-center border-l border-[#EAECE5] px-0.5 py-2 transition-colors hover:bg-white"
                    >
                      <div
                        className={`flex items-baseline gap-1 rounded-full px-2 py-1 transition-colors ${
                          wd.isToday
                            ? 'bg-[#18191B] text-white'
                            : wd.isSelected
                              ? 'border border-[#18191B] bg-white text-[#18191B]'
                              : 'text-[#6C6E68]'
                        }`}
                      >
                        <span className="text-[11px] font-semibold tabular-nums">
                          {wd.dayNum}
                        </span>
                        <span className="text-[9.5px] font-medium uppercase tracking-tight">
                          {wd.weekdayShort}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* All-Day / Bills / Holidays / Milestones Strip */}
                {weekDays.some((wd) =>
                  (eventsByDate.get(wd.iso) ?? []).some((e) => !e.time)
                ) && (
                  <div className="grid grid-cols-[46px_repeat(7,minmax(0,1fr))] border-b border-[#E5E7E0] bg-[#FAFBF8]/60">
                    <div className="flex items-center justify-center px-1 py-2 text-[9.5px] font-medium text-[#8C8E87]">
                      All
                    </div>
                    {weekDays.map((wd) => {
                      const allDay = (eventsByDate.get(wd.iso) ?? []).filter(
                        (e) => !e.time
                      );
                      return (
                        <div
                          key={`allday-${wd.iso}`}
                          className="space-y-1 border-l border-[#EAECE5] p-1"
                        >
                          {allDay.slice(0, 2).map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => setInspectedEventId(ev.id)}
                              className={`block w-full truncate rounded-full px-2 py-0.5 text-left text-[10px] font-medium ${ev.badgeBg} ${ev.badgeText}`}
                              title={ev.title}
                            >
                              {ev.title}
                            </button>
                          ))}
                          {allDay.length > 2 && (
                            <div className="px-1 text-[10px] text-[#6C6E68]">
                              +{allDay.length - 2} more
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Hourly Time Grid */}
                <div
                  ref={gridContainerRef}
                  className="relative grid max-h-[680px] grid-cols-[46px_repeat(7,minmax(0,1fr))] overflow-y-auto select-none"
                >
                  {/* Hour Labels Column */}
                  <div className="bg-white">
                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className="relative pr-1.5 text-right"
                      >
                        <span className="-top-2 relative text-[10px] font-medium text-[#8C8E87] tabular-nums">
                          {formatHourLabel(hour)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* 7 Day Columns */}
                  {weekDays.map((wd, dayIdx) => {
                    const timedEvents = (eventsByDate.get(wd.iso) ?? []).filter(
                      (e) => Boolean(e.time)
                    );
                    const positioned = layoutTimedEvents(timedEvents);
                    const isComposerInThisCol =
                      composerSlot && composerSlot.date === wd.iso;

                    return (
                      <div
                        key={`col-${wd.iso}`}
                        onDragOver={(e) => handleColumnDragOver(e, wd.iso)}
                        onDrop={(e) => handleColumnDrop(e, wd.iso)}
                        className={`relative border-l border-[#EAECE5] ${
                          wd.isWeekend ? 'bg-[#FAFBF8]/70' : 'bg-white'
                        }`}
                        style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                      >
                        {/* Click-or-Drag Empty Hour Cells */}
                        {HOURS.map((hour) => {
                          const isDashedTarget =
                            composerSlot?.date === wd.iso &&
                            composerSlot.hour === hour;
                          return (
                            <div
                              key={hour}
                              role="button"
                              tabIndex={0}
                              aria-label={`Schedule on ${wd.iso} at ${pad2(hour)}:00`}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                setDragCreate({
                                  date: wd.iso,
                                  dayIndex: dayIdx,
                                  anchorMin: hour * 60,
                                  currentMin: hour * 60 + 60,
                                });
                              }}
                              onPointerEnter={() => {
                                if (dragCreate && dragCreate.date === wd.iso) {
                                  setDragCreate((prev) =>
                                    prev
                                      ? { ...prev, currentMin: (hour + 1) * 60 }
                                      : null
                                  );
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedDate(wd.iso);
                                  setEditingReminderId(null);
                                  setFormDate(wd.iso);
                                  setStartTime(`${pad2(hour)}:00`);
                                  setEndTime(`${pad2(hour + 1)}:00`);
                                  setComposerSlot({
                                    date: wd.iso,
                                    hour,
                                    dayIndex: dayIdx,
                                  });
                                }
                              }}
                              style={{ height: `${HOUR_HEIGHT}px` }}
                              className="group relative block w-full border-b border-[#EAECE5]/80 text-left transition-colors hover:bg-[#FAFBF8]"
                            >
                              {isDashedTarget ? (
                                <div className="pointer-events-none absolute inset-1 flex items-center justify-center rounded-xl border border-dashed border-[#4F46E5] bg-[#ECEEFE]/70 text-[15px] font-medium text-[#4F46E5]">
                                  +
                                </div>
                              ) : (
                                <span className="pointer-events-none absolute inset-1 flex items-center justify-center rounded-xl border border-dashed border-transparent text-[13px] text-transparent transition-all group-hover:border-[#D6D8CE] group-hover:text-[#8C8E87]">
                                  +
                                </span>
                              )}
                            </div>
                          );
                        })}

                        {/* Drag-to-Create Live Multi-Hour Selection Ghost */}
                        {dragCreate && dragCreate.date === wd.iso && (
                          <div
                            className="pointer-events-none absolute right-1 left-1 z-20 rounded-xl border border-dashed border-[#4F46E5] bg-[#ECEEFE]/80 p-1.5 text-[10px] font-semibold text-[#4338CA] tabular-nums"
                            style={{
                              top: `${((Math.min(dragCreate.anchorMin, dragCreate.currentMin) - START_HOUR * 60) / 60) * HOUR_HEIGHT}px`,
                              height: `${Math.max(40, (Math.abs(dragCreate.currentMin - dragCreate.anchorMin) / 60) * HOUR_HEIGHT)}px`,
                            }}
                          >
                            {formatTimeRange12h(
                              minutesToTime(
                                Math.min(
                                  dragCreate.anchorMin,
                                  dragCreate.currentMin
                                )
                              ),
                              minutesToTime(
                                Math.max(
                                  dragCreate.anchorMin + 60,
                                  dragCreate.currentMin
                                )
                              )
                            )}
                          </div>
                        )}

                        {/* Google Calendar Drag-and-Drop Target Preview Ghost */}
                        {dropTarget && dropTarget.date === wd.iso && (
                          <div
                            className="pointer-events-none absolute right-1 left-1 z-20 rounded-xl border-2 border-dashed border-[#4F46E5] bg-[#ECEEFE]/85 p-1.5 text-[10px] font-semibold text-[#4338CA] tabular-nums"
                            style={{
                              top: `${((dropTarget.startMin - START_HOUR * 60) / 60) * HOUR_HEIGHT}px`,
                              height: `${Math.max(36, (dropTarget.durationMin / 60) * HOUR_HEIGHT)}px`,
                            }}
                          >
                            Drop:{' '}
                            {formatTimeRange12h(
                              minutesToTime(dropTarget.startMin),
                              minutesToTime(
                                dropTarget.startMin + dropTarget.durationMin
                              )
                            )}
                          </div>
                        )}

                        {/* Live Current Time Indicator */}
                        {wd.isToday && nowIndicatorTop !== null && (
                          <div
                            className="pointer-events-none absolute right-0 left-0 z-10 flex items-center"
                            style={{ top: `${nowIndicatorTop}px` }}
                          >
                            <span className="-ml-1 h-2 w-2 rounded-full bg-[#4F46E5]" />
                            <span className="h-[1.5px] flex-1 bg-[#4F46E5]" />
                          </div>
                        )}

                        {/* Positioned Draggable & Resizable Event Blocks (plus Anonymized Ghost Blocks) */}
                        {positioned.map((item) => {
                          const widthPct = 100 / item.colCount;
                          const leftPct = item.colIndex * widthPct;

                          if (item.ev.isGhost) {
                            return (
                              <div
                                key={item.ev.id}
                                data-ghost="true"
                                aria-label="Busy"
                                style={{
                                  top: `${item.topPx + 2}px`,
                                  height: `${item.heightPx}px`,
                                  left: `calc(${leftPct}% + 3px)`,
                                  width: `calc(${widthPct}% - 6px)`,
                                }}
                                className="pointer-events-none absolute z-10 flex items-start overflow-hidden rounded-xl border border-dashed border-[#D1D5DB] bg-[#F3F4F6]/90 px-2 py-1 text-left select-none"
                              >
                                <span className="truncate text-[10.5px] font-medium text-[#9CA3AF]">
                                  Busy
                                </span>
                              </div>
                            );
                          }

                          const isInspected = inspectedEvent?.id === item.ev.id;
                          const startMin =
                            parseMinutes(item.ev.time) ?? 9 * 60;
                          const endMin =
                            parseMinutes(item.ev.endTime) ?? startMin + 60;
                          const durationMin = Math.max(30, endMin - startMin);
                          const isDraggingThis =
                            draggedReminder?.id === item.ev.reminderId;

                          return (
                            <div
                              key={item.ev.id}
                              draggable={Boolean(item.ev.reminderId)}
                              onDragStart={(e) => {
                                if (!item.ev.reminderId) return;
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData(
                                  'text/plain',
                                  item.ev.reminderId
                                );
                                setDraggedReminder({
                                  id: item.ev.reminderId,
                                  durationMin,
                                });
                                setComposerSlot(null);
                              }}
                              onDragEnd={() => {
                                setDraggedReminder(null);
                                setDropTarget(null);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedEventId(item.ev.id);
                                setSelectedDate(item.ev.date);
                                setComposerSlot(null);
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                openEditDrawer(item.ev);
                              }}
                              style={{
                                top: `${item.topPx + 2}px`,
                                height: `${item.heightPx}px`,
                                left: `calc(${leftPct}% + 3px)`,
                                width: `calc(${widthPct}% - 6px)`,
                                backgroundColor: item.ev.cardBg,
                                borderColor: isInspected
                                  ? item.ev.accentColor
                                  : item.ev.cardBorder,
                              }}
                              className={`group/ev absolute z-10 flex flex-col justify-between overflow-hidden rounded-xl border px-1.5 py-1 text-left transition-shadow hover:shadow-sm ${
                                item.ev.reminderId
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : 'cursor-pointer'
                              } ${isDraggingThis ? 'opacity-45' : ''} ${
                                isInspected ? 'ring-1 ring-[#18191B]/25' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[9.5px] font-medium text-[#4B5563] tabular-nums">
                                  {formatTimeRange12h(
                                    item.ev.time,
                                    item.ev.endTime ??
                                      addMinutesToTime(
                                        item.ev.time ?? '09:00',
                                        60
                                      )
                                  )}
                                </div>
                                <div
                                  className={`mt-0.5 text-[11px] font-semibold leading-[1.2] text-[#18191B] ${
                                    item.heightPx >= 66
                                      ? 'line-clamp-2'
                                      : 'line-clamp-1'
                                  }`}
                                >
                                  {item.ev.title}
                                </div>
                              </div>

                              {item.heightPx >= 68 &&
                                item.ev.participants &&
                                item.ev.participants.length > 0 && (
                                  <div className="mt-1 flex items-center -space-x-1.5">
                                    {item.ev.participants
                                      .slice(0, 3)
                                      .map((p, i) => (
                                        <span
                                          key={`${item.ev.id}-p-${p}`}
                                          title={p}
                                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border border-white text-[9px] font-semibold ${AVATAR_TONES[i % AVATAR_TONES.length]}`}
                                        >
                                          {getInitials(p)}
                                        </span>
                                      ))}
                                    {item.ev.participants.length > 3 && (
                                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#F3F4EE] text-[9px] font-semibold text-[#18191B]">
                                        +{item.ev.participants.length - 3}
                                      </span>
                                    )}
                                  </div>
                                )}

                              {/* Bottom-edge Resize Handle (Google Calendar style) */}
                              {item.ev.reminderId && (
                                <div
                                  onPointerDown={(e) => startResize(e, item.ev)}
                                  title="Drag bottom edge to resize duration"
                                  className="absolute right-1 bottom-0 left-1 flex h-2.5 cursor-ns-resize items-center justify-center opacity-0 transition-opacity group-hover/ev:opacity-100"
                                >
                                  <span className="h-0.5 w-6 rounded-full bg-[#18191B]/35" />
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Floating Inline Event Composer Popover */}
                        <AnimatePresence>
                          {isComposerInThisCol && composerSlot && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.96, y: 4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.96 }}
                              transition={{ duration: 0.14 }}
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                top: `${Math.min(
                                  (HOURS.length - 6) * HOUR_HEIGHT,
                                  Math.max(
                                    8,
                                    (composerSlot.hour - START_HOUR) *
                                      HOUR_HEIGHT
                                  )
                                )}px`,
                              }}
                              className={`absolute z-30 w-[300px] rounded-[20px] border border-[#E5E7E0] bg-white p-4 shadow-xl ${
                                composerSlot.dayIndex >= 4
                                  ? 'right-[calc(100%+8px)]'
                                  : 'left-[calc(100%+8px)]'
                              }`}
                            >
                              <form
                                onSubmit={handleSaveEvent}
                                className="space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <input
                                    type="text"
                                    autoFocus
                                    required
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Event title (e.g. Meet with Vipin)"
                                    className="min-w-0 flex-1 border-b border-transparent bg-transparent text-[14px] font-semibold text-[#18191B] placeholder:text-[#8C8E87] focus:border-[#E5E7E0] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setComposerSlot(null)}
                                    aria-label="Close composer"
                                    className="rounded-full px-2 py-0.5 text-[11px] text-[#6C6E68] hover:bg-[#F3F4EE] hover:text-[#18191B]"
                                  >
                                    Esc
                                  </button>
                                </div>

                                <div className="rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums">
                                  {new Intl.DateTimeFormat('en-US', {
                                    weekday: 'long',
                                    day: 'numeric',
                                    month: 'long',
                                  }).format(parseIsoDate(composerSlot.date))}
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="time"
                                    value={startTime}
                                    onChange={(e) =>
                                      setStartTime(e.target.value)
                                    }
                                    aria-label="Start time"
                                    className="rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums"
                                  />
                                  <input
                                    type="time"
                                    value={endTime}
                                    onChange={(e) => setEndTime(e.target.value)}
                                    aria-label="End time"
                                    className="rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums"
                                  />
                                </div>

                                <input
                                  type="text"
                                  value={location}
                                  onChange={(e) => setLocation(e.target.value)}
                                  placeholder="Location or Meet link"
                                  className="w-full rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1.5 text-[12px] text-[#18191B] placeholder:text-[#8C8E87]"
                                />

                                <div className="flex flex-wrap gap-1.5">
                                  {CATEGORY_PRESETS.filter((cp) =>
                                    allowedCategories.includes(cp.value)
                                  ).map((cp) => {
                                    const active = effectiveCategory === cp.value;
                                    return (
                                      <button
                                        key={cp.value}
                                        type="button"
                                        onClick={() => setCategory(cp.value)}
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-all ${cp.pillBg} ${cp.pillText} ${
                                          active
                                            ? 'ring-2 ring-[#18191B]/40'
                                            : 'opacity-75 hover:opacity-100'
                                        }`}
                                      >
                                        {cp.label}
                                      </button>
                                    );
                                  })}
                                </div>

                                <button
                                  type="submit"
                                  className="w-full rounded-full bg-[#18191B] py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-[#2A2C30]"
                                >
                                  Add Event
                                </button>
                              </form>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: DAY TIME-GRID (WITH DRAG & RESIZE) */}
          {displayMode === 'day' && (
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#18191B]">
                    {parseIsoDate(selectedDate).toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </h2>
                  <p className="text-[12px] text-[#6C6E68] tabular-nums">
                    {(eventsByDate.get(selectedDate) ?? []).length} scheduled
                    items · Drag blocks or bottom edges to adjust time
                  </p>
                </div>
              </div>

              {(eventsByDate.get(selectedDate) ?? []).some((e) => !e.time) && (
                <div className="mb-4 flex flex-wrap gap-2">
                  {(eventsByDate.get(selectedDate) ?? [])
                    .filter((e) => !e.time)
                    .map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setInspectedEventId(ev.id)}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${ev.badgeBg} ${ev.badgeText}`}
                      >
                        {ev.title}
                      </button>
                    ))}
                </div>
              )}

              <div className="relative grid grid-cols-[56px_minmax(0,1fr)] rounded-2xl border border-[#E5E7E0] select-none">
                <div className="border-r border-[#EAECE5] bg-[#FAFBF8]">
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      className="pr-2 pt-1 text-right text-[11px] font-medium text-[#8C8E87] tabular-nums"
                    >
                      {formatHourLabel(hour)}
                    </div>
                  ))}
                </div>
                <div
                  onDragOver={(e) => handleColumnDragOver(e, selectedDate)}
                  onDrop={(e) => handleColumnDrop(e, selectedDate)}
                  className="relative bg-white"
                  style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                >
                  {HOURS.map((hour) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => {
                        setEditingReminderId(null);
                        setFormDate(selectedDate);
                        setStartTime(`${pad2(hour)}:00`);
                        setEndTime(addMinutesToTime(`${pad2(hour)}:00`, 60));
                        setDrawerOpen(true);
                      }}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      className="block w-full border-b border-[#EAECE5]/80 text-left hover:bg-[#FAFBF8]"
                    />
                  ))}

                  {dropTarget && dropTarget.date === selectedDate && (
                    <div
                      className="pointer-events-none absolute right-2 left-2 z-20 rounded-xl border-2 border-dashed border-[#4F46E5] bg-[#ECEEFE]/85 p-2 text-[11px] font-semibold text-[#4338CA] tabular-nums"
                      style={{
                        top: `${((dropTarget.startMin - START_HOUR * 60) / 60) * HOUR_HEIGHT}px`,
                        height: `${Math.max(40, (dropTarget.durationMin / 60) * HOUR_HEIGHT)}px`,
                      }}
                    >
                      Drop: {minutesToTime(dropTarget.startMin)} –{' '}
                      {minutesToTime(
                        dropTarget.startMin + dropTarget.durationMin
                      )}
                    </div>
                  )}

                  {layoutTimedEvents(
                    (eventsByDate.get(selectedDate) ?? []).filter((e) =>
                      Boolean(e.time)
                    )
                  ).map((item) => {
                    const widthPct = 100 / item.colCount;
                    const leftPct = item.colIndex * widthPct;

                    if (item.ev.isGhost) {
                      return (
                        <div
                          key={item.ev.id}
                          data-ghost="true"
                          aria-label="Busy"
                          style={{
                            top: `${item.topPx + 2}px`,
                            height: `${item.heightPx}px`,
                            left: `calc(${leftPct}% + 6px)`,
                            width: `calc(${widthPct}% - 12px)`,
                          }}
                          className="pointer-events-none absolute z-10 flex items-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F3F4F6]/90 px-3.5 py-2 text-left select-none"
                        >
                          <span className="text-[12px] font-medium text-[#9CA3AF]">
                            Busy
                          </span>
                        </div>
                      );
                    }

                    const startMin = parseMinutes(item.ev.time) ?? 9 * 60;
                    const endMin =
                      parseMinutes(item.ev.endTime) ?? startMin + 60;
                    const durationMin = Math.max(30, endMin - startMin);

                    return (
                      <div
                        key={item.ev.id}
                        draggable={Boolean(item.ev.reminderId)}
                        onDragStart={(e) => {
                          if (!item.ev.reminderId) return;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData(
                            'text/plain',
                            item.ev.reminderId
                          );
                          setDraggedReminder({
                            id: item.ev.reminderId,
                            durationMin,
                          });
                        }}
                        onDragEnd={() => {
                          setDraggedReminder(null);
                          setDropTarget(null);
                        }}
                        onClick={() => setInspectedEventId(item.ev.id)}
                        onDoubleClick={() => openEditDrawer(item.ev)}
                        style={{
                          top: `${item.topPx + 2}px`,
                          height: `${item.heightPx}px`,
                          left: `calc(${leftPct}% + 6px)`,
                          width: `calc(${widthPct}% - 12px)`,
                          backgroundColor: item.ev.cardBg,
                          borderColor: item.ev.cardBorder,
                        }}
                        className={`group/ev absolute z-10 flex items-center justify-between rounded-xl border px-3.5 py-2 text-left ${
                          item.ev.reminderId
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[#4B5563] tabular-nums">
                            {formatTimeRange12h(
                              item.ev.time,
                              item.ev.endTime ??
                                addMinutesToTime(item.ev.time ?? '09:00', 60)
                            )}
                            {item.ev.location ? ` · ${item.ev.location}` : ''}
                          </div>
                          <div className="truncate text-[13px] font-semibold text-[#18191B]">
                            {item.ev.title}
                          </div>
                        </div>
                        {item.ev.participants && (
                          <div className="ml-3 flex items-center -space-x-1.5">
                            {item.ev.participants.slice(0, 3).map((p, i) => (
                              <span
                                key={`${item.ev.id}-d-${p}`}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-white text-[10px] font-semibold ${AVATAR_TONES[i % AVATAR_TONES.length]}`}
                              >
                                {getInitials(p)}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.ev.reminderId && (
                          <div
                            onPointerDown={(e) => startResize(e, item.ev)}
                            className="absolute right-2 bottom-0 left-2 flex h-2.5 cursor-ns-resize items-center justify-center opacity-0 transition-opacity group-hover/ev:opacity-100"
                          >
                            <span className="h-0.5 w-8 rounded-full bg-[#18191B]/35" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: MONTH GRID (WITH DRAG-AND-DROP ACROSS DATES) */}
          {displayMode === 'month' && (
            <div className="flex-1">
              <div className="grid grid-cols-7 border-b border-[#E5E7E0] bg-[#FAFBF8]">
                {WEEKDAYS_SHORT.map((wd, idx) => (
                  <div
                    key={wd}
                    className={`py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider ${
                      idx >= 5 ? 'text-[#8C8E87]' : 'text-[#6C6E68]'
                    }`}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-[#EAECE5]">
                {monthGridCells.map((cell) => {
                  const isWeekend = cell.colIdx >= 5;
                  if (!cell.day) {
                    return (
                      <div
                        key={cell.iso}
                        className="min-h-[108px] bg-[#FAFBF8]/70"
                      />
                    );
                  }
                  const dayEvents = eventsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === todayStr;
                  const isSelected = cell.iso === selectedDate;
                  const isMonthDrop = monthDropDate === cell.iso;

                  return (
                    <div
                      key={cell.iso}
                      onClick={() => {
                        setSelectedDate(cell.iso);
                        syncMiniToDate(cell.iso);
                        const activeFirst = dayEvents.find((e) => !e.isGhost);
                        if (activeFirst) setInspectedEventId(activeFirst.id);
                      }}
                      onDoubleClick={() => openCreateDrawer(cell.iso)}
                      onDragOver={(e) => {
                        if (!draggedReminder) return;
                        e.preventDefault();
                        setMonthDropDate(cell.iso);
                      }}
                      onDragLeave={() => {
                        if (monthDropDate === cell.iso) setMonthDropDate(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!draggedReminder) return;
                        updateCalendarReminder(draggedReminder.id, {
                          date: cell.iso,
                        });
                        setSelectedDate(cell.iso);
                        syncMiniToDate(cell.iso);
                        flash(`Moved event to ${cell.iso}`);
                        setDraggedReminder(null);
                        setMonthDropDate(null);
                      }}
                      className={`group flex min-h-[108px] cursor-pointer flex-col items-stretch p-2 text-left transition-colors ${
                        isMonthDrop
                          ? 'bg-[#ECEEFE]/75 ring-2 ring-inset ring-[#4F46E5]'
                          : isSelected
                            ? 'bg-[#ECEEFE]/35 ring-1 ring-inset ring-[#4F46E5]'
                            : isWeekend
                              ? 'bg-[#FAFBF8]/65 hover:bg-[#FAFBF8]'
                              : 'bg-white hover:bg-[#FAFBF8]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums ${
                            isToday
                              ? 'bg-[#4F46E5] text-white'
                              : isSelected
                                ? 'bg-[#18191B] text-white'
                                : 'text-[#18191B] group-hover:bg-[#F3F4EE]'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="rounded-full bg-[#F3F4EE] px-1.5 py-0.5 text-[10px] font-medium text-[#6C6E68] tabular-nums">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {dayEvents.slice(0, 3).map((ev) =>
                          ev.isGhost ? (
                            <div
                              key={ev.id}
                              data-ghost="true"
                              aria-label="Busy"
                              className="pointer-events-none flex items-center gap-1 truncate rounded-full border border-dashed border-[#D1D5DB] bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#9CA3AF] select-none"
                            >
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#9CA3AF]" />
                              <span className="truncate">Busy</span>
                            </div>
                          ) : (
                            <div
                              key={ev.id}
                              draggable={Boolean(ev.reminderId)}
                              onDragStart={(e) => {
                                if (!ev.reminderId) return;
                                e.stopPropagation();
                                e.dataTransfer.effectAllowed = 'move';
                                const s = parseMinutes(ev.time) ?? 9 * 60;
                                const endM = parseMinutes(ev.endTime) ?? s + 60;
                                setDraggedReminder({
                                  id: ev.reminderId,
                                  durationMin: Math.max(30, endM - s),
                                });
                              }}
                              onDragEnd={() => {
                                setDraggedReminder(null);
                                setMonthDropDate(null);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedEventId(ev.id);
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                openEditDrawer(ev);
                              }}
                              className={`flex items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium ${ev.badgeBg} ${ev.badgeText} ${
                                ev.reminderId ? 'cursor-grab' : ''
                              }`}
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: ev.accentColor }}
                              />
                              <span className="truncate">{ev.title}</span>
                            </div>
                          )
                        )}
                        {dayEvents.length > 3 && (
                          <div className="px-1 text-[10px] font-medium text-[#6C6E68]">
                            +{dayEvents.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 4: HORIZONTAL TIMELINE (INSPIRED BY BEGL /DEALS: CALENDAR) */}
          {displayMode === 'timeline' && (
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* 1..31 Day Strip + Floating Track Bars */}
              <div className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-4">
                <div className="mb-3 grid grid-cols-[repeat(31,minmax(0,1fr))] items-center gap-0.5 text-center text-[10px] font-medium tabular-nums">
                  {timelineDays.map((d) => {
                    const iso = `${displayedYear}-${pad2(displayedMonth + 1)}-${pad2(d)}`;
                    const isCurrent = iso === todayStr;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setSelectedDate(iso);
                          syncMiniToDate(iso);
                        }}
                        className={`rounded-md py-1 ${
                          isCurrent
                            ? 'bg-[#ECEEFE] font-semibold text-[#4F46E5] ring-1 ring-[#C7D2FE]'
                            : 'text-[#8C8E87] hover:bg-white hover:text-[#18191B]'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>

                <div className="relative space-y-2.5 py-2">
                  {/* Live Day Marker Vertical Line */}
                  {displayedYear === today.getFullYear() &&
                    displayedMonth === today.getMonth() && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-[#4F46E5]/60"
                        style={{
                          left: `${((today.getDate() - 0.5) / timelineDays.length) * 100}%`,
                        }}
                      />
                    )}

                  {timelineItems.map((item) => {
                    const leftPct = Math.min(
                      56,
                      ((item.startDay - 1) / timelineDays.length) * 100
                    );
                    const widthPct = Math.max(
                      42,
                      ((item.endDay - item.startDay + 1) /
                        timelineDays.length) *
                        100
                    );
                    return (
                      <div
                        key={item.id}
                        className="relative flex h-12 items-center"
                      >
                        <div
                          style={{
                            left: `${leftPct}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                          }}
                          className="absolute flex items-center justify-between gap-2 rounded-2xl border border-[#E5E7E0] bg-white px-3.5 py-2 shadow-2xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold text-[#18191B]">
                              {item.title}
                            </div>
                            <div className="truncate text-[10.5px] text-[#6C6E68] tabular-nums">
                              {item.sub}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${item.pillBg} ${item.pillText}`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Upcoming Deadlines & Milestones Table (BEGL Style) */}
              <div>
                <div className="mb-2.5 flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#18191B]">
                    Upcoming Deadlines &amp; Milestones
                  </span>
                  <span className="text-[#6C6E68] tabular-nums">
                    Total items: {timelineItems.length}
                  </span>
                </div>
                <div className="overflow-hidden rounded-2xl border border-[#E5E7E0] bg-white">
                  <div className="divide-y divide-[#EAECE5]">
                    {timelineItems.slice(0, 5).map((item) => (
                      <div
                        key={`tbl-${item.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#FAFBF8]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-[#18191B]">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#6C6E68] tabular-nums">
                            {item.sub}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${item.pillBg} ${item.pillText}`}
                        >
                          {item.statusLabel}
                        </span>
                        <CircularProgress
                          value={item.progress}
                          size={34}
                          strokeWidth={3}
                          color="#4F46E5"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Slide-Over Drawer for Creating / Editing Events */}
      <Modal
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingReminderId(null);
        }}
        variant="drawer"
        title={editingReminderId ? 'Edit Calendar Event' : 'Add Calendar Event'}
        subtitle="Save a time block and optionally send it to Google Calendar"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-[11.5px] font-medium text-[#6C6E68]">
              Event / Reminder Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Doctor appointment, Team call, or Date night"
              className="mt-1.5 w-full rounded-xl border border-[#E5E7E0] bg-white px-3.5 py-2.5 text-[13.5px] font-medium text-[#18191B] focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E5E7E0] bg-white p-3.5 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Date
              </label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Start Time
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2 py-1.5 text-[12px] font-medium text-[#18191B] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11.5px] font-medium text-[#6C6E68]">
                Location / Meet Link
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Google Meet or Bistro"
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-[#6C6E68]">
                Participants (comma separated)
              </label>
              <input
                type="text"
                value={participantsText}
                onChange={(e) => setParticipantsText(e.target.value)}
                placeholder="Vipin, Abha"
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11.5px] font-medium text-[#6C6E68]">
              Category
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_PRESETS.filter((cp) =>
                allowedCategories.includes(cp.value)
              ).map((cp) => (
                <button
                  key={cp.value}
                  type="button"
                  onClick={() => setCategory(cp.value)}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium ${cp.pillBg} ${cp.pillText} ${
                    effectiveCategory === cp.value ? 'ring-2 ring-[#18191B]' : ''
                  }`}
                >
                  {cp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-[#18191B]">
                Google Calendar Notification
              </span>
              <button
                type="button"
                onClick={() => setGcalModalOpen(true)}
                className="text-[11px] font-medium text-[#4F46E5] hover:underline"
              >
                {googleAccessToken ? 'Connected' : 'Setup Google Sync'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-medium text-[#6C6E68]">
                  Alert Timing
                </label>
                <select
                  value={notifyMinutesBefore}
                  onChange={(e) =>
                    setNotifyMinutesBefore(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px] text-[#18191B]"
                >
                  <option value={0}>At time of event</option>
                  <option value={5}>5 minutes before</option>
                  <option value={10}>10 minutes before</option>
                  <option value={15}>15 minutes before</option>
                  <option value={30}>30 minutes before</option>
                  <option value={60}>1 hour before</option>
                  <option value={1440}>1 day before</option>
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] font-medium text-[#6C6E68]">
                  Send Via
                </label>
                <select
                  value={notifyMethod}
                  onChange={(e) =>
                    setNotifyMethod(
                      e.target.value as NonNullable<
                        CalendarReminder['notifyMethod']
                      >
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px] text-[#18191B]"
                >
                  <option value="popup">Google Popup Alert</option>
                  <option value="email">Google Email Alert</option>
                  <option value="both">Popup + Email</option>
                  <option value="none">No Notification</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7E0] pt-4">
            {editingReminderId && (
              <button
                type="button"
                onClick={async () => {
                  if (!googleAccessToken) {
                    setGcalModalOpen(true);
                    return;
                  }
                  setIsSyncingGcal(true);
                  updateCalendarReminder(editingReminderId, {
                    notifyMinutesBefore,
                    notifyMethod,
                  });
                  const res = await pushReminderToGoogle(editingReminderId);
                  setIsSyncingGcal(false);
                  flash(
                    res.ok
                      ? 'Sent event & notification to Google Calendar'
                      : res.error || 'Could not push event'
                  );
                }}
                disabled={isSyncingGcal}
                className="mr-auto rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2 text-[12px] font-medium text-[#4338CA] hover:bg-[#E0E7FF] disabled:opacity-50"
              >
                {googleAccessToken ? 'Send Notification Now' : 'Connect Google'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setEditingReminderId(null);
              }}
              className="rounded-full border border-[#E5E7E0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#6C6E68] hover:text-[#18191B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#18191B] px-5 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
            >
              {editingReminderId ? 'Save Changes' : 'Add Event'}
            </button>
          </div>
        </form>
      </Modal>

      <GoogleCalendarModal
        open={gcalModalOpen}
        onClose={() => setGcalModalOpen(false)}
      />
    </div>
  );
}
