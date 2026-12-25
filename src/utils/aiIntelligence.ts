import type {
  CadenceState,
  CalendarReminder,
  EnergyLevel,
  EnergyRequired,
  FinanceBucket,
  NoteScope,
  UpcomingEvent,
  ViewId,
  Zone,
} from '../types/cadence';
import {
  energyRequiredToLevel,
  inferProjectTagFromText,
  resolveProjectEntity,
  resolveProjectZone,
  resolveReminderZone,
  resolveTaskDurationMins,
  resolveTaskEnergyRequired,
  resolveTaskZone,
} from './zoneFirewall';
import { formatTime12h, formatTimeRange12h } from './timeFormat';

export interface SystemContextEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  zone: Zone;
  projectTag?: string;
  category: CalendarReminder['category'];
  location?: string;
}

export interface SystemContextTask {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  zone: Zone;
  projectTag?: string;
  energyRequired: EnergyRequired;
  energy: EnergyLevel;
  priority: string;
  durationMinutes: number;
  durationMins: number;
  status: 'Todo' | 'Parked' | 'Completed' | 'Deleted';
  dueDate?: string;
  snoozeCount: number;
  lastSnoozedAt?: string;
  scheduledEventId?: string;
  scheduledSlot?: {
    date: string;
    time: string;
    endTime: string;
  };
  delegationStatus: 'Actionable' | 'Waiting On';
  assignee: string;
  deferredToSunday?: boolean;
  starredForWeek?: boolean;
}

export interface SystemContext {
  currentTime: string;
  dayOfWeek: string;
  todayIso: string;
  activeZone: Zone;
  currentEnergyMode: 'High Focus' | 'Normal' | 'Recovery Mode';
  energyScore: number;
  officeStart: string;
  officeEnd: string;
  lunchStart: string;
  lunchEnd: string;
  sleepCutoff: string;
  isWithinOfficeHours: boolean;
  isPastSleepCutoff: boolean;
  allUpcomingEvents: SystemContextEvent[];
  allPendingTasks: SystemContextTask[];
  freeWindowBeforeNextEventMinutes: number | null;
  nextEventCrossZone: SystemContextEvent | null;
}

export interface CrossZoneCaptureClassification {
  kind:
    | 'finance'
    | 'space-movies'
    | 'space-home'
    | 'upcoming'
    | 'note'
    | 'event'
    | 'task';
  zone: Zone;
  projectTag?: string;
  energyRequired: EnergyRequired;
  energy: EnergyLevel;
  durationMinutes: number;
  title: string;
  extractedDate: string;
  extractedTime?: string;
  amount?: number;
  txType?: 'Expense' | 'Income';
  bucket?: FinanceBucket;
  eventKind?: UpcomingEvent['kind'];
  noteScope?: NoteScope;
  confirmationText: string;
  targetProjectId?: string;
}

export interface ConsiderFirstRecommendation {
  task: SystemContextTask;
  score: number;
  fitsFreeWindow: boolean;
  why: string;
  recommendedSlot: {
    date: string;
    time: string;
    endTime: string;
    fitsToday: boolean;
    isTomorrow: boolean;
  };
}

export interface ScheduleConflictItem {
  event: CalendarReminder;
  zone: Zone;
  type: 'overlap' | 'buffer';
  gapMinutes: number;
}

export interface ScheduleConflictReport {
  hasConflict: boolean;
  conflicts: ScheduleConflictItem[];
  suggestedNextSlot?: { date: string; time: string; endTime: string };
  summary: string;
}

export interface WorkOverrunShiftPlan {
  overrunMinutes: number;
  impactedEvents: Array<{
    reminder: CalendarReminder;
    zone: Zone;
    oldStart: string;
    oldEnd: string;
    newStart: string;
    newEnd: string;
  }>;
  impactedTasks: SystemContextTask[];
  summary: string;
}

export interface SilentPatternInsight {
  id: string;
  severity: 'warning' | 'info';
  zone: Zone;
  title: string;
  detail: string;
  actionKind: 'defer' | 'drop' | 'reprioritize' | 'shift';
  targetTaskId?: string;
  suggestedActionLabel: string;
}

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  return toLocalIsoDate(dt);
}

