import { useMemo } from 'react';
import { RiLockLine, RiPencilLine } from 'react-icons/ri';
import type { BlueprintColumn, Project } from '../../types/cadence';
import {
  PROTECTED_STRIPE_STYLE,
  TIMELINE_END_MINUTES,
  TIMELINE_START_MINUTES,
  WEEKLY_COLUMNS,
  findOpenGaps,
  formatDuration,
  sortEnrichedBlocks,
  type EnrichedScheduleBlock,
  type OpenSlotGap,
} from '../../utils/weeklyPlan';
import { ProjectAvatarSelect } from './ProjectAvatarSelect';

const HOUR_HEIGHT = 54;
const TOTAL_HOURS = (TIMELINE_END_MINUTES - TIMELINE_START_MINUTES) / 60; // 17
const BASE_GRID_HEIGHT = TOTAL_HOURS * HOUR_HEIGHT;

const HOUR_LABELS = Array.from({ length: TOTAL_HOURS + 1 }, (_, idx) => {
  const hour24 = 6 + idx;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    hour24,
    label: `${h12} ${period}`,
    top: idx * HOUR_HEIGHT,
  };
});

type PlacedItem =
  | {
      type: 'block';
      id: string;
      top: number;
      height: number;
      rawHeight: number;
      data: EnrichedScheduleBlock;
    }
  | {
      type: 'gap';
      id: string;
      top: number;
      height: number;
      data: OpenSlotGap;
    };

function layoutColumnItems(
  column: BlueprintColumn,
  blocks: EnrichedScheduleBlock[]
): { placed: PlacedItem[]; contentHeight: number } {
  const sorted = sortEnrichedBlocks(blocks);
  const gaps = findOpenGaps(column, sorted);

  const candidates: PlacedItem[] = [
    ...sorted.map((item) => {
      const clampedStart = Math.max(TIMELINE_START_MINUTES, item.parsed.startMinutes);
      const clampedEnd = Math.min(TIMELINE_END_MINUTES, Math.max(clampedStart + 30, item.parsed.endMinutes));
      const rawTop = ((clampedStart - TIMELINE_START_MINUTES) / 60) * HOUR_HEIGHT;
      const rawHeight = ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT;
      const minH = item.kind === 'focus' ? 92 : item.displayTitle.length > 26 ? 60 : 50;
      return {
        type: 'block' as const,
        id: item.block.id,
        top: rawTop,
        height: Math.max(minH, rawHeight - 4),
        rawHeight,
        data: item,
      };
    }),
    ...gaps.map((gap) => {
      const rawTop = ((gap.startMinutes - TIMELINE_START_MINUTES) / 60) * HOUR_HEIGHT;
      const rawHeight = ((gap.endMinutes - gap.startMinutes) / 60) * HOUR_HEIGHT;
      return {
        type: 'gap' as const,
        id: gap.id,
        top: rawTop + 2,
        height: Math.max(34, rawHeight - 6),
        data: gap,
      };
    }),
  ];

  candidates.sort((a, b) => {
    if (Math.abs(a.top - b.top) > 1) return a.top - b.top;
    return a.type === 'block' ? -1 : 1;
  });

  const placed: PlacedItem[] = [];
  let maxBottom = BASE_GRID_HEIGHT;

  for (const item of candidates) {
    const prev = placed[placed.length - 1];
    let top = item.top;
    let height = item.height;
    if (prev) {
      const prevBottom = prev.top + prev.height + 4;
      if (top < prevBottom) {
        // Keep gaps compact if squeezed by a block's min-height
        if (item.type === 'gap' && prev.type === 'block') {
          const room = item.top + item.height - prevBottom;
          if (room < 28) continue;
          top = prevBottom;
          height = room;
        } else {
          top = prevBottom;
        }
      }
    }
    placed.push({ ...item, top, height });
    maxBottom = Math.max(maxBottom, top + height + 10);
  }

  return { placed, contentHeight: maxBottom };
}

interface TimelineGridViewProps {
  blocksByColumn: Record<BlueprintColumn, EnrichedScheduleBlock[]>;
  activeProjects: Project[];
  onEditBlock: (item: EnrichedScheduleBlock) => void;
  onAssignProject: (blockId: string, projectId: string) => void;
  onAddGapSlot: (gap: OpenSlotGap) => void;
}

