import { motion } from 'framer-motion';
import { useState } from 'react';
import type { Project, ViewId, Zone } from '../types/cadence';
import {
  COPILOT_ZONE_STYLES,
  type CopilotBadgeZone,
  type ExecutionProposal,
  type ProposedDiffRow,
} from '../types/copilot';
import { formatTime12h, formatTimeRange12h } from '../utils/timeFormat';
import { CheckIcon, ChevronRightIcon, UndoIcon } from './Icons';

interface ExecutionCardProps {
  proposal: ExecutionProposal;
  projects?: Project[];
  googleCalendarConnected?: boolean;
  onUpdateDiffs: (proposalId: string, nextDiffs: ProposedDiffRow[]) => void;
  onApply: (proposalId: string) => void;
  onDismiss: (proposalId: string) => void;
  onUndo: (proposalId: string) => void;
  onChangeRowProject?: (
    proposalId: string,
    diffId: string,
    nextProjectId: string
  ) => void;
  onJumpTo?: (view: ViewId) => void;
}

function deriveProposedSummaryLabel(diff: ProposedDiffRow): string {
  const act = diff.action;
  if (act.time) {
    const timePart = act.endTime
      ? formatTimeRange12h(act.time, act.endTime)
      : formatTime12h(act.time);
    return `${act.date ?? 'Today'} · ${timePart}`;
  }
  if (typeof act.projectedMonthlyRent === 'number') {
    return `Rent ₹${act.projectedMonthlyRent.toLocaleString('en-IN')}/mo`;
  }
  if (typeof act.amount === 'number' && act.amount > 0) {
    return `${act.txType === 'Income' ? '+' : '-'}₹${act.amount.toLocaleString('en-IN')} (${act.bucket ?? 'Personal'})`;
  }
  if (typeof act.currentValue === 'number' && act.currentValue > 0) {
    return `Value ₹${act.currentValue.toLocaleString('en-IN')}`;
  }
  if (typeof act.durationMinutes === 'number' && act.durationMinutes > 0) {
    return `${act.zone ?? diff.zone} · ${act.durationMinutes}m`;
  }
  return diff.proposedValue;
}

