import type { BlueprintColumn, Project, ScheduleBlock, Zone } from '../types/cadence';
import { resolveProjectZone } from './zoneFirewall';

export type WeeklyPlanViewMode = 'cards' | 'timeline' | 'split';
export type BlockDisplayKind = 'fixed' | 'focus' | 'protected';

export interface WeeklyColumnMeta {
  id: BlueprintColumn;
  title: string;
  shortTitle: string;
  subtitle: string;
  defaultDayCount: number;
  defaultDayLabel: string;
}

export const WEEKLY_COLUMNS: WeeklyColumnMeta[] = [
  {
    id: 'weekday',
    title: 'Mon – Fri Routine',
    shortTitle: 'Mon – Fri',
    subtitle: 'Fixed work hours, commute & short evening focus',
    defaultDayCount: 5,
    defaultDayLabel: 'Mon–Fri',
  },
  {
    id: 'saturday',
    title: 'Saturday',
    shortTitle: 'Saturday',
    subtitle: 'Work hours & evening rest',
    defaultDayCount: 1,
    defaultDayLabel: 'Sat',
  },
  {
    id: 'sunday',
    title: 'Sunday Deep Focus & Review',
    shortTitle: 'Sunday',
    subtitle: 'Quiet focus time, finances & weekly planning',
    defaultDayCount: 1,
    defaultDayLabel: 'Sun',
  },
];

export const COLUMN_META_MAP: Record<BlueprintColumn, WeeklyColumnMeta> = {
  weekday: WEEKLY_COLUMNS[0],
  saturday: WEEKLY_COLUMNS[1],
  sunday: WEEKLY_COLUMNS[2],
};

export const TIMELINE_START_MINUTES = 6 * 60; // 6:00 AM
export const TIMELINE_END_MINUTES = 23 * 60; // 11:00 PM

export const PROTECTED_STRIPE_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, #FAFAFB, #FAFAFB 6px, #F1F5F9 6px, #F1F5F9 12px)',
} as const;

export interface ParsedTimeRange {
  startMinutes: number;
  endMinutes: number;
  startHHMM: string;
  endHHMM: string;
  durationMinutes: number;
  daySubset?: string;
  dayCount: number;
  formattedRange: string;
  valid: boolean;
}

export interface EnrichedScheduleBlock {
  block: ScheduleBlock;
  parsed: ParsedTimeRange;
  kind: BlockDisplayKind;
  isOtherZoneSlot: boolean;
  displayTitle: string;
  assignedProject?: Project;
  weeklyMinutes: number;
}

export interface OpenSlotGap {
  id: string;
  column: BlueprintColumn;
  startMinutes: number;
  endMinutes: number;
  startHHMM: string;
  endHHMM: string;
  durationMinutes: number;
  label: string;
}

export interface WeeklyCapacitySummary {
  fixedMinutes: number;
  protectedMinutes: number;
  focusMinutes: number;
  totalMinutes: number;
  focusCount: number;
  focusBlocks: EnrichedScheduleBlock[];
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function hhmmToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim());
  if (!match) return 9 * 60;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

function toParts12(totalMinutes: number): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const minute = norm % 60;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

