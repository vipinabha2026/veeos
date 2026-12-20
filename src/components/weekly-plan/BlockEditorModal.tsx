import React, { useMemo, useState } from 'react';
import { RiAlertLine, RiDeleteBinLine, RiLockLine } from 'react-icons/ri';
import type { BlueprintColumn, Project } from '../../types/cadence';
import {
  WEEKLY_COLUMNS,
  buildTimeRangeString,
  detectOverlaps,
  formatDuration,
  getDayCountForSubset,
  hhmmToMinutes,
  type BlockDisplayKind,
  type EnrichedScheduleBlock,
} from '../../utils/weeklyPlan';
import { ClockTimePicker } from '../ClockTimePicker';
import { Modal } from '../Modal';
import { ProjectAvatarSelect } from './ProjectAvatarSelect';

export interface BlockEditorInitialState {
  mode: 'create' | 'edit';
  blockId?: string;
  column: BlueprintColumn;
  title: string;
  startHHMM: string;
  endHHMM: string;
  kind: BlockDisplayKind;
  daySubset?: string;
  assignedProjectId: string;
}

interface BlockEditorSavePayload {
  mode: 'create' | 'edit';
  blockId?: string;
  column: BlueprintColumn;
  title: string;
  timeRange: string;
  type: 'hard-lock' | 'sprint-slot';
  isProtected: boolean;
  daySubset?: string;
  assignedProjectId?: string;
}

interface BlockEditorModalProps {
  open: boolean;
  initial: BlockEditorInitialState | null;
  activeProjects: Project[];
  allEnrichedBlocks: EnrichedScheduleBlock[];
  onClose: () => void;
  onSave: (payload: BlockEditorSavePayload) => void;
  onDelete: (blockId: string) => void;
}

type SubsetPreset = 'all' | 'mwf' | 'tth' | 'custom';

function detectSubsetPreset(subset?: string): { preset: SubsetPreset; custom: string } {
  const clean = (subset ?? '').trim();
  if (!clean) return { preset: 'all', custom: '' };
  if (/^m\s*\/\s*w\s*\/\s*f$/i.test(clean)) return { preset: 'mwf', custom: '' };
  if (/^(t|tu|tue)\s*\/\s*(th|thu|thur|thurs)$/i.test(clean)) return { preset: 'tth', custom: '' };
  return { preset: 'custom', custom: clean };
}