export function parseFriendlyDateAndTime(
  raw: string,
  baseDate = new Date()
): { date: string; time?: string; hasExplicitClockTime: boolean } {
  const lower = raw.toLowerCase();
  const baseIso = toLocalIsoDate(baseDate);
  let date = baseIso;

  if (/\bday after tomorrow\b/.test(lower)) {
    date = addDaysIso(baseIso, 2);
  } else if (/\btomorrow\b|\btmrw\b/.test(lower)) {
    date = addDaysIso(baseIso, 1);
  } else if (/\btonight\b|\btoday\b/.test(lower)) {
    date = baseIso;
  } else if (/\bnext\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(lower)) {
    const names = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const match = lower.match(
      /\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/
    );
    if (match) {
      const targetDay = names.indexOf(match[1]);
      const diff = (targetDay - baseDate.getDay() + 7) % 7 || 7;
      date = addDaysIso(baseIso, diff);
    }
  } else {
    const isoMatch = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (isoMatch) {
      date = isoMatch[1];
    } else {
      const monthNames = [
        'jan',
        'feb',
        'mar',
        'apr',
        'may',
        'jun',
        'jul',
        'aug',
        'sep',
        'oct',
        'nov',
        'dec',
      ];
      const dmMatch = lower.match(
        /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/
      );
      if (dmMatch) {
        const day = Math.min(31, Math.max(1, Number(dmMatch[1])));
        const monthIdx = monthNames.indexOf(dmMatch[2]);
        if (monthIdx >= 0) {
          const year = baseDate.getFullYear();
          date = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
      }
    }
  }

  let time: string | undefined;
  let hasExplicitClockTime = false;
  const timeMatch12 = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  const timeMatch24 = raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (timeMatch12) {
    let h = Number(timeMatch12[1]);
    const m = Number(timeMatch12[2] ?? '0');
    if (timeMatch12[3] === 'pm' && h < 12) h += 12;
    if (timeMatch12[3] === 'am' && h === 12) h = 0;
    time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    hasExplicitClockTime = true;
  } else if (timeMatch24) {
    time = `${String(Number(timeMatch24[1])).padStart(2, '0')}:${timeMatch24[2]}`;
    hasExplicitClockTime = true;
  } else if (/\btonight\b|\bevening\b/.test(lower)) {
    time = '20:30';
  } else if (/\bmorning\b/.test(lower)) {
    time = '09:30';
  }

  return { date, time, hasExplicitClockTime };
}

// ============================================================
// GLOBAL AI SYSTEM CONTEXT BUILDER (CROSS-ZONE, NO UI FILTER)
// ============================================================

export function buildAiSystemContext(
  state: CadenceState,
  now = new Date()
): SystemContext {
  const todayIso = toLocalIsoDate(now);
  const horizonEndIso = addDaysIso(todayIso, 2);
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const dayOfWeek = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
  }).format(now);

  const activeZone: Zone = state.activeZone ?? 'Work';
  const currentEnergyMode: SystemContext['currentEnergyMode'] =
    state.burnout.recoveryModeActive
      ? 'Recovery Mode'
      : state.energyCheckIn.score >= 8
        ? 'High Focus'
        : 'Normal';

  const projectMap = new Map(state.projects.map((p) => [p.id, p]));

  const allUpcomingEvents: SystemContextEvent[] = state.calendarReminders
    .filter((r) => r.date >= todayIso && r.date <= horizonEndIso)
    .map((r) => {
      const startMins = parseTimeToMinutes(r.time) ?? 9 * 60;
      const endMins = parseTimeToMinutes(r.endTime) ?? startMins + 60;
      return {
        id: r.id,
        title: r.title,
        date: r.date,
        time: r.time || '09:00',
        endTime: r.endTime || minutesToHHMM(endMins),
        zone: resolveReminderZone(r),
        projectTag: r.projectTag,
        category: r.category,
        location: r.location,
      };
    })
    .filter((ev) => {
      if (ev.date > todayIso) return true;
      const endM =
        parseTimeToMinutes(ev.endTime) ??
        (parseTimeToMinutes(ev.time) ?? 0) + 60;
      return endM >= currentMins;
    })
    .sort((a, b) =>
      a.date === b.date
        ? a.time.localeCompare(b.time)
        : a.date.localeCompare(b.date)
    );

  // Compute free window before next cross-zone calendar event today
  const nextTodayEvent = allUpcomingEvents.find((ev) => {
    if (ev.date !== todayIso) return false;
    const startM = parseTimeToMinutes(ev.time) ?? 0;
    return startM > currentMins;
  });

  const nextEventCrossZone = nextTodayEvent ?? allUpcomingEvents[0] ?? null;
  const freeWindowBeforeNextEventMinutes = nextTodayEvent
    ? Math.max(
        0,
        (parseTimeToMinutes(nextTodayEvent.time) ?? currentMins) - currentMins
      )
    : null;

  const allPendingTasks: SystemContextTask[] = state.tasks
    .filter((t) => t.status === 'Todo')
    .map((t) => {
      const proj = projectMap.get(t.projectId);
      const zone = resolveTaskZone(t, projectMap);
      const dur = resolveTaskDurationMins(t);
      return {
        id: t.id,
        title: t.title,
        projectId: t.projectId,
        projectName: proj?.name ?? 'General',
        zone,
        projectTag:
          t.projectTag ??
          proj?.projectTag ??
          (proj && resolveProjectZone(proj) === 'Projects'
            ? proj.name
            : undefined),
        energyRequired: resolveTaskEnergyRequired(t),
        energy: t.energy,
        priority: t.priority ?? 'Medium',
        durationMinutes: dur,
        durationMins: dur,
        status: t.status,
        dueDate: t.dueDate,
        snoozeCount: t.snoozeCount ?? 0,
        lastSnoozedAt: t.lastSnoozedAt,
        scheduledEventId: t.scheduledEventId,
        scheduledSlot: t.scheduledSlot,
        delegationStatus: t.delegationStatus ?? 'Actionable',
        assignee: t.assignee ?? 'Me',
        deferredToSunday: t.deferredToSunday,
        starredForWeek: t.starredForWeek,
      };
    });

  const officeStart = state.settings.officeStart || '09:00';
  const officeEnd = state.settings.officeEnd || '18:00';
  const lunchStart = state.settings.lunchStart || '13:00';
  const lunchEnd = state.settings.lunchEnd || '13:45';
  const sleepCutoff = state.settings.sleepCutoff || '23:00';
  const officeStartMins = parseTimeToMinutes(officeStart) ?? 9 * 60;
  const officeEndMins = parseTimeToMinutes(officeEnd) ?? 18 * 60;
  const sleepCutoffMins = parseTimeToMinutes(sleepCutoff) ?? 23 * 60;
  const isWithinOfficeHours =
    currentMins >= officeStartMins && currentMins < officeEndMins;
  const isPastSleepCutoff = currentMins >= sleepCutoffMins;

  return {
    currentTime,
    dayOfWeek,
    todayIso,
    activeZone,
    currentEnergyMode,
    energyScore: state.energyCheckIn.score,
    officeStart,
    officeEnd,
    lunchStart,
    lunchEnd,
    sleepCutoff,
    isWithinOfficeHours,
    isPastSleepCutoff,
    allUpcomingEvents,
    allPendingTasks,
    freeWindowBeforeNextEventMinutes,
    nextEventCrossZone,
  };
}

// ============================================================
// AUTO-ROUTING NATURAL LANGUAGE CLASSIFIER (CROSS-ZONE)
// ============================================================