export function formatMinutes12h(totalMinutes: number): string {
  const { hour12, minute, period } = toParts12(totalMinutes);
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatCompactTimeRange(startMinutes: number, endMinutes: number): string {
  const s = toParts12(startMinutes);
  const e = toParts12(endMinutes);
  const sText = `${s.hour12}:${String(s.minute).padStart(2, '0')}`;
  const eText = `${e.hour12}:${String(e.minute).padStart(2, '0')}`;
  if (s.period === e.period) {
    return `${sText} – ${eText} ${e.period}`;
  }
  return `${sText} ${s.period} – ${eText} ${e.period}`;
}

export function buildTimeRangeString(
  startHHMM: string,
  endHHMM: string,
  daySubset?: string
): string {
  const startMin = hhmmToMinutes(startHHMM);
  const endMin = hhmmToMinutes(endHHMM);
  const base = formatCompactTimeRange(startMin, endMin);
  const cleanSubset = daySubset?.trim();
  return cleanSubset ? `${base} (${cleanSubset})` : base;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatHoursCompact(minutes: number): string {
  const hours = Math.max(0, minutes) / 60;
  const rounded = Math.round(hours * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded}h`;
  return `${Number(rounded.toFixed(2))}h`;
}

export function getDayCountForSubset(column: BlueprintColumn, daySubset?: string): number {
  const fallback = COLUMN_META_MAP[column].defaultDayCount;
  if (!daySubset) return fallback;
  const clean = daySubset.trim();
  if (!clean || /^(all|all weekdays|mon\s*[–-]\s*fri|m\s*[–-]\s*f|weekday|weekdays)$/i.test(clean)) {
    return fallback;
  }
  if (/^m\s*\/\s*w\s*\/\s*f$/i.test(clean)) return 3;
  if (/^(t|tu|tue)\s*\/\s*(th|thu|thur|thurs)$/i.test(clean)) return 2;
  if (/^weekend$/i.test(clean)) return 2;

  const tokens = clean
    .split(/[\s,/&+]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const dayTokens = new Set<string>();
  for (const t of tokens) {
    if (['m', 'mon', 'monday'].includes(t)) dayTokens.add('mon');
    else if (['tu', 'tue', 'tues', 'tuesday'].includes(t)) dayTokens.add('tue');
    else if (['w', 'wed', 'wednesday'].includes(t)) dayTokens.add('wed');
    else if (['th', 'thu', 'thur', 'thurs', 'thursday'].includes(t)) dayTokens.add('thu');
    else if (['f', 'fri', 'friday'].includes(t)) dayTokens.add('fri');
    else if (['sa', 'sat', 'saturday'].includes(t)) dayTokens.add('sat');
    else if (['su', 'sun', 'sunday'].includes(t)) dayTokens.add('sun');
    else if (t === 't') {
      // Single "T" alone usually means Tuesday
      dayTokens.add(dayTokens.has('tue') ? 'thu' : 'tue');
    }
  }
  return dayTokens.size > 0 ? dayTokens.size : fallback;
}

function to24Minutes(hour: number, minute: number, meridiem?: 'AM' | 'PM'): number {
  if (!meridiem) {
    return Math.max(0, Math.min(23, hour)) * 60 + Math.max(0, Math.min(59, minute));
  }
  let h = hour % 12;
  if (meridiem === 'PM') h += 12;
  return h * 60 + Math.max(0, Math.min(59, minute));
}

export function parseTimeRange(
  rawRange: string,
  column: BlueprintColumn,
  explicitDaySubset?: string
): ParsedTimeRange {
  const source = (rawRange ?? '').trim();
  // Extract parenthetical day subset if present, e.g. "9:00 – 9:45 PM (M/W/F)"
  const parenMatch = /\(([^)]+)\)\s*$/.exec(source);
  const extractedSubset = parenMatch?.[1]?.trim();
  const daySubset = explicitDaySubset?.trim() || extractedSubset || undefined;
  const rangeBody = parenMatch ? source.slice(0, parenMatch.index).trim() : source;

  const parts = rangeBody.split(/\s*(?:[–—-]|\bto\b)\s*/i).filter(Boolean);
  const timePattern = /^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?$/i;

  const fallback: ParsedTimeRange = {
    startMinutes: 9 * 60,
    endMinutes: 10 * 60,
    startHHMM: '09:00',
    endHHMM: '10:00',
    durationMinutes: 60,
    daySubset,
    dayCount: getDayCountForSubset(column, daySubset),
    formattedRange: source || '9:00 – 10:00 AM',
    valid: false,
  };

  if (parts.length < 2) return fallback;
  const m1 = timePattern.exec(parts[0].trim());
  const m2 = timePattern.exec(parts[1].trim());
  if (!m1 || !m2) return fallback;

  const h1 = Number(m1[1]);
  const min1 = Number(m1[2]);
  const mer1Raw = m1[3]?.toUpperCase() as 'A' | 'P' | undefined;
  let mer1: 'AM' | 'PM' | undefined = mer1Raw ? (mer1Raw === 'P' ? 'PM' : 'AM') : undefined;

  const h2 = Number(m2[1]);
  const min2 = Number(m2[2]);
  const mer2Raw = m2[3]?.toUpperCase() as 'A' | 'P' | undefined;
  let mer2: 'AM' | 'PM' | undefined = mer2Raw ? (mer2Raw === 'P' ? 'PM' : 'AM') : undefined;

  // Smart AM/PM propagation so "6:00 – 8:00 PM" -> 6:00 PM to 8:00 PM,
  // and "11:30 – 1:00 PM" -> 11:30 AM to 1:00 PM.
  if (!mer1 && mer2 && h1 <= 12) {
    const sameMerStart = to24Minutes(h1, min1, mer2);
    const endCandidate = to24Minutes(h2, min2, mer2);
    if (sameMerStart < endCandidate) {
      mer1 = mer2;
    } else {
      const oppMer: 'AM' | 'PM' = mer2 === 'PM' ? 'AM' : 'PM';
      const oppStart = to24Minutes(h1, min1, oppMer);
      mer1 = oppStart < endCandidate ? oppMer : mer2;
    }
  } else if (mer1 && !mer2 && h2 <= 12) {
    const sameMerEnd = to24Minutes(h2, min2, mer1);
    const startCandidate = to24Minutes(h1, min1, mer1);
    if (sameMerEnd > startCandidate) {
      mer2 = mer1;
    } else {
      mer2 = mer1 === 'AM' ? 'PM' : 'AM';
    }
  }

  let startMinutes = to24Minutes(h1, min1, mer1);
  let endMinutes = to24Minutes(h2, min2, mer2);
  if (endMinutes <= startMinutes) {
    endMinutes = Math.min(24 * 60, startMinutes + 60);
  }

  const durationMinutes = Math.max(15, endMinutes - startMinutes);

  return {
    startMinutes,
    endMinutes,
    startHHMM: minutesToHHMM(startMinutes),
    endHHMM: minutesToHHMM(endMinutes),
    durationMinutes,
    daySubset,
    dayCount: getDayCountForSubset(column, daySubset),
    formattedRange: formatCompactTimeRange(startMinutes, endMinutes),
    valid: true,
  };
}

export function stripProtectedSuffix(title: string): string {
  return title.replace(/\s*\(\s*protected\s*\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
}

export function enrichScheduleBlock(
  block: ScheduleBlock,
  projectMap: Map<string, Project>,
  effectiveZone: Zone
): EnrichedScheduleBlock {
  const parsed = parseTimeRange(block.timeRange, block.column, block.daySubset);
  const assignedProject = block.assignedProjectId
    ? projectMap.get(block.assignedProjectId)
    : undefined;

  const isOtherZoneSlot =
    block.type === 'sprint-slot' &&
    assignedProject !== undefined &&
    resolveProjectZone(assignedProject) !== effectiveZone;

  let kind: BlockDisplayKind;
  let displayTitle = block.title;

  if (isOtherZoneSlot) {
    kind = 'protected';
    displayTitle = 'Busy';
  } else if (block.isProtected || /\(\s*protected\s*\)/i.test(block.title)) {
    kind = 'protected';
    displayTitle = stripProtectedSuffix(block.title) || block.title;
  } else if (block.type === 'sprint-slot') {
    kind = 'focus';
  } else {
    kind = 'fixed';
  }

  return {
    block,
    parsed,
    kind,
    isOtherZoneSlot,
    displayTitle,
    assignedProject: isOtherZoneSlot ? undefined : assignedProject,
    weeklyMinutes: parsed.durationMinutes * parsed.dayCount,
  };
}

export function sortEnrichedBlocks(items: EnrichedScheduleBlock[]): EnrichedScheduleBlock[] {
  return [...items].sort((a, b) => {
    if (a.parsed.startMinutes !== b.parsed.startMinutes) {
      return a.parsed.startMinutes - b.parsed.startMinutes;
    }
    return a.parsed.endMinutes - b.parsed.endMinutes;
  });
}

export function findOpenGaps(
  column: BlueprintColumn,
  sortedBlocks: EnrichedScheduleBlock[],
  dayStart = TIMELINE_START_MINUTES,
  dayEnd = TIMELINE_END_MINUTES,
  minGapMinutes = 60
): OpenSlotGap[] {
  const intervals = sortedBlocks
    .map((b) => ({
      start: Math.max(dayStart, b.parsed.startMinutes),
      end: Math.min(dayEnd, b.parsed.endMinutes),
    }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const iv of intervals) {
    const prev = merged[merged.length - 1];
    if (!prev || iv.start > prev.end) {
      merged.push({ ...iv });
    } else {
      prev.end = Math.max(prev.end, iv.end);
    }
  }

  const gaps: OpenSlotGap[] = [];
  let cursor = dayStart;

  for (const iv of merged) {
    if (iv.start - cursor >= minGapMinutes) {
      const isMorning = cursor < 11 * 60 && iv.start <= 12 * 60;
      gaps.push({
        id: `gap-${column}-${cursor}-${iv.start}`,
        column,
        startMinutes: cursor,
        endMinutes: iv.start,
        startHHMM: minutesToHHMM(cursor),
        endHHMM: minutesToHHMM(iv.start),
        durationMinutes: iv.start - cursor,
        label: isMorning ? '+ Open slot (morning)' : '+ Open slot',
      });
    }
    cursor = Math.max(cursor, iv.end);
  }

  if (dayEnd - cursor >= minGapMinutes) {
    gaps.push({
      id: `gap-${column}-${cursor}-${dayEnd}`,
      column,
      startMinutes: cursor,
      endMinutes: dayEnd,
      startHHMM: minutesToHHMM(cursor),
      endHHMM: minutesToHHMM(dayEnd),
      durationMinutes: dayEnd - cursor,
      label: '+ Open slot',
    });
  }

  return gaps;
}

export function detectOverlaps(
  columnBlocks: EnrichedScheduleBlock[],
  startMinutes: number,
  endMinutes: number,
  excludeId?: string
): EnrichedScheduleBlock[] {
  if (endMinutes <= startMinutes) return [];
  return columnBlocks.filter((item) => {
    if (excludeId && item.block.id === excludeId) return false;
    return startMinutes < item.parsed.endMinutes && item.parsed.startMinutes < endMinutes;
  });
}

export function computeWeeklyCapacity(allEnriched: EnrichedScheduleBlock[]): WeeklyCapacitySummary {
  let fixedMinutes = 0;
  let protectedMinutes = 0;
  let focusMinutes = 0;
  const focusBlocks: EnrichedScheduleBlock[] = [];

  for (const item of allEnriched) {
    if (item.kind === 'fixed') fixedMinutes += item.weeklyMinutes;
    else if (item.kind === 'protected') protectedMinutes += item.weeklyMinutes;
    else {
      focusMinutes += item.weeklyMinutes;
      focusBlocks.push(item);
    }
  }

  const colOrder: Record<BlueprintColumn, number> = { weekday: 0, saturday: 1, sunday: 2 };
  focusBlocks.sort((a, b) => {
    if (colOrder[a.block.column] !== colOrder[b.block.column]) {
      return colOrder[a.block.column] - colOrder[b.block.column];
    }
    return a.parsed.startMinutes - b.parsed.startMinutes;
  });

  return {
    fixedMinutes,
    protectedMinutes,
    focusMinutes,
    totalMinutes: fixedMinutes + protectedMinutes + focusMinutes,
    focusCount: focusBlocks.length,
    focusBlocks,
  };
}

export function getShortScheduleLabel(item: EnrichedScheduleBlock): string {
  const { parsed, block } = item;
  if (block.column === 'weekday') {
    const prefix = parsed.daySubset ? parsed.daySubset : 'Mon–Fri';
    return `${prefix} · ${parsed.formattedRange.replace(/\s*–\s*/g, '–')}`;
  }
  const dayLabel = COLUMN_META_MAP[block.column].defaultDayLabel;
  return `${dayLabel} · ${parsed.formattedRange.replace(/\s*–\s*/g, '–')}`;
}

export function getProjectInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'PR';
  const words = clean
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((w) => w.length > 0 && !/^(and|of|the|for)$/i.test(w));
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const single = words[0] ?? clean.replace(/[^a-zA-Z0-9]/g, '');
  const uppers = single.slice(1).match(/[A-Z]/g);
  if (uppers && uppers.length > 0) {
    return `${single[0]}${uppers[0]}`.toUpperCase();
  }
  if (/readymadefiles/i.test(single)) return 'RF';
  return single.slice(0, 2).toUpperCase() || 'PR';
}

const BADGE_PALETTES = [
  { bg: '#EEF2FF', text: '#4338CA', border: '#E0E7FF' },
  { bg: '#FCE7F3', text: '#BE185D', border: '#FBCFE8' },
  { bg: '#ECFDF5', text: '#047857', border: '#D1FAE5' },
  { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  { bg: '#E0F2FE', text: '#0369A1', border: '#BAE6FD' },
  { bg: '#F3E8FF', text: '#7E22CE', border: '#E9D5FF' },
];

export function getProjectAvatarPalette(seed: string): {
  bg: string;
  text: string;
  border: string;
} {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return BADGE_PALETTES[hash % BADGE_PALETTES.length];
}
