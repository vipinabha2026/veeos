import { supabase } from '../lib/supabase';
import type {
  BirthdayEvent,
  CadenceState,
  Project,
  Task,
  Zone,
} from '../types/cadence';
import { formatMoney } from '../types/cadence';
import {
  formatDuration,
  getShortScheduleLabel,
  type EnrichedScheduleBlock,
} from './weeklyPlan';
import { resolveProjectZone, resolveTaskZone } from './zoneFirewall';

export type ReviewZoneKey = 'work' | 'projects' | 'personal';
export type WeekEnergy = 'Low' | 'Steady' | 'Strong' | 'Peak';

export interface ReviewOutcomeItem {
  id: string;
  text: string;
  target_id: string;
  target_name: string;
}

export interface ReviewFocusBlockSnapshot {
  block_id: string;
  label: string;
  schedule: string;
  target_id: string;
  target_name: string;
  weekly_minutes: number;
}

export interface ReviewPulseSnapshotItem {
  id: string;
  name: string;
  subtitle: string;
  done_count: number;
  open_count: number;
  metric_text?: string;
}

export interface WeeklyReviewRecord {
  id: string;
  user_id?: string;
  zone: ReviewZoneKey;
  week_start: string; // YYYY-MM-DD
  week_end: string; // YYYY-MM-DD
  status: 'draft' | 'completed';
  notes_sorted_count: number;
  tasks_completed_count: number;
  tasks_completed_delta: number;
  focus_minutes_logged: number;
  stale_tasks_triaged_count: number;
  pulse_snapshot: ReviewPulseSnapshotItem[];
  top_outcomes: ReviewOutcomeItem[];
  focus_blocks_snapshot: ReviewFocusBlockSnapshot[];
  biggest_win: string;
  what_slowed_down: string;
  next_week_tweak: string;
  week_energy: WeekEnergy | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WeeklyReviewDraft {
  step: number;
  visitedSteps: number[];
  notesSortedCount: number;
  staleTriagedCount: number;
  topOutcomes: ReviewOutcomeItem[];
  biggestWin: string;
  whatSlowedDown: string;
  nextWeekTweak: string;
  weekEnergy: WeekEnergy | null;
  updatedAt: string;
}

const LOCAL_ARCHIVE_KEY = 'veeos_weekly_reviews_local_v1';

export function toReviewZone(zone: Zone): ReviewZoneKey {
  if (zone === 'Work') return 'work';
  if (zone === 'Projects') return 'projects';
  return 'personal';
}

export function fromReviewZone(key: ReviewZoneKey): Zone {
  if (key === 'work') return 'Work';
  if (key === 'projects') return 'Projects';
  return 'Personal';
}

export function getZoneAccentTokens(zone: Zone) {
  if (zone === 'Personal') {
    return {
      primary: '#D97706',
      softBg: '#FFFBEB',
      softBorder: '#FDE68A',
      softText: '#92400E',
      ring: 'ring-[#D97706]/20',
      badgeBg: '#FEF3C7',
      badgeText: '#B45309',
    };
  }
  return {
    primary: '#5B5BD6',
    softBg: '#EEF2FF',
    softBorder: '#C7D2FE',
    softText: '#4338CA',
    ring: 'ring-[#5B5BD6]/20',
    badgeBg: '#EEF2FF',
    badgeText: '#4338CA',
  };
}

export function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekBounds(reference = new Date()): {
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  prevWeekEnd: string;
  label: string;
} {
  const d = new Date(reference);
  d.setHours(0, 0, 0, 0);
  // Monday-based week: Mon (1) ... Sun (0 -> 7)
  const dayIdx = d.getDay() === 0 ? 7 : d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - (dayIdx - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const prevMonday = new Date(monday);
  prevMonday.setDate(monday.getDate() - 7);
  const prevSunday = new Date(monday);
  prevSunday.setDate(monday.getDate() - 1);

  return {
    weekStart: toLocalISODate(monday),
    weekEnd: toLocalISODate(sunday),
    prevWeekStart: toLocalISODate(prevMonday),
    prevWeekEnd: toLocalISODate(prevSunday),
    label: formatWeekRangeLabel(toLocalISODate(monday), toLocalISODate(sunday)),
  };
}

export function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  const s = new Date(`${weekStart}T00:00:00`);
  const e = new Date(`${weekEnd}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return `${weekStart} – ${weekEnd}`;
  }
  const sMonth = s.toLocaleDateString('en-US', { month: 'short' });
  const eMonth = e.toLocaleDateString('en-US', { month: 'short' });
  if (s.getFullYear() === e.getFullYear() && sMonth === eMonth) {
    return `${sMonth} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`;
  }
  return `${sMonth} ${s.getDate()} – ${eMonth} ${e.getDate()}, ${e.getFullYear()}`;
}

export function formatCaptureTimestamp(iso?: string): string {
  if (!iso) return 'Quick Note';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Quick Note';
  const day = d.toLocaleDateString('en-US', { weekday: 'short' });
  const time = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Commute Note · ${day} ${time}`;
}

export function draftStorageKey(zone: ReviewZoneKey, weekStart: string): string {
  return `veeos_weekly_review_draft_${zone}_${weekStart}`;
}

export function createEmptyOutcomes(): ReviewOutcomeItem[] {
  return [
    { id: 'out-1', text: '', target_id: '', target_name: '' },
    { id: 'out-2', text: '', target_id: '', target_name: '' },
    { id: 'out-3', text: '', target_id: '', target_name: '' },
  ];
}

export function createDefaultDraft(): WeeklyReviewDraft {
  return {
    step: 1,
    visitedSteps: [1],
    notesSortedCount: 0,
    staleTriagedCount: 0,
    topOutcomes: createEmptyOutcomes(),
    biggestWin: '',
    whatSlowedDown: '',
    nextWeekTweak: '',
    weekEnergy: null,
    updatedAt: new Date().toISOString(),
  };
}

export function loadDraftFromStorage(
  zone: ReviewZoneKey,
  weekStart: string
): WeeklyReviewDraft {
  try {
    const raw = localStorage.getItem(draftStorageKey(zone, weekStart));
    if (!raw) return createDefaultDraft();
    const parsed = JSON.parse(raw) as Partial<WeeklyReviewDraft>;
    const outcomes =
      Array.isArray(parsed.topOutcomes) && parsed.topOutcomes.length === 3
        ? parsed.topOutcomes
        : createEmptyOutcomes();
    return {
      step: typeof parsed.step === 'number' ? Math.min(4, Math.max(1, parsed.step)) : 1,
      visitedSteps: Array.isArray(parsed.visitedSteps) && parsed.visitedSteps.length > 0
        ? parsed.visitedSteps
        : [1],
      notesSortedCount: parsed.notesSortedCount ?? 0,
      staleTriagedCount: parsed.staleTriagedCount ?? 0,
      topOutcomes: outcomes,
      biggestWin: typeof parsed.biggestWin === 'string' ? parsed.biggestWin : '',
      whatSlowedDown: typeof parsed.whatSlowedDown === 'string' ? parsed.whatSlowedDown : '',
      nextWeekTweak: typeof parsed.nextWeekTweak === 'string' ? parsed.nextWeekTweak : '',
      weekEnergy: parsed.weekEnergy ?? null,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return createDefaultDraft();
  }
}

export function saveDraftToStorage(
  zone: ReviewZoneKey,
  weekStart: string,
  draft: WeeklyReviewDraft
) {
  try {
    localStorage.setItem(draftStorageKey(zone, weekStart), JSON.stringify(draft));
  } catch {
    // ignore storage quota issues
  }
}

export function loadLocalArchive(): WeeklyReviewRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WeeklyReviewRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalArchiveRecord(record: WeeklyReviewRecord): WeeklyReviewRecord[] {
  const existing = loadLocalArchive();
  const idx = existing.findIndex(
    (r) => r.zone === record.zone && r.week_start === record.week_start
  );
  const next = [...existing];
  if (idx >= 0) next[idx] = record;
  else next.unshift(record);
  next.sort((a, b) => b.week_start.localeCompare(a.week_start));
  try {
    localStorage.setItem(LOCAL_ARCHIVE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
  return next;
}

export async function fetchWeeklyReviewsFromSupabase(
  userId?: string | null
): Promise<{ records: WeeklyReviewRecord[]; error: string | null }> {
  if (!supabase || !userId) {
    return { records: [], error: null };
  }
  try {
    const { data, error } = await supabase
      .from('weekly_reviews')
      .select('*')
      .eq('user_id', userId)
      .order('week_start', { ascending: false });

    if (error) return { records: [], error: error.message };
    return { records: (data ?? []) as WeeklyReviewRecord[], error: null };
  } catch (err) {
    return {
      records: [],
      error: err instanceof Error ? err.message : 'Unable to load weekly reviews',
    };
  }
}

export async function upsertWeeklyReviewToSupabase(
  userId: string,
  payload: Omit<WeeklyReviewRecord, 'id' | 'created_at' | 'updated_at'> & {
    id?: string;
  }
): Promise<{ record: WeeklyReviewRecord | null; error: string | null }> {
  if (!supabase) {
    return { record: null, error: 'Supabase not configured' };
  }
  try {
    const row = {
      user_id: userId,
      zone: payload.zone,
      week_start: payload.week_start,
      week_end: payload.week_end,
      status: payload.status,
      notes_sorted_count: payload.notes_sorted_count,
      tasks_completed_count: payload.tasks_completed_count,
      tasks_completed_delta: payload.tasks_completed_delta,
      focus_minutes_logged: payload.focus_minutes_logged,
      stale_tasks_triaged_count: payload.stale_tasks_triaged_count,
      pulse_snapshot: payload.pulse_snapshot,
      top_outcomes: payload.top_outcomes,
      focus_blocks_snapshot: payload.focus_blocks_snapshot,
      biggest_win: payload.biggest_win,
      what_slowed_down: payload.what_slowed_down,
      next_week_tweak: payload.next_week_tweak,
      week_energy: payload.week_energy,
      completed_at: payload.completed_at,
    };

    const { data, error } = await supabase
      .from('weekly_reviews')
      .upsert(row, { onConflict: 'user_id,zone,week_start' })
      .select('*')
      .maybeSingle();

    if (error) return { record: null, error: error.message };
    return { record: (data as WeeklyReviewRecord | null) ?? null, error: null };
  } catch (err) {
    return {
      record: null,
      error: err instanceof Error ? err.message : 'Unable to save weekly review',
    };
  }
}

export function getUpcomingBirthdaysInDays(
  events: BirthdayEvent[] | undefined,
  days = 14
): BirthdayEvent[] {
  if (!events || events.length === 0) return [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cutoff = new Date(today);
  cutoff.setDate(today.getDate() + days);

  return events.filter((ev) => {
    if (!ev.date) return false;
    const base = new Date(`${ev.date}T00:00:00`);
    if (Number.isNaN(base.getTime())) return false;
    if (ev.recurring) {
      const candidate = new Date(today.getFullYear(), base.getMonth(), base.getDate());
      if (candidate < today) {
        candidate.setFullYear(today.getFullYear() + 1);
      }
      return candidate >= today && candidate <= cutoff;
    }
    return base >= today && base <= cutoff;
  });
}

function isWithinDateBounds(iso: string | undefined, start: string, end: string): boolean {
  if (!iso) return false;
  const datePart = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return datePart >= start && datePart <= end;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const local = toLocalISODate(d);
  return local >= start && local <= end;
}

export interface ComputedReviewMetrics {
  tasksCompletedCount: number;
  tasksCompletedLastWeek: number;
  tasksCompletedDelta: number;
  focusMinutesLogged: number;
  staleTasks: Task[];
  upcomingEventsCount: number;
  upcomingBirthdays: BirthdayEvent[];
  openHomeItemsCount: number;
  pulseItems: ReviewPulseSnapshotItem[];
}

export function computeWeeklyReviewMetrics(params: {
  state: CadenceState;
  effectiveZone: Zone;
  zoneProjects: Project[];
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  prevWeekEnd: string;
}): ComputedReviewMetrics {
  const {
    state,
    effectiveZone,
    zoneProjects,
    weekStart,
    weekEnd,
    prevWeekStart,
    prevWeekEnd,
  } = params;

  const projectMap = new Map(state.projects.map((p) => [p.id, p]));
  const zoneTasks = state.tasks.filter(
    (t) =>
      t.status !== 'Deleted' && resolveTaskZone(t, projectMap) === effectiveZone
  );

  const completedThisWeek = zoneTasks.filter(
    (t) =>
      t.status === 'Completed' &&
      isWithinDateBounds(t.completedAt ?? t.createdAt, weekStart, weekEnd)
  );

  const completedLastWeek = zoneTasks.filter(
    (t) =>
      t.status === 'Completed' &&
      isWithinDateBounds(t.completedAt ?? t.createdAt, prevWeekStart, prevWeekEnd)
  );

  const focusLogMinutes = (state.focusLogs ?? [])
    .filter(
      (f) =>
        f.zone === effectiveZone &&
        isWithinDateBounds(f.endedAt ?? f.startedAt, weekStart, weekEnd)
    )
    .reduce((sum, f) => sum + (f.actualMinutes || f.estimatedMinutes || 0), 0);

  const timeLogMinutes = (state.timeLogs ?? [])
    .filter(
      (t) =>
        t.zone === effectiveZone &&
        isWithinDateBounds(t.loggedAt, weekStart, weekEnd)
    )
    .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);

  // Also include completed tasks with actualMinutes if no separate focus log exists
  const focusMinutesLogged =
    focusLogMinutes + timeLogMinutes > 0
      ? focusLogMinutes + timeLogMinutes
      : completedThisWeek.reduce((s, t) => s + (t.actualMinutes ?? 0), 0);

  const staleCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const staleTasks = zoneTasks
    .filter((t) => {
      if (t.status !== 'Todo') return false;
      const lastTouchIso = t.lastSnoozedAt ?? t.createdAt;
      const ts = Date.parse(lastTouchIso);
      if (Number.isNaN(ts)) return false;
      return ts <= staleCutoffMs;
    })
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const upcomingBirthdays = getUpcomingBirthdaysInDays(state.birthdaysEvents, 14);
  const doneStatuses = new Set(['done', 'paid', 'collected', 'completed']);
  const openSpaceEntries = (state.spaceEntries ?? []).filter(
    (e) => !doneStatuses.has((e.status ?? '').toLowerCase())
  );
  const openGroceries = (state.groceries ?? []).filter((g) => !g.done).length;
  const openHomeItemsCount = openSpaceEntries.length + openGroceries;

  let pulseItems: ReviewPulseSnapshotItem[] = [];

  if (effectiveZone === 'Personal') {
    const enabledSpaces = (state.spaces ?? []).filter((s) => s.enabled);
    const spacePulses: ReviewPulseSnapshotItem[] = enabledSpaces.map((sp) => {
      const entries = (state.spaceEntries ?? []).filter((e) => e.spaceId === sp.id);
      const doneCount = entries.filter((e) =>
        doneStatuses.has((e.status ?? '').toLowerCase())
      ).length;
      const openCount = entries.length - doneCount;
      const isHomeTenants = /home|tenant|household|maintenance/i.test(sp.name);
      return {
        id: sp.id,
        name: sp.name,
        subtitle: isHomeTenants
          ? 'Household & maintenance items'
          : sp.description || 'Personal space',
        done_count: doneCount,
        open_count: openCount,
      };
    });

    const executedSi = state.standingInstructions.filter((s) => s.executedThisMonth).length;
    const totalSi = state.standingInstructions.length;
    const rentSipBills = (state.bills ?? []).filter((b) =>
      /rent|sip|invest/i.test(`${b.category} ${b.title}`)
    );
    const paidBills = rentSipBills.filter((b) => b.paidThisMonth).length;

    const financePulse: ReviewPulseSnapshotItem = {
      id: 'pulse-finances-rent',
      name: 'Finances & Rent',
      subtitle: 'Monthly transfers, tenant rent & SIP status',
      done_count: executedSi + paidBills,
      open_count: Math.max(0, totalSi - executedSi) + Math.max(0, rentSipBills.length - paidBills),
      metric_text:
        rentSipBills.length > 0
          ? `Transfers ${executedSi}/${totalSi} · Rent/SIP ${paidBills}/${rentSipBills.length}`
          : `Transfers ${executedSi}/${totalSi}`,
    };

    pulseItems = [...spacePulses.slice(0, 2), financePulse, ...spacePulses.slice(2, 4)];
  } else {
    const activeProjects = zoneProjects.filter((p) => p.status === 'Active');
    pulseItems = activeProjects.map((proj) => {
      const pTasks = zoneTasks.filter((t) => t.projectId === proj.id);
      const doneCount = pTasks.filter(
        (t) =>
          t.status === 'Completed' &&
          isWithinDateBounds(t.completedAt ?? t.createdAt, weekStart, weekEnd)
      ).length;
      const openCount = pTasks.filter((t) => t.status === 'Todo').length;
      const hasRevenue =
        effectiveZone === 'Projects' &&
        typeof proj.monthlyRevenue === 'number' &&
        proj.monthlyRevenue > 0;
      const firstMetric = proj.metrics?.[0];
      const metricText = hasRevenue
        ? `${formatMoney(proj.monthlyRevenue!, state.currency)} rev`
        : firstMetric
          ? `${firstMetric.label}: ${firstMetric.value}${firstMetric.target ? `/${firstMetric.target}` : ''}`
          : proj.nextMilestone
            ? proj.nextMilestone
            : undefined;

      return {
        id: proj.id,
        name: proj.name,
        subtitle:
          effectiveZone === 'Work'
            ? proj.nextMilestone || 'Active office project'
            : `Stage: ${proj.stage ?? 'Idea'}`,
        done_count: doneCount,
        open_count: openCount,
        metric_text: metricText,
      };
    });
  }

  return {
    tasksCompletedCount: completedThisWeek.length,
    tasksCompletedLastWeek: completedLastWeek.length,
    tasksCompletedDelta: completedThisWeek.length - completedLastWeek.length,
    focusMinutesLogged,
    staleTasks,
    upcomingEventsCount: upcomingBirthdays.length,
    upcomingBirthdays,
    openHomeItemsCount,
    pulseItems,
  };
}

export function buildFocusBlocksSnapshot(
  blocks: EnrichedScheduleBlock[]
): ReviewFocusBlockSnapshot[] {
  return blocks.map((item) => ({
    block_id: item.block.id,
    label: item.displayTitle,
    schedule: getShortScheduleLabel(item),
    target_id: item.block.assignedProjectId ?? '',
    target_name: item.assignedProject?.name ?? 'Unassigned',
    weekly_minutes: item.weeklyMinutes,
  }));
}

export function getZoneProjectZoneLabel(proj: Project): string {
  return resolveProjectZone(proj);
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportReviewsAsJson(reviews: WeeklyReviewRecord[]) {
  const stamp = toLocalISODate(new Date());
  triggerDownload(
    `veeos-weekly-reviews-${stamp}.json`,
    JSON.stringify(reviews, null, 2),
    'application/json'
  );
}

export function exportReviewsAsMarkdown(reviews: WeeklyReviewRecord[]) {
  const stamp = toLocalISODate(new Date());
  const sections = reviews.map((r) => {
    const outcomes = (r.top_outcomes ?? [])
      .filter((o) => o.text.trim())
      .map(
        (o, idx) =>
          `${idx + 1}. **${o.text}**${o.target_name ? ` _(${o.target_name})_` : ''}`
      )
      .join('\n');
    const pulse = (r.pulse_snapshot ?? [])
      .map(
        (p) =>
          `- **${p.name}**: ${p.done_count} done · ${p.open_count} open${p.metric_text ? ` · ${p.metric_text}` : ''}`
      )
      .join('\n');
    return [
      `## ${formatWeekRangeLabel(r.week_start, r.week_end)} (${r.zone.toUpperCase()})`,
      `- **Energy:** ${r.week_energy ?? 'Not set'}`,
      `- **Completed:** ${r.tasks_completed_count} tasks · **Focus:** ${formatDuration(r.focus_minutes_logged)}`,
      `- **Notes Sorted:** ${r.notes_sorted_count} · **Stale Triaged:** ${r.stale_tasks_triaged_count}`,
      outcomes ? `\n### Top 3 Outcomes\n${outcomes}` : '',
      pulse ? `\n### Pulse Snapshot\n${pulse}` : '',
      `\n### Reflection`,
      `- **Biggest win:** ${r.biggest_win || '—'}`,
      `- **What slowed me down:** ${r.what_slowed_down || '—'}`,
      `- **One tweak for next week:** ${r.next_week_tweak || '—'}`,
    ]
      .filter(Boolean)
      .join('\n');
  });

  const md = `# VeeOS Weekly Review Archive\nExported: ${stamp}\n\n${sections.join('\n\n---\n\n')}\n`;
  triggerDownload(`veeos-weekly-reviews-${stamp}.md`, md, 'text/markdown;charset=utf-8');
}