function BlockEditorForm({
  initial,
  activeProjects,
  allEnrichedBlocks,
  onClose,
  onSave,
  onDelete,
  onKindChange,
}: {
  initial: BlockEditorInitialState;
  activeProjects: Project[];
  allEnrichedBlocks: EnrichedScheduleBlock[];
  onClose: () => void;
  onSave: (payload: BlockEditorSavePayload) => void;
  onDelete: (blockId: string) => void;
  onKindChange: (kind: BlockDisplayKind) => void;
}) {
  const initSubset = detectSubsetPreset(initial.daySubset);
  const [column, setColumn] = useState<BlueprintColumn>(initial.column);
  const [title, setTitle] = useState(initial.title);
  const [startHHMM, setStartHHMM] = useState(initial.startHHMM);
  const [endHHMM, setEndHHMM] = useState(initial.endHHMM);
  const [kind, setKind] = useState<BlockDisplayKind>(initial.kind);
  const [subsetPreset, setSubsetPreset] = useState<SubsetPreset>(initSubset.preset);
  const [customSubset, setCustomSubset] = useState(initSubset.custom);
  const [assignedProjectId, setAssignedProjectId] = useState(
    initial.assignedProjectId || activeProjects[0]?.id || ''
  );

  const resolvedSubset =
    column !== 'weekday'
      ? undefined
      : subsetPreset === 'mwf'
        ? 'M/W/F'
        : subsetPreset === 'tth'
          ? 'Tue/Thu'
          : subsetPreset === 'custom'
            ? customSubset.trim() || undefined
            : undefined;

  const startMin = hhmmToMinutes(startHHMM);
  const endMin = hhmmToMinutes(endHHMM);
  const durationMinutes = endMin > startMin ? endMin - startMin : 0;
  const dayCount = getDayCountForSubset(column, resolvedSubset);

  const overlappingBlocks = useMemo(() => {
    const colBlocks = allEnrichedBlocks.filter((b) => b.block.column === column);
    return detectOverlaps(colBlocks, startMin, endMin, initial.blockId);
  }, [allEnrichedBlocks, column, startMin, endMin, initial.blockId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || endMin <= startMin) return;
    const timeRange = buildTimeRangeString(startHHMM, endHHMM, resolvedSubset);
    onSave({
      mode: initial.mode,
      blockId: initial.blockId,
      column,
      title: title.trim(),
      timeRange,
      type: kind === 'focus' ? 'sprint-slot' : 'hard-lock',
      isProtected: kind === 'protected',
      daySubset: resolvedSubset,
      assignedProjectId: kind === 'focus' ? assignedProjectId || undefined : undefined,
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Day Group */}
      <div>
        <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
          Day Group
        </label>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-1">
          {WEEKLY_COLUMNS.map((col) => {
            const active = column === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => setColumn(col.id)}
                className={`rounded-lg px-2 py-1.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#64748B] hover:bg-white hover:text-[#18181B]'
                }`}
              >
                {col.shortTitle}
              </button>
            );
          })}
        </div>
      </div>

      {/* Title */}
      <div>
        <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
          Block Title
        </label>
        <input
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            kind === 'focus'
              ? 'e.g. Weekday Evening Focus Session'
              : kind === 'protected'
                ? 'e.g. Couple Dinner & Unwind'
                : 'e.g. Core Shift or Commute'
          }
          className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2 text-[13px] text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#5B5BD6] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Time Range */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
            Start Time
          </label>
          <ClockTimePicker
            value={startHHMM}
            onChange={setStartHHMM}
            ariaLabel="Start time"
            className="w-full"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
            End Time
          </label>
          <ClockTimePicker
            value={endHHMM}
            onChange={setEndHHMM}
            ariaLabel="End time"
            className="w-full"
          />
        </div>
      </div>

      {/* Duration feedback / validation */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
        {endMin > startMin ? (
          <span className="font-medium text-[#6B7280]">
            Duration: <strong className="text-[#18181B]">{formatDuration(durationMinutes)}</strong>
            {' · '}
            {dayCount}× / wk ({formatDuration(durationMinutes * dayCount)} weekly)
          </span>
        ) : (
          <span className="font-medium text-[#DC2626]">
            End time must be after start time.
          </span>
        )}
      </div>

      {/* Optional Day Subset (Mon-Fri only) */}
      {column === 'weekday' && (
        <div>
          <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
            Day Subset <span className="font-normal text-[#9CA3AF]">(Optional)</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Weekdays (5d)' },
                { id: 'mwf', label: 'M/W/F (3d)' },
                { id: 'tth', label: 'Tue/Thu (2d)' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSubsetPreset(opt.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  subsetPreset === opt.id
                    ? 'border-[#18181B] bg-[#18181B] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#475569] hover:bg-[#F8F9FB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {subsetPreset === 'custom' && (
            <input
              type="text"
              value={customSubset}
              onChange={(e) => setCustomSubset(e.target.value)}
              placeholder="e.g. Mon/Thu or M/T/F"
              className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1.5 text-[12.5px] text-[#18181B] focus:border-[#5B5BD6] focus:bg-white focus:outline-none"
            />
          )}
        </div>
      )}

      {/* Block Type */}
      <div>
        <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
          Block Type
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                id: 'fixed',
                label: 'Fixed',
                hint: 'Routine / Shift',
                activeCls: 'border-[#94A3B8] bg-[#F3F4F6] text-[#18181B]',
              },
              {
                id: 'focus',
                label: 'Focus',
                hint: 'Project work',
                activeCls: 'border-[#16A34A] bg-[#F0FDF4] text-[#166534]',
              },
              {
                id: 'protected',
                label: 'Protected',
                hint: 'Personal / Rest',
                activeCls: 'border-[#64748B] bg-[#F1F5F9] text-[#1E293B]',
              },
            ] as const
          ).map((item) => {
            const active = kind === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setKind(item.id);
                  onKindChange(item.id);
                  if (item.id === 'focus' && !assignedProjectId && activeProjects[0]) {
                    setAssignedProjectId(activeProjects[0].id);
                  }
                }}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  active
                    ? item.activeCls
                    : 'border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8F9FB]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                  {item.id === 'fixed' && (
                    <span className="h-2 w-2 rounded-full bg-[#9CA3AF]" />
                  )}
                  {item.id === 'focus' && (
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                  )}
                  {item.id === 'protected' && (
                    <RiLockLine className="h-3.5 w-3.5 text-[#475569]" />
                  )}
                  <span>{item.label}</span>
                </div>
                <div className="mt-0.5 text-[10.5px] opacity-80">{item.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Assigned Active Project (only for Focus) */}
      {kind === 'focus' && (
        <div>
          <label className="mb-1.5 block text-[11.5px] font-semibold text-[#374151]">
            Assigned Active Project
          </label>
          <ProjectAvatarSelect
            value={assignedProjectId}
            projects={activeProjects}
            onChange={setAssignedProjectId}
            ariaLabel="Assigned Active Project"
          />
        </div>
      )}

      {/* Inline Overlap Warning */}
      {overlappingBlocks.length > 0 && endMin > startMin && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-[12px] text-[#92400E]">
          <RiAlertLine className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <div>
            <span className="font-semibold">Time overlap detected:</span>{' '}
            overlaps with{' '}
            {overlappingBlocks
              .slice(0, 2)
              .map((o) => `"${o.displayTitle}" (${o.parsed.formattedRange})`)
              .join(', ')}
            {overlappingBlocks.length > 2 ? ` +${overlappingBlocks.length - 2} more` : ''}.
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-[#F1F5F9] pt-3">
        {initial.mode === 'edit' && initial.blockId ? (
          <button
            type="button"
            onClick={() => {
              onDelete(initial.blockId!);
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
          >
            <RiDeleteBinLine className="h-3.5 w-3.5" />
            Delete Block
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#475569] hover:bg-[#F8F9FB]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || endMin <= startMin}
            className="rounded-lg bg-[#18181B] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-40"
          >
            {initial.mode === 'edit' ? 'Save Changes' : 'Add Block'}
          </button>
        </div>
      </div>
    </form>
  );
}

export function BlockEditorModal({
  open,
  initial,
  activeProjects,
  allEnrichedBlocks,
  onClose,
  onSave,
  onDelete,
}: BlockEditorModalProps) {
  const [accentKind, setAccentKind] = useState<BlockDisplayKind>('focus');
  const effectiveKind = initial ? accentKind : 'focus';

  const formKey = initial
    ? `${initial.mode}-${initial.blockId ?? 'new'}-${initial.column}-${initial.startHHMM}-${initial.endHHMM}-${initial.kind}`
    : 'closed';

  return (
    <Modal
      open={open && initial !== null}
      onClose={onClose}
      title={initial?.mode === 'edit' ? 'Edit Weekly Block' : 'Add Weekly Block'}
      subtitle="Keep recurring time blocks structured across your week"
      accentColor={effectiveKind === 'focus' ? '#16A34A' : '#18181B'}
    >
      {initial && (
        <BlockEditorForm
          key={formKey}
          initial={initial}
          activeProjects={activeProjects}
          allEnrichedBlocks={allEnrichedBlocks}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
          onKindChange={setAccentKind}
        />
      )}
    </Modal>
  );
}
