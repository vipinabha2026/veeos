import { RiCheckLine, RiFlashlightLine, RiLockLine } from 'react-icons/ri';
import type { Zone } from '../../types/cadence';
import {
  formatDuration,
  getShortScheduleLabel,
  type EnrichedScheduleBlock,
} from '../../utils/weeklyPlan';
import {
  getZoneAccentTokens,
  type ReviewOutcomeItem,
} from '../../utils/weeklyReview';

interface WeekAtAGlanceSidebarProps {
  activeZone: Zone;
  step: number;
  unsortedNotesCount: number;
  notesSortedCount: number;
  staleTasksCount: number;
  staleTriagedCount: number;
  outcomes: ReviewOutcomeItem[];
  hasReflectionInput: boolean;
  isCompleted: boolean;
  scheduleBlocks: EnrichedScheduleBlock[];
}

export function WeekAtAGlanceSidebar({
  activeZone,
  step,
  unsortedNotesCount,
  notesSortedCount,
  staleTasksCount,
  staleTriagedCount,
  outcomes,
  hasReflectionInput,
  isCompleted,
  scheduleBlocks,
}: WeekAtAGlanceSidebarProps) {
  const accent = getZoneAccentTokens(activeZone);
  const filledOutcomes = outcomes.filter((o) => o.text.trim().length > 0);
  const isPersonal = activeZone === 'Personal';

  const checklist = [
    {
      done: unsortedNotesCount === 0,
      active: unsortedNotesCount > 0,
      tone: 'amber' as const,
      text:
        unsortedNotesCount === 0
          ? `Quick Notes cleared (${notesSortedCount} sorted)`
          : `${unsortedNotesCount} quick ${unsortedNotesCount === 1 ? 'note' : 'notes'} to sort`,
    },
    {
      done: staleTasksCount === 0,
      active: staleTasksCount > 0,
      tone: 'amber' as const,
      text:
        staleTasksCount === 0
          ? `Overdue tasks cleared (${staleTriagedCount} resolved)`
          : `${staleTasksCount} overdue ${staleTasksCount === 1 ? 'task' : 'tasks'} to clear`,
    },
    {
      done: filledOutcomes.length >= 3,
      active: filledOutcomes.length > 0 && filledOutcomes.length < 3,
      tone: 'zone' as const,
      text:
        filledOutcomes.length >= 3
          ? 'Top 3 outcomes locked (3 outcomes)'
          : filledOutcomes.length > 0
            ? `${filledOutcomes.length} of 3 outcomes set`
            : 'Top 3 outcomes not set',
    },
    {
      done: isCompleted,
      active: !isCompleted && (step === 4 || hasReflectionInput),
      tone: 'zone' as const,
      text: isCompleted
        ? 'Snapshot saved to Past Reviews'
        : step === 4 || hasReflectionInput
          ? 'Ready to save snapshot'
          : 'Reflection pending',
    },
  ];

  return (
    <aside className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] lg:sticky lg:top-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold tracking-[-0.015em] text-[#18181B]">
          Week at a Glance
        </h2>
        <span
          className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
          style={{
            backgroundColor: accent.softBg,
            color: accent.softText,
          }}
        >
          {activeZone}
        </span>
      </div>

      {/* Checklist */}
      <div className="mt-4">
        <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
          Review Checklist
        </div>
        <ul className="mt-2.5 space-y-2.5">
          {checklist.map((item) => {
            const dotBg = item.tone === 'amber' ? '#FFFBEB' : accent.softBg;
            const dotColor = item.tone === 'amber' ? '#D97706' : accent.primary;
            return (
              <li key={item.text} className="flex items-center gap-2.5 text-[12.5px]">
                {item.done ? (
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
                    <RiCheckLine className="h-3 w-3" />
                  </span>
                ) : item.active ? (
                  <span
                    className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: dotBg }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                  </span>
                ) : (
                  <span className="h-4.5 w-4.5 shrink-0 rounded-full border border-[#CBD5E1] bg-white" />
                )}
                <span
                  className={
                    item.done
                      ? 'font-medium text-[#15803D]'
                      : item.active
                        ? 'font-medium text-[#18181B]'
                        : 'text-[#64748B]'
                  }
                >
                  {item.text}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Dynamic Bottom Preview */}
      <div className="mt-5 border-t border-[#F1F5F9] pt-5">
        {step === 4 ? (
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
              Locked Outcomes
            </div>
            <div className="mt-2.5 space-y-2">
              {outcomes.map((out, idx) => (
                <div
                  key={out.id}
                  className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2.5"
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: accent.badgeBg,
                      color: accent.badgeText,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[12px] font-medium leading-snug ${
                        out.text.trim() ? 'text-[#18181B]' : 'italic text-[#94A3B8]'
                      }`}
                    >
                      {out.text.trim() || 'Outcome not entered'}
                    </div>
                    {out.target_name && (
                      <div className="mt-0.5 text-[10.5px] font-medium text-[#64748B]">
                        {out.target_name}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[11px] text-[#6B7280]">
              Saves snapshot to Past Reviews
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                {isPersonal ? 'Protected Personal Time' : 'Next Week Focus Blocks'}
              </span>
              {!isPersonal && scheduleBlocks.length > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#15803D] tabular-nums">
                  <RiFlashlightLine className="h-3 w-3" />
                  {formatDuration(
                    scheduleBlocks.reduce((s, b) => s + b.weeklyMinutes, 0)
                  )}
                </span>
              )}
            </div>

            <div className="mt-2.5 space-y-2">
              {scheduleBlocks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FB] px-3 py-4 text-center text-[11.5px] text-[#6B7280]">
                  {isPersonal
                    ? 'No Protected blocks configured in Weekly Plan yet.'
                    : 'No Focus blocks assigned in Weekly Plan yet.'}
                </div>
              ) : (
                scheduleBlocks.map((item) => (
                  <div
                    key={item.block.id}
                    className={`rounded-xl border px-3 py-2.5 ${
                      isPersonal
                        ? 'border-dashed border-[#FDE68A] bg-[#FFFBEB]/60'
                        : 'border-[#BBF7D0] bg-[#F0FDF4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[12px] font-semibold leading-snug ${
                          isPersonal ? 'text-[#78350F]' : 'text-[#14532D]'
                        }`}
                      >
                        {item.displayTitle}
                      </span>
                      {isPersonal ? (
                        <RiLockLine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                      ) : (
                        <span className="shrink-0 text-[10.5px] font-semibold text-[#15803D] tabular-nums">
                          {formatDuration(item.weeklyMinutes)}/wk
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] tabular-nums ${
                        isPersonal ? 'text-[#92400E]/80' : 'text-[#15803D]/80'
                      }`}
                    >
                      {getShortScheduleLabel(item)}
                    </div>
                    {!isPersonal && item.assignedProject && (
                      <div className="mt-1 text-[10.5px] font-medium text-[#166534]">
                        Assigned: {item.assignedProject.name}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
