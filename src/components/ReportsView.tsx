import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  PILLAR_COLORS,
  type EnergyRequired,
  type FocusSessionLog,
  type Task,
} from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  extractYmd,
  isAnyDateInRange,
  toLocalYmd,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { formatTime12h } from '../utils/timeFormat';
import {
  collectProjectTagsForProjects,
  formatEnergyRequiredLabel,
  resolveTaskDurationMins,
  resolveTaskEnergyRequired,
  selectFocusLogsForZone,
  selectProjectsForZone,
  selectTasksForZone,
} from '../utils/zoneFirewall';
import { BrandLogo } from './BrandLogo';
import { DateRangeFilter } from './DateRangeFilter';
import { AlarmClockIcon, CheckIcon, SearchIcon } from './Icons';

interface ReportRowItem {
  id: string;
  taskId: string;
  title: string;
  projectId: string;
  projectName: string;
  projectTag?: string;
  pillarColor: string;
  energyRequired: EnergyRequired;
  effortLabel: string;
  estimatedMinutes: number;
  actualMinutes: number;
  varianceMinutes: number;
  onTime: boolean;
  dueDate?: string;
  completedAtIso: string;
  completedYmd: string;
  completedTime12h: string;
  hour24: number;
  editableTask: boolean;
}

function formatHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe}m`;
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

function formatHourSlot12h(hour24: number): string {
  return formatTime12h(`${String(hour24).padStart(2, '0')}:00`);
}

function formatShortHourLabel(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

function formatCompletedStamp(iso: string): {
  ymd: string;
  dateLabel: string;
  timeLabel: string;
  hour24: number;
} {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return {
      ymd: iso.slice(0, 10),
      dateLabel: iso.slice(0, 10),
      timeLabel: '—',
      hour24: 9,
    };
  }
  const ymd = toLocalYmd(parsed);
  const dateLabel = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return {
    ymd,
    dateLabel,
    timeLabel: formatTime12h(`${hh}:${mm}`),
    hour24: parsed.getHours(),
  };
}

export function ReportsView() {
  const { state, updateTask } = useCadence();
  const effectiveZone = state.partnerMode ? 'Personal' : state.activeZone;

  const [dateFilter, setDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('All');
  const [selectedProjectTag, setSelectedProjectTag] = useState<string>('All');
  const [timelinessFilter, setTimelinessFilter] = useState<
    'all' | 'on_time' | 'over_time'
  >('all');
  const [query, setQuery] = useState('');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [trendGranularity, setTrendGranularity] = useState<
    'daily' | 'weekly' | 'monthly'
  >('weekly');
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [anchorToday] = useState<Date>(() => new Date());
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingMinutes, setEditingMinutes] = useState<string>('');

  const zoneProjects = useMemo(
    () => selectProjectsForZone(state.projects, effectiveZone, state.partnerMode),
    [state.projects, effectiveZone, state.partnerMode]
  );

  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );

  const projectTags = useMemo(() => {
    if (effectiveZone !== 'Projects') return [];
    return collectProjectTagsForProjects(zoneProjects);
  }, [effectiveZone, zoneProjects]);

  const zoneTasks = useMemo(
    () =>
      selectTasksForZone(
        state.tasks,
        state.projects,
        effectiveZone,
        state.partnerMode
      ),
    [state.tasks, state.projects, effectiveZone, state.partnerMode]
  );

  const zoneLogs = useMemo(
    () =>
      selectFocusLogsForZone(
        state.focusLogs ?? [],
        state.projects,
        effectiveZone,
        state.partnerMode
      ),
    [state.focusLogs, state.projects, effectiveZone, state.partnerMode]
  );

  // Merge completed tasks and focusLogs so every completed task has authoritative timing rows
  const allRows = useMemo<ReportRowItem[]>(() => {
    const logsByTaskId = new Map<string, FocusSessionLog[]>();
    zoneLogs.forEach((log) => {
      const existing = logsByTaskId.get(log.taskId) ?? [];
      existing.push(log);
      logsByTaskId.set(log.taskId, existing);
    });

    const completedTasks = zoneTasks.filter(
      (t) => t.status === 'Completed' && Boolean(t.completedAt)
    );
    const seenTaskIds = new Set<string>();
    const rows: ReportRowItem[] = [];

    completedTasks.forEach((task: Task) => {
      seenTaskIds.add(task.id);
      const proj = projectMap.get(task.projectId);
      const est = resolveTaskDurationMins(task);
      const matchingLogs = logsByTaskId.get(task.id) ?? [];
      const logActualSum = matchingLogs.reduce(
        (acc, l) => acc + Math.max(0, l.actualMinutes),
        0
      );
      const actual = Math.max(
        1,
        Math.round(task.actualMinutes ?? (logActualSum > 0 ? logActualSum : est))
      );
      const completedAtIso = task.completedAt as string;
      const stamp = formatCompletedStamp(completedAtIso);
      const onTime =
        task.completedOnTime ??
        (actual <= est && (!task.dueDate || stamp.ymd <= task.dueDate));

      const energyReq = resolveTaskEnergyRequired(task);
      rows.push({
        id: `row-${task.id}`,
        taskId: task.id,
        title: task.title,
        projectId: task.projectId,
        projectName: proj?.name ?? task.projectTag ?? 'General',
        projectTag: task.projectTag ?? proj?.projectTag,
        pillarColor: proj ? PILLAR_COLORS[proj.pillar] : '#4F46E5',
        energyRequired: energyReq,
        effortLabel: formatEnergyRequiredLabel(energyReq),
        estimatedMinutes: est,
        actualMinutes: actual,
        varianceMinutes: actual - est,
        onTime,
        dueDate: task.dueDate,
        completedAtIso,
        completedYmd: stamp.ymd,
        completedTime12h: `${stamp.dateLabel} · ${stamp.timeLabel}`,
        hour24: stamp.hour24,
        editableTask: true,
      });
    });

    // Include standalone focusLogs whose task was removed or still Todo (partial session logged)
    zoneLogs.forEach((log) => {
      if (seenTaskIds.has(log.taskId)) return;
      const linkedTask = zoneTasks.find((t) => t.id === log.taskId);
      if (linkedTask && linkedTask.status === 'Deleted') return;
      const proj = projectMap.get(log.projectId);
      const stamp = formatCompletedStamp(log.endedAt);
      const energyReq = log.energyRequired ?? 'Recovery';
      rows.push({
        id: log.id,
        taskId: log.taskId,
        title: log.taskTitle,
        projectId: log.projectId,
        projectName: proj?.name ?? log.projectName ?? log.projectTag ?? 'General',
        projectTag: log.projectTag ?? proj?.projectTag,
        pillarColor: proj ? PILLAR_COLORS[proj.pillar] : '#4F46E5',
        energyRequired: energyReq,
        effortLabel: formatEnergyRequiredLabel(energyReq),
        estimatedMinutes: Math.max(1, log.estimatedMinutes),
        actualMinutes: Math.max(1, Math.round(log.actualMinutes)),
        varianceMinutes: Math.round(log.actualMinutes) - log.estimatedMinutes,
        onTime: log.onTime,
        completedAtIso: log.endedAt,
        completedYmd: stamp.ymd,
        completedTime12h: `${stamp.dateLabel} · ${stamp.timeLabel}`,
        hour24: stamp.hour24,
        editableTask: false,
      });
    });

    return rows.sort((a, b) =>
      b.completedAtIso.localeCompare(a.completedAtIso)
    );
  }, [zoneTasks, zoneLogs, projectMap]);

  // Apply project, app tag, and date filters
  const scopedRows = useMemo(() => {
    return allRows.filter((row) => {
      if (selectedProjectId !== 'All' && row.projectId !== selectedProjectId) {
        return false;
      }
      if (
        effectiveZone === 'Projects' &&
        selectedProjectTag !== 'All' &&
        (row.projectTag ?? row.projectName) !== selectedProjectTag
      ) {
        return false;
      }
      if (!isAnyDateInRange([row.completedAtIso, row.completedYmd], dateFilter)) {
        return false;
      }
      return true;
    });
  }, [
    allRows,
    selectedProjectId,
    effectiveZone,
    selectedProjectTag,
    dateFilter,
  ]);

  // Overall KPI metrics from scopedRows
  const metrics = useMemo(() => {
    const totalTasks = scopedRows.length;
    const totalActualMins = scopedRows.reduce(
      (s, r) => s + r.actualMinutes,
      0
    );
    const totalEstimatedMins = scopedRows.reduce(
      (s, r) => s + r.estimatedMinutes,
      0
    );
    const onTimeCount = scopedRows.filter((r) => r.onTime).length;
    const overTimeCount = totalTasks - onTimeCount;
    const onTimePct =
      totalTasks > 0 ? Math.round((onTimeCount / totalTasks) * 100) : 0;
    const avgVariance =
      totalTasks > 0
        ? Math.round((totalActualMins - totalEstimatedMins) / totalTasks)
        : 0;

    // Hourly productivity buckets (0..23)
    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      minutes: 0,
      count: 0,
    }));
    scopedRows.forEach((row) => {
      const b = hourBuckets[row.hour24];
      if (b) {
        b.minutes += row.actualMinutes;
        b.count += 1;
      }
    });

    let peakHour = hourBuckets[9];
    hourBuckets.forEach((b) => {
      if (b.minutes > peakHour.minutes) {
        peakHour = b;
      }
    });

    const morningMins = hourBuckets
      .slice(5, 12)
      .reduce((s, b) => s + b.minutes, 0);
    const workdayMins = hourBuckets
      .slice(12, 18)
      .reduce((s, b) => s + b.minutes, 0);
    const eveningMins = [
      ...hourBuckets.slice(18, 24),
      ...hourBuckets.slice(0, 5),
    ].reduce((s, b) => s + b.minutes, 0);

    return {
      totalTasks,
      totalActualMins,
      totalEstimatedMins,
      onTimeCount,
      overTimeCount,
      onTimePct,
      avgVariance,
      hourBuckets,
      peakHour,
      morningMins,
      workdayMins,
      eveningMins,
    };
  }, [scopedRows]);

  // Visible hour window (6 AM to 11 PM, expanding if user logged outside that window)
  const visibleHourBuckets = useMemo(() => {
    return metrics.hourBuckets.filter(
      (b) => (b.hour >= 6 && b.hour <= 22) || b.minutes > 0
    );
  }, [metrics.hourBuckets]);

  const maxHourMinutes = useMemo(
    () => Math.max(15, ...visibleHourBuckets.map((b) => b.minutes)),
    [visibleHourBuckets]
  );

  // Multi-granularity Focus Velocity (Daily 7d | Weekly 6w | Monthly 6m)
  const trendBuckets = useMemo(() => {
    interface TrendBucket {
      key: string;
      label: string;
      sublabel: string;
      actual: number;
      estimated: number;
      count: number;
      onTimeCount: number;
    }

    if (trendGranularity === 'daily') {
      const byDay = new Map<string, TrendBucket>();
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(anchorToday);
        d.setDate(d.getDate() - i);
        const ymd = toLocalYmd(d);
        byDay.set(ymd, {
          key: ymd,
          label: d.toLocaleDateString('en-US', { weekday: 'short' }),
          sublabel: d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          }),
          actual: 0,
          estimated: 0,
          count: 0,
          onTimeCount: 0,
        });
      }
      scopedRows.forEach((row) => {
        const ymd = extractYmd(row.completedAtIso) ?? row.completedYmd;
        const existing = byDay.get(ymd);
        if (existing) {
          existing.actual += row.actualMinutes;
          existing.estimated += row.estimatedMinutes;
          existing.count += 1;
          if (row.onTime) existing.onTimeCount += 1;
        }
      });
      return Array.from(byDay.values());
    }

    if (trendGranularity === 'weekly') {
      // Anchor Monday of current week, generate last 6 weeks
      const currentMonday = new Date(anchorToday);
      const dayOfWeek = currentMonday.getDay(); // 0=Sun..6=Sat
      const diffToMon = (dayOfWeek + 6) % 7;
      currentMonday.setDate(currentMonday.getDate() - diffToMon);
      currentMonday.setHours(0, 0, 0, 0);

      const weeks: Array<TrendBucket & { startYmd: string; endYmd: string }> =
        [];
      for (let w = 5; w >= 0; w -= 1) {
        const start = new Date(currentMonday);
        start.setDate(start.getDate() - w * 7);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        const startYmd = toLocalYmd(start);
        const endYmd = toLocalYmd(end);
        const shortStart = start.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        weeks.push({
          key: startYmd,
          label: w === 0 ? 'This Wk' : shortStart,
          sublabel: `${shortStart} – ${end.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          })}`,
          startYmd,
          endYmd,
          actual: 0,
          estimated: 0,
          count: 0,
          onTimeCount: 0,
        });
      }
      scopedRows.forEach((row) => {
        const ymd = extractYmd(row.completedAtIso) ?? row.completedYmd;
        const match = weeks.find((wk) => ymd >= wk.startYmd && ymd <= wk.endYmd);
        if (match) {
          match.actual += row.actualMinutes;
          match.estimated += row.estimatedMinutes;
          match.count += 1;
          if (row.onTime) match.onTimeCount += 1;
        }
      });
      return weeks;
    }

    // Monthly (last 6 calendar months)
    const months = new Map<string, TrendBucket>();
    for (let m = 5; m >= 0; m -= 1) {
      const d = new Date(
        anchorToday.getFullYear(),
        anchorToday.getMonth() - m,
        1
      );
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.set(key, {
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        sublabel: d.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
        actual: 0,
        estimated: 0,
        count: 0,
        onTimeCount: 0,
      });
    }
    scopedRows.forEach((row) => {
      const ymd = extractYmd(row.completedAtIso) ?? row.completedYmd;
      const ym = ymd.slice(0, 7);
      const existing = months.get(ym);
      if (existing) {
        existing.actual += row.actualMinutes;
        existing.estimated += row.estimatedMinutes;
        existing.count += 1;
        if (row.onTime) existing.onTimeCount += 1;
      }
    });
    return Array.from(months.values());
  }, [scopedRows, anchorToday, trendGranularity]);

  const maxTrendMins = useMemo(
    () =>
      Math.max(
        30,
        ...trendBuckets.map((b) => Math.max(b.actual, b.estimated))
      ),
    [trendBuckets]
  );

  const periodDelta = useMemo(() => {
    if (trendBuckets.length < 2) return null;
    const current = trendBuckets[trendBuckets.length - 1];
    const previous = trendBuckets[trendBuckets.length - 2];
    if (previous.actual === 0) return null;
    const pct = Math.round(
      ((current.actual - previous.actual) / previous.actual) * 100
    );
    return {
      pct,
      label:
        trendGranularity === 'daily'
          ? 'vs yesterday'
          : trendGranularity === 'weekly'
            ? 'vs last week'
            : 'vs last month',
    };
  }, [trendBuckets, trendGranularity]);

  // Effort Mix & Founder Executive Analysis
  const founderAnalysis = useMemo(() => {
    const deepRows = scopedRows.filter((r) => r.energyRequired === 'Deep Focus');
    const steadyRows = scopedRows.filter(
      (r) => r.energyRequired === 'Quick Admin'
    );
    const quickRows = scopedRows.filter((r) => r.energyRequired === 'Recovery');

    const sumMins = (arr: ReportRowItem[]) =>
      arr.reduce((s, r) => s + r.actualMinutes, 0);
    const deepMins = sumMins(deepRows);
    const steadyMins = sumMins(steadyRows);
    const quickMins = sumMins(quickRows);
    const totalMins = Math.max(1, deepMins + steadyMins + quickMins);

    const deepPct =
      scopedRows.length > 0 ? Math.round((deepMins / totalMins) * 100) : 0;
    const steadyPct =
      scopedRows.length > 0 ? Math.round((steadyMins / totalMins) * 100) : 0;
    const quickPct =
      scopedRows.length > 0 ? Math.max(0, 100 - deepPct - steadyPct) : 0;

    // Estimation accuracy by tier
    const avgDiff = (arr: ReportRowItem[]) =>
      arr.length > 0
        ? Math.round(
            arr.reduce((s, r) => s + r.varianceMinutes, 0) / arr.length
          )
        : 0;
    const deepAvgDiff = avgDiff(deepRows);
    const shallowAvgDiff = avgDiff([...steadyRows, ...quickRows]);

    let planningHeadline = 'Balanced estimates';
    let planningDetail =
      'Completed tasks land closely inside your planned blocks.';
    let planningTone: 'good' | 'warn' | 'neutral' = 'good';

    if (scopedRows.length === 0) {
      planningHeadline = 'No baseline yet';
      planningDetail =
        'Finish 1–2 focus blocks to benchmark how accurate your estimates are.';
      planningTone = 'neutral';
    } else if (deepRows.length > 0 && deepAvgDiff > 5) {
      planningHeadline = `Deep Focus +${deepAvgDiff}m over`;
      planningDetail = `Your 60m+ build tasks run +${deepAvgDiff}m over estimate. Add a 20% buffer on Deep Focus blocks.`;
      planningTone = 'warn';
    } else if (metrics.avgVariance > 5) {
      planningHeadline = `+${metrics.avgVariance}m average overrun`;
      planningDetail =
        'Tasks tend to spill slightly past estimates — split complex deliverables into 45m checkpoints.';
      planningTone = 'warn';
    } else if (shallowAvgDiff < -2 && deepAvgDiff <= 0) {
      planningHeadline = 'Buffer ahead of schedule';
      planningDetail = `You finish tasks ${Math.abs(metrics.avgVariance)}m faster than planned with ${metrics.onTimePct}% on-time accuracy.`;
      planningTone = 'good';
    }

    // Leverage & Effort headline
    let leverageHeadline = `${deepPct}% Deep Focus share`;
    let leverageDetail =
      deepPct >= 40
        ? 'Strong maker ratio — high-leverage build work outweighs admin overhead.'
        : 'Lighter admin/steady tasks dominate right now. Protect one uninterrupted Deep Focus block next.';
    if (scopedRows.length === 0) {
      leverageHeadline = 'Effort mix ready';
      leverageDetail =
        'Tracks Deep Focus vs. Steady Focus vs. Quick & Easy time allocation.';
    }

    // Open backlog & snooze drag in active zone
    const todayYmd = toLocalYmd(anchorToday);
    const openZoneTasks = zoneTasks.filter((t) => t.status === 'Todo');
    const backlogMinutes = openZoneTasks.reduce(
      (s, t) => s + resolveTaskDurationMins(t),
      0
    );
    const snoozedTasks = openZoneTasks.filter((t) => (t.snoozeCount ?? 0) >= 2);
    const totalSnoozes = snoozedTasks.reduce(
      (s, t) => s + (t.snoozeCount ?? 0),
      0
    );
    const overdueOpen = openZoneTasks.filter(
      (t) => Boolean(t.dueDate) && (t.dueDate as string) < todayYmd
    );
    const topBottleneck = [...snoozedTasks].sort(
      (a, b) => (b.snoozeCount ?? 0) - (a.snoozeCount ?? 0)
    )[0];

    const backlogHeadline =
      snoozedTasks.length > 0
        ? `${snoozedTasks.length} bottleneck${snoozedTasks.length === 1 ? '' : 's'} (${totalSnoozes}x snoozed)`
        : `${openZoneTasks.length} open (${formatHoursMinutes(backlogMinutes)})`;
    const backlogDetail =
      snoozedTasks.length > 0 && topBottleneck
        ? `"${topBottleneck.title.slice(0, 46)}${topBottleneck.title.length > 46 ? '…' : ''}" was snoozed ${topBottleneck.snoozeCount}x — break it down, delegate, or drop.`
        : overdueOpen.length > 0
          ? `${overdueOpen.length} task${overdueOpen.length === 1 ? '' : 's'} past due date across ${formatHoursMinutes(backlogMinutes)} open queue.`
          : `Zero chronic snooze bottlenecks across ${formatHoursMinutes(backlogMinutes)} of open work.`;

    // Zone-smart momentum / Venture ROI insight
    let momentumLabel = 'Zone Momentum';
    let momentumHeadline = `${metrics.totalTasks} completed`;
    let momentumDetail = 'Steady pace across your active focus windows.';

    if (effectiveZone === 'Projects') {
      momentumLabel = 'Venture Time & Revenue';
      const revenueProjects = zoneProjects
        .filter((p) => (p.monthlyRevenue ?? 0) > 0)
        .sort((a, b) => (b.monthlyRevenue ?? 0) - (a.monthlyRevenue ?? 0));
      const topRev = revenueProjects[0];
      const totalMrr = revenueProjects.reduce(
        (s, p) => s + (p.monthlyRevenue ?? 0),
        0
      );
      if (topRev) {
        const projMins = scopedRows
          .filter((r) => r.projectId === topRev.id)
          .reduce((s, r) => s + r.actualMinutes, 0);
        momentumHeadline = `${formatMoney(totalMrr, state.currency)}/mo active MRR`;
        momentumDetail = `${topRev.projectTag || topRev.name} drives ${formatMoney(topRev.monthlyRevenue ?? 0, state.currency)}/mo on ${formatHoursMinutes(projMins)} logged here.`;
      } else {
        momentumHeadline = `${formatHoursMinutes(metrics.totalActualMins)} invested`;
        momentumDetail = `Distributed across ${zoneProjects.length} active project tracks.`;
      }
    } else if (effectiveZone === 'Work') {
      momentumLabel = 'Workday Protection';
      const afterHoursMins = metrics.eveningMins;
      const afterPct =
        metrics.totalActualMins > 0
          ? Math.round((afterHoursMins / metrics.totalActualMins) * 100)
          : 0;
      momentumHeadline =
        afterPct <= 15
          ? 'Clean boundary (<15% after-hours)'
          : `${afterPct}% after-hours spill`;
      momentumDetail =
        afterPct <= 15
          ? `Work focus stays contained inside core hours (${formatHoursMinutes(metrics.morningMins + metrics.workdayMins)} AM/Day).`
          : `${formatHoursMinutes(afterHoursMins)} of work tasks finished after 6 PM — protect evening recovery.`;
    } else {
      momentumLabel = 'Life & Consistency';
      const distinctDays = new Set(scopedRows.map((r) => r.completedYmd)).size;
      momentumHeadline = `${distinctDays} active day${distinctDays === 1 ? '' : 's'} logged`;
      momentumDetail =
        metrics.peakHour.minutes > 0
          ? `Most consistent personal momentum happens around ${formatHourSlot12h(metrics.peakHour.hour)}.`
          : 'Log household, finance, or travel tasks to spot weekly rhythms.';
    }

    return {
      deepMins,
      steadyMins,
      quickMins,
      deepPct,
      steadyPct,
      quickPct,
      planningHeadline,
      planningDetail,
      planningTone,
      leverageHeadline,
      leverageDetail,
      backlogHeadline,
      backlogDetail,
      hasBottleneck: snoozedTasks.length > 0 || overdueOpen.length > 0,
      momentumLabel,
      momentumHeadline,
      momentumDetail,
    };
  }, [
    scopedRows,
    metrics,
    zoneTasks,
    zoneProjects,
    effectiveZone,
    anchorToday,
    state.currency,
  ]);

  // App & Project breakdown across the active zone
  const projectBreakdown = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        projectId: string;
        name: string;
        accentColor: string;
        actualMinutes: number;
        estimatedMinutes: number;
        completedCount: number;
        onTimeCount: number;
        openCount: number;
      }
    >();

    // Seed with active/maintenance zone projects so apps appear clearly
    zoneProjects
      .filter((p) => p.status !== 'Deleted' as string)
      .forEach((p) => {
        const displayName =
          effectiveZone === 'Projects' ? p.projectTag || p.name : p.name;
        const openCount = zoneTasks.filter(
          (t) => t.projectId === p.id && t.status === 'Todo'
        ).length;
        grouped.set(p.id, {
          key: p.id,
          projectId: p.id,
          name: displayName,
          accentColor: PILLAR_COLORS[p.pillar],
          actualMinutes: 0,
          estimatedMinutes: 0,
          completedCount: 0,
          onTimeCount: 0,
          openCount,
        });
      });

    scopedRows.forEach((row) => {
      const existing = grouped.get(row.projectId) ?? {
        key: row.projectId,
        projectId: row.projectId,
        name: row.projectTag || row.projectName,
        accentColor: row.pillarColor,
        actualMinutes: 0,
        estimatedMinutes: 0,
        completedCount: 0,
        onTimeCount: 0,
        openCount: 0,
      };
      existing.actualMinutes += row.actualMinutes;
      existing.estimatedMinutes += row.estimatedMinutes;
      existing.completedCount += 1;
      if (row.onTime) existing.onTimeCount += 1;
      grouped.set(row.projectId, existing);
    });

    const list = Array.from(grouped.values()).filter(
      (g) => g.completedCount > 0 || g.openCount > 0
    );
    const totalMinutes = Math.max(
      1,
      list.reduce((s, item) => s + item.actualMinutes, 0)
    );
    return list
      .map((item) => ({
        ...item,
        sharePct: Math.round((item.actualMinutes / totalMinutes) * 100),
        onTimePct:
          item.completedCount > 0
            ? Math.round((item.onTimeCount / item.completedCount) * 100)
            : 100,
      }))
      .sort((a, b) => b.actualMinutes - a.actualMinutes || b.openCount - a.openCount);
  }, [zoneProjects, zoneTasks, scopedRows, effectiveZone]);

  // Final filtered rows for the Task Time Audit list
  const visibleAuditRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return scopedRows.filter((row) => {
      if (timelinessFilter === 'on_time' && !row.onTime) return false;
      if (timelinessFilter === 'over_time' && row.onTime) return false;
      if (
        needle &&
        !row.title.toLowerCase().includes(needle) &&
        !row.projectName.toLowerCase().includes(needle) &&
        !(row.projectTag ?? '').toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedRows, timelinessFilter, query]);

  const activeHourStats = useMemo(() => {
    if (hoveredHour !== null) {
      return metrics.hourBuckets.find((b) => b.hour === hoveredHour) ?? metrics.peakHour;
    }
    return metrics.peakHour;
  }, [hoveredHour, metrics.hourBuckets, metrics.peakHour]);

  const activeBucketStats = useMemo(() => {
    if (hoveredBucketKey) {
      return trendBuckets.find((b) => b.key === hoveredBucketKey) ?? null;
    }
    return trendBuckets[trendBuckets.length - 1] ?? null;
  }, [hoveredBucketKey, trendBuckets]);

  const handleSaveEditedMinutes = (row: ReportRowItem) => {
    const parsed = Math.max(1, Math.min(600, Math.round(Number(editingMinutes) || row.actualMinutes)));
    const onTime =
      parsed <= row.estimatedMinutes &&
      (!row.dueDate || row.completedYmd <= row.dueDate);
    updateTask(row.taskId, {
      actualMinutes: parsed,
      completedOnTime: onTime,
    });
    setEditingTaskId(null);
    setEditingMinutes('');
  };

  // SVG Donut calculations
  const donutRadius = 38;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const onTimeStrokeLen = (metrics.onTimePct / 100) * donutCircumference;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-[#EAECE5] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111827]">
              Reports &amp; Time Analytics
            </h1>
            <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
              {state.partnerMode ? 'Shared Household' : effectiveZone} Zone
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            Track how long tasks actually take, whether you finish on time, peak productive hours, and time by project.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter
            value={dateFilter}
            onChange={setDateFilter}
            align="right"
            label="Period"
          />

          <select
            aria-label="Filter by project"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setSelectedProjectTag('All');
            }}
            className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] focus:border-[#4F46E5] focus:outline-none"
          >
            <option value="All">All Projects ({zoneProjects.length})</option>
            {zoneProjects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Projects Zone App Filter Pills */}
      {effectiveZone === 'Projects' && projectTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedProjectTag('All');
              setSelectedProjectId('All');
            }}
            className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
              selectedProjectTag === 'All' && selectedProjectId === 'All'
                ? 'bg-[#0D9488] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            All Apps
          </button>
          {projectTags.map((tag) => {
            const active = selectedProjectTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSelectedProjectTag(active ? 'All' : tag);
                  setSelectedProjectId('All');
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-[#18191B] text-white'
                    : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#FAFAFA] hover:text-[#111827]'
                }`}
              >
                <BrandLogo name={tag} kind="project" size="xs" className="h-4 w-4 rounded-sm" />
                <span>{tag}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11.5px] font-medium text-[#6B7280]">
            Productive Hours
          </div>
          <div className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {formatHoursMinutes(metrics.totalActualMins)}
          </div>
          <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
            Across {metrics.totalTasks} completed task
            {metrics.totalTasks === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#6B7280]">
              On-Time Completion
            </span>
            {metrics.totalTasks > 0 && (
              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                  metrics.onTimePct >= 75
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#FFFBEB] text-[#D97706]'
                }`}
              >
                {metrics.onTimePct >= 75 ? 'On Track' : 'Needs Buffer'}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {metrics.totalTasks > 0 ? `${metrics.onTimePct}%` : '—'}
          </div>
          <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
            {metrics.onTimeCount} on time · {metrics.overTimeCount} took longer
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11.5px] font-medium text-[#6B7280]">
            Estimated vs. Actual
          </div>
          <div
            className={`mt-1.5 text-[24px] font-semibold tracking-[-0.02em] tabular-nums ${
              metrics.avgVariance <= 0 ? 'text-[#059669]' : 'text-[#D97706]'
            }`}
          >
            {metrics.totalTasks === 0
              ? '—'
              : metrics.avgVariance === 0
                ? 'Exact'
                : metrics.avgVariance < 0
                  ? `${Math.abs(metrics.avgVariance)}m faster`
                  : `+${metrics.avgVariance}m over`}
          </div>
          <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
            Est {formatHoursMinutes(metrics.totalEstimatedMins)} · Actual{' '}
            {formatHoursMinutes(metrics.totalActualMins)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-[11.5px] font-medium text-[#6B7280]">
            Peak Productive Hour
          </div>
          <div className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {metrics.peakHour.minutes > 0
              ? formatHourSlot12h(metrics.peakHour.hour)
              : '—'}
          </div>
          <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
            {metrics.peakHour.minutes > 0
              ? `${formatHoursMinutes(metrics.peakHour.minutes)} logged (${metrics.peakHour.count} task${metrics.peakHour.count === 1 ? '' : 's'})`
              : 'Complete a task to chart peak hours'}
          </div>
        </div>
      </div>

      {/* Row 1: Focus Trajectory (Daily | Weekly | Monthly) + On-Time & Effort Mix */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Multi-Granularity Focus Trajectory */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                  Focus Trajectory (Est vs. Actual)
                </h2>
                {periodDelta && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                      periodDelta.pct >= 0
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : 'bg-[#FFFBEB] text-[#D97706]'
                    }`}
                  >
                    {periodDelta.pct >= 0 ? `+${periodDelta.pct}%` : `${periodDelta.pct}%`}{' '}
                    {periodDelta.label}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
                {activeBucketStats
                  ? `${activeBucketStats.sublabel}: ${formatHoursMinutes(activeBucketStats.actual)} actual vs ${formatHoursMinutes(activeBucketStats.estimated)} est (${activeBucketStats.count} task${activeBucketStats.count === 1 ? '' : 's'})`
                  : 'Switch between daily, weekly, and monthly focus trends'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-0.5 text-[11px] font-medium">
                {(
                  [
                    { id: 'daily', label: 'Daily' },
                    { id: 'weekly', label: 'Weekly' },
                    { id: 'monthly', label: 'Monthly' },
                  ] as const
                ).map((opt) => {
                  const active = trendGranularity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTrendGranularity(opt.id);
                        setHoveredBucketKey(null);
                      }}
                      className={`relative rounded-lg px-2.5 py-1 transition-colors ${
                        active
                          ? 'font-semibold text-[#111827]'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="reports-trend-granularity"
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-lg bg-white shadow-2xs ring-1 ring-[#E5E7EB]"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>
              {trendGranularity === 'daily'
                ? 'Last 7 days'
                : trendGranularity === 'weekly'
                  ? 'Last 6 weeks'
                  : 'Last 6 months'}
            </span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#D1D5DB]" />
                Estimated
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#059669]" />
                Actual (On Time)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#F59E0B]" />
                Actual (Over)
              </span>
            </span>
          </div>

          <div className="mt-3 flex h-44 items-end gap-3 border-b border-[#EAECE5] pb-2">
            {trendBuckets.map((bucket) => {
              const estPct =
                bucket.estimated > 0
                  ? Math.max(8, Math.round((bucket.estimated / maxTrendMins) * 100))
                  : 4;
              const actPct =
                bucket.actual > 0
                  ? Math.max(8, Math.round((bucket.actual / maxTrendMins) * 100))
                  : 4;
              const isHovered = hoveredBucketKey === bucket.key;
              return (
                <div
                  key={bucket.key}
                  onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                  onMouseLeave={() => setHoveredBucketKey(null)}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span
                    className={`text-[10px] font-semibold tabular-nums transition-opacity ${
                      bucket.actual > 0 || isHovered
                        ? 'text-[#111827] opacity-100'
                        : 'opacity-0'
                    }`}
                  >
                    {bucket.actual > 0 ? formatHoursMinutes(bucket.actual) : '0m'}
                  </span>
                  <div className="flex h-full w-full items-end justify-center gap-1.5">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${estPct}%` }}
                      transition={{ duration: 0.3 }}
                      className="w-3.5 rounded-t-md bg-[#E5E7EB]"
                    />
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${actPct}%` }}
                      transition={{ duration: 0.35 }}
                      className={`w-3.5 rounded-t-md transition-colors ${
                        bucket.actual === 0
                          ? 'bg-[#F3F4F6]'
                          : bucket.actual <= bucket.estimated
                            ? isHovered
                              ? 'bg-[#047857]'
                              : 'bg-[#059669]'
                            : isHovered
                              ? 'bg-[#D97706]'
                              : 'bg-[#F59E0B]'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            {trendBuckets.map((bucket) => (
              <div
                key={`lbl-${bucket.key}`}
                className="flex-1 text-center text-[10.5px] font-medium text-[#6B7280] tabular-nums"
              >
                {bucket.label}
              </div>
            ))}
          </div>
        </section>

        {/* On-Time Ratio Donut + Effort Mix */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-5">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
              On-Time Ratio &amp; Effort Mix
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              Schedule accuracy and time split by task depth.
            </p>
          </div>

          <div className="mt-4 flex items-center gap-5">
            {/* SVG Donut */}
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg
                width="96"
                height="96"
                viewBox="0 0 96 96"
                className="-rotate-90"
              >
                <circle
                  cx="48"
                  cy="48"
                  r={donutRadius}
                  fill="none"
                  stroke={metrics.totalTasks > 0 ? '#FDE68A' : '#F3F4F6'}
                  strokeWidth="10"
                />
                {metrics.onTimeCount > 0 && (
                  <circle
                    cx="48"
                    cy="48"
                    r={donutRadius}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="10"
                    strokeDasharray={`${onTimeStrokeLen} ${donutCircumference}`}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="absolute text-center">
                <div className="text-[16px] font-bold text-[#111827] tabular-nums">
                  {metrics.totalTasks > 0 ? `${metrics.onTimePct}%` : '—'}
                </div>
                <div className="text-[9.5px] font-medium text-[#6B7280]">
                  On Time
                </div>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2 text-[12px] tabular-nums">
              <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2">
                <span className="flex items-center gap-2 font-medium text-[#111827]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                  <span>Completed On Time</span>
                </span>
                <span className="font-semibold text-[#059669]">
                  {metrics.onTimeCount}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2">
                <span className="flex items-center gap-2 font-medium text-[#111827]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  <span>Took Longer / Late</span>
                </span>
                <span className="font-semibold text-[#D97706]">
                  {metrics.overTimeCount}
                </span>
              </div>
            </div>
          </div>

          {/* Effort Depth Distribution Bar */}
          <div className="mt-5 border-t border-[#EAECE5] pt-4">
            <div className="mb-2 flex items-center justify-between text-[11.5px] font-medium text-[#111827]">
              <span>Time by Effort Tier</span>
              <span className="text-[#6B7280] tabular-nums">
                {formatHoursMinutes(metrics.totalActualMins)} total
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
              {founderAnalysis.deepPct > 0 && (
                <div
                  style={{ width: `${founderAnalysis.deepPct}%` }}
                  className="bg-[#4F46E5] transition-all"
                  title={`Deep Focus: ${founderAnalysis.deepPct}%`}
                />
              )}
              {founderAnalysis.steadyPct > 0 && (
                <div
                  style={{ width: `${founderAnalysis.steadyPct}%` }}
                  className="bg-[#0D9488] transition-all"
                  title={`Steady Focus: ${founderAnalysis.steadyPct}%`}
                />
              )}
              {founderAnalysis.quickPct > 0 && (
                <div
                  style={{ width: `${founderAnalysis.quickPct}%` }}
                  className="bg-[#F59E0B] transition-all"
                  title={`Quick & Easy: ${founderAnalysis.quickPct}%`}
                />
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-[#6B7280]">
                  <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
                  <span>Deep Focus</span>
                </div>
                <div className="mt-0.5 font-semibold text-[#111827]">
                  {formatHoursMinutes(founderAnalysis.deepMins)} ({founderAnalysis.deepPct}%)
                </div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-[#6B7280]">
                  <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
                  <span>Steady</span>
                </div>
                <div className="mt-0.5 font-semibold text-[#111827]">
                  {formatHoursMinutes(founderAnalysis.steadyMins)} ({founderAnalysis.steadyPct}%)
                </div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-[#6B7280]">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span>Quick</span>
                </div>
                <div className="mt-0.5 font-semibold text-[#111827]">
                  {formatHoursMinutes(founderAnalysis.quickMins)} ({founderAnalysis.quickPct}%)
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Hourly Productivity + Founder Executive Analysis */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Productive Hours by Time of Day */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                Productive Hours by Time of Day
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
                {activeHourStats.minutes > 0
                  ? `${formatHourSlot12h(activeHourStats.hour)} to ${formatHourSlot12h((activeHourStats.hour + 1) % 24)} · ${formatHoursMinutes(activeHourStats.minutes)} across ${activeHourStats.count} task${activeHourStats.count === 1 ? '' : 's'}`
                  : 'Hover a bar to inspect focus minutes per hour'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums">
              <span className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-[#4B5563]">
                AM {formatHoursMinutes(metrics.morningMins)}
              </span>
              <span className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-[#4B5563]">
                Day {formatHoursMinutes(metrics.workdayMins)}
              </span>
              <span className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-[#4B5563]">
                Eve {formatHoursMinutes(metrics.eveningMins)}
              </span>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex h-44 items-end gap-1.5 border-b border-[#EAECE5] pb-2">
              {visibleHourBuckets.map((bucket) => {
                const pct =
                  bucket.minutes > 0
                    ? Math.max(8, Math.round((bucket.minutes / maxHourMinutes) * 100))
                    : 4;
                const isPeak =
                  bucket.minutes > 0 && bucket.hour === metrics.peakHour.hour;
                const isHovered = hoveredHour === bucket.hour;

                return (
                  <div
                    key={bucket.hour}
                    onMouseEnter={() => setHoveredHour(bucket.hour)}
                    onMouseLeave={() => setHoveredHour(null)}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${formatHourSlot12h(bucket.hour)}: ${bucket.minutes}m (${bucket.count} tasks)`}
                  >
                    <span
                      className={`text-[9.5px] font-semibold tabular-nums transition-opacity ${
                        bucket.minutes > 0 && (isPeak || isHovered)
                          ? 'text-[#111827] opacity-100'
                          : 'opacity-0'
                      }`}
                    >
                      {bucket.minutes}m
                    </span>
                    <div className="flex h-full w-full items-end justify-center">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className={`w-full max-w-[22px] rounded-t-md transition-colors ${
                          bucket.minutes === 0
                            ? 'bg-[#F3F4F6]'
                            : isPeak
                              ? 'bg-[#059669]'
                              : isHovered
                                ? 'bg-[#4338CA]'
                                : 'bg-[#6366F1]/80 hover:bg-[#4F46E5]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              {visibleHourBuckets.map((bucket, idx) => (
                <div
                  key={bucket.hour}
                  className="flex-1 text-center text-[10px] font-medium text-[#9CA3AF] tabular-nums"
                >
                  {idx % 2 === 0 || bucket.minutes > 0
                    ? formatShortHourLabel(bucket.hour)
                    : ''}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Founder Executive Analysis */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                Founder Execution Brief
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6B7280]">
                Leverage mix, estimate calibration, queue bottlenecks, and output signals.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#4338CA]">
              Live Signals
            </span>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {/* Signal 1: Estimation Accuracy */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                  Planning Accuracy
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    founderAnalysis.planningTone === 'good'
                      ? 'bg-[#059669]'
                      : founderAnalysis.planningTone === 'warn'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#9CA3AF]'
                  }`}
                />
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#111827] tabular-nums">
                {founderAnalysis.planningHeadline}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#4B5563]">
                {founderAnalysis.planningDetail}
              </p>
            </div>

            {/* Signal 2: High-Leverage Ratio */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                  Leverage &amp; Depth
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    founderAnalysis.deepPct >= 40 ? 'bg-[#4F46E5]' : 'bg-[#F59E0B]'
                  }`}
                />
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#111827] tabular-nums">
                {founderAnalysis.leverageHeadline}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#4B5563]">
                {founderAnalysis.leverageDetail}
              </p>
            </div>

            {/* Signal 3: Queue & Snooze Drag */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                  Backlog &amp; Snooze Drag
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    founderAnalysis.hasBottleneck ? 'bg-[#F59E0B]' : 'bg-[#059669]'
                  }`}
                />
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#111827] tabular-nums">
                {founderAnalysis.backlogHeadline}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#4B5563]">
                {founderAnalysis.backlogDetail}
              </p>
            </div>

            {/* Signal 4: Venture ROI / Zone Boundary */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                  {founderAnalysis.momentumLabel}
                </span>
                <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#111827] tabular-nums">
                {founderAnalysis.momentumHeadline}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#4B5563]">
                {founderAnalysis.momentumDetail}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Apps & Projects Breakdown */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
              {effectiveZone === 'Projects'
                ? 'Time & Performance by App / Project'
                : 'Time & Performance by Project'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              Click any project bar to filter the completed task analysis below.
            </p>
          </div>
          {selectedProjectId !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedProjectId('All')}
              className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-[11.5px] font-medium text-[#4B5563] hover:text-[#111827]"
            >
              Show All Projects
            </button>
          )}
        </div>

        {projectBreakdown.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-4 py-6 text-center text-[13px] text-[#6B7280]">
            No projects or tracked sessions in this zone yet.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projectBreakdown.map((item) => {
              const selected = selectedProjectId === item.projectId;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setSelectedProjectId(selected ? 'All' : item.projectId)
                  }
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? 'border-[#4F46E5] bg-[#EEF2FF]/45 ring-1 ring-[#4F46E5]/20'
                      : 'border-[#E5E7EB] bg-[#FAFAFA]/60 hover:border-[#D1D5DB] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {effectiveZone === 'Projects' ? (
                        <BrandLogo
                          name={item.name}
                          kind="project"
                          size="xs"
                          accentColor={item.accentColor}
                        />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.accentColor }}
                        />
                      )}
                      <span className="truncate text-[13px] font-semibold text-[#111827]">
                        {item.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold text-[#111827] tabular-nums">
                      {formatHoursMinutes(item.actualMinutes)}
                    </span>
                  </div>

                  {/* Proportional Share Bar */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(item.actualMinutes > 0 ? 6 : 0, item.sharePct)}%`,
                        backgroundColor: item.accentColor,
                      }}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                    <span>
                      {item.completedCount} done · {item.openCount} open
                    </span>
                    <span
                      className={`font-semibold ${
                        item.onTimePct >= 75 ? 'text-[#059669]' : 'text-[#D97706]'
                      }`}
                    >
                      {item.completedCount > 0 ? `${item.onTimePct}% on time` : 'No done tasks'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Task Time & On-Time Audit Table */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
              Task Completion &amp; Time Audit
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              Compare estimated vs. actual minutes taken. Click actual minutes on any completed task to adjust.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-0.5 text-[11.5px] font-medium">
              {(
                [
                  { id: 'all', label: `All (${scopedRows.length})` },
                  { id: 'on_time', label: `On Time (${metrics.onTimeCount})` },
                  {
                    id: 'over_time',
                    label: `Took Longer (${metrics.overTimeCount})`,
                  },
                ] as const
              ).map((tab) => {
                const active = timelinessFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTimelinessFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1 transition-colors tabular-nums ${
                      active
                        ? 'bg-white font-semibold text-[#111827] shadow-2xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks..."
                className="w-44 rounded-xl border border-[#E5E7EB] bg-white py-1.5 pr-3 pl-8 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {visibleAuditRows.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-4 py-8 text-center text-[13px] text-[#6B7280]">
            No completed tasks match this filter yet. Run Focus Now or check off a task to track completion timing.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EAECE5] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                  <th className="pb-2.5 pr-3">Task &amp; Effort</th>
                  <th className="pb-2.5 pr-3">Project / App</th>
                  <th className="pb-2.5 pr-3 text-right">Estimated</th>
                  <th className="pb-2.5 pr-3 text-right">Actual</th>
                  <th className="pb-2.5 pr-3 text-right">Difference</th>
                  <th className="pb-2.5 pr-3">Completed At</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] text-[12.5px]">
                {visibleAuditRows.map((row) => {
                  const isEditing = editingTaskId === row.taskId;
                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-[#FAFAFA]"
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#111827]">
                          {row.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#6B7280]">
                          {row.effortLabel}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#374151]">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: row.pillarColor }}
                          />
                          <span>{row.projectTag || row.projectName}</span>
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-medium text-[#6B7280] tabular-nums">
                        {row.estimatedMinutes}m
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {isEditing ? (
                          <span className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={600}
                              value={editingMinutes}
                              onChange={(e) => setEditingMinutes(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveEditedMinutes(row);
                                if (e.key === 'Escape') {
                                  setEditingTaskId(null);
                                  setEditingMinutes('');
                                }
                              }}
                              className="w-14 rounded-lg border border-[#4F46E5] px-1.5 py-0.5 text-right text-[12px] font-semibold text-[#111827] focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditedMinutes(row)}
                              className="rounded-md bg-[#111827] px-2 py-0.5 text-[10.5px] font-semibold text-white"
                            >
                              Save
                            </button>
                          </span>
                        ) : row.editableTask ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTaskId(row.taskId);
                              setEditingMinutes(String(row.actualMinutes));
                            }}
                            title="Click to edit actual time spent"
                            className="rounded-md px-1.5 py-0.5 font-semibold text-[#111827] underline decoration-[#D1D5DB] decoration-dotted underline-offset-4 hover:bg-[#F3F4F6]"
                          >
                            {row.actualMinutes}m
                          </button>
                        ) : (
                          <span className="font-semibold text-[#111827]">
                            {row.actualMinutes}m
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        <span
                          className={`font-semibold ${
                            row.varianceMinutes <= 0
                              ? 'text-[#059669]'
                              : 'text-[#D97706]'
                          }`}
                        >
                          {row.varianceMinutes === 0
                            ? '0m'
                            : row.varianceMinutes < 0
                              ? `${row.varianceMinutes}m`
                              : `+${row.varianceMinutes}m`}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-[12px] text-[#6B7280] tabular-nums">
                        {row.completedTime12h}
                      </td>
                      <td className="py-3 text-right">
                        {row.onTime ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#059669]">
                            <CheckIcon className="h-3 w-3" />
                            <span>On Time</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                            <AlarmClockIcon className="h-3 w-3" />
                            <span>Over Time</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
