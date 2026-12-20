import { RiFlashlightLine, RiLockLine } from 'react-icons/ri';
import type { Project, Zone } from '../../types/cadence';
import {
  formatDuration,
  getShortScheduleLabel,
  type EnrichedScheduleBlock,
} from '../../utils/weeklyPlan';
import {
  getZoneAccentTokens,
  type ReviewOutcomeItem,
} from '../../utils/weeklyReview';
import { ProjectAvatarSelect } from '../weekly-plan/ProjectAvatarSelect';
import type { ReviewInboxTarget } from './ReviewStepClearInbox';

interface ReviewStepPlanNextWeekProps {
  activeZone: Zone;
  outcomes: ReviewOutcomeItem[];
  targets: ReviewInboxTarget[];
  activeProjects: Project[];
  focusBlocks: EnrichedScheduleBlock[];
  onChangeOutcome: (
    idx: number,
    patch: Partial<Pick<ReviewOutcomeItem, 'text' | 'target_id' | 'target_name'>>
  ) => void;
  onReassignBlockProject: (blockId: string, projectId: string) => void;
}

export function ReviewStepPlanNextWeek({
  activeZone,
  outcomes,
  targets,
  activeProjects,
  focusBlocks,
  onChangeOutcome,
  onReassignBlockProject,
}: ReviewStepPlanNextWeekProps) {
  const accent = getZoneAccentTokens(activeZone);
  const isPersonal = activeZone === 'Personal';
  const totalFocusMinutes = focusBlocks.reduce((s, b) => s + b.weeklyMinutes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#18181B]">
          Plan Next Week
        </h2>
        <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
          Commit to 3 clear outcomes and confirm the exact Weekly Plan blocks that protect them.
        </p>
      </div>

      {/* Top 3 Outcomes */}
      <div>
        <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
          Top 3 Outcomes for Next Week
        </div>

        <div className="space-y-2.5">
          {outcomes.map((outcome, idx) => (
            <div
              key={outcome.id}
              className="flex flex-col gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 transition-colors focus-within:border-[#CBD5E1] focus-within:bg-white sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold tabular-nums"
                  style={{
                    backgroundColor: accent.badgeBg,
                    color: accent.badgeText,
                  }}
                >
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={outcome.text}
                  onChange={(e) => onChangeOutcome(idx, { text: e.target.value })}
                  placeholder={
                    idx === 0
                      ? isPersonal
                        ? 'e.g. Confirm painting quote & finalize family dates'
                        : 'e.g. Ship v1 onboarding flow'
                      : idx === 1
                        ? isPersonal
                          ? 'e.g. Complete monthly SIPs and tenant rent check'
                          : 'e.g. Publish 2 high-intent templates'
                        : isPersonal
                          ? 'e.g. Buy gift for upcoming birthday'
                          : 'e.g. Close remaining vendor reviews'
                  }
                  className="min-w-0 flex-1 bg-transparent py-1 text-[13px] font-medium text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>

              <select
                aria-label={`Target for outcome ${idx + 1}`}
                value={outcome.target_id}
                onChange={(e) => {
                  const selected = targets.find((t) => t.id === e.target.value);
                  onChangeOutcome(idx, {
                    target_id: selected?.id ?? '',
                    target_name: selected?.name ?? '',
                  });
                }}
                className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#334155] focus:border-[#5B5BD6] focus:outline-none sm:w-[168px]"
              >
                <option value="">
                  {isPersonal ? 'Select Space' : 'Select Project'}
                </option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Confirm Focus Blocks / Protected Personal Time */}
      <div className="border-t border-[#F1F5F9] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
              {isPersonal ? 'Protected Personal Time' : 'Confirm Focus Blocks'}
            </div>
            <div className="text-[11.5px] text-[#6B7280]">
              Synced directly with Weekly Plan — edits save immediately.
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold tabular-nums ${
              isPersonal
                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                : 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
            }`}
          >
            {isPersonal ? (
              <RiLockLine className="h-3.5 w-3.5 text-[#D97706]" />
            ) : (
              <RiFlashlightLine className="h-3.5 w-3.5 text-[#16A34A]" />
            )}
            {formatDuration(totalFocusMinutes)} {isPersonal ? 'Protected / wk' : 'Focus / wk'}
          </span>
        </div>

        {focusBlocks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-6 text-center text-[12.5px] text-[#6B7280]">
            {isPersonal
              ? 'No Protected blocks defined yet. Add them in Planning → Weekly Plan.'
              : 'No Focus blocks defined yet. Add them in Planning → Weekly Plan.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {focusBlocks.map((item) => (
              <div
                key={item.block.id}
                style={{
                  borderLeft: isPersonal ? '3px solid #D97706' : '3px solid #16A34A',
                }}
                className={`rounded-xl border p-3.5 ${
                  isPersonal
                    ? 'border-[#FDE68A] bg-[#FFFBEB]'
                    : 'border-[#BBF7D0] bg-[#F0FDF4]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13px] font-semibold ${
                        isPersonal ? 'text-[#78350F]' : 'text-[#14532D]'
                      }`}
                    >
                      {item.displayTitle}
                    </div>
                    <div
                      className={`mt-0.5 text-[11.5px] tabular-nums ${
                        isPersonal ? 'text-[#92400E]' : 'text-[#15803D]'
                      }`}
                    >
                      {getShortScheduleLabel(item)} ({formatDuration(item.weeklyMinutes)}/wk)
                    </div>
                  </div>
                  {isPersonal && (
                    <RiLockLine className="h-4 w-4 shrink-0 text-[#D97706]" />
                  )}
                </div>

                {!isPersonal && (
                  <div className="mt-3 border-t border-[#DCFCE7] pt-2.5">
                    <label className="mb-1 block text-[10.5px] font-medium text-[#15803D]">
                      Assigned Active Project
                    </label>
                    <ProjectAvatarSelect
                      compact
                      value={item.block.assignedProjectId ?? ''}
                      projects={activeProjects}
                      onChange={(pid) => onReassignBlockProject(item.block.id, pid)}
                      ariaLabel={`Assigned project for ${item.displayTitle}`}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