export function ExecutionCard({
  proposal,
  projects = [],
  googleCalendarConnected = false,
  onUpdateDiffs,
  onApply,
  onDismiss,
  onUndo,
  onChangeRowProject,
  onJumpTo,
}: ExecutionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftDiffs, setDraftDiffs] = useState<ProposedDiffRow[]>(proposal.diffs);

  const isApplied = proposal.status === 'applied';
  const isReverted = proposal.status === 'reverted';
  const isDismissed = proposal.status === 'dismissed';

  const handleOpenEdit = () => {
    setDraftDiffs(proposal.diffs.map((d) => ({ ...d, action: { ...d.action } })));
    setIsEditing(true);
  };

  const handlePatchDraft = (
    diffId: string,
    patch: {
      itemTitle?: string;
      zone?: CopilotBadgeZone;
      date?: string;
      time?: string;
      durationMinutes?: number;
      amount?: number;
      projectedMonthlyRent?: number;
    }
  ) => {
    setDraftDiffs((prev) =>
      prev.map((row) => {
        if (row.id !== diffId) return row;
        const nextZoneBadge = patch.zone ?? row.zone;
        const mappedActionZone: Zone | undefined =
          nextZoneBadge === 'Finances' ? 'Personal' : nextZoneBadge;
        const nextAction = {
          ...row.action,
          ...(patch.itemTitle !== undefined ? { title: patch.itemTitle } : {}),
          ...(patch.zone !== undefined ? { zone: mappedActionZone } : {}),
          ...(patch.date !== undefined ? { date: patch.date } : {}),
          ...(patch.time !== undefined ? { time: patch.time } : {}),
          ...(patch.durationMinutes !== undefined
            ? { durationMinutes: patch.durationMinutes }
            : {}),
          ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
          ...(patch.projectedMonthlyRent !== undefined
            ? { projectedMonthlyRent: patch.projectedMonthlyRent }
            : {}),
        };
        const updatedRow: ProposedDiffRow = {
          ...row,
          zone: nextZoneBadge,
          itemTitle: patch.itemTitle ?? row.itemTitle,
          action: nextAction,
        };
        return {
          ...updatedRow,
          proposedValue: deriveProposedSummaryLabel(updatedRow),
        };
      })
    );
  };

  const handleSaveAndApply = () => {
    onUpdateDiffs(proposal.id, draftDiffs);
    setIsEditing(false);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="mt-3 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
    >
      {/* Card Title Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#0F172A]">
          {proposal.title}
        </span>
        <span className="rounded-full border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
          {isApplied
            ? 'Applied'
            : isReverted
              ? 'Undone'
              : isDismissed
                ? 'Dismissed'
                : 'Review Diff'}
        </span>
      </div>

      <div className="space-y-3 p-3.5">
        {/* 1. Multi-Step Execution Tracker */}
        {proposal.steps.length > 0 && (
          <div className="space-y-1.5">
            {proposal.steps.map((step) => {
              const badge = COPILOT_ZONE_STYLES[step.zone];
              const stepCompleted =
                step.completed || (isApplied && !step.completed);
              return (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {stepCompleted ? (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669]">
                        <CheckIcon className="h-3 w-3" />
                      </span>
                    ) : (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isDismissed || isReverted
                              ? 'bg-[#94A3B8]'
                              : 'animate-pulse bg-[#D97706]'
                          }`}
                        />
                      </span>
                    )}
                    <span
                      className={`truncate ${
                        stepCompleted
                          ? 'text-[#334155]'
                          : isDismissed || isReverted
                            ? 'text-[#64748B] line-through'
                            : 'font-medium text-[#0F172A]'
                      }`}
                    >
                      {!stepCompleted && !isDismissed && !isReverted
                        ? `Pending approval: ${step.description}`
                        : step.description}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${badge.bg} ${badge.text} ${badge.border}`}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 2. Proposed Diff Box (Before Approval) */}
        {!isApplied && !isReverted && !isDismissed && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/65 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#92400E]">
                PROPOSED CHANGES • {proposal.diffs.length}{' '}
                {proposal.diffs.length === 1 ? 'DIFF' : 'DIFFS'}
              </span>
              {isEditing && (
                <span className="text-[10.5px] font-medium text-[#4F46E5]">
                  Editing inline
                </span>
              )}
            </div>

            <div className="mt-2 space-y-2">
              {(isEditing ? draftDiffs : proposal.diffs).map((row) => {
                const badge = COPILOT_ZONE_STYLES[row.zone];
                return (
                  <div
                    key={row.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {badge.label}
                        </span>
                        <span className="truncate font-semibold text-[#0F172A]">
                          {row.itemTitle}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {row.projectBadge && (
                          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#334155]">
                            {row.projectBadge}
                          </span>
                        )}
                        {row.statusBadge && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              row.statusBadge === 'Parked'
                                ? 'bg-[#F1F5F9] text-[#475569]'
                                : row.statusBadge === 'Scheduled'
                                  ? 'bg-[#EEF2FF] text-[#4F46E5]'
                                  : 'bg-[#ECFDF5] text-[#059669]'
                            }`}
                          >
                            {row.statusBadge}
                          </span>
                        )}
                        {row.calendarSyncedBadge && (
                          <span className="rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-medium text-[#059669]">
                            {googleCalendarConnected ? 'Synced' : 'Queued'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-1 overflow-hidden rounded-lg border border-[#E2E8F0] text-[11.5px] tabular-nums sm:grid-cols-2">
                      <div className="bg-[#F8FAFC] px-2.5 py-1.5 text-[#64748B]">
                        {row.currentValue}
                      </div>
                      <div className="border-t border-[#E2E8F0] bg-[#ECFDF5]/70 px-2.5 py-1.5 font-medium text-[#065F46] sm:border-t-0 sm:border-l-2 sm:border-l-[#10B981]">
                        {row.proposedValue}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-2.5 grid gap-2 border-t border-[#F1F5F9] pt-2 sm:grid-cols-2">
                        <label className="text-[10.5px] text-[#64748B]">
                          Item Title
                          <input
                            type="text"
                            value={row.itemTitle}
                            onChange={(e) =>
                              handlePatchDraft(row.id, {
                                itemTitle: e.target.value,
                              })
                            }
                            className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                          />
                        </label>
                        <label className="text-[10.5px] text-[#64748B]">
                          Target Zone
                          <select
                            value={row.zone}
                            onChange={(e) =>
                              handlePatchDraft(row.id, {
                                zone: e.target.value as CopilotBadgeZone,
                              })
                            }
                            className="mt-0.5 w-full rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                          >
                            <option value="Work">Work</option>
                            <option value="Projects">Projects</option>
                            <option value="Personal">Personal</option>
                            <option value="Finances">Finances</option>
                          </select>
                        </label>
                        {row.action.time !== undefined && (
                          <>
                            <label className="text-[10.5px] text-[#64748B]">
                              Date
                              <input
                                type="date"
                                value={row.action.date ?? ''}
                                onChange={(e) =>
                                  handlePatchDraft(row.id, {
                                    date: e.target.value,
                                  })
                                }
                                className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                              />
                            </label>
                            <label className="text-[10.5px] text-[#64748B]">
                              Time
                              <input
                                type="time"
                                value={row.action.time ?? ''}
                                onChange={(e) =>
                                  handlePatchDraft(row.id, {
                                    time: e.target.value,
                                  })
                                }
                                className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                              />
                            </label>
                          </>
                        )}
                        {row.action.durationMinutes !== undefined &&
                          row.action.time === undefined && (
                            <label className="text-[10.5px] text-[#64748B]">
                              Duration (mins)
                              <input
                                type="number"
                                min={5}
                                max={480}
                                value={row.action.durationMinutes}
                                onChange={(e) =>
                                  handlePatchDraft(row.id, {
                                    durationMinutes: Math.max(
                                      5,
                                      Number(e.target.value) || 30
                                    ),
                                  })
                                }
                                className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                              />
                            </label>
                          )}
                        {row.action.amount !== undefined && (
                          <label className="text-[10.5px] text-[#64748B]">
                            Amount
                            <input
                              type="number"
                              min={1}
                              value={row.action.amount}
                              onChange={(e) =>
                                handlePatchDraft(row.id, {
                                  amount: Math.max(
                                    1,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                              className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                            />
                          </label>
                        )}
                        {row.action.projectedMonthlyRent !== undefined && (
                          <label className="text-[10.5px] text-[#64748B]">
                            Projected Monthly Rent
                            <input
                              type="number"
                              min={0}
                              value={row.action.projectedMonthlyRent}
                              onChange={(e) =>
                                handlePatchDraft(row.id, {
                                  projectedMonthlyRent: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                              className="mt-0.5 w-full rounded-md border border-[#CBD5E1] px-2 py-1 text-[11.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isEditing ? (
                <>
                  <button
                    type="button"
                    onClick={handleSaveAndApply}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#4338CA]"
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>Save Diff</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#F8FAFC]"
                  >
                    Cancel Edit
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onApply(proposal.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#4338CA]"
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>Apply Change</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenEdit}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(proposal.id)}
                    className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#64748B] transition-colors hover:bg-white/70 hover:text-[#0F172A]"
                  >
                    Dismiss
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* 3. Executed Confirmation Bar (After Approval) */}
        {isApplied && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2.5 text-[12px] text-[#059669]">
              <div className="flex min-w-0 items-center gap-1.5 font-medium">
                <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {proposal.appliedSummary ?? 'Changes applied to VeeOS state.'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {proposal.targetView && onJumpTo && (
                  <button
                    type="button"
                    onClick={() => onJumpTo(proposal.targetView!)}
                    className="inline-flex items-center gap-0.5 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-[#065F46] ring-1 ring-[#A7F3D0] hover:bg-[#F0FDF4]"
                  >
                    <span>Open</span>
                    <ChevronRightIcon className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onUndo(proposal.id)}
                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] ring-1 ring-[#CBD5E1] transition-colors hover:bg-[#F8FAFC]"
                >
                  <UndoIcon className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              </div>
            </div>

            {onChangeRowProject &&
              projects.length > 0 &&
              proposal.diffs.some((d) => d.createdTaskId || d.projectId) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px]">
                  {proposal.diffs
                    .filter((d) => d.createdTaskId || d.projectId)
                    .map((d) => (
                      <div
                        key={`rec-${d.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 w-full"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="rounded-full bg-white border border-[#E2E8F0] px-2 py-0.5 font-semibold text-[#0F172A]">
                            {d.projectBadge ?? d.zone}
                          </span>
                          {d.statusBadge && (
                            <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 font-medium text-[#4F46E5]">
                              {d.statusBadge}
                            </span>
                          )}
                          {d.calendarSyncedBadge && (
                            <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#059669]">
                              {googleCalendarConnected ? 'Synced' : 'Local / Queued'}
                            </span>
                          )}
                        </div>
                        {d.createdTaskId && (
                          <label className="inline-flex items-center gap-1 text-[#64748B]">
                            <span>Change Project:</span>
                            <select
                              aria-label="Change Project"
                              value={d.projectId ?? ''}
                              onChange={(e) =>
                                onChangeRowProject(
                                  proposal.id,
                                  d.id,
                                  e.target.value
                                )
                              }
                              className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                            >
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.status})
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    ))}
                </div>
              )}
          </div>
        )}

        {isReverted && (
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#475569]">
            <span>↩ Reverted — previous state snapshot restored cleanly.</span>
          </div>
        )}

        {isDismissed && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
            Proposal dismissed — no changes made.
          </div>
        )}
      </div>
    </motion.div>
  );
}