export function TimelineGridView({
  blocksByColumn,
  activeProjects,
  onEditBlock,
  onAssignProject,
  onAddGapSlot,
}: TimelineGridViewProps) {
  const { layouts, gridHeight } = useMemo(() => {
    const wd = layoutColumnItems('weekday', blocksByColumn.weekday);
    const sat = layoutColumnItems('saturday', blocksByColumn.saturday);
    const sun = layoutColumnItems('sunday', blocksByColumn.sunday);
    return {
      layouts: { weekday: wd.placed, saturday: sat.placed, sunday: sun.placed },
      gridHeight: Math.max(wd.contentHeight, sat.contentHeight, sun.contentHeight, BASE_GRID_HEIGHT),
    };
  }, [blocksByColumn]);

  return (
    <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white">
      <div className="min-w-[880px]">
        {/* Sticky Column Headers */}
        <div className="grid grid-cols-[60px_repeat(3,minmax(0,1fr))] border-b border-[#E5E7EB] bg-white">
          <div className="border-r border-[#F1F5F9]" />
          {WEEKLY_COLUMNS.map((col, idx) => {
            const count = blocksByColumn[col.id].length;
            return (
              <div
                key={col.id}
                className={`flex items-start justify-between gap-2 px-4 py-3.5 ${
                  idx < 2 ? 'border-r border-[#E5E7EB]' : ''
                }`}
              >
                <div className="min-w-0">
                  <h2 className="text-[13.5px] font-bold tracking-[-0.01em] text-[#18181B]">
                    {col.title}
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#6B7280]">
                    {col.subtitle}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] tabular-nums">
                  {count} {count === 1 ? 'block' : 'blocks'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Proportional Grid Body */}
        <div
          className="relative grid grid-cols-[60px_repeat(3,minmax(0,1fr))] bg-[#FCFCFD]"
          style={{ height: `${gridHeight}px` }}
        >
          {/* Left Time Axis */}
          <div className="relative border-r border-[#F1F5F9] bg-white">
            {HOUR_LABELS.map((h) => (
              <div
                key={h.hour24}
                className="pointer-events-none absolute right-2.5 text-[10.5px] font-medium text-[#64748B] tabular-nums"
                style={{ top: `${h.top + (h.hour24 === 6 ? 2 : -7)}px` }}
              >
                {h.label}
              </div>
            ))}
          </div>

          {/* 3 Day-Group Columns */}
          {WEEKLY_COLUMNS.map((col, colIdx) => {
            const items = layouts[col.id];
            return (
              <div
                key={col.id}
                className={`relative ${colIdx < 2 ? 'border-r border-[#E5E7EB]' : ''}`}
              >
                {/* Horizontal Hour Guide Lines */}
                {HOUR_LABELS.slice(1).map((h) => (
                  <div
                    key={h.hour24}
                    className="pointer-events-none absolute inset-x-0 border-t border-[#F1F5F9]"
                    style={{ top: `${h.top}px` }}
                  />
                ))}

                {/* Placed Blocks & Open Slot Gaps */}
                {items.map((placedItem) => {
                  if (placedItem.type === 'gap') {
                    const gap = placedItem.data;
                    return (
                      <button
                        key={gap.id}
                        type="button"
                        onClick={() => onAddGapSlot(gap)}
                        style={{
                          top: `${placedItem.top}px`,
                          height: `${placedItem.height}px`,
                        }}
                        className="group absolute inset-x-2.5 flex items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-white/55 px-3 text-[11.5px] font-medium text-[#94A3B8] transition-colors hover:border-[#94A3B8] hover:bg-[#F8F9FB] hover:text-[#334155]"
                        title={`Add block (${gap.startHHMM} – ${gap.endHHMM})`}
                      >
                        <span className="truncate">{gap.label}</span>
                      </button>
                    );
                  }

                  const item = placedItem.data;
                  const isLarge = placedItem.height >= 135;
                  const isCompact = placedItem.height < 64;
                  const subsetText = item.parsed.daySubset ? ` · ${item.parsed.daySubset}` : '';
                  const metaText = `${item.parsed.formattedRange}${subsetText} · ${formatDuration(item.parsed.durationMinutes)}`;

                  if (item.kind === 'protected') {
                    return (
                      <div
                        key={item.block.id}
                        style={{
                          top: `${placedItem.top}px`,
                          height: `${placedItem.height}px`,
                          ...PROTECTED_STRIPE_STYLE,
                        }}
                        className={`group absolute inset-x-2.5 flex flex-col rounded-xl border border-dashed border-[#D1D5DB] px-3 py-2 text-[#475569] transition-colors ${
                          isLarge ? 'justify-between' : 'justify-start'
                        } ${item.isOtherZoneSlot ? 'select-none' : 'hover:border-[#94A3B8]'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-medium text-[#64748B] tabular-nums">
                              {metaText}
                            </div>
                            {!isLarge && (
                              <div className="mt-0.5 line-clamp-2 text-[12px] font-semibold leading-tight text-[#334155]">
                                {item.displayTitle}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                              <RiLockLine className="h-2.5 w-2.5" />
                              Protected
                            </span>
                            {!item.isOtherZoneSlot && (
                              <button
                                type="button"
                                aria-label={`Edit ${item.displayTitle}`}
                                onClick={() => onEditBlock(item)}
                                className="rounded-md p-1 text-[#94A3B8] opacity-70 transition-all hover:bg-white hover:text-[#18181B] group-hover:opacity-100"
                              >
                                <RiPencilLine className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {isLarge && (
                          <div className="my-auto text-center">
                            <div className="text-[13px] font-semibold text-[#334155]">
                              {item.displayTitle}
                            </div>
                          </div>
                        )}
                        {isLarge && <div className="h-2" />}
                      </div>
                    );
                  }

                  if (item.kind === 'focus') {
                    return (
                      <div
                        key={item.block.id}
                        style={{
                          top: `${placedItem.top}px`,
                          height: `${placedItem.height}px`,
                          borderLeft: '3px solid #16A34A',
                        }}
                        className="group absolute inset-x-2.5 flex flex-col justify-between rounded-xl border border-[#22C55E]/70 bg-[#F0FDF4] px-2.5 py-1.5 text-[#18181B] transition-all hover:z-20 hover:border-[#16A34A] focus-within:z-30"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate text-[11px] font-medium text-[#15803D] tabular-nums">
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
                                className="rounded-md p-1 text-[#15803D]/70 transition-colors hover:bg-white/80 hover:text-[#14532D]"
                              >
                                <RiPencilLine className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-[12px] font-semibold leading-tight text-[#14532D]">
                            {item.displayTitle}
                          </div>
                        </div>

                        <div className="mt-1.5">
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
                      style={{
                        top: `${placedItem.top}px`,
                        height: `${placedItem.height}px`,
                      }}
                      className={`group absolute inset-x-2.5 flex flex-col rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-[#18181B] transition-colors hover:border-[#CBD5E1] ${
                        isCompact ? 'justify-center py-1.5' : isLarge ? 'justify-between py-2.5' : 'justify-start py-2'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-medium text-[#6B7280] tabular-nums">
                            {metaText}
                          </div>
                          {!isLarge && (
                            <div className="mt-0.5 line-clamp-2 text-[12px] font-semibold leading-tight text-[#18181B]">
                              {item.displayTitle}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="rounded bg-[#E5E7EB]/80 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#475569]">
                            Fixed
                          </span>
                          <button
                            type="button"
                            aria-label={`Edit ${item.displayTitle}`}
                            onClick={() => onEditBlock(item)}
                            className="rounded-md p-1 text-[#94A3B8] opacity-70 transition-all hover:bg-white hover:text-[#18181B] group-hover:opacity-100"
                          >
                            <RiPencilLine className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isLarge && (
                        <div className="my-auto px-2 text-center">
                          <div className="text-[13.5px] font-semibold text-[#18181B]">
                            {item.displayTitle}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#6B7280]">
                            Daily routine · {formatDuration(item.parsed.durationMinutes)} block
                          </div>
                        </div>
                      )}
                      {isLarge && <div className="h-2" />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