export function classifyCaptureCrossZone(
  raw: string,
  state: CadenceState,
  now = new Date()
): CrossZoneCaptureClassification | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const { date, time, hasExplicitClockTime } = parseFriendlyDateAndTime(
    trimmed,
    now
  );

  // Duration detection
  let durationMinutes = 25;
  const hourMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  const minMatch = lower.match(/\b(\d+)\s*(?:m|min|mins|minute|minutes)\b/);
  if (hourMatch) {
    durationMinutes = Math.max(15, Math.round(Number(hourMatch[1]) * 60));
  } else if (minMatch) {
    durationMinutes = Math.max(5, Number(minMatch[1]));
  }

  // Energy inference
  let energyRequired: EnergyRequired = 'Quick Admin';
  if (
    durationMinutes >= 90 ||
    /\b(build|architect|deep|design|refactor|code|schema|write spec|landing page)\b/.test(
      lower
    )
  ) {
    energyRequired = 'Deep Focus';
    if (!hourMatch && !minMatch) durationMinutes = 90;
  } else if (
    durationMinutes <= 20 ||
    /\b(buy|call|pay|check|email|reply|book|ping|grocer|milk|order|remind)\b/.test(
      lower
    )
  ) {
    energyRequired = 'Recovery';
    if (!hourMatch && !minMatch) durationMinutes = 15;
  }

  // Zone classification across all 3 zones (completely ignores activeZone)
  const resolvedProj = resolveProjectEntity(trimmed, state.projects);
  const projectTag =
    resolvedProj.matched?.name ?? inferProjectTagFromText(trimmed, state.projects);
  const isProjectsCue =
    Boolean(resolvedProj.matched && resolveProjectZone(resolvedProj.matched) === 'Projects') ||
    Boolean(projectTag) ||
    /\b(startup|readymadefiles|expertcivil|expert civil|livfloor|importerr|jypto|seo|saas|domain|hosting|landing|freelance|dealer|template|mvp|client|webhook)\b/.test(
      lower
    );
  const isWorkCue =
    /\b(office|sla|vendor|warehouse|manager|vp|team sync|po audit|stakeholder|work|career|boss|shift|quarterly)\b/.test(
      lower
    );
  const isPersonalCue =
    /\b(wife|spouse|abha|mom|dad|family|dinner|date|movie|watch|rent|tenant|painter|repair|grocer|milk|travel|flight|hotel|plot|birthday|anniversary|doctor|dentist|home|garden|wedding)\b/.test(
      lower
    );

  let zone: Zone = state.activeZone ?? 'Work';
  if (resolvedProj.matched) zone = resolveProjectZone(resolvedProj.matched);
  else if (isProjectsCue) zone = 'Projects';
  else if (isPersonalCue) zone = 'Personal';
  else if (isWorkCue) zone = 'Work';

  // Pick exact matched project FIRST (even if Parked!), never silently fallback away from named project
  const zoneProjects = state.projects.filter(
    (p) => resolveProjectZone(p) === zone && p.status !== 'Parked'
  );
  const matchedProj =
    resolvedProj.matched ||
    (projectTag &&
      state.projects.find(
        (p) =>
          p.name.toLowerCase() === projectTag.toLowerCase() ||
          p.projectTag?.toLowerCase() === projectTag.toLowerCase()
      )) ||
    zoneProjects[0] ||
    state.projects.find((p) => resolveProjectZone(p) === zone) ||
    state.projects[0];

  // Amount / currency extraction
  const moneyMatch = trimmed.match(
    /(?:₹|\$|€|rs\.?\s*|inr\s*)(\d[\d,]*)/i
  ) ?? trimmed.match(/\b(\d[\d,]*)\s*(?:rs|inr|rupees|dollars)\b/i);

  if (moneyMatch) {
    const amount = Number(moneyMatch[1].replace(/,/g, '')) || 0;
    const isIncome = /\b(received|salary|income|dividend|rent in|payout|revenue|earned)\b/.test(
      lower
    );
    const bucket: FinanceBucket =
      zone === 'Projects'
        ? 'Startup'
        : /\b(wife|abha|spouse|family|joint|household|rent|grocery|dinner|plot)\b/.test(
              lower
            )
          ? 'Joint'
          : 'Personal';
    const cleanTitle =
      trimmed
        .replace(/(?:₹|\$|€|rs\.?\s*|inr\s*)\d[\d,]*/gi, '')
        .replace(/\s+/g, ' ')
        .trim() || 'Logged entry';

    return {
      kind: 'finance',
      zone: zone === 'Projects' ? 'Projects' : 'Personal',
      projectTag,
      energyRequired: 'Recovery',
      energy: 'Low Admin',
      durationMinutes: 10,
      title: cleanTitle,
      extractedDate: date,
      amount,
      txType: isIncome ? 'Income' : 'Expense',
      bucket,
      confirmationText: `Saved to ${zone === 'Projects' ? 'Projects' : 'Personal'} (${bucket} Money)`,
    };
  }

  // Watchlist / Movies
  const movieMatch = trimmed.match(/^(?:watch|movie|film)\s*[:-]?\s*(.+)$/i);
  if (movieMatch) {
    return {
      kind: 'space-movies',
      zone: 'Personal',
      energyRequired: 'Recovery',
      energy: 'Low Admin',
      durationMinutes: 15,
      title: movieMatch[1].trim(),
      extractedDate: date,
      confirmationText: 'Saved to Personal (Wishlist & Movies)',
    };
  }

  // Home / Tenants / Repairs
  if (/\b(painter|tenant|rent|repair|plumber|electrician|painting|contractor)\b/.test(lower)) {
    return {
      kind: 'space-home',
      zone: 'Personal',
      energyRequired: 'Recovery',
      energy: 'Low Admin',
      durationMinutes: 20,
      title: trimmed,
      extractedDate: date,
      confirmationText: 'Saved to Personal (Home & Tenants)',
    };
  }

  // Birthdays / Anniversaries / Renewals -> Upcoming 30d
  if (/\b(birthday|bday|anniversary|renewal|renew)\b/.test(lower)) {
    const eventKind: UpcomingEvent['kind'] = /\banniversary\b/.test(lower)
      ? 'Anniversary'
      : /\brenew|renewal\b/.test(lower)
        ? 'Renewal'
        : 'Birthday';
    return {
      kind: 'upcoming',
      zone: eventKind === 'Renewal' && isProjectsCue ? 'Projects' : 'Personal',
      projectTag,
      energyRequired: 'Recovery',
      energy: 'Low Admin',
      durationMinutes: 10,
      title: trimmed,
      extractedDate: date,
      eventKind,
      confirmationText: `Saved to ${
        eventKind === 'Renewal' && isProjectsCue ? 'Projects' : 'Personal'
      } Reminders`,
    };
  }

  // Explicit Note
  const noteMatch = trimmed.match(
    /^(?:office\s+note|work\s+note|project\s+note|startup\s+note|personal\s+note|note)\s*[:-]\s*(.+)$/i
  );
  if (noteMatch) {
    const noteScope: NoteScope =
      zone === 'Work'
        ? 'Office'
        : zone === 'Projects'
          ? 'Startup'
          : 'Personal';
    return {
      kind: 'note',
      zone,
      projectTag,
      energyRequired,
      energy: energyRequiredToLevel(energyRequired),
      durationMinutes,
      title: noteMatch[1].trim(),
      extractedDate: date,
      noteScope,
      confirmationText: `Saved to ${zone} Notes`,
    };
  }

  // Explicit Calendar Event (when an explicit clock time or meeting keyword appears)
  if (
    hasExplicitClockTime ||
    /\b(meet|meeting|call with|sync with|appointment|date night|doctor)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'event',
      zone,
      projectTag,
      energyRequired,
      energy: energyRequiredToLevel(energyRequired),
      durationMinutes: durationMinutes === 25 ? 60 : durationMinutes,
      title: trimmed,
      extractedDate: date,
      extractedTime: time ?? '10:00',
      confirmationText: `Scheduled in ${zone} Calendar (${date} ${time ?? '10:00'})`,
    };
  }

  // Default: Task routed cleanly to inferred Zone
  return {
    kind: 'task',
    zone,
    projectTag,
    energyRequired,
    energy: energyRequiredToLevel(energyRequired),
    durationMinutes,
    title: trimmed,
    extractedDate: date,
    targetProjectId: matchedProj?.id,
    confirmationText: `Added to ${zone}${projectTag ? ` · ${projectTag}` : ''}`,
  };
}

