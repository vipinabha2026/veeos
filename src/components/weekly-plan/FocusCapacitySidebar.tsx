import { RiBarChartGroupedLine, RiRefreshLine } from 'react-icons/ri';
import type { Project } from '../../types/cadence';
import {
  formatDuration,
  formatHoursCompact,
  getShortScheduleLabel,
  type WeeklyCapacitySummary,
} from '../../utils/weeklyPlan';
import { ProjectAvatarSelect } from './ProjectAvatarSelect';

interface FocusCapacitySidebarProps {
  capacity: WeeklyCapacitySummary;
  activeProjects: Project[];
  onAssignProject: (blockId: string, projectId: string) => void;
}

export function FocusCapacitySidebar({
  capacity,
  activeProjects,
  onAssignProject,
}: FocusCapacitySidebarProps) {
  const total = Math.max(1, capacity.totalMinutes);
  const fixedPct = (capacity.fixedMinutes / total) * 100;
  const protectedPct = (capacity.protectedMinutes / total) * 100;
  const focusPct = (capacity.focusMinutes / total) * 100;

  return (
    <aside className="rounded-xl border border-[#E5E7EB] bg-white p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] text-[#475569]">
          <RiBarChartGroupedLine className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-[14.5px] font-bold tracking-[-0.015em] text-[#18181B]">
            Focus Allocation &amp; Capacity
          </h2>
          <p className="text-[12px] text-[#6B7280]">
            Weekly capacity and active focus sessions
          </p>
        </div>
      </div>

      {/* Primary KPI */}
      <div className="mt-5">
        <div className="text-[11.5px] font-semibold text-[#475569]">
          Weekly Focus Capacity
        </div>
        <div className="mt-0.5 text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#18181B] tabular-nums">
          {formatDuration(capacity.focusMinutes)}{' '}
          <span className="text-[18px] font-semibold text-[#64748B]">/ wk</span>
        </div>
        <div className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
          Across {capacity.focusCount} Focus {capacity.focusCount === 1 ? 'Block' : 'Blocks'}
        </div>
      </div>

      {/* Stacked Horizontal Capacity Bar */}
      <div className="mt-4">
        <div className="flex h-6 w-full overflow-hidden rounded-lg bg-[#F1F5F9]">
          {capacity.fixedMinutes > 0 && (
            <div
              className="flex items-center overflow-hidden bg-[#CBD5E1] px-2 text-[10.5px] font-semibold text-[#1E293B] whitespace-nowrap transition-all tabular-nums"
              style={{ width: `${Math.max(fixedPct, 12)}%` }}
              title={`Fixed Routine: ${formatDuration(capacity.fixedMinutes)}`}
            >
              {fixedPct >= 22 && `Fixed (${formatHoursCompact(capacity.fixedMinutes)})`}
            </div>
          )}
          {capacity.protectedMinutes > 0 && (
            <div
              className="flex items-center overflow-hidden bg-[#FDE68A] px-2 text-[10.5px] font-semibold text-[#92400E] whitespace-nowrap transition-all tabular-nums"
              style={{ width: `${Math.max(protectedPct, 8)}%` }}
              title={`Protected Time: ${formatDuration(capacity.protectedMinutes)}`}
            >
              {protectedPct >= 16 && `Prot. (${formatHoursCompact(capacity.protectedMinutes)})`}
            </div>
          )}
          {capacity.focusMinutes > 0 && (
            <div
              className="flex items-center overflow-hidden bg-[#16A34A] px-2 text-[10.5px] font-semibold text-white whitespace-nowrap transition-all tabular-nums"
              style={{ width: `${Math.max(focusPct, 8)}%` }}
              title={`Focus Time: ${formatDuration(capacity.focusMinutes)}`}
            >
              {focusPct >= 16 && `Focus (${formatHoursCompact(capacity.focusMinutes)})`}
            </div>
          )}
        </div>

        {/* Itemized breakdown */}
        <div className="mt-3 space-y-1.5 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[#475569]">
              <span className="h-2 w-2 rounded-full bg-[#CBD5E1]" />
              Fixed Routine
            </span>
            <span className="font-semibold text-[#18181B] tabular-nums">
              {formatDuration(capacity.fixedMinutes)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[#475569]">
              <span className="h-2 w-2 rounded-full bg-[#EAB308]" />
              Protected Time
            </span>
            <span className="font-semibold text-[#18181B] tabular-nums">
              {formatDuration(capacity.protectedMinutes)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[#475569]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              Focus Time
            </span>
            <span className="font-semibold text-[#15803D] tabular-nums">
              {formatDuration(capacity.focusMinutes)}
            </span>
          </div>
        </div>
      </div>

      {/* Assigned Focus Blocks List */}
      <div className="mt-6 border-t border-[#F1F5F9] pt-5">
        <h3 className="text-[13px] font-bold text-[#18181B]">
          Assigned Focus Blocks
        </h3>
        <p className="text-[11.5px] text-[#6B7280] tabular-nums">
          Active focus slots across the week ({capacity.focusCount})
        </p>

        <div className="mt-3 space-y-2.5">
          {capacity.focusBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FB] px-3 py-5 text-center text-[12px] text-[#6B7280]">
              No open focus blocks yet. Add a Focus block to assign Active projects.
            </div>
          ) : (
            capacity.focusBlocks.map((item) => (
              <div
                key={item.block.id}
                className="rounded-xl border border-[#E5E7EB] bg-white p-3"
              >
                <div className="text-[12.5px] font-semibold text-[#18181B]">
                  {item.displayTitle}
                </div>
                <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                  {getShortScheduleLabel(item)} ({formatDuration(item.weeklyMinutes)}/wk)
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="shrink-0 text-[11px] font-medium text-[#6B7280]">
                    Assigned Active Project
                  </span>
                  <ProjectAvatarSelect
                    compact
                    alignRight
                    value={item.block.assignedProjectId ?? ''}
                    projects={activeProjects}
                    onChange={(pid) => onAssignProject(item.block.id, pid)}
                    ariaLabel={`Assigned project for ${item.displayTitle}`}
                    className="w-[155px] shrink-0"
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5 border-t border-[#F1F5F9] pt-3.5 text-[11.5px] text-[#6B7280]">
        <RiRefreshLine className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
        <span>Changes sync automatically with Active Projects</span>
      </div>
    </aside>
  );
}
