import { RiAddLine, RiCalendarLine, RiLockLine, RiPencilLine } from 'react-icons/ri';
import type { BlueprintColumn, Project } from '../../types/cadence';
import {
  PROTECTED_STRIPE_STYLE,
  WEEKLY_COLUMNS,
  formatDuration,
  sortEnrichedBlocks,
  type EnrichedScheduleBlock,
} from '../../utils/weeklyPlan';
import { ProjectAvatarSelect } from './ProjectAvatarSelect';

interface CardsViewProps {
  blocksByColumn: Record<BlueprintColumn, EnrichedScheduleBlock[]>;
  activeProjects: Project[];
  onEditBlock: (item: EnrichedScheduleBlock) => void;
  onAssignProject: (blockId: string, projectId: string) => void;
  onAddBlockForColumn: (column: BlueprintColumn) => void;
}

export function CardsView({
  blocksByColumn,
  activeProjects,
  onEditBlock,
  onAssignProject,
  onAddBlockForColumn,
}: CardsViewProps) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {WEEKLY_COLUMNS.map((col) => {
        const sorted = sortEnrichedBlocks(blocksByColumn[col.id]);
        const needsPlaceholder = sorted.length < 3;

        return (
          <section
            key={col.id}
            className="flex flex-col rounded-xl border border-[#E5E7EB] bg-white"
          >
            {/* Column Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-[14px] font-bold tracking-[-0.01em] text-[#18181B]">
                  {col.title}
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                  {col.subtitle}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] tabular-nums">
                {sorted.length} {sorted.length === 1 ? 'block' : 'blocks'}
              </span>
            </div>

            {/* Stacked Cards */}
            <div className="flex flex-1 flex-col gap-2.5 p-3">
              {sorted.map((item) => {
                const subsetText = item.parsed.daySubset ? ` · ${item.parsed.daySubset}` : '';
                const metaText = `${item.parsed.formattedRange}${subsetText} · ${formatDuration(item.parsed.durationMinutes)}`;

                if (item.kind === 'protected') {
                  return (
                    <div
                      key={item.block.id}
                      style={PROTECTED_STRIPE_STYLE}
                      className={`group rounded-xl border border-dashed border-[#D1D5DB] p-3.5 transition-colors ${
                        item.isOtherZoneSlot ? 'select-none' : 'hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                          {metaText}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                            <RiLockLine className="h-2.5 w-2.5" />
                            Protected
                          </span>
                          {!item.isOtherZoneSlot && (
                            <button
                              type="button"
                              aria-label={`Edit ${item.displayTitle}`}
                              onClick={() => onEditBlock(item)}
                              className="rounded-md p-1 text-[#94A3B8] hover:bg-white hover:text-[#18181B]"
                            >
                              <RiPencilLine className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#334155]">
                        <span>{item.displayTitle}</span>
                      </div>
                    </div>
                  );
                }

                if (item.kind === 'focus') {
                  return (
                    <div
                      key={item.block.id}
                      style={{ borderLeft: '3px solid #16A34A' }}
                      className="rounded-xl border border-[#22C55E]/70 bg-[#F0FDF4] p-3.5 transition-colors hover:border-[#16A34A]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#15803D] tabular-nums">
                          {metaText}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="rounded border border-[#BBF7D0] bg-[#DCFCE7] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#15803D]">
                            Focus
                          </span>
                          <button
                            type="button"
                            aria-label={`Edit ${item.displayTitle}`}
                            onClick={() => onEditBlock(item)}
                            className="rounded-md p-1 text-[#15803D]/70 hover:bg-white/80 hover:text-[#14532D]"
                          >
                            <RiPencilLine className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1.5 text-[13px] font-semibold text-[#14532D]">
                        {item.displayTitle}
                      </div>

                      <div className="mt-3 border-t border-[#DCFCE7] pt-2.5">
                        <label className="mb-1 block text-[10.5px] font-medium text-[#15803D]">
                          Assigned Active Project
                        </label>
                        <ProjectAvatarSelect
                          compact
                          value={item.block.assignedProjectId ?? ''}
                          projects={activeProjects}
                          onChange={(pid) => onAssignProject(item.block.id, pid)}
                          ariaLabel={`Assigned project for ${item.displayTitle}`}
                        />
                      </div>
                    </div>
                  );
                }

                // Fixed block
                return (
                  <div
                    key={item.block.id}
                    className="group rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 transition-colors hover:border-[#CBD5E1]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                        {metaText}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="rounded bg-[#E5E7EB]/80 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#475569]">
                          Fixed
                        </span>
                        <button
                          type="button"
                          aria-label={`Edit ${item.displayTitle}`}
                          onClick={() => onEditBlock(item)}
                          className="rounded-md p-1 text-[#94A3B8] hover:bg-white hover:text-[#18181B]"
                        >
                          <RiPencilLine className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 text-[13px] font-semibold text-[#18181B]">
                      {item.displayTitle}
                    </div>
                  </div>
                );
              })}

              {/* Empty Space Placeholder (< 3 blocks) */}
              {needsPlaceholder && (
                <button
                  type="button"
                  onClick={() => onAddBlockForColumn(col.id)}
                  className="flex flex-1 min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB]/70 px-4 py-8 text-center text-[12px] font-medium text-[#6B7280] transition-colors hover:border-[#94A3B8] hover:bg-[#F3F4F6] hover:text-[#18181B]"
                >
                  <RiCalendarLine className="h-4.5 w-4.5 text-[#94A3B8]" />
                  <span>+ Add {col.shortTitle} Focus or Routine Block</span>
                </button>
              )}
            </div>

            {/* Anchored Column Footer */}
            <div className="border-t border-[#E5E7EB] p-3">
              <button
                type="button"
                onClick={() => onAddBlockForColumn(col.id)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white py-2 text-[12px] font-semibold text-[#475569] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8F9FB] hover:text-[#18181B]"
              >
                <RiAddLine className="h-3.5 w-3.5" />
                Add Block
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