// ============================================================
// "WHAT SHOULD I CONSIDER FIRST?" PRIORITIZATION ENGINE
// ============================================================

export function findBestSlotForTask(
  durationMins: number,
  sysCtx: SystemContext,
  bufferMinutes = 10,
  targetZone?: Zone
): {
  date: string;
  time: string;
  endTime: string;
  fitsToday: boolean;
  isTomorrow: boolean;
} {
  const safeDur = Math.max(15, durationMins || 30);
  const todayIso = sysCtx.todayIso;
  const tomorrowIso = addDaysIso(todayIso, 1);
  const nowMins = parseTimeToMinutes(sysCtx.currentTime) ?? 9 * 60;
  const officeStartMins = parseTimeToMinutes(sysCtx.officeStart) ?? 9 * 60;
  const officeEndMins = parseTimeToMinutes(sysCtx.officeEnd) ?? 18 * 60;
  const lunchStartMins = parseTimeToMinutes(sysCtx.lunchStart) ?? 13 * 60;
  const lunchEndMins = parseTimeToMinutes(sysCtx.lunchEnd) ?? 13 * 60 + 45;
  const sleepCutoffMins = parseTimeToMinutes(sysCtx.sleepCutoff) ?? 23 * 60;

  const isWorkTask = targetZone === 'Work';
  const dayStartBoundary = isWorkTask ? officeStartMins : 8 * 60;
  const dayEndBoundary = isWorkTask
    ? Math.min(officeEndMins, sleepCutoffMins)
    : sleepCutoffMins;

  // Snap forward to next 15m increment cleanly inside allowed window
  const startFloor = Math.max(
    dayStartBoundary,
    Math.ceil((nowMins + 5) / 15) * 15
  );

  const checkDay = (
    dateIso: string,
    earliestStartMins: number,
    latestEndMins: number
  ): { time: string; endTime: string } | null => {
    if (earliestStartMins + safeDur > latestEndMins) return null;
    const dayBlocks = sysCtx.allUpcomingEvents
      .filter((ev) => ev.date === dateIso)
      .map((ev) => ({
        start: parseTimeToMinutes(ev.time) ?? 9 * 60,
        end:
          parseTimeToMinutes(ev.endTime) ??
          (parseTimeToMinutes(ev.time) ?? 9 * 60) + 60,
      }));

    if (isWorkTask) {
      dayBlocks.push({ start: lunchStartMins, end: lunchEndMins });
    }
    dayBlocks.sort((a, b) => a.start - b.start);

    for (
      let cand = earliestStartMins;
      cand + safeDur <= latestEndMins;
      cand += 15
    ) {
      const candEnd = cand + safeDur;
      const conflicts = dayBlocks.some(
        (b) => cand < b.end + bufferMinutes && candEnd + bufferMinutes > b.start
      );
      if (!conflicts) {
        return {
          time: minutesToHHMM(cand),
          endTime: minutesToHHMM(candEnd),
        };
      }
    }
    return null;
  };

  if (!sysCtx.isPastSleepCutoff && !(isWorkTask && !sysCtx.isWithinOfficeHours)) {
    const todaySlot = checkDay(todayIso, startFloor, dayEndBoundary);
    if (todaySlot) {
      return {
        date: todayIso,
        ...todaySlot,
        fitsToday: true,
        isTomorrow: false,
      };
    }
  }

  const tomorrowFloor = isWorkTask ? officeStartMins : 9 * 60;
  const tomorrowSlot = checkDay(tomorrowIso, tomorrowFloor, dayEndBoundary);
  if (tomorrowSlot) {
    return {
      date: tomorrowIso,
      ...tomorrowSlot,
      fitsToday: false,
      isTomorrow: true,
    };
  }
  return {
    date: tomorrowIso,
    time: minutesToHHMM(tomorrowFloor),
    endTime: minutesToHHMM(tomorrowFloor + safeDur),
    fitsToday: false,
    isTomorrow: true,
  };
}

export const SNOOZE_COOLDOWN_MS = 2 * 3600 * 1000; // 2 hours

export function isTaskSnoozedRecently(
  task: Pick<SystemContextTask, 'lastSnoozedAt'>,
  nowMs = Date.now()
): boolean {
  if (!task.lastSnoozedAt) return false;
  const parsed = Date.parse(task.lastSnoozedAt);
  if (Number.isNaN(parsed)) return false;
  const diff = nowMs - parsed;
  return diff >= 0 && diff < SNOOZE_COOLDOWN_MS;
}

