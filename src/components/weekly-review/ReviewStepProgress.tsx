import { AnimatePresence, motion } from 'framer-motion';
import {
  RiCalendarEventLine,
  RiCheckLine,
  RiCoinsLine,
  RiDeleteBinLine,
  RiInboxArchiveLine,
  RiRefreshLine,
} from 'react-icons/ri';
import type { Task, Zone } from '../../types/cadence';
import {
  formatDuration,
  getProjectAvatarPalette,
  getProjectInitials,
} from '../../utils/weeklyPlan';
import type { ComputedReviewMetrics } from '../../utils/weeklyReview';

interface ReviewStepProgressProps {
  activeZone: Zone;
  metrics: ComputedReviewMetrics;
  projectNameMap: Map<string, string>;
  onTriageNextWeek: (task: Task) => void;
  onTriageBacklog: (task: Task) => void;
  onTriageDrop: (task: Task) => void;
}

function getDaysOld(iso: string): number {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000)));
}

export function ReviewStepProgress({
  activeZone,
  metrics,
  projectNameMap,
  onTriageNextWeek,
  onTriageBacklog,
  onTriageDrop,
}: ReviewStepProgressProps) {
  const isPersonal = activeZone === 'Personal';
  const deltaPrefix = metrics.tasksCompletedDelta > 0 ? '+' : '';

  const kpiCards = isPersonal
    ? [
        {
          label: 'Personal Tasks Done',
          value: String(metrics.tasksCompletedCount),
          sub: `${deltaPrefix}${metrics.tasksCompletedDelta} vs last week`,
          tone: 'emerald' as const,
        },
        {
          label: 'Upcoming Events',
          value: String(metrics.upcomingEventsCount),
          sub: 'Next 14 days · Birthdays & Events',
          tone: 'amber' as const,
        },
        {
          label: 'Open Home Items',
          value: String(metrics.openHomeItemsCount),
          sub: 'Spaces & groceries remaining',
          tone: 'slate' as const,
        },
      ]
    : [
        {
          label: 'Tasks Completed',
          value: String(metrics.tasksCompletedCount),
          sub: `${deltaPrefix}${metrics.tasksCompletedDelta} vs last week`,
          tone: 'emerald' as const,
        },
        {
          label: 'Focus Logged',
          value: formatDuration(metrics.focusMinutesLogged),
          sub: 'Tracked sessions this week',
          tone: 'indigo' as const,
        },
        {
          label: 'Overdue Tasks to Clear',
          value: String(metrics.staleTasks.length),
          sub: 'Open ≥ 7 days untouched',
          tone: metrics.staleTasks.length > 0 ? ('amber' as const) : ('emerald' as const),
        },
      ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#18181B]">
          {isPersonal ? 'Review Life & Home' : 'Review Progress & Clear Overdue Tasks'}
        </h2>
        <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
          {isPersonal
            ? 'Check household spaces, upcoming family events, and rent/SIP status.'
            : 'Snapshot active momentum and decide what stays on next week’s list.'}
        </p>
      </div>

      {/* Top 3-Stat Mini KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpiCards.map((card) => {
          const valColor =
            card.tone === 'emerald'
              ? 'text-[#15803D]'
              : card.tone === 'amber'
                ? 'text-[#B45309]'
                : card.tone === 'indigo'
                  ? 'text-[#4338CA]'
                  : 'text-[#18181B]';
          return (
            <div
              key={card.label}
              className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3"
            >
              <div className="text-[11px] font-semibold text-[#64748B]">
                {card.label}
              </div>
              <div
                className={`mt-1 text-[22px] font-bold tracking-[-0.025em] tabular-nums ${valColor}`}
              >
                {card.value}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                {card.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pulse Section */}
      <div>
        <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
          {isPersonal ? 'Personal Spaces Pulse' : 'Project Pulse'}
        </div>

        {metrics.pulseItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-6 text-center text-[12.5px] text-[#6B7280]">
            No active {isPersonal ? 'personal spaces' : 'projects'} in this zone yet.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5E7EB] bg-white">
            {metrics.pulseItems.map((pulse) => {
              const palette = getProjectAvatarPalette(pulse.id || pulse.name);
              const initials = getProjectInitials(pulse.name);
              return (
                <div
                  key={pulse.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold"
                      style={{
                        backgroundColor: palette.bg,
                        color: palette.text,
                        borderColor: palette.border,
                      }}
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#18181B]">
                        {pulse.name}
                      </div>
                      <div className="truncate text-[11.5px] text-[#6B7280]">
                        {pulse.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 text-[11.5px] tabular-nums">
                    <span className="rounded-md bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                      {pulse.done_count} done
                    </span>
                    <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 font-medium text-[#475569]">
                      {pulse.open_count} open
                    </span>
                    {pulse.metric_text &&
                      (/\brev$/i.test(pulse.metric_text) ? (
                        <span className="inline-flex max-w-[190px] items-center gap-1 truncate rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                          <RiCoinsLine className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                          <span>+ {pulse.metric_text}</span>
                        </span>
                      ) : (
                        <span className="max-w-[180px] truncate rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 font-semibold text-[#18181B]">
                          {pulse.metric_text}
                        </span>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Birthdays (Personal zone only) */}
      {isPersonal && metrics.upcomingBirthdays.length > 0 && (
        <div>
          <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#B45309]">
            Upcoming Birthdays &amp; Events (Next 14 Days)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {metrics.upcomingBirthdays.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <RiCalendarEventLine className="h-4 w-4 shrink-0 text-[#D97706]" />
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold text-[#78350F]">
                      {ev.name}
                    </div>
                    <div className="text-[11px] text-[#92400E]/80 tabular-nums">
                      {ev.date}
                      {ev.giftIdea ? ` · Gift: ${ev.giftIdea}` : ''}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#92400E]">
                  {ev.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Clear Overdue Tasks */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
            {isPersonal ? 'Upcoming & Overdue Personal Items' : 'Clear Overdue Tasks (≥ 7 days)'}
          </span>
          {metrics.staleTasks.length > 0 && (
            <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-semibold text-[#92400E] tabular-nums">
              {metrics.staleTasks.length} pending
            </span>
          )}
        </div>

        {metrics.staleTasks.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3.5 text-[12.5px] font-medium text-[#15803D]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
              <RiCheckLine className="h-3.5 w-3.5" />
            </span>
            <span>No overdue open tasks older than 7 days in {activeZone}.</span>
          </div>
        ) : (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {metrics.staleTasks.map((task) => {
                const daysOld = getDaysOld(task.lastSnoozedAt ?? task.createdAt);
                const projName = projectNameMap.get(task.projectId) ?? activeZone;
                return (
                  <motion.li
                    key={task.id}
                    layout
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0, overflow: 'hidden' }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="flex flex-col gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold leading-snug text-[#18181B]">
                        {task.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280] tabular-nums">
                        <span>{projName}</span>
                        <span>·</span>
                        <span className="rounded bg-[#FFFBEB] px-1.5 py-0.2 font-semibold text-[#B45309]">
                          {daysOld}d untouched
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTriageNextWeek(task)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#18181B] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#27272A]"
                      >
                        <RiRefreshLine className="h-3 w-3" />
                        Next Week
                      </button>
                      <button
                        type="button"
                        onClick={() => onTriageBacklog(task)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#475569] transition-colors hover:bg-[#F3F4F6] hover:text-[#18181B]"
                      >
                        <RiInboxArchiveLine className="h-3 w-3" />
                        {isPersonal ? 'Someday' : 'Backlog'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onTriageDrop(task)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                      >
                        <RiDeleteBinLine className="h-3 w-3" />
                        Drop
                      </button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
}
