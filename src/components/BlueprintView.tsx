import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  PILLAR_COLORS,
  type BlueprintColumn,
  type ScheduleBlock,
} from '../types/cadence';
import {
  resolveProjectZone,
  selectProjectsForZone,
} from '../utils/zoneFirewall';
import { formatTimeRangeText12h } from '../utils/timeFormat';

const COLUMNS: { id: BlueprintColumn; title: string; subtitle: string }[] = [
  {
    id: 'weekday',
    title: 'Mon – Fri Routine',
    subtitle: 'Fixed work hours, commute & short evening focus',
  },
  {
    id: 'saturday',
    title: 'Saturday',
    subtitle: 'Work hours & evening rest',
  },
  {
    id: 'sunday',
    title: 'Sunday Deep Focus & Review',
    subtitle: 'Quiet focus time, finances & weekly planning',
  },
];

export function BlueprintView() {
  const { state, updateScheduleBlock, addScheduleBlock, deleteScheduleBlock } =
    useCadence();

  const effectiveZone = state.partnerMode ? 'Personal' : state.activeZone;

  const activeProjects = useMemo(
    () =>
      selectProjectsForZone(
        state.projects,
        state.activeZone,
        state.partnerMode
      ).filter((p) => p.status === 'Active'),
    [state.projects, state.activeZone, state.partnerMode]
  );

  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const [addingColumn, setAddingColumn] = useState<BlueprintColumn | null>(
    null
  );
  const [newTime, setNewTime] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<'hard-lock' | 'sprint-slot'>(
    'sprint-slot'
  );
  const [newProjectId, setNewProjectId] = useState<string>(
    activeProjects[0]?.id ?? ''
  );

  const startEditing = (block: ScheduleBlock) => {
    setEditingId(block.id);
    setEditTime(block.timeRange);
    setEditTitle(block.title);
  };

  const saveEdit = (blockId: string) => {
    if (editTime.trim() && editTitle.trim()) {
      updateScheduleBlock(blockId, {
        timeRange: editTime.trim(),
        title: editTitle.trim(),
      });
    }
    setEditingId(null);
  };

  const handleAddBlock = (e: React.FormEvent, col: BlueprintColumn) => {
    e.preventDefault();
    if (!newTime.trim() || !newTitle.trim()) return;
    addScheduleBlock({
      column: col,
      timeRange: newTime,
      title: newTitle,
      type: newType,
      assignedProjectId:
        newType === 'sprint-slot'
          ? newProjectId || activeProjects[0]?.id
          : undefined,
    });
    setNewTime('');
    setNewTitle('');
    setAddingColumn(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827]">
            Weekly Plan
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Keep daily tasks out of your weekly template. Assign Active projects to open focus blocks instead.
          </p>
        </div>

        <div className="flex items-center gap-4 text-[12px] text-[#6B7280]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#D1D5DB]" />
            Fixed Routine
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#059669]" />
            Open Focus Time
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const blocks = state.scheduleBlocks.filter(
            (b) => b.column === col.id
          );

          return (
            <section
              key={col.id}
              className="flex flex-col rounded-lg border border-[#E5E7EB] bg-white"
            >
              <div className="border-b border-[#E5E7EB] px-4 py-3">
                <h2 className="text-[14px] font-semibold text-[#111827]">
                  {col.title}
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6B7280]">
                  {col.subtitle}
                </p>
              </div>

              <div className="flex-1 space-y-2.5 p-3">
                {blocks.map((block) => {
                  const isHardLock = block.type === 'hard-lock';
                  const assignedProject = block.assignedProjectId
                    ? projectMap.get(block.assignedProjectId)
                    : undefined;
                  const isOtherZoneSlot =
                    !isHardLock &&
                    assignedProject !== undefined &&
                    resolveProjectZone(assignedProject) !== effectiveZone;
                  if (isOtherZoneSlot) {
                    return (
                      <div
                        key={block.id}
                        className="rounded-md border border-dashed border-[#D1D5DB] bg-[#F3F4F6] p-3 text-[#9CA3AF] select-none"
                      >
                        <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                          <span>{formatTimeRangeText12h(block.timeRange)}</span>
                          <span className="rounded bg-[#E5E7EB]/70 px-1.5 py-0.5 text-[10px] font-medium uppercase">
                            Protected
                          </span>
                        </div>
                        <div className="mt-1 text-[13px] font-medium">Busy</div>
                      </div>
                    );
                  }
                  const pillarColor = assignedProject
                    ? PILLAR_COLORS[assignedProject.pillar]
                    : '#0D9488';
                  const isEditing = editingId === block.id;

                  return (
                    <div
                      key={block.id}
                      style={
                        !isHardLock
                          ? { borderLeft: `4px solid ${pillarColor}` }
                          : undefined
                      }
                      className={`rounded-md border p-3 transition-colors ${
                        isHardLock
                          ? 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
                          : 'border-[#E5E7EB] bg-white text-[#111827]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTime}
                            onChange={(e) => setEditTime(e.target.value)}
                            className="w-full rounded border border-[#D1D5DB] bg-white px-2 py-1 text-[12px] text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full rounded border border-[#D1D5DB] bg-white px-2 py-1 text-[13px] text-[#111827] focus:border-[#059669] focus:outline-none"
                          />
                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteScheduleBlock(block.id);
                                setEditingId(null);
                              }}
                              className="text-[11px] font-medium text-[#9CA3AF] hover:text-red-600"
                            >
                              Remove
                            </button>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="text-[11px] font-medium text-[#6B7280] hover:text-[#111827]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEdit(block.id)}
                                className="rounded bg-[#059669] px-2 py-0.5 text-[11px] font-medium text-white"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11.5px] font-medium tracking-tight text-[#6B7280] tabular-nums">
                              {formatTimeRangeText12h(block.timeRange)}
                            </span>

                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                                  isHardLock
                                    ? 'bg-[#E5E7EB]/70 text-[#6B7280]'
                                    : 'bg-[#059669]/10 text-[#059669]'
                                }`}
                              >
                                {isHardLock ? 'Fixed' : 'Focus'}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditing(block)}
                                className="text-[11px] text-[#9CA3AF] hover:text-[#111827]"
                              >
                                Edit
                              </button>
                            </div>
                          </div>

                          <div
                            className={`mt-1 text-[13px] font-medium ${
                              isHardLock ? 'text-[#4B5563]' : 'text-[#111827]'
                            }`}
                          >
                            {block.title}
                          </div>

                          {!isHardLock && (
                            <div className="mt-2.5 border-t border-[#F3F4F6] pt-2">
                              <label className="mb-1 block text-[11px] text-[#6B7280]">
                                Assigned Active Project
                              </label>
                              <select
                                aria-label={`Assigned project for ${block.title}`}
                                value={block.assignedProjectId ?? ''}
                                onChange={(e) =>
                                  updateScheduleBlock(block.id, {
                                    assignedProjectId: e.target.value,
                                  })
                                }
                                className="w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-[12px] font-medium text-[#111827] focus:border-[#059669] focus:bg-white focus:outline-none"
                              >
                                <option value="">Unassigned</option>
                                {activeProjects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-[#E5E7EB] p-3">
                {addingColumn === col.id ? (
                  <form
                    onSubmit={(e) => handleAddBlock(e, col.id)}
                    className="space-y-2"
                  >
                    <input
                      type="text"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      placeholder="Time range (e.g. 7:00 – 8:00 AM)"
                      required
                      className="w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[12px] text-[#111827] focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Block title"
                      required
                      className="w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[12px] text-[#111827] focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={newType}
                        onChange={(e) =>
                          setNewType(
                            e.target.value as 'hard-lock' | 'sprint-slot'
                          )
                        }
                        className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px] text-[#111827]"
                      >
                        <option value="sprint-slot">Open Focus Time</option>
                        <option value="hard-lock">Fixed Time</option>
                      </select>

                      {newType === 'sprint-slot' && (
                        <select
                          value={newProjectId}
                          onChange={(e) => setNewProjectId(e.target.value)}
                          className="min-w-0 flex-1 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px] text-[#111827]"
                        >
                          {activeProjects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setAddingColumn(null)}
                        className="text-[11.5px] text-[#6B7280] hover:text-[#111827]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-[#111827] px-2.5 py-1 text-[11.5px] font-medium text-white"
                      >
                        Add Block
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingColumn(col.id);
                      setNewProjectId(activeProjects[0]?.id ?? '');
                    }}
                    className="w-full rounded-md py-1 text-center text-[12px] font-medium text-[#6B7280] transition-colors hover:bg-[#F9FAFB] hover:text-[#111827]"
                  >
                    + Add Block
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