export function analyzeConsiderFirst(
  sysCtx: SystemContext,
  options?: {
    strictZone?: Zone;
    anonymizeCrossZoneEvents?: boolean;
    includeSnoozed?: boolean;
    includeAfterHours?: boolean;
  }
): ConsiderFirstRecommendation[] {
  if (sysCtx.isPastSleepCutoff && !options?.includeAfterHours) {
    return [];
  }
  const isRecovery = sysCtx.currentEnergyMode === 'Recovery Mode';
  const nowMs = Date.now();
  const isTaskAllowedNow = (zone: Zone) => {
    if (options?.includeAfterHours) return true;
    if (zone === 'Work' && !sysCtx.isWithinOfficeHours) return false;
    return true;
  };

  const actionable = sysCtx.allPendingTasks.filter((t) => {
    if (options?.strictZone && t.zone !== options.strictZone) return false;
    if (!isTaskAllowedNow(t.zone)) return false;
    if (isRecovery && t.energyRequired === 'Deep Focus') return false;
    if (!options?.includeSnoozed && isTaskSnoozedRecently(t, nowMs)) return false;
    return (
      t.assignee === 'Me' &&
      t.delegationStatus === 'Actionable' &&
      !t.deferredToSunday
    );
  });
  const pool =
    actionable.length > 0
      ? actionable
      : sysCtx.allPendingTasks.filter((t) => {
          if (options?.strictZone && t.zone !== options.strictZone) return false;
          if (!isTaskAllowedNow(t.zone)) return false;
          if (isRecovery && t.energyRequired === 'Deep Focus') return false;
          if (!options?.includeSnoozed && isTaskSnoozedRecently(t, nowMs)) {
            return false;
          }
          return t.assignee === 'Me' && !t.deferredToSunday;
        });

  const todayIso = sysCtx.todayIso;
  const tomorrowIso = addDaysIso(todayIso, 1);
  const freeMin = sysCtx.freeWindowBeforeNextEventMinutes;
  const usableWindow = freeMin !== null ? Math.max(0, freeMin - 10) : null; // preserve 10m transition buffer

  const scored: ConsiderFirstRecommendation[] = pool.map((task) => {
    let score = 0;
    const reasons: string[] = [];

    // 1. Cross-zone urgency & deadline
    if (task.dueDate) {
      if (task.dueDate < todayIso) {
        score += 45;
        reasons.push('overdue deadline');
      } else if (task.dueDate === todayIso) {
        score += 38;
        reasons.push('due today');
      } else if (task.dueDate === tomorrowIso) {
        score += 22;
        reasons.push('due tomorrow');
      }
    }

    if (task.priority === 'Urgent') {
      score += 28;
      reasons.push('Urgent priority');
    } else if (task.priority === 'High') {
      score += 16;
      reasons.push('High priority');
    }

    if (task.starredForWeek) {
      score += 8;
    }
    const snoozedMsAgo = task.lastSnoozedAt
      ? Date.now() - Date.parse(task.lastSnoozedAt)
      : Number.POSITIVE_INFINITY;
    if (Number.isFinite(snoozedMsAgo) && snoozedMsAgo < 4 * 3600 * 1000) {
      // Recently snoozed items step back behind fresh items, newest snooze lowest
      score -= 150 + Math.max(0, 10 - snoozedMsAgo / 600000);
    } else if (task.snoozeCount >= 2) {
      score += 10;
      reasons.push(`snoozed ${task.snoozeCount}x`);
    }

    // 2. Energy alignment
    if (isRecovery) {
      if (task.energyRequired === 'Recovery' && task.durationMins <= 20) {
        score += 34;
        reasons.push(`fits Recovery Mode (${task.durationMins}m)`);
      } else if (task.durationMins > 30) {
        score -= 35;
      }
    } else if (sysCtx.currentEnergyMode === 'High Focus') {
      if (task.energyRequired === 'Deep Focus') {
        score += 26;
        reasons.push('high-leverage Deep Focus match');
      } else if (task.energyRequired === 'Quick Admin') {
        score += 10;
      }
    } else {
      if (task.energyRequired === 'Quick Admin') {
        score += 14;
        reasons.push('fits steady energy');
      } else if (task.energyRequired === 'Recovery') {
        score += 12;
        reasons.push('quick win');
      }
    }

    // 3. Free window before next cross-zone calendar block
    let fitsFreeWindow = true;
    if (usableWindow !== null) {
      if (task.durationMins <= usableWindow) {
        score += 24;
        if (sysCtx.nextEventCrossZone) {
          const isSameZoneEvent =
            !options?.anonymizeCrossZoneEvents ||
            sysCtx.nextEventCrossZone.zone ===
              (options?.strictZone ?? sysCtx.activeZone);
          reasons.push(
            isSameZoneEvent
              ? `fits the ${freeMin}m gap before "${sysCtx.nextEventCrossZone.title}"`
              : `fits your ${freeMin}m free window before next blocked time`
          );
        }
      } else {
        fitsFreeWindow = false;
        score -= 22;
      }
    }

    // 4. Mild bias toward activeZone unless an urgent cross-zone item outweighs it
    if (task.zone === sysCtx.activeZone) {
      score += 10;
    }

    const recommendedSlot = findBestSlotForTask(
      task.durationMins,
      sysCtx,
      10,
      task.zone
    );

    const whyText =
      reasons.length > 0
        ? `[${task.zone}${task.projectTag ? ` · ${task.projectTag}` : ''}] ${reasons.slice(0, 3).join(', ')}.`
        : `[${task.zone}] Best ${task.durationMins}m fit for ${sysCtx.currentEnergyMode}.`;

    return {
      task,
      score,
      fitsFreeWindow,
      why: whyText,
      recommendedSlot,
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

// ============================================================
// CROSS-ZONE CONFLICT & TRANSITION BUFFER PROTECTION
// ============================================================

export function checkScheduleConflictsAndBuffers(
  date: string,
  startTime: string,
  durationMinutes: number,
  reminders: CalendarReminder[],
  bufferMinutes = 10,
  excludeReminderId?: string
): ScheduleConflictReport {
  const newStart = parseTimeToMinutes(startTime) ?? 9 * 60;
  const newEnd = newStart + Math.max(15, durationMinutes);

  const sameDayEvents = reminders
    .filter((r) => r.date === date && r.id !== excludeReminderId)
    .map((r) => {
      const s = parseTimeToMinutes(r.time) ?? 9 * 60;
      const e = parseTimeToMinutes(r.endTime) ?? s + 60;
      return { reminder: r, start: s, end: e, zone: resolveReminderZone(r) };
    })
    .sort((a, b) => a.start - b.start);

  const conflicts: ScheduleConflictItem[] = [];

  for (const item of sameDayEvents) {
    const overlaps = newStart < item.end && newEnd > item.start;
    if (overlaps) {
      conflicts.push({
        event: item.reminder,
        zone: item.zone,
        type: 'overlap',
        gapMinutes: 0,
      });
      continue;
    }
    const gapBefore = item.start - newEnd;
    const gapAfter = newStart - item.end;
    if (gapBefore >= 0 && gapBefore < bufferMinutes) {
      conflicts.push({
        event: item.reminder,
        zone: item.zone,
        type: 'buffer',
        gapMinutes: gapBefore,
      });
    } else if (gapAfter >= 0 && gapAfter < bufferMinutes) {
      conflicts.push({
        event: item.reminder,
        zone: item.zone,
        type: 'buffer',
        gapMinutes: gapAfter,
      });
    }
  }

  let suggestedNextSlot: ScheduleConflictReport['suggestedNextSlot'];
  if (conflicts.length > 0) {
    let candidateStart = newStart;
    for (let step = 0; step < 32; step++) {
      const candidateEnd = candidateStart + durationMinutes;
      const bad = sameDayEvents.some(
        (ev) =>
          candidateStart < ev.end + bufferMinutes &&
          candidateEnd + bufferMinutes > ev.start
      );
      if (!bad && candidateEnd <= 22 * 60 + 30) {
        suggestedNextSlot = {
          date,
          time: minutesToHHMM(candidateStart),
          endTime: minutesToHHMM(candidateEnd),
        };
        break;
      }
      candidateStart += 15;
    }
  }

  const summary =
    conflicts.length === 0
      ? `Clear on ${date} (${formatTimeRange12h(startTime, minutesToHHMM(newEnd))}) with ${bufferMinutes}m transition buffer.`
      : `Detected ${conflicts.length} cross-zone overlap/buffer conflict(s) on ${date} (e.g. "${conflicts[0].event.title}" in ${conflicts[0].zone}).${
          suggestedNextSlot
            ? ` Next clean slot with ${bufferMinutes}m buffer: ${formatTimeRange12h(suggestedNextSlot.time, suggestedNextSlot.endTime)}.`
            : ''
        }`;

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
    suggestedNextSlot,
    summary,
  };
}

// ============================================================
// WORK OVERRUN -> SHIFT PROJECTS / PERSONAL PLAN
// ============================================================

export function planWorkOverrunShift(
  overrunMinutes: number,
  state: CadenceState,
  now = new Date()
): WorkOverrunShiftPlan {
  const todayIso = toLocalIsoDate(now);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const cutoffMins = currentMins + overrunMinutes + 10; // overrun + 10m transition buffer

  const impactedEvents: WorkOverrunShiftPlan['impactedEvents'] = [];

  for (const r of state.calendarReminders) {
    if (r.date !== todayIso) continue;
    const z = resolveReminderZone(r);
    if (z === 'Work') continue;
    const s = parseTimeToMinutes(r.time);
    if (s === null) continue;
    const e = parseTimeToMinutes(r.endTime) ?? s + 60;
    if (s >= currentMins - 30 && s < cutoffMins) {
      const shiftAmt = Math.max(overrunMinutes, cutoffMins - s);
      impactedEvents.push({
        reminder: r,
        zone: z,
        oldStart: r.time,
        oldEnd: minutesToHHMM(e),
        newStart: minutesToHHMM(s + shiftAmt),
        newEnd: minutesToHHMM(e + shiftAmt),
      });
    }
  }

  const sysCtx = buildAiSystemContext(state, now);
  const impactedTasks = sysCtx.allPendingTasks
    .filter(
      (t) =>
        (t.zone === 'Projects' || t.zone === 'Personal') &&
        t.assignee === 'Me' &&
        !t.deferredToSunday &&
        (t.energyRequired === 'Deep Focus' || t.durationMins >= 45)
    )
    .slice(0, 3);

  const summary =
    impactedEvents.length === 0 && impactedTasks.length === 0
      ? `Work overrun (+${overrunMinutes}m) does not collide with remaining Projects or Personal blocks today.`
      : `Work +${overrunMinutes}m overrun affects ${impactedEvents.length} event(s) and ${impactedTasks.length} heavy Projects/Personal task(s).`;

  return {
    overrunMinutes,
    impactedEvents,
    impactedTasks,
    summary,
  };
}

// ============================================================
// SILENT PATTERN & LOAD ANALYSIS
// ============================================================

export function analyzeSilentPatterns(
  state: CadenceState,
  sysCtx: SystemContext
): SilentPatternInsight[] {
  const insights: SilentPatternInsight[] = [];

  // 1. Overdue bottlenecks
  const overdue = sysCtx.allPendingTasks.filter(
    (t) => t.dueDate && t.dueDate < sysCtx.todayIso && t.assignee === 'Me'
  );
  if (overdue.length > 0) {
    const first = overdue[0];
    insights.push({
      id: `pat-overdue-${first.id}`,
      severity: 'warning',
      zone: first.zone,
      title: `${overdue.length} overdue bottleneck task${overdue.length > 1 ? 's' : ''}`,
      detail: `"${first.title}" (${first.zone}) passed its due date (${first.dueDate}).`,
      actionKind: 'reprioritize',
      targetTaskId: first.id,
      suggestedActionLabel: 'Prioritize Urgent',
    });
  }

  // 2. Repeatedly snoozed tasks
  const snoozed = sysCtx.allPendingTasks.filter((t) => t.snoozeCount >= 2);
  if (snoozed.length > 0) {
    const topSnoozed = [...snoozed].sort(
      (a, b) => b.snoozeCount - a.snoozeCount
    )[0];
    insights.push({
      id: `pat-snooze-${topSnoozed.id}`,
      severity: 'warning',
      zone: topSnoozed.zone,
      title: `Repeatedly snoozed (${topSnoozed.snoozeCount}x)`,
      detail: `"${topSnoozed.title}" in ${topSnoozed.zone} keeps slipping. Either drop it or defer cleanly to Sunday.`,
      actionKind: 'defer',
      targetTaskId: topSnoozed.id,
      suggestedActionLabel: 'Defer to Sunday',
    });
  }

  // 3. Zone spillover into Personal recovery hours (past 21:30 or overlapping sleep cutoff)
  const sleepMins = parseTimeToMinutes(state.settings.sleepCutoff) ?? 23 * 60;
  const lateProjects = state.calendarReminders.filter((r) => {
    if (r.date < sysCtx.todayIso) return false;
    const z = resolveReminderZone(r);
    if (z === 'Personal') return false;
    const endM =
      parseTimeToMinutes(r.endTime) ?? (parseTimeToMinutes(r.time) ?? 0) + 60;
    return endM >= sleepMins - 60;
  });
  if (lateProjects.length > 0) {
    const ev = lateProjects[0];
    insights.push({
      id: `pat-spillover-${ev.id}`,
      severity: 'warning',
      zone: resolveReminderZone(ev),
      title: 'Zone spillover into evening recovery',
      detail: `"${ev.title}" (${ev.date} ending ${formatTime12h(ev.endTime ?? ev.time)}) runs into your Personal wind-down window before ${formatTime12h(state.settings.sleepCutoff)}.`,
      actionKind: 'shift',
      suggestedActionLabel: 'Trim / Shift Earlier',
    });
  }

  // 4. Active Projects load balance (> 3 focus projects)
  const activeProjectsCount = state.projects.filter(
    (p) => p.status === 'Active' && resolveProjectZone(p) === 'Projects'
  ).length;
  if (activeProjectsCount >= 3 && sysCtx.currentEnergyMode === 'Recovery Mode') {
    insights.push({
      id: 'pat-load-balance',
      severity: 'info',
      zone: 'Projects',
      title: 'High side-project load during Recovery Mode',
      detail: `${activeProjectsCount} active projects running while energy is low. Consider pausing non-urgent items until Sunday.`,
      actionKind: 'defer',
      suggestedActionLabel: 'Review Projects',
    });
  }

  return insights;
}

export interface ProactiveSignal {
  id: string;
  kind:
    | 'upcoming_event'
    | 'finished_event'
    | 'due_task'
    | 'bill_due'
    | 'ritual_pending'
    | 'birthday_soon'
    | 'doc_expiry';
  urgency: 'urgent' | 'soon' | 'info';
  title: string;
  detail: string;
  actionLabel: string;
  promptOnTap: string;
  targetView: ViewId;
  focusTarget?: {
    kind: 'task' | 'event' | 'project' | 'note';
    id?: string;
    title?: string;
    date?: string;
  };
  completeTaskId?: string;
}

export function computeProactiveSignals(
  state: CadenceState,
  now = new Date()
): ProactiveSignal[] {
  const signals: ProactiveSignal[] = [];
  const todayIso = toLocalIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // 1. Upcoming events/meetings within next 120 minutes, or recently ended today
  const todaysEvents = state.calendarReminders
    .filter((r) => r.date === todayIso)
    .map((r) => {
      const startM = parseTimeToMinutes(r.time) ?? 9 * 60;
      const endM = parseTimeToMinutes(r.endTime) ?? startM + 60;
      return { r, startM, endM };
    })
    .sort((a, b) => a.startM - b.startM);

  for (const { r, startM, endM } of todaysEvents) {
    const minsUntil = startM - nowMinutes;
    const minsSinceEnd = nowMinutes - endM;
    if (minsUntil >= 0 && minsUntil <= 120) {
      signals.push({
        id: `sig-up-${r.id}`,
        kind: 'upcoming_event',
        urgency: minsUntil <= 30 ? 'urgent' : 'soon',
        title:
          minsUntil === 0
            ? `Starting now: ${r.title}`
            : `In ${minsUntil}m: ${r.title}`,
        detail: `${formatTime12h(r.time)} · Prep agenda or open event`,
        actionLabel: 'Open Event',
        promptOnTap: `Prep agenda & checklist for "${r.title}" at ${formatTime12h(r.time)}`,
        targetView: 'calendar',
        focusTarget: { kind: 'event', id: r.id, title: r.title, date: r.date },
      });
    } else if (minsSinceEnd >= 0 && minsSinceEnd <= 180) {
      signals.push({
        id: `sig-fin-${r.id}`,
        kind: 'finished_event',
        urgency: 'info',
        title: `Finished: ${r.title}?`,
        detail: `Ended at ${formatTime12h(r.endTime ?? r.time)} · Log outcome or follow-up?`,
        actionLabel: 'Review',
        promptOnTap: `I just finished "${r.title}". Summarize follow-ups or create next task.`,
        targetView: 'calendar',
        focusTarget: { kind: 'event', id: r.id, title: r.title, date: r.date },
      });
    }
  }

  // 2. Top overdue or due-today task
  const openTasks = state.tasks.filter((t) => t.status === 'Todo');
  const urgentTask =
    openTasks.find((t) => t.dueDate && t.dueDate < todayIso) ??
    openTasks.find((t) => t.dueDate === todayIso && t.priority === 'Urgent') ??
    openTasks.find((t) => t.dueDate === todayIso);

  if (urgentTask) {
    const isOverdue = Boolean(urgentTask.dueDate && urgentTask.dueDate < todayIso);
    signals.push({
      id: `sig-task-${urgentTask.id}`,
      kind: 'due_task',
      urgency: isOverdue ? 'urgent' : 'soon',
      title: isOverdue
        ? `Overdue: ${urgentTask.title}`
        : `Due today: ${urgentTask.title}`,
      detail: `${urgentTask.durationMinutes}m · Want to mark complete or reschedule?`,
      actionLabel: 'Open Task',
      promptOnTap: `Should I complete or reschedule "${urgentTask.title}" today?`,
      targetView: 'dashboard',
      focusTarget: { kind: 'task', id: urgentTask.id, title: urgentTask.title },
      completeTaskId: urgentTask.id,
    });
  }

  // 3. Unpaid bills due within 5 days
  const todayDay = now.getDate();
  const dueSoonBills = state.bills.filter(
    (b) => !b.paidThisMonth && b.dueDay - todayDay >= -2 && b.dueDay - todayDay <= 5
  );
  if (dueSoonBills.length > 0) {
    const topBill = dueSoonBills[0];
    const totalBills = dueSoonBills.reduce((s, b) => s + b.amount, 0);
    signals.push({
      id: `sig-bill-${topBill.id}`,
      kind: 'bill_due',
      urgency: topBill.dueDay <= todayDay ? 'urgent' : 'soon',
      title: `${dueSoonBills.length} bill(s) due soon (₹${totalBills.toLocaleString('en-IN')})`,
      detail: `Next: ${topBill.title} on day ${topBill.dueDay}`,
      actionLabel: 'Open Finance',
      promptOnTap: `Mark "${topBill.title}" bill paid or review upcoming bills`,
      targetView: 'finance',
    });
  }

  // 4. Pending Monthly Rituals (Standing Instructions)
  const pendingRituals = state.standingInstructions.filter(
    (si) => !si.executedThisMonth
  );
  if (pendingRituals.length > 0 && now.getDate() <= 15) {
    const ritualSum = pendingRituals.reduce((s, r) => s + r.amount, 0);
    signals.push({
      id: 'sig-rituals',
      kind: 'ritual_pending',
      urgency: 'info',
      title: `${pendingRituals.length} monthly ritual(s) pending (₹${ritualSum.toLocaleString('en-IN')})`,
      detail: `Next: ${pendingRituals[0].title}`,
      actionLabel: 'Run Rituals',
      promptOnTap: `Review and run my pending monthly rituals (${pendingRituals.length})`,
      targetView: 'finance',
    });
  }

  // 5. Birthdays / Events within next 7 days
  const soonBday = (state.birthdaysEvents ?? []).find((ev) => {
    const diffDays = Math.ceil(
      (new Date(`${ev.date}T00:00:00`).getTime() -
        new Date(`${todayIso}T00:00:00`).getTime()) /
        86400000
    );
    return diffDays >= 0 && diffDays <= 7;
  });
  if (soonBday) {
    signals.push({
      id: `sig-bday-${soonBday.id}`,
      kind: 'birthday_soon',
      urgency: 'soon',
      title: `Coming up: ${soonBday.name} (${soonBday.date})`,
      detail: soonBday.giftIdea
        ? `Gift: ${soonBday.giftIdea} · Budget ₹${soonBday.budgetAmount.toLocaleString('en-IN')}`
        : `Budget ₹${soonBday.budgetAmount.toLocaleString('en-IN')} · Status: ${soonBday.status}`,
      actionLabel: 'Plan Gift',
      promptOnTap: `Help me plan gift & reminder for "${soonBday.name}" on ${soonBday.date}`,
      targetView: 'life',
    });
  }

  return signals.slice(0, 5);
}

export function getDynamicSuggestedPrompts(
  state: CadenceState,
  currentView: ViewId,
  now = new Date()
): string[] {
  const todayIso = toLocalIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const nextEvent = state.calendarReminders
    .filter((r) => r.date === todayIso)
    .map((r) => ({ r, startM: parseTimeToMinutes(r.time) ?? 9 * 60 }))
    .filter((x) => x.startM >= nowMinutes - 15)
    .sort((a, b) => a.startM - b.startM)[0]?.r;

  const openTasks = state.tasks.filter((t) => t.status === 'Todo');
  const overdueCount = openTasks.filter(
    (t) => t.dueDate && t.dueDate < todayIso
  ).length;
  const activeProj = state.projects.find((p) => p.status === 'Active');
  const unpaidBills = state.bills.filter((b) => !b.paidThisMonth);
  const monthlyExpense = state.transactions
    .filter((t) => t.type === 'Expense')
    .reduce((s, t) => s + t.amount, 0);

  const prompts: string[] = [];

  if (nextEvent) {
    prompts.push(`Prep agenda for "${nextEvent.title}"`);
  }

  switch (currentView) {
    case 'calendar':
      prompts.push(
        'Check 48h conflicts & free slots',
        'Work ran late (+45m)',
        'Schedule 45m focus block today'
      );
      break;
    case 'finance':
      prompts.push(
        `Analyze ₹${monthlyExpense.toLocaleString('en-IN')} spending & savings rate`,
        unpaidBills.length > 0
          ? `Review ${unpaidBills.length} unpaid bills & monthly rituals`
          : 'Check Emergency Fund & investment allocation',
        'Give me my monthly finance report'
      );
      break;
    case 'startups':
    case 'career':
      if (activeProj) {
        prompts.push(`Review blockers & next milestone for ${activeProj.name}`);
      }
      prompts.push(
        overdueCount > 0
          ? `Clean up ${overdueCount} overdue tasks`
          : 'What should I consider first?',
        'Give me a Projects & velocity report'
      );
      break;
    case 'notes':
      prompts.push(
        'Turn my latest note into action tasks',
        'Summarize my pinned notes',
        'Give me my Executive Assistant Report'
      );
      break;
    case 'vault':
      prompts.push(
        'Check documents expiring in 30 days',
        'Summarize my stored document categories',
        'Open Finance to review linked bills'
      );
      break;
    default:
      prompts.push(
        'Give me my Executive Assistant Report',
        overdueCount > 0
          ? `Triage ${overdueCount} overdue tasks`
          : 'What should I consider first?',
        'Check 48h conflicts'
      );
      break;
  }

  return Array.from(new Set(prompts)).slice(0, 4);
}
