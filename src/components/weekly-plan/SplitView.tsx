import { useState } from 'react';
import { RiAddLine, RiLockLine, RiPencilLine } from 'react-icons/ri';
import type { BlueprintColumn, Project } from '../../types/cadence';
import {
  COLUMN_META_MAP,
  PROTECTED_STRIPE_STYLE,
  WEEKLY_COLUMNS,
  formatDuration,
  sortEnrichedBlocks,
  type EnrichedScheduleBlock,
  type WeeklyCapacitySummary,
} from '../../utils/weeklyPlan';
import { FocusCapacitySidebar } from './FocusCapacitySidebar';
import { ProjectAvatarSelect } from './ProjectAvatarSelect';

interface SplitViewProps {
  blocksByColumn: Record<BlueprintColumn, EnrichedScheduleBlock[]>;
  capacity: WeeklyCapacitySummary;
  activeProjects: Project[];
  onEditBlock: (item: EnrichedScheduleBlock) => void;
  onAssignProject: (blockId: string, projectId: string) => void;
  onAddBlockForColumn: (column: BlueprintColumn) => void;
}

export function SplitView({
  blocksByColumn,
  capacity,
  activeProjects,
  onEditBlock,
  onAssignProject,
  onAddBlockForColumn,
}: SplitViewProps) {
  const [activeColumn, setActiveColumn] = useState<BlueprintColumn>('weekday');
  const activeMeta = COLUMN_META_MAP[activeColumn];
  const sortedRows = sortEnrichedBlocks(blocksByColumn[activeColumn]);

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,65%)_minmax(0,35%)]">
      {/* LEFT PANEL: Tabbed Day-Group Schedule */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white">
        {/* Top Bar with Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E5E7EB] px-4 py-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-1">
            {WEEKLY_COLUMNS.map((col) => {
              const active = activeColumn === col.id;
              const count = blocksByColumn[col.id].length;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveColumn(col.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#18181B] text-white'
                      : 'text-[#64748B] hover:bg-white hover:text-[#18181B]'
                  }`}
                >
                  <span className="truncate">{col.title}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E5E7EB]/80 text-[#475569]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onAddBlockForColumn(activeColumn)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#18181B] transition-colors hover:bg-[#F8F9FB]"
          >
            <RiAddLine className="h-3.5 w-3.5" />
            Add Block
          </button>
        </div>

        {/* Horizontal Schedule Rows */}
        <div className="space-y-2.5 p-4">
          {sortedRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FB] px-4 py-10 text-center text-[12.5px] text-[#6B7280]">
              No blocks scheduled for {activeMeta.title} yet.
            </div>
          ) : (
            sortedRows.map((item) => {
              const isFocus = item.kind === 'focus';
              const isProtected = item.kind === 'protected';
              const timeLabel = item.parsed.daySubset
                ? `${item.parsed.formattedRange} · ${item.parsed.daySubset}`
                : item.parsed.formattedRange;

              return (
                <div
                  key={item.block.id}
                  style={isProtected ? PROTECTED_STRIPE_STYLE : undefined}
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    isFocus
                      ? 'border-[#22C55E]/70 bg-[#F0FDF4] hover:border-[#16A34A]'
                      : isProtected
                        ? 'border-dashed border-[#D1D5DB] text-[#475569]'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    {/* Fixed-width Left Time Column */}
                    <div
                      className={`w-[144px] shrink-0 text-[11.5px] font-medium leading-snug tabular-nums ${
                        isFocus ? 'text-[#15803D]' : 'text-[#64748B]'
                      }`}
                    >
                      {timeLabel}
                    </div>

                    {/* Thin Vertical Accent Bar */}
                    <span
                      className="h-9 w-[3px] shrink-0 rounded-full"
                      style={{
                        backgroundColor: isFocus
                          ? '#16A34A'
                          : isProtected
                            ? '#D97706'
                            : '#CBD5E1',
                      }}
                    />

                    {/* Title + Inline Project Picker for Focus */}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`flex items-center gap-1.5 text-[13px] font-semibold leading-snug ${
                          isFocus
                            ? 'text-[#14532D]'
                            : isProtected
                              ? 'text-[#334155]'
                              : 'text-[#18181B]'
                        }`}
                      >
                        <span>{item.displayTitle}</span>
                        {isProtected && (
                          <RiLockLine className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        )}
                      </div>

                      {isFocus && (
                        <div className="mt-1.5 max-w-[210px]">
                          <ProjectAvatarSelect
                            compact
                            value={item.block.assignedProjectId ?? ''}
                            projects={activeProjects}
                            onChange={(pid) => onAssignProject(item.block.id, pid)}
                            ariaLabel={`Assigned project for ${item.displayTitle}`}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Pills & Edit Pencil */}
                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isFocus
                          ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D]'
                          : 'border-[#E5E7EB] bg-white text-[#475569]'
                      }`}
                    >
                      {formatDuration(item.parsed.durationMinutes)}
                    </span>

                    {isFocus ? (
                      <span className="rounded border border-[#BBF7D0] bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#15803D]">
                        Focus
                      </span>
                    ) : isProtected ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                        <RiLockLine className="h-2.5 w-2.5" />
                        Protected
                      </span>
                    ) : (
                      <span className="rounded bg-[#E5E7EB]/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#475569]">
                        Fixed
                      </span>
                    )}

                    {!item.isOtherZoneSlot ? (
                      <button
                        type="button"
                        aria-label={`Edit ${item.displayTitle}`}
                        onClick={() => onEditBlock(item)}
                        className={`rounded-md p-1 transition-colors ${
                          isFocus
                            ? 'text-[#15803D]/70 hover:bg-white/80 hover:text-[#14532D]'
                            : 'text-[#94A3B8] hover:bg-white hover:text-[#18181B]'
                        }`}
                      >
                        <RiPencilLine className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="w-5.5" />
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Bottom Dashed Add Button */}
          <button
            type="button"
            onClick={() => onAddBlockForColumn(activeColumn)}
            className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB]/70 py-2.5 text-[12px] font-medium text-[#6B7280] transition-colors hover:border-[#94A3B8] hover:bg-[#F3F4F6] hover:text-[#18181B]"
          >
            <RiAddLine className="h-3.5 w-3.5" />
            Add Block to {activeMeta.title}
          </button>
        </div>
      </section>

      {/* RIGHT PANEL: Focus Allocation & Capacity Sidebar */}
      <FocusCapacitySidebar
        capacity={capacity}
        activeProjects={activeProjects}
        onAssignProject={onAssignProject}
      />
    </div>
  );
}
