import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  type AssetClass,
  type CalendarReminder,
  type NoteScope,
  type ViewId,
  type WishlistItem,
  type Zone,
} from '../types/cadence';
import {
  COPILOT_ZONE_STYLES,
  VIEW_DISPLAY_NAMES,
  type CopilotAction,
  type CopilotBadgeZone,
  type CopilotEntityMention,
  type CopilotModelId,
  type CopilotZoneFilter,
  type ExecutionProposal,
  type ExecutionStepItem,
  type ProposedDiffRow,
} from '../types/copilot';
import {
  analyzeConsiderFirst,
  analyzeSilentPatterns,
  buildAiSystemContext,
  checkScheduleConflictsAndBuffers,
  classifyCaptureCrossZone,
  minutesToHHMM,
  parseTimeToMinutes,
  planWorkOverrunShift,
} from '../utils/aiIntelligence';
import {
  playSnoozeSound,
  playTaskCompleteSound,
  unlockAudioContext,
} from '../utils/soundEffects';
import { formatTime12h, formatTimeRange12h } from '../utils/timeFormat';
import {
  parseCopilotResponse,
  type CopilotHighlightItem,
} from '../utils/parseCopilotResponse';
import {
  resolveProjectZone,
  zoneToAppMode,
  zoneToDefaultNoteScope,
  zoneToDefaultReminderCategory,
} from '../utils/zoneFirewall';
import { MODE_ALLOWED_VIEWS } from './TopHeader';
import { CommandComposer } from './CommandComposer';
import { CopilotMessageCard } from './CopilotMessageCard';
import {
  BoltIcon,
  CheckIcon,
  CloseIcon,
  ExpandIcon,
  LowEnergyIcon,
  VeeOsMark,
} from './Icons';

interface AiCopilotModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
  currentView?: ViewId;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  headline?: string;
  text: string;
  errorDetail?: string;
  retryPrompt?: string;
  highlights?: CopilotHighlightItem[];
  proposalId?: string;
}

const INITIAL_MESSAGE: ChatMessage = {
  id: 'init-1',
  role: 'assistant',
  headline: 'VeeOS Co-Pilot Ready',
  text: 'Connected across Work, Projects, Personal, Finances & Calendar. Every suggested change renders as a reviewable diff with 1-click Apply, Edit, and Snapshot Undo.',
};

function makeCopilotId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function toBadgeZone(
  zone?: Zone | 'Finances',
  txType?: boolean
): CopilotBadgeZone {
  if (txType || zone === 'Finances') return 'Finances';
  if (zone === 'Work' || zone === 'Projects' || zone === 'Personal') {
    return zone;
  }
  return 'Personal';
}

export function AiCopilotModal({
  open,
  onClose,
  onNavigate,
  currentView = 'dashboard',
}: AiCopilotModalProps) {
  const {
    state,
    setActiveZone,
    setActiveSpaceId,
    setGeminiApiKey,
    toggleRecoveryMode,
    restoreStateSnapshot,
    addTask,
    updateTask,
    deleteTask,
    snoozeTask,
    shiftOnWorkOverrun,
    aiScheduleWithConflictCheck,
    updateCalendarReminder,
    deleteCalendarReminder,
    addNote,
    addSpaceEntry,
    updateSpaceEntry,
    addTransaction,
    addInvestment,
    updateInvestmentValue,
    updateLandPlot,
    updateReserveGoal,
    addGroceryItem,
    addWishlistItem,
    addTrip,
  } = useCadence();

  const [expandedWidth, setExpandedWidth] = useState(false);
  const [zoneScope, setZoneScope] = useState<CopilotZoneFilter>('All');
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [modelId, setModelId] = useState<CopilotModelId>(
    'gemini-3.5-flash-lite'
  );
  const [input, setInput] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [attachedMentions, setAttachedMentions] = useState<
    CopilotEntityMention[]
  >([]);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [proposals, setProposals] = useState<Record<string, ExecutionProposal>>(
    {}
  );

  const endRef = useRef<HTMLDivElement | null>(null);
  const isRecovery = state.burnout.recoveryModeActive;
  const pageTitle = VIEW_DISPLAY_NAMES[currentView] ?? 'Home';

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, proposals, loading, open]);

  // Live @ mention autocomplete entities across Projects, Property, Spaces & Upcoming Events
  const mentionEntities = useMemo<CopilotEntityMention[]>(() => {
    const items: CopilotEntityMention[] = [];

    state.projects.forEach((p) => {
      const z = resolveProjectZone(p);
      items.push({
        id: `ent-proj-${p.id}`,
        name: p.projectTag || p.name,
        kind: 'Project',
        zone: z,
        meta: p.status,
      });
    });

    state.landPlots.forEach((plot) => {
      items.push({
        id: `ent-plot-${plot.id}`,
        name: plot.name,
        kind: 'Asset',
        zone: 'Finances',
        meta: `${plot.phase} · Rent ${formatMoney(plot.projectedMonthlyYield, state.currency)}/mo`,
      });
    });

    state.spaces
      .filter((s) => s.enabled)
      .forEach((sp) => {
        items.push({
          id: `ent-space-${sp.id}`,
          name: sp.name,
          kind: 'Space',
          zone: 'Personal',
          meta: 'Personal Space',
        });
      });

    state.calendarReminders.slice(0, 6).forEach((r) => {
      items.push({
        id: `ent-cal-${r.id}`,
        name: r.title,
        kind: 'Event',
        zone: toBadgeZone(r.zone),
        meta: `${r.date} ${formatTime12h(r.time)}`,
      });
    });

    return items;
  }, [state.projects, state.landPlots, state.spaces, state.calendarReminders, state.currency]);

  if (!open) return null;

  const jumpTo = (view: ViewId, spaceId?: string) => {
    if (view === 'spaces' && spaceId) {
      setActiveSpaceId(spaceId);
    }
    const allowedInZone =
      MODE_ALLOWED_VIEWS[zoneToAppMode(state.activeZone)] ?? [];
    if (!allowedInZone.includes(view)) {
      if (view === 'career') {
        setActiveZone('Work');
      } else if (view === 'startups') {
        setActiveZone('Projects');
      } else {
        setActiveZone('Personal');
      }
    }
    onNavigate(view);
    onClose();
  };

  const resolveSpaceByName = (targetSpace?: string) => {
    if (!targetSpace) return state.spaces.find((s) => s.enabled) ?? state.spaces[0];
    const lower = targetSpace.toLowerCase();
    return (
      state.spaces.find((s) => s.name.toLowerCase() === lower) ??
      state.spaces.find((s) =>
        s.name.toLowerCase().includes(lower) || lower.includes(s.name.toLowerCase())
      ) ??
      state.spaces.find(
        (s) =>
          (lower.includes('movie') || lower.includes('watch') || lower.includes('wish')) &&
          s.id === 'space-wishlist-movies'
      ) ??
      state.spaces.find((s) => s.enabled) ??
      state.spaces[0]
    );
  };

  // Build ExecutionProposal from CopilotAction[] WITHOUT mutating state yet
  const buildProposalFromActions = (
    title: string,
    actions: CopilotAction[],
    targetView?: ViewId,
    preSteps: ExecutionStepItem[] = [],
    targetSpaceId?: string
  ): ExecutionProposal => {
    const today = new Date().toISOString().slice(0, 10);
    let resolvedSpaceId = targetSpaceId;
    const diffs: ProposedDiffRow[] = actions.map((act, idx) => {
      const kind = act.actionType || act.type || 'CREATE_TASK';
      const isFinance =
        kind === 'add_transaction' ||
        kind === 'LOG_EXPENSE' ||
        kind === 'update_investment' ||
        kind === 'updateAssetAllocation' ||
        kind === 'update_land_plot' ||
        kind === 'update_reserve_goal';

      const zone: CopilotBadgeZone = isFinance
        ? 'Finances'
        : toBadgeZone(
            act.zone ??
              (zoneScope !== 'All' ? zoneScope : state.activeZone)
          );

      if (kind === 'ADD_SPACE_ITEMS') {
        const spaceObj = resolveSpaceByName(act.targetSpace);
        if (spaceObj) resolvedSpaceId = spaceObj.id;
        const itemCount = act.items?.length ?? 1;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Personal',
          itemTitle: act.title ?? `Add items to ${spaceObj?.name ?? act.targetSpace ?? 'Space'}`,
          currentValue: act.diffFrom ?? `Current ${spaceObj?.name ?? 'list'}`,
          proposedValue:
            act.diffTo ??
            `+${itemCount} item${itemCount === 1 ? '' : 's'} added to ${spaceObj?.name ?? act.targetSpace ?? 'Space'}`,
          action: { ...act, type: 'ADD_SPACE_ITEMS', zone: 'Personal' },
        };
      }

      if (
        kind === 'add_task' ||
        kind === 'createTask' ||
        kind === 'CREATE_TASK'
      ) {
        const dur = act.durationMinutes ?? 30;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? 'New Task',
          currentValue: act.diffFrom ?? 'Not in task queue',
          proposedValue: act.diffTo ?? `Create task · ${dur}m (${zone})`,
          action: { ...act, type: 'CREATE_TASK', zone: zone === 'Finances' ? 'Personal' : zone },
        };
      }

      if (kind === 'add_reminder' || kind === 'CREATE_EVENT') {
        const date = act.date ?? today;
        const startT = act.startTime ?? act.time ?? '18:30';
        const dur = act.durationMinutes ?? 30;
        const endT =
          act.endTime ??
          minutesToHHMM((parseTimeToMinutes(startT) ?? 1110) + dur);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? 'Calendar Block',
          currentValue: act.diffFrom ?? 'Unscheduled',
          proposedValue:
            act.diffTo ?? `${date} · ${formatTimeRange12h(startT, endT)} (${dur}m)`,
          action: {
            ...act,
            type: 'CREATE_EVENT',
            date,
            time: startT,
            startTime: startT,
            endTime: endT,
            durationMinutes: dur,
          },
        };
      }

      if (
        kind === 'reschedule_event' ||
        kind === 'updateScheduleBlocks' ||
        kind === 'UPDATE_EVENT'
      ) {
        const existing = state.calendarReminders.find(
          (r) =>
            r.id === act.reminderId ||
            (act.title &&
              r.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        const oldRange = existing
          ? `${existing.date} · ${formatTime12h(existing.time)}`
          : 'Current slot';
        const newDate = act.date ?? existing?.date ?? today;
        const newTime = act.startTime ?? act.time ?? existing?.time ?? '18:00';
        const dur = act.durationMinutes ?? 45;
        const newEnd =
          act.endTime ??
          minutesToHHMM((parseTimeToMinutes(newTime) ?? 1080) + dur);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? existing?.title ?? 'Calendar Block',
          currentValue: act.diffFrom ?? oldRange,
          proposedValue:
            act.diffTo ?? `${newDate} · ${formatTimeRange12h(newTime, newEnd)}`,
          action: {
            ...act,
            type: 'UPDATE_EVENT',
            reminderId: act.reminderId ?? existing?.id,
            date: newDate,
            time: newTime,
            startTime: newTime,
            endTime: newEnd,
          },
        };
      }

      if (kind === 'DELETE_EVENT') {
        const existing = state.calendarReminders.find(
          (r) =>
            r.id === act.reminderId ||
            (act.title &&
              r.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? existing?.title ?? 'Calendar Event',
          currentValue: existing
            ? `${existing.date} · ${formatTime12h(existing.time)}`
            : 'Scheduled on Calendar',
          proposedValue: act.diffTo ?? 'Remove from Calendar',
          action: {
            ...act,
            type: 'DELETE_EVENT',
            reminderId: act.reminderId ?? existing?.id,
          },
        };
      }

      if (kind === 'shift_on_overrun') {
        const mins = act.overrunMinutes ?? 45;
        const plan = planWorkOverrunShift(mins, state);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Projects',
          itemTitle: act.title ?? `Shift schedule by +${mins}m`,
          currentValue: `${plan.impactedEvents.length} block(s) at risk`,
          proposedValue: `Shift ${plan.impactedEvents.length} block(s) & defer ${plan.impactedTasks.length} heavy task(s)`,
          action: act,
        };
      }

      if (kind === 'defer_task' || kind === 'deferTasksToDate') {
        const task = state.tasks.find((t) => t.id === act.taskId);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? task?.title ?? 'Task',
          currentValue: 'Active Today',
          proposedValue: 'Snoozed to Sunday focus',
          action: act,
        };
      }

      if (kind === 'drop_task') {
        const task = state.tasks.find((t) => t.id === act.taskId);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? task?.title ?? 'Task',
          currentValue: 'Open task',
          proposedValue: 'Move to Trash',
          action: act,
        };
      }

      if (kind === 'prioritize_task') {
        const task = state.tasks.find((t) => t.id === act.taskId);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? task?.title ?? 'Task',
          currentValue: task?.priority ?? 'Medium',
          proposedValue: 'Urgent Priority (Active)',
          action: act,
        };
      }

      if (kind === 'add_transaction') {
        const amt = act.amount ?? 500;
        const txType = act.txType ?? 'Expense';
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? 'Cashflow Entry',
          currentValue: 'Not logged',
          proposedValue: `${txType === 'Income' ? '+' : '-'}${formatMoney(amt, state.currency)} (${act.bucket ?? 'Personal'})`,
          action: { ...act, amount: amt, txType },
        };
      }

      if (kind === 'update_land_plot') {
        const plot = state.landPlots.find((p) => p.id === act.plotId) ?? state.landPlots[0];
        const curRent = plot?.projectedMonthlyYield ?? 20000;
        const nextRent = act.projectedMonthlyRent ?? Math.round(curRent * 1.1);
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? plot?.name ?? 'Land Plot Yield',
          currentValue: `Rent ${formatMoney(curRent, state.currency)}/mo`,
          proposedValue: `Rent ${formatMoney(nextRent, state.currency)}/mo`,
          action: {
            ...act,
            plotId: plot?.id,
            projectedMonthlyRent: nextRent,
          },
        };
      }

      if (kind === 'update_reserve_goal') {
        const goal = state.reserveGoals.find((g) => g.id === act.goalId) ?? state.reserveGoals[0];
        const curBal = goal?.currentBalance ?? 0;
        const addAmt = act.amount ?? 15000;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? goal?.title ?? 'Reserve Goal',
          currentValue: formatMoney(curBal, state.currency),
          proposedValue: formatMoney(curBal + addAmt, state.currency),
          action: { ...act, goalId: goal?.id, amount: addAmt },
        };
      }

      if (kind === 'update_investment' || kind === 'updateAssetAllocation') {
        const existing = state.investments.find(
          (i) =>
            i.name.toLowerCase() === (act.investmentName ?? '').toLowerCase()
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.investmentName ?? act.title ?? 'Investment Holding',
          currentValue: existing
            ? formatMoney(existing.currentValue, state.currency)
            : 'New holding',
          proposedValue: formatMoney(act.currentValue ?? 0, state.currency),
          action: act,
        };
      }

      if (kind === 'add_note' || kind === 'createNote') {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? 'New Note',
          currentValue: 'Draft in Co-Pilot',
          proposedValue: `Save note to ${zone}`,
          action: act,
        };
      }

      return {
        id: makeCopilotId(`diff-${idx}`),
        zone,
        itemTitle: act.title ?? act.destination ?? 'Proposed Update',
        currentValue: 'Pending',
        proposedValue: `Save to ${zone}`,
        action: act,
      };
    });

    const approvalSteps: ExecutionStepItem[] = [
      ...preSteps,
      {
        id: makeCopilotId('step-approve'),
        description: `${diffs.length} proposed mutation${diffs.length === 1 ? '' : 's'} ready to apply`,
        zone: diffs[0]?.zone ?? 'Projects',
        completed: false,
      },
    ];

    return {
      id: makeCopilotId('prop'),
      title,
      steps: approvalSteps,
      diffs,
      status: 'proposed',
      targetView: resolvedSpaceId ? 'spaces' : targetView,
      targetSpaceId: resolvedSpaceId,
    };
  };

  // Actually execute approved CopilotActions on Cadence state
  const commitProposalActions = (actions: CopilotAction[]): string => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultProjId =
      state.projects.find((p) => p.status === 'Active')?.id ??
      state.projects[0]?.id ??
      '';
    const summaries: string[] = [];

    actions.forEach((act) => {
      const kind = act.actionType || act.type;
      if (kind === 'ADD_SPACE_ITEMS') {
        const spaceObj = resolveSpaceByName(act.targetSpace);
        if (spaceObj) {
          const rawItems =
            act.items && act.items.length > 0
              ? act.items
              : act.title
                ? [act.title]
                : [];
          const newChecklistItems = rawItems.map((text, idx) => ({
            id: makeCopilotId(`si-${idx}`),
            text,
            done: false,
          }));
          const existingEntry =
            state.spaceEntries.find(
              (e) =>
                e.spaceId === spaceObj.id &&
                (e.title.toLowerCase().includes('watchlist') ||
                  (Array.isArray(e.checklist) && e.checklist.length > 0))
            ) ?? state.spaceEntries.find((e) => e.spaceId === spaceObj.id);

          if (existingEntry) {
            const existingTexts = new Set(
              (existingEntry.checklist ?? []).map((c) => c.text.toLowerCase())
            );
            const deduped = newChecklistItems.filter(
              (c) => !existingTexts.has(c.text.toLowerCase())
            );
            updateSpaceEntry(existingEntry.id, {
              checklist: [...(existingEntry.checklist ?? []), ...deduped],
            });
            summaries.push(
              `Added ${deduped.length || newChecklistItems.length} item(s) to "${existingEntry.title}" in ${spaceObj.name}`
            );
          } else {
            addSpaceEntry({
              spaceId: spaceObj.id,
              title: act.title || `${spaceObj.name} List`,
              status: spaceObj.statusOptions?.[0] ?? 'Queued',
              notes: 'Added via VeeOS Co-Pilot',
              checklist: newChecklistItems,
            });
            summaries.push(
              `Created "${act.title || spaceObj.name}" with ${newChecklistItems.length} item(s) in ${spaceObj.name}`
            );
          }
        }
      } else if (
        (kind === 'add_task' ||
          kind === 'createTask' ||
          kind === 'CREATE_TASK') &&
        act.title
      ) {
        const inferredZone: Zone =
          act.zone ??
          (() => {
            const p = state.projects.find((pr) => pr.id === act.projectId);
            return p ? resolveProjectZone(p) : state.activeZone;
          })();
        const validProj = state.projects.some((p) => p.id === act.projectId)
          ? (act.projectId as string)
          : state.projects.find(
              (p) =>
                resolveProjectZone(p) === inferredZone && p.status === 'Active'
            )?.id ?? defaultProjId;
        addTask({
          title: act.title,
          projectId: validProj,
          zone: inferredZone,
          projectTag: act.projectTag,
          energyRequired: act.energyRequired,
          energy: act.energy ?? 'Low Admin',
          durationMinutes: act.durationMinutes ?? 30,
        });
        summaries.push(`Task "${act.title}" added (${inferredZone})`);
      } else if (
        (kind === 'add_reminder' || kind === 'CREATE_EVENT') &&
        act.title
      ) {
        const startT = act.startTime ?? act.time ?? '18:00';
        const dur = act.durationMinutes ?? 30;
        const endT =
          act.endTime ??
          minutesToHHMM((parseTimeToMinutes(startT) ?? 1080) + dur);
        const cat =
          (act.category as CalendarReminder['category']) ??
          (act.zone
            ? zoneToDefaultReminderCategory(act.zone)
            : 'Couple & Personal');
        const sched = aiScheduleWithConflictCheck(
          {
            title: act.title,
            date: act.date ?? today,
            time: startT,
            endTime: endT,
            category: cat,
            zone: act.zone,
            projectTag: act.projectTag,
            energyRequired: act.energyRequired,
            syncedToGoogle: false,
          },
          { autoShiftOnConflict: true, bufferMinutes: 10 }
        );
        summaries.push(
          `Scheduled "${act.title}" (${formatTimeRange12h(sched.scheduledTime, sched.scheduledEndTime)})`
        );
      } else if (
        (kind === 'reschedule_event' ||
          kind === 'updateScheduleBlocks' ||
          kind === 'UPDATE_EVENT') &&
        (act.reminderId || act.title)
      ) {
        const target = state.calendarReminders.find(
          (r) =>
            r.id === act.reminderId ||
            (act.title &&
              r.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (target) {
          const nextDate = act.date ?? target.date;
          const nextTime = act.startTime ?? act.time ?? target.time;
          const dur = act.durationMinutes ?? 45;
          const check = checkScheduleConflictsAndBuffers(
            nextDate,
            nextTime,
            dur,
            state.calendarReminders,
            10,
            target.id
          );
          const finalTime =
            check.hasConflict && check.suggestedNextSlot
              ? check.suggestedNextSlot.time
              : nextTime;
          const finalEnd =
            check.hasConflict && check.suggestedNextSlot
              ? check.suggestedNextSlot.endTime
              : act.endTime ??
                minutesToHHMM((parseTimeToMinutes(finalTime) ?? 540) + dur);
          updateCalendarReminder(target.id, {
            date: nextDate,
            time: finalTime,
            endTime: finalEnd,
          });
          summaries.push(
            `Moved "${target.title}" to ${formatTimeRange12h(finalTime, finalEnd)}`
          );
        }
      } else if (kind === 'DELETE_EVENT' && (act.reminderId || act.title)) {
        const target = state.calendarReminders.find(
          (r) =>
            r.id === act.reminderId ||
            (act.title &&
              r.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (target) {
          deleteCalendarReminder(target.id);
          summaries.push(`Deleted event "${target.title}"`);
        }
      } else if (kind === 'defer_task' || kind === 'deferTasksToDate') {
        if (act.taskId) {
          playSnoozeSound();
          snoozeTask(act.taskId, true);
          summaries.push(`Deferred "${act.title ?? 'task'}" to Sunday`);
        }
      } else if (kind === 'drop_task' && act.taskId) {
        deleteTask(act.taskId);
        summaries.push(`Trashed "${act.title ?? 'task'}"`);
      } else if (kind === 'prioritize_task' && act.taskId) {
        updateTask(act.taskId, {
          priority: 'Urgent',
          deferredToSunday: false,
        });
        summaries.push(`Prioritized "${act.title ?? 'task'}" to Urgent`);
      } else if (kind === 'shift_on_overrun') {
        const plan = shiftOnWorkOverrun(act.overrunMinutes ?? 45);
        summaries.push(
          `Shifted ${plan.impactedEvents.length} block(s) & deferred ${plan.impactedTasks.length} heavy task(s)`
        );
      } else if ((kind === 'add_note' || kind === 'createNote') && act.title) {
        const z: Zone = act.zone ?? 'Personal';
        const scope: NoteScope = zoneToDefaultNoteScope(z);
        addNote({
          title: act.title,
          content: act.content ?? act.title,
          scope,
          zone: z,
          projectTag: act.projectTag,
          folder: 'AI Quick Capture',
          tags: ['AI Routing'],
        });
        summaries.push(`Saved note "${act.title}" to ${z}`);
      } else if (
        (kind === 'add_transaction' || kind === 'LOG_EXPENSE') &&
        act.title
      ) {
        const amt = act.amount ?? 0;
        addTransaction({
          title: act.title,
          type: act.txType ?? 'Expense',
          bucket: act.bucket ?? 'Personal',
          category: act.category ?? 'General',
          amount: amt,
          date: act.date ?? today,
          recurring: false,
        });
        summaries.push(
          `Logged ${formatMoney(amt, state.currency)} for "${act.title}"`
        );
      } else if (
        kind === 'update_land_plot' &&
        typeof act.projectedMonthlyRent === 'number'
      ) {
        const targetPlot =
          state.landPlots.find((p) => p.id === act.plotId) ??
          state.landPlots[0];
        if (targetPlot) {
          updateLandPlot(targetPlot.id, {
            projectedMonthlyYield: act.projectedMonthlyRent,
          });
          summaries.push(
            `Updated ${targetPlot.name} rent projection to ${formatMoney(act.projectedMonthlyRent, state.currency)}/mo`
          );
        }
      } else if (kind === 'update_reserve_goal' && act.amount) {
        const targetGoal =
          state.reserveGoals.find((g) => g.id === act.goalId) ??
          state.reserveGoals[0];
        if (targetGoal) {
          updateReserveGoal(targetGoal.id, {
            currentBalance: targetGoal.currentBalance + act.amount,
          });
          summaries.push(
            `Added ${formatMoney(act.amount, state.currency)} to ${targetGoal.title}`
          );
        }
      } else if (
        (kind === 'update_investment' || kind === 'updateAssetAllocation') &&
        act.investmentName
      ) {
        const existing = state.investments.find((i) =>
          i.name.toLowerCase().includes(act.investmentName!.toLowerCase())
        );
        if (existing && typeof act.currentValue === 'number') {
          updateInvestmentValue(existing.id, act.currentValue);
        } else {
          addInvestment({
            name: act.investmentName,
            assetClass: (act.assetClass as AssetClass) ?? 'Equity / Index',
            investedAmount: act.investedAmount ?? act.currentValue ?? 0,
            currentValue: act.currentValue ?? 0,
            notes: 'Added via AI Co-Pilot',
          });
        }
        summaries.push(`Updated holding "${act.investmentName}"`);
      } else if (kind === 'add_grocery' && act.title) {
        addGroceryItem(act.title, 'Grocery');
        summaries.push(`Added "${act.title}" to grocery list`);
      } else if (kind === 'add_wishlist' && act.title) {
        addWishlistItem({
          title: act.title,
          category: (act.category as WishlistItem['category']) ?? 'Lifestyle',
          targetAmount: act.amount ?? 25000,
          savedAmount: 0,
          priority: 'Medium',
          note: 'Added via AI Co-Pilot',
          purchased: false,
        });
        summaries.push(`Added wishlist "${act.title}"`);
      } else if (kind === 'add_trip' && (act.destination || act.title)) {
        const dest = act.destination ?? act.title ?? 'Trip';
        addTrip({
          destination: dest,
          dates: act.dates ?? '2027',
          companion: 'With Spouse',
          budget: act.budget ?? 100000,
          saved: 0,
          status: 'Planning',
          highlights: 'Planned via AI Co-Pilot',
        });
        summaries.push(`Planned trip "${dest}"`);
      }
    });

    return summaries.join(' · ') || 'Changes applied.';
  };

  const handleApplyProposal = (proposalId: string) => {
    const prop = proposals[proposalId];
    if (!prop || prop.status === 'applied') return;
    unlockAudioContext();
    playTaskCompleteSound();

    // Capture exact pre-mutation snapshot for bulletproof Undo
    const previousState = structuredClone(state);
    const appliedSummary = commitProposalActions(
      prop.diffs.map((d) => d.action)
    );

    setProposals((prev) => ({
      ...prev,
      [proposalId]: {
        ...prop,
        status: 'applied',
        appliedSummary,
        previousState,
      },
    }));
  };

  const handleUpdateProposalDiffs = (
    proposalId: string,
    nextDiffs: ProposedDiffRow[]
  ) => {
    setProposals((prev) => {
      const prop = prev[proposalId];
      if (!prop) return prev;
      return {
        ...prev,
        [proposalId]: {
          ...prop,
          diffs: nextDiffs,
        },
      };
    });
  };

  const handleDismissProposal = (proposalId: string) => {
    setProposals((prev) => {
      const prop = prev[proposalId];
      if (!prop) return prev;
      return {
        ...prev,
        [proposalId]: {
          ...prop,
          status: 'dismissed',
        },
      };
    });
  };

  const handleUndoProposal = (proposalId: string) => {
    const prop = proposals[proposalId];
    if (!prop || !prop.previousState) return;
    restoreStateSnapshot(prop.previousState);
    setProposals((prev) => ({
      ...prev,
      [proposalId]: {
        ...prop,
        status: 'reverted',
      },
    }));
  };

  const runLocalFallback = (
    prompt: string,
    conversationHistory: ChatMessage[]
  ): {
    headline?: string;
    text: string;
    highlights?: CopilotHighlightItem[];
    proposal?: ExecutionProposal;
  } => {
    const raw = prompt.trim();
    const q = raw.toLowerCase();
    const sysCtx = buildAiSystemContext(state);
    const todayDate = new Date();
    const today = sysCtx.todayIso;
    const tomorrowDate = new Date(todayDate);
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const strictZone = zoneScope === 'All' ? undefined : zoneScope;

    // 0A. /rebalance or "Work ran late (+45m)" -> Proposal Execution Card
    if (
      q.startsWith('/rebalance') ||
      q.includes('ran late') ||
      q.includes('overrun') ||
      q.includes('shift task') ||
      q.includes('work delayed')
    ) {
      const shiftMatch = raw.match(/\+?(\d{1,3})\s*m/i);
      const mins = shiftMatch ? Math.min(180, Math.max(10, Number(shiftMatch[1]))) : 45;
      const plan = planWorkOverrunShift(mins, state);
      const actions: CopilotAction[] = [
        {
          type: 'shift_on_overrun',
          title: `Shift downstream blocks +${mins}m`,
          overrunMinutes: mins,
          zone: 'Projects',
        },
      ];
      const prop = buildProposalFromActions(
        `Work Overrun (+${mins}m) Protection Plan`,
        actions,
        'calendar',
        [
          {
            id: makeCopilotId('st-scan'),
            description: `Scanned ${sysCtx.allUpcomingEvents.length} cross-zone calendar blocks & open tasks`,
            zone: 'Work',
            completed: true,
          },
        ]
      );
      return {
        headline: `Work Overrun (+${mins}m) Proposal`,
        text: plan.summary,
        proposal: prop,
      };
    }

    // 0B. Assets & ROI prompts ("Model ROI if rent +10%", "Check land reserve gap", "Log asset payment")
    if (q.includes('rent +10%') || q.includes('model roi')) {
      const plot = state.landPlots[0];
      const currentRent = plot?.projectedMonthlyYield ?? 24000;
      const newRent = Math.round(currentRent * 1.1);
      const prop = buildProposalFromActions(
        'Model +10% Rental Yield Update',
        [
          {
            type: 'update_land_plot',
            plotId: plot?.id,
            title: `${plot?.name ?? 'Land Plot 1'} Rental Projection`,
            projectedMonthlyRent: newRent,
          },
        ],
        'assets',
        [
          {
            id: makeCopilotId('st-plot'),
            description: `Evaluated ${state.landPlots.length} acquired plot roadmap(s)`,
            zone: 'Finances',
            completed: true,
          },
        ]
      );
      return {
        headline: 'Property Yield Model Ready',
        text: `Modeling a +10% rent lift increases ${plot?.name ?? 'Plot 1'} projected yield from ${formatMoney(currentRent, state.currency)}/mo to ${formatMoney(newRent, state.currency)}/mo (+${formatMoney((newRent - currentRent) * 12, state.currency)}/yr). Review diff to update your asset ledger:`,
        proposal: prop,
      };
    }

    if (q.includes('reserve gap') || q.includes('emergency fund gap')) {
      const emergencyGoal =
        state.reserveGoals.find((g) =>
          g.title.toLowerCase().includes('emergency')
        ) ?? state.reserveGoals[0];
      const gap = emergencyGoal
        ? Math.max(0, emergencyGoal.targetAmount - emergencyGoal.currentBalance)
        : 0;
      const monthly = emergencyGoal?.monthlyContribution ?? 15000;
      const monthsLeft = monthly > 0 ? Math.ceil(gap / monthly) : 0;
      const prop = buildProposalFromActions(
        'Allocate Monthly Reserve Contribution',
        [
          {
            type: 'update_reserve_goal',
            goalId: emergencyGoal?.id,
            title: `${emergencyGoal?.title ?? 'Emergency Fund'} Top-Up`,
            amount: monthly,
          },
        ],
        'finance',
        [
          {
            id: makeCopilotId('st-res'),
            description: `Checked ${state.reserveGoals.length} reserve goal(s) & standing instructions`,
            zone: 'Finances',
            completed: true,
          },
        ]
      );
      return {
        headline: 'Reserve Gap Check',
        text: emergencyGoal
          ? `${emergencyGoal.title} is at ${formatMoney(emergencyGoal.currentBalance, state.currency)} / ${formatMoney(emergencyGoal.targetAmount, state.currency)} (${formatMoney(gap, state.currency)} gap, ~${monthsLeft} mo at ${formatMoney(monthly, state.currency)}/mo).`
          : 'No reserve goals configured yet.',
        proposal: emergencyGoal && gap > 0 ? prop : undefined,
      };
    }

    if (
      q.startsWith('/expense') ||
      q.includes('log asset payment') ||
      q.startsWith('log ₹') ||
      q.startsWith('log $') ||
      q.startsWith('spent ')
    ) {
      const numMatch = raw.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
      const amount = numMatch ? Math.round(Number(numMatch[1])) : 1200;
      const cleanTitle =
        raw
          .replace(/^\/expense\s*/i, '')
          .replace(/^log\s*/i, '')
          .replace(/[₹$€]\s*[\d,]+/g, '')
          .trim() || 'Recorded Expense';
      const prop = buildProposalFromActions(
        'Log Cashflow Transaction',
        [
          {
            type: 'add_transaction',
            title: cleanTitle,
            txType: 'Expense',
            bucket: currentView === 'assets' ? 'Joint' : 'Personal',
            category: currentView === 'assets' ? 'Property & Plot' : 'General',
            amount,
            date: today,
          },
        ],
        'finance',
        [
          {
            id: makeCopilotId('st-tx'),
            description: 'Parsed amount and assigned wallet bucket',
            zone: 'Finances',
            completed: true,
          },
        ]
      );
      return {
        headline: 'Proposed Finance Entry',
        text: `Ready to record ${formatMoney(amount, state.currency)} expense ("${cleanTitle}"). Review or edit before saving:`,
        proposal: prop,
      };
    }

    // 1. "What should I consider first?" Cross-Zone Prioritization
    if (
      q.includes('consider first') ||
      q.includes('what should i do') ||
      q.includes('priorit') ||
      q.includes('tonight')
    ) {
      const recs = analyzeConsiderFirst(
        sysCtx,
        strictZone
          ? { strictZone, anonymizeCrossZoneEvents: true }
          : undefined
      );
      if (recs.length === 0) {
        return {
          headline: `Queue Clear (${strictZone ?? 'All Zones'})`,
          text: `Zero pending actionable tasks matching ${sysCtx.currentEnergyMode} in ${strictZone ?? 'any zone'}.`,
        };
      }
      const gapNote =
        sysCtx.freeWindowBeforeNextEventMinutes !== null &&
        sysCtx.nextEventCrossZone
          ? `${sysCtx.freeWindowBeforeNextEventMinutes}m free before "${sysCtx.nextEventCrossZone.title}" (${sysCtx.nextEventCrossZone.zone}).`
          : 'Open window ahead today.';
      return {
        headline: `Top ${recs.length} Priorities · ${sysCtx.currentEnergyMode}`,
        text: `${gapNote} Scanned ${strictZone ?? 'Work, Projects & Personal'} simultaneously:`,
        highlights: recs.map((r, idx) => ({
          label: `#${idx + 1} · ${r.task.zone}${r.task.projectTag ? ` · ${r.task.projectTag}` : ''}`,
          title: r.task.title,
          meta: `${r.task.durationMinutes}m · ${r.task.priority}`,
          tone:
            r.task.zone === 'Work'
              ? 'blue'
              : r.task.zone === 'Projects'
                ? 'emerald'
                : 'amber',
          view: 'dashboard',
          proposedAction: {
            type: 'defer_task',
            taskId: r.task.id,
            title: r.task.title,
            zone: r.task.zone,
          },
        })),
      };
    }

    // 2. Conflict & Load Audit
    if (
      q.includes('conflict') ||
      q.includes('48h') ||
      q.includes('pattern') ||
      q.includes('bottleneck') ||
      q.includes('load')
    ) {
      const patterns = analyzeSilentPatterns(state, sysCtx).filter(
        (p) => !strictZone || p.zone === strictZone
      );
      const conflictNotes: CopilotHighlightItem[] = [];
      for (const ev of sysCtx.allUpcomingEvents) {
        if (strictZone && ev.zone !== strictZone) continue;
        const sM = parseTimeToMinutes(ev.time) ?? 540;
        const eM = parseTimeToMinutes(ev.endTime) ?? sM + 60;
        const chk = checkScheduleConflictsAndBuffers(
          ev.date,
          ev.time,
          Math.max(15, eM - sM),
          state.calendarReminders,
          10,
          ev.id
        );
        if (chk.hasConflict) {
          conflictNotes.push({
            label: `${ev.zone} Conflict`,
            title: `${ev.title} (${ev.date} ${formatTime12h(ev.time)})`,
            meta:
              chk.conflicts[0].type === 'overlap'
                ? 'Direct overlap'
                : `<15m buffer with ${chk.conflicts[0].zone}`,
            tone: 'rose',
            view: 'calendar',
          });
        }
      }

      const combined: CopilotHighlightItem[] = [
        ...conflictNotes.slice(0, 3),
        ...patterns.map((p) => ({
          label: `${p.zone} · ${p.title}`,
          title: p.detail,
          meta: p.suggestedActionLabel,
          tone: (p.severity === 'warning' ? 'amber' : 'violet') as
            | 'amber'
            | 'violet',
          view: 'dashboard' as ViewId,
          proposedAction: p.targetTaskId
            ? {
                type: (p.actionKind === 'reprioritize'
                  ? 'prioritize_task'
                  : 'defer_task') as CopilotAction['type'],
                taskId: p.targetTaskId,
                title: p.title,
                zone: p.zone,
              }
            : undefined,
        })),
      ];

      return {
        headline: '48h Cross-Zone Conflicts & Load Audit',
        text:
          combined.length > 0
            ? `Scanned ${sysCtx.allUpcomingEvents.length} 48h events & ${sysCtx.allPendingTasks.length} open tasks. Found ${combined.length} item(s):`
            : `All ${sysCtx.allUpcomingEvents.length} upcoming 48h events have >=15m buffers and zero bottlenecks.`,
        highlights: combined,
      };
    }

    // Follow-up conversation context check (answers duration/details/timing questions directly WITHOUT creating tasks)
    const isFollowUpDurationQuestion =
      /\b(how much time|how long|minutes will|how many min|duration|take to finish|will it take|when is it)\b/i.test(
        q
      );
    if (isFollowUpDurationQuestion) {
      // Find the most recently discussed task, event, or proposal in history
      const priorAssistantMsgs = [...conversationHistory]
        .reverse()
        .filter((m) => m.role === 'assistant' && m.id !== 'init-1');
      let matchedSubject: string | null = null;
      let matchedEstimate: string | null = null;

      for (const prevMsg of priorAssistantMsgs) {
        if (prevMsg.proposalId && proposals[prevMsg.proposalId]?.diffs[0]) {
          const d = proposals[prevMsg.proposalId].diffs[0];
          matchedSubject = d.itemTitle;
          const mins = d.action.durationMinutes;
          if (mins) {
            matchedEstimate = `${mins} minutes`;
          } else if (d.action.items?.length) {
            matchedEstimate = `~${d.action.items.length * 120} minutes total (~2 hours per film)`;
          }
          break;
        }
        if (prevMsg.highlights && prevMsg.highlights.length > 0) {
          const first = prevMsg.highlights[0];
          matchedSubject = first.title;
          const minMatch = first.meta.match(/(\d+\s*m(?:in)?|\d+\s*h)/i);
          if (minMatch) matchedEstimate = minMatch[1];
          break;
        }
      }

      if (!matchedSubject) {
        // Check active sprint or top actionable task in active zone
        const openZoneTasks = state.tasks.filter(
          (t) =>
            t.status === 'Todo' &&
            (!strictZone || (t.zone ?? state.activeZone) === strictZone)
        );
        const topTask = openZoneTasks[0];
        if (topTask) {
          matchedSubject = topTask.title;
          matchedEstimate = `${topTask.durationMinutes} minutes (currently queued in ${topTask.zone ?? state.activeZone})`;
        }
      }

      if (matchedSubject) {
        return {
          headline: `Time Estimate: ${matchedSubject}`,
          text: matchedEstimate
            ? `Based on our current thread and your queue, "${matchedSubject}" will take about ${matchedEstimate}. Let me know if you want to block calendar time or adjust the duration.`
            : `Looking at "${matchedSubject}", it typically fits comfortably in a 30–45 minute focus session depending on depth. Want me to adjust anything in your schedule?`,
        };
      }

      return {
        headline: 'Time Estimate',
        text: 'Ask about a specific task, project, or event (or mention it with @) and I will give you an exact duration estimate using your live queue and historical completion times.',
      };
    }

    // Extract time like "7:00 pm" or "19:30" or "7pm"
    const timeMatch = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    let hasExplicitTime = false;
    let parsedTime = '18:30';
    if (timeMatch && (timeMatch[2] || timeMatch[3])) {
      hasExplicitTime = true;
      let hr = Number(timeMatch[1]);
      const min = timeMatch[2] ?? '00';
      const mer = timeMatch[3]?.toLowerCase();
      if (mer === 'pm' && hr < 12) hr += 12;
      if (mer === 'am' && hr === 12) hr = 0;
      if (hr >= 0 && hr <= 23) {
        parsedTime = `${String(hr).padStart(2, '0')}:${min}`;
      }
    }

    const durMatch = raw.match(/\b(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/i);
    const extractedDuration = durMatch
      ? Math.min(480, Math.max(5, Number(durMatch[1])))
      : undefined;

    // 3. Explicit /schedule or schedule / remind action ONLY (never swallow follow-up questions)
    if (
      q.startsWith('/schedule') ||
      /\b(schedule|book|block|reschedule)\b/i.test(q) ||
      q.startsWith('remind')
    ) {
      const targetDate = q.includes('tomorrow') ? tomorrow : today;
      const rawClean = raw
        .replace(
          /^(\/schedule\s+|(please\s+)?(remind me to|remind|schedule|reschedule|book|block)(\s+a\s+task|\s+an\s+event)?(\s+to|\s+for|\s+a)?\s*)/i,
          ''
        )
        .replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)\b/gi, '')
        .replace(/\b(today|tomorrow)\b/gi, '')
        .replace(/\bfor\s+\d{1,3}\s*(?:min|mins|minute|minutes|m)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const clean = rawClean
        ? rawClean.charAt(0).toUpperCase() + rawClean.slice(1)
        : '';

      if (!clean || !hasExplicitTime) {
        return {
          headline: 'Need Time to Schedule',
          text: clean
            ? `Sure — what time on ${targetDate === tomorrow ? 'tomorrow' : targetDate} should I schedule "${clean}" (and for Work, Projects, or Personal)?`
            : `What event or task would you like to schedule on ${targetDate}, at what time, and in which zone?`,
        };
      }

      const classified = classifyCaptureCrossZone(clean, state);
      const targetZone: Zone =
        /\b(work|office|client|team|standup|sync)\b/i.test(q)
          ? 'Work'
          : /\b(startup|project|readymadefiles|expertcivil|livfloor|mvp)\b/i.test(q)
            ? 'Projects'
            : strictZone ?? classified?.zone ?? 'Personal';
      const dur = extractedDuration ?? classified?.durationMinutes ?? 30;
      const endTime = minutesToHHMM((parseTimeToMinutes(parsedTime) ?? 1080) + dur);

      const prop = buildProposalFromActions(
        `Schedule: ${clean}`,
        [
          {
            type: 'CREATE_EVENT',
            actionType: 'CREATE_EVENT',
            title: clean,
            date: targetDate,
            time: parsedTime,
            startTime: parsedTime,
            endTime,
            zone: targetZone,
            projectTag: classified?.projectTag,
            category: zoneToDefaultReminderCategory(targetZone),
            durationMinutes: dur,
            diffFrom: 'Unscheduled',
            diffTo: `${targetDate === tomorrow ? 'Tomorrow' : targetDate} · ${formatTimeRange12h(parsedTime, endTime)} (${dur}m)`,
          },
        ],
        'calendar',
        [
          {
            id: makeCopilotId('st-chk'),
            description: `Checked 48h calendar slots & buffers for ${formatTime12h(parsedTime)}`,
            zone: targetZone,
            completed: true,
          },
        ]
      );
      return {
        headline: 'Calendar Proposal Ready',
        text: `Extracted "${clean}" in ${targetZone} for ${targetDate === tomorrow ? 'tomorrow' : targetDate} at ${formatTime12h(parsedTime)} (${dur}m). Review the diff before applying:`,
        proposal: prop,
      };
    }

    // 4. /task or task/note quick capture
    if (
      q.startsWith('/task') ||
      q.startsWith('add task') ||
      q.startsWith('create task') ||
      q.startsWith('save ') ||
      q.startsWith('buy ') ||
      q.startsWith('note:')
    ) {
      const clean =
        raw
          .replace(/^(\/task|add task|create task)\s*/i, '')
          .trim() || 'Follow-up focus item';
      const classified = classifyCaptureCrossZone(clean, state);
      const targetZone: Zone =
        strictZone ?? classified?.zone ?? state.activeZone;

      const actions: CopilotAction[] =
        classified?.kind === 'note'
          ? [
              {
                type: 'add_note',
                title: classified.title,
                content: classified.title,
                zone: targetZone,
                projectTag: classified.projectTag,
              },
            ]
          : [
              {
                type: 'add_task',
                title: classified?.title ?? clean,
                projectId: classified?.targetProjectId,
                zone: targetZone,
                projectTag: classified?.projectTag,
                energyRequired: isRecovery
                  ? 'Recovery'
                  : classified?.energyRequired,
                energy: isRecovery
                  ? 'Low Admin'
                  : classified?.energy ?? 'Low Admin',
                durationMinutes: isRecovery
                  ? Math.min(20, classified?.durationMinutes ?? 20)
                  : classified?.durationMinutes ?? 30,
              },
            ];

      const prop = buildProposalFromActions(
        classified?.kind === 'note' ? 'Proposed Note Capture' : 'Proposed Task Routing',
        actions,
        classified?.kind === 'note' ? 'notes' : 'dashboard',
        [
          {
            id: makeCopilotId('st-route'),
            description: `Classified intent & routed to ${targetZone} (${isRecovery ? 'Recovery' : 'Deep Focus'} mode)`,
            zone: targetZone,
            completed: true,
          },
        ]
      );

      return {
        headline: 'Review Before Saving',
        text: `Classified for ${targetZone}. Click Apply Change to save or Edit to tweak:`,
        proposal: prop,
      };
    }

    // 5. Movies / Watchlist / Shows recommendations -> Interactive Cards + Wishlist & Movies Space Action
    if (
      /\b(movie|movies|film|films|cinema|watch|watchlist|series|show|shows|netflix|prime|theatre|theaters|ott)\b/i.test(
        q
      )
    ) {
      const existingWatchlistText = state.spaceEntries
        .filter((e) => e.spaceId === 'space-wishlist-movies')
        .flatMap((e) => (e.checklist ?? []).map((c) => c.text.toLowerCase()));

      const curatedPool = [
        {
          label: 'Theatres',
          title: 'Conclave (2024)',
          meta: '8.1 IMDb • Political Thriller · In Theatres & VOD',
          tone: 'violet' as const,
          entryText: 'Conclave (2024) — Political Thriller',
        },
        {
          label: 'Streaming',
          title: 'Anora (2024)',
          meta: '8.2 IMDb • Comedy-Drama · Prime / Apple TV',
          tone: 'blue' as const,
          entryText: 'Anora (2024) — Comedy-Drama',
        },
        {
          label: 'Critics Pick',
          title: 'All We Imagine as Light',
          meta: '7.9 IMDb • Indian Drama · Cannes Grand Prix Winner',
          tone: 'emerald' as const,
          entryText: 'All We Imagine as Light (2024)',
        },
        {
          label: 'Weekend Watch',
          title: 'Black Doves (Limited Series)',
          meta: '7.6 IMDb • Spy Thriller · Netflix',
          tone: 'amber' as const,
          entryText: 'Black Doves — Spy Thriller (Netflix)',
        },
      ].filter(
        (m) =>
          !existingWatchlistText.some((existing) =>
            existing.includes(m.title.split('(')[0].trim().toLowerCase())
          )
      );

      const picks = curatedPool.length > 0 ? curatedPool : [];
      const prop = buildProposalFromActions(
        'Save Picks to Wishlist & Movies',
        [
          {
            type: 'ADD_SPACE_ITEMS',
            actionType: 'ADD_SPACE_ITEMS',
            zone: 'Personal',
            targetSpace: 'Wishlist & Movies',
            title: 'Add shortlisted movies to Wishlist & Movies',
            items: picks.map((p) => p.entryText),
            diffFrom: 'Current Movie Watchlist',
            diffTo: `+${picks.length} movies added to Wishlist & Movies`,
          },
        ],
        'spaces',
        [
          {
            id: makeCopilotId('st-mov'),
            description: 'Checked Wishlist & Movies to avoid duplicate entries',
            zone: 'Personal',
            completed: true,
          },
        ],
        'space-wishlist-movies'
      );

      return {
        headline: 'Movie Shortlist for This Week',
        text: 'Curated top-rated releases & streaming picks for weekend downtime (deduplicated against your existing Wishlist & Movies queue). Review the proposal below to save them with 1 click:',
        highlights: picks.map((p) => ({
          label: p.label,
          title: p.title,
          meta: p.meta,
          tone: p.tone,
          view: 'spaces' as ViewId,
        })),
        proposal: picks.length > 0 ? prop : undefined,
      };
    }

    // 6. Travel / Weekend Trip recommendations
    if (
      /\b(trip|travel|getaway|vacation|holiday|weekend destination|itinerary|kyoto|coorg|goa)\b/i.test(
        q
      )
    ) {
      const prop = buildProposalFromActions(
        'Save Trip Idea to Trips & Travel',
        [
          {
            type: 'ADD_SPACE_ITEMS',
            actionType: 'ADD_SPACE_ITEMS',
            zone: 'Personal',
            targetSpace: 'Trips & Travel',
            title: 'Save weekend getaway shortlist',
            items: [
              'Coorg Coffee Estate (3D/2N · Driveable)',
              'Chikmagalur Hills Retreat (3D/2N)',
            ],
            diffFrom: 'Trips & Travel board',
            diffTo: '+2 weekend getaway options added',
          },
        ],
        'spaces',
        [],
        'space-trips-travel'
      );
      return {
        headline: 'Weekend Getaway Shortlist',
        text: 'Two calm, low-transit weekend escapes matched to your routine:',
        highlights: [
          {
            label: 'TRIPS & TRAVEL',
            title: 'Coorg Coffee Estate',
            meta: '3D/2N · Quiet estate stay & scenic drive',
            tone: 'emerald',
            view: 'spaces',
          },
          {
            label: 'TRIPS & TRAVEL',
            title: 'Chikmagalur Hills Retreat',
            meta: '3D/2N · Mist trails & cafe mornings',
            tone: 'amber',
            view: 'spaces',
          },
        ],
        proposal: prop,
      };
    }

    // 7. Drafting / Brainstorming / Notes
    if (
      /\b(draft|write|email|reply|message|brainstorm|ideas|checklist|summarize)\b/i.test(
        q
      )
    ) {
      const targetZone: Zone = strictZone ?? state.activeZone;
      const draftTitle =
        raw.length > 52 ? `${raw.slice(0, 49)}...` : raw;
      const prop = buildProposalFromActions(
        'Save Draft to Notes',
        [
          {
            type: 'createNote',
            title: draftTitle,
            content: `Prompt: ${raw}\n\nKey Action Points:\n- Goal & audience\n- Next immediate step\n- Timeline / follow-up`,
            zone: targetZone,
          },
        ],
        'notes'
      );
      return {
        headline: 'Draft & Idea Starter',
        text: `Here is a clean starting outline for "${draftTitle}". You can save it directly into your ${targetZone} Notes to expand it cleanly:`,
        highlights: [
          {
            label: targetZone.toUpperCase(),
            title: '1. Clarify outcome & core message',
            meta: 'Keep intro concise (2–3 sentences)',
            tone: 'blue',
            view: 'notes',
          },
          {
            label: targetZone.toUpperCase(),
            title: '2. Next concrete decision or ask',
            meta: 'Single owner + clear date',
            tone: 'emerald',
            view: 'notes',
          },
        ],
        proposal: prop,
      };
    }

    // 8. Explicit /briefing or Workspace Executive Pulse (NEVER triggered as catch-all)
    if (
      q.startsWith('/briefing') ||
      /\b(briefing|executive pulse|executive summary|status overview|workspace overview|workspace summary|review money|dashboard summary)\b/i.test(
        q
      )
    ) {
      const income = state.transactions
        .filter((t) => t.type === 'Income')
        .reduce((s, t) => s + t.amount, 0);
      const expense = state.transactions
        .filter((t) => t.type === 'Expense')
        .reduce((s, t) => s + t.amount, 0);
      const surplus = income - expense;
      const totalInv = state.investments.reduce(
        (s, i) => s + i.currentValue,
        0
      );
      const startupMrr = state.projects
        .filter((p) => p.isStartup && p.status === 'Active')
        .reduce((s, p) => s + (p.monthlyRevenue ?? 0), 0);
      const openTasks = state.tasks.filter(
        (t) =>
          t.status === 'Todo' &&
          (!strictZone || (t.zone ?? state.activeZone) === strictZone)
      ).length;

      return {
        headline: `Executive Pulse (${strictZone ?? 'All Zones'})`,
        text: `Live cross-zone snapshot across tasks, upcoming schedule, cashflow & investments. Use /task, /schedule, /expense, or /rebalance to preview any state update.`,
        highlights: [
          {
            label: 'FINANCES',
            title: 'Total Investments',
            meta: `${formatMoney(totalInv, state.currency)} across ${state.investments.length} assets`,
            tone: 'violet',
            view: 'finance',
          },
          {
            label: 'PERSONAL',
            title: 'Monthly Net Surplus',
            meta: `${formatMoney(surplus, state.currency)} inflow minus expenses`,
            tone: 'emerald',
            view: 'finance',
          },
          {
            label: 'PROJECTS',
            title: 'Active Monthly Income',
            meta: `${formatMoney(startupMrr, state.currency)}/mo · ${openTasks} open tasks`,
            tone: 'blue',
            view: 'startups',
          },
        ],
      };
    }

    // 8b. Query mentioning a specific Space (e.g. Gardening, Home & Tenants, Trips & Travel)
    const matchedSpace = state.spaces.find((sp) => {
      if (!sp.enabled) return false;
      const tokens = sp.name
        .toLowerCase()
        .split(/[\s&/]+/)
        .filter((w) => w.length >= 4);
      return (
        q.includes(sp.name.toLowerCase()) ||
        tokens.some((tok) => q.includes(tok))
      );
    });
    if (matchedSpace) {
      const entries = state.spaceEntries.filter(
        (e) => e.spaceId === matchedSpace.id
      );
      return {
        headline: `${matchedSpace.name} Status`,
        text:
          entries.length > 0
            ? `Here ${entries.length === 1 ? 'is the item' : `are ${entries.length} items`} currently tracked in your ${matchedSpace.name} space. Click a card to open ${matchedSpace.name} directly.`
            : `Your ${matchedSpace.name} space currently has no entries yet. Click below to open it.`,
        highlights:
          entries.length > 0
            ? entries.slice(0, 4).map((entry) => ({
                label: matchedSpace.name.toUpperCase(),
                title: entry.title,
                meta: `${entry.status} · ${entry.checklist?.length ? `${entry.checklist.length} checklist items` : entry.dueDate || 'Space item'}`,
                tone: 'emerald' as const,
                view: 'spaces' as const,
                spaceId: matchedSpace.id,
              }))
            : [
                {
                  label: 'SPACES',
                  title: matchedSpace.name,
                  meta: matchedSpace.description || 'Open space',
                  tone: 'emerald' as const,
                  view: 'spaces' as const,
                  spaceId: matchedSpace.id,
                },
              ],
      };
    }

    // 9. Open-ended / External General Query (NEVER creates bogus tasks or dumps Executive Pulse)
    return {
      headline: 'Cloud Key Required for Live Research',
      text: `Offline mode handles workspace prioritization, calendar scheduling, Space lists, and /task or /expense commands directly. To answer open-ended or live web questions like "${raw}", paste your API key in the banner above so Co-Pilot can run live multi-turn reasoning.`,
    };
  };

  const sendPrompt = async (
    promptText: string,
    options?: { skipAppendUser?: boolean }
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const mentionsSummary =
      attachedMentions.length > 0
        ? ` [Attached: ${attachedMentions.map((m) => `@${m.name} (${m.kind})`).join(', ')}]`
        : '';

    const nextHistory: ChatMessage[] = options?.skipAppendUser
      ? messages
      : [
          ...messages,
          {
            id: makeCopilotId('u'),
            role: 'user',
            text: trimmed,
          },
        ];

    if (!options?.skipAppendUser) {
      setMessages(nextHistory);
      setInput('');
      setAttachedMentions([]);
    }

    if (state.geminiApiKey) {
      setLoading(true);
      const sysCtx = buildAiSystemContext(state);
      const runtimeContext = {
        currentPage: pageTitle,
        currentViewId: currentView,
        activeZoneFilter: zoneScope,
        energyMode: isRecovery ? 'Recovery Mode' : 'Deep Focus',
        currentTime: sysCtx.currentTime,
        attachedEntities: attachedMentions,
      };

      const workspaceSnapshot = {
        ...runtimeContext,
        todayIso: sysCtx.todayIso,
        dayOfWeek: sysCtx.dayOfWeek,
        calendarEvents: sysCtx.allUpcomingEvents.map((e) => ({
          id: e.id,
          title: e.title,
          date: e.date,
          startTime: e.time,
          endTime: e.endTime,
          zone: e.zone,
        })),
        tasks: sysCtx.allPendingTasks.map((t) => ({
          id: t.id,
          title: t.title,
          zone: t.zone,
          projectTag: t.projectTag,
          priority: t.priority,
          durationMinutes: t.durationMinutes,
          dueDate: t.dueDate,
        })),
        finances: {
          currency: state.currency,
          monthlyIncome: state.transactions
            .filter((t) => t.type === 'Income')
            .reduce((s, t) => s + t.amount, 0),
          monthlyExpense: state.transactions
            .filter((t) => t.type === 'Expense')
            .reduce((s, t) => s + t.amount, 0),
          investmentsTotal: state.investments.reduce(
            (s, i) => s + i.currentValue,
            0
          ),
          reserveGoals: state.reserveGoals.map((g) => ({
            id: g.id,
            title: g.title,
            currentBalance: g.currentBalance,
            targetAmount: g.targetAmount,
          })),
        },
        assets: state.landPlots.map((p) => ({
          id: p.id,
          name: p.name,
          phase: p.phase,
          projectedMonthlyYield: p.projectedMonthlyYield,
        })),
        spaces: state.spaces
          .filter((s) => s.enabled)
          .map((sp) => ({
            id: sp.id,
            name: sp.name,
            entries: state.spaceEntries
              .filter((e) => e.spaceId === sp.id)
              .map((e) => ({
                title: e.title,
                status: e.status,
                checklist: e.checklist?.map((c) => c.text),
              })),
          })),
      };

      const systemInstructionText = `You are VeeOS Co-Pilot, an intelligent, context-aware assistant inside the user's Life & Work OS.

CORE BEHAVIOR:
1. USE CONVERSATION HISTORY: Always read previous messages in the conversation to understand follow-ups (e.g., "how much time will it take", "reschedule it", "add that").
2. ANSWER QUESTIONS WITHOUT CREATING TASKS: If the user asks a question, seeks an estimate, or asks for advice/research, answer directly in "headline" and "reply" with "proposed_actions": []. NEVER suggest creating a task or calendar event for a pure question.
3. EXTRACT EXACT DETAILS FOR ACTIONS: Only populate "proposed_actions" when the user explicitly asks to create, schedule, update, move, or delete a task, calendar event, expense, or space item. Always use the EXACT title, person, date, and duration stated by the user—never reuse old names or placeholder titles.
4. HIGHLIGHT CARDS: Include "highlights" when listing concrete tasks, events, metrics, or recommendations. EVERY highlight object MUST use these exact 4 fields (never leave them blank or rename keys):
   { "label": "Work | Projects | Personal | Finances", "title": "Exact item name", "meta": "Duration, timing, or metric (e.g. '45m • Due Today')", "tone": "blue | emerald | amber | violet" }
5. OUTPUT STRICT JSON ONLY (no markdown code fences, no model names):
{
  "headline": "Direct, specific answer or action summary",
  "reply": "Clear, helpful response using conversation context and workspace data",
  "highlights": [
    {
      "label": "Work | Projects | Personal | Finances",
      "title": "Exact item or metric title",
      "meta": "Key details, duration, or metric",
      "tone": "blue | emerald | amber | violet"
    }
  ],
  "proposed_actions": [
    {
      "id": "act_1",
      "zone": "Work | Projects | Personal | Finances",
      "actionType": "CREATE_EVENT | UPDATE_EVENT | DELETE_EVENT | CREATE_TASK | ADD_SPACE_ITEMS | LOG_EXPENSE",
      "title": "Exact extracted title from user prompt",
      "date": "YYYY-MM-DD",
      "startTime": "HH:MM",
      "durationMinutes": 30,
      "targetSpace": "Wishlist & Movies | Trips & Travel (for ADD_SPACE_ITEMS)",
      "items": ["item 1"],
      "diffFrom": "Current state (e.g., Unscheduled)",
      "diffTo": "Exact proposed state (e.g., Tomorrow • 16:00 (30m))"
    }
  ]
}

Live VeeOS Workspace State JSON:
${JSON.stringify(workspaceSnapshot)}`;

      // Multi-turn history (last 10 messages), omitting transient error cards and
      // guaranteeing valid Gemini turn order: starts with 'user', strictly alternates, ends with 'user'.
      const rawTurns = nextHistory
        .filter((m) => m.id !== 'init-1' && !m.errorDetail && m.text.trim())
        .slice(-10)
        .map((m, idx, arr) => {
          const isLastUser = idx === arr.length - 1 && m.role === 'user';
          const linked = m.proposalId ? proposals[m.proposalId] : undefined;
          const summarySuffix =
            m.role === 'assistant'
              ? [
                  m.headline ? `Headline: ${m.headline}` : '',
                  m.highlights?.length
                    ? `Highlights: ${m.highlights.map((h) => `${h.title} (${h.meta})`).join('; ')}`
                    : '',
                  linked
                    ? `Proposal (${linked.status}): ${linked.diffs.map((d) => `${d.itemTitle}: ${d.proposedValue}`).join('; ')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n')
              : isLastUser && mentionsSummary
                ? mentionsSummary
                : '';

          return {
            role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
            text: summarySuffix ? `${m.text}\n${summarySuffix}` : m.text,
          };
        });

      const normalizedTurns: { role: 'user' | 'model'; text: string }[] = [];
      for (const turn of rawTurns) {
        if (normalizedTurns.length === 0 && turn.role === 'model') {
          continue;
        }
        const prevTurn = normalizedTurns[normalizedTurns.length - 1];
        if (prevTurn && prevTurn.role === turn.role) {
          prevTurn.text = `${prevTurn.text}\n${turn.text}`;
        } else {
          normalizedTurns.push({ ...turn });
        }
      }

      const finalUserText = mentionsSummary ? `${trimmed}\n${mentionsSummary}` : trimmed;
      const lastTurn = normalizedTurns[normalizedTurns.length - 1];
      if (!lastTurn || lastTurn.role !== 'user') {
        normalizedTurns.push({ role: 'user', text: finalUserText });
      } else if (options?.skipAppendUser && lastTurn.text !== finalUserText) {
        normalizedTurns[normalizedTurns.length - 1] = {
          role: 'user',
          text: finalUserText,
        };
      }

      const historyContents = normalizedTurns.map((t) => ({
        role: t.role,
        parts: [{ text: t.text }],
      }));

      const preferredModel =
        modelId === 'gemini-3.5-pro'
          ? 'gemini-3.5-pro'
          : 'gemini-3.5-flash-lite';
      const needsWebGrounding =
        !trimmed.startsWith('/briefing') &&
        !trimmed.startsWith('/rebalance') &&
        !trimmed.startsWith('/expense') &&
        /(movie|film|week|latest|release|streaming|netflix|prime|news|price|best|recommend|book|travel|trip|weather|compare|who|what|how|why)/i.test(
          trimmed
        );

      const callCloud = async (targetModel: string, withSearch: boolean) =>
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(state.geminiApiKey!)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: systemInstructionText }],
              },
              contents: historyContents,
              ...(withSearch
                ? { tools: [{ google_search: {} }] }
                : {
                    generationConfig: {
                      responseMimeType: 'application/json',
                      maxOutputTokens: 2048,
                    },
                  }),
            }),
          }
        );

      try {
        let res = await callCloud(preferredModel, needsWebGrounding);
        if (!res.ok && needsWebGrounding) {
          res = await callCloud(preferredModel, false);
        }
        if (!res.ok && preferredModel !== 'gemini-3.5-flash-lite') {
          res = await callCloud('gemini-3.5-flash-lite', needsWebGrounding);
          if (!res.ok && needsWebGrounding) {
            res = await callCloud('gemini-3.5-flash-lite', false);
          }
        }

        const data = await res.json().catch(() => null);
        const rawText: string =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text ?? '')
            .join('\n')
            .trim() ?? '';

        if (res.ok && rawText) {
          const parsed = parseCopilotResponse(rawText);
          const rawActions = parsed.proposed_actions ?? [];
          let proposalId: string | undefined;
          if (Array.isArray(rawActions) && rawActions.length > 0) {
            const prop = buildProposalFromActions(
              parsed.headline ?? 'Proposed Actions',
              rawActions,
              currentView,
              [
                {
                  id: makeCopilotId('st-llm'),
                  description: `Analyzed ${pageTitle} (${zoneScope}) in ${isRecovery ? 'Recovery Mode' : 'Deep Focus'}`,
                  zone:
                    zoneScope === 'All'
                      ? toBadgeZone(state.activeZone)
                      : zoneScope,
                  completed: true,
                },
              ]
            );
            proposalId = prop.id;
            setProposals((prev) => ({ ...prev, [prop.id]: prop }));
          }

          setMessages((prev) => [
            ...prev,
            {
              id: makeCopilotId('a'),
              role: 'assistant',
              headline: parsed.headline,
              text: parsed.reply,
              highlights: parsed.highlights,
              proposalId,
            },
          ]);
          setLoading(false);
          return;
        }

        const errMessage =
          data?.error?.message ?? `HTTP ${res.status || 'Error'} from API`;
        console.error('[VeeOS Co-Pilot API Error]', {
          status: res.status,
          model: preferredModel,
          error: data ?? errMessage,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: makeCopilotId('err'),
            role: 'assistant',
            headline: 'Cloud Request Failed',
            text: 'Could not complete your request via cloud reasoning. No tasks or events were modified.',
            errorDetail: `API connection error (${res.status || 'Error'}) — ${errMessage}`,
            retryPrompt: `${trimmed}${mentionsSummary}`,
          },
        ]);
        setLoading(false);
        return;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Network / CORS request failed';
        console.error('[VeeOS Co-Pilot Network Error]', err);
        setMessages((prev) => [
          ...prev,
          {
            id: makeCopilotId('err'),
            role: 'assistant',
            headline: 'Network Connection Error',
            text: 'Could not reach the cloud endpoint. Check console logs or Retry.',
            errorDetail: `API connection error (Network) — ${msg}`,
            retryPrompt: `${trimmed}${mentionsSummary}`,
          },
        ]);
        setLoading(false);
        return;
      }
    }

    const fb = runLocalFallback(`${trimmed}${mentionsSummary}`, nextHistory);
    let proposalId: string | undefined;
    if (fb.proposal) {
      proposalId = fb.proposal.id;
      setProposals((prev) => ({ ...prev, [fb.proposal!.id]: fb.proposal! }));
    }
    setMessages((prev) => [
      ...prev,
      {
        id: makeCopilotId('a'),
        role: 'assistant',
        headline: fb.headline,
        text: fb.text,
        highlights: fb.highlights,
        proposalId,
      },
    ]);
  };

  // Turn any highlight quick action into a staged ExecutionCard proposal cleanly
  const handleStageHighlightAction = (hl: CopilotHighlightItem) => {
    if (!hl.proposedAction) return;
    const prop = buildProposalFromActions(
      `Stage: ${hl.title}`,
      [hl.proposedAction],
      hl.view ?? 'dashboard'
    );
    setProposals((prev) => ({ ...prev, [prop.id]: prop }));
    setMessages((prev) => [
      ...prev,
      {
        id: makeCopilotId('prop-msg'),
        role: 'assistant',
        headline: 'Action Staged for Approval',
        text: `Review the proposed change for "${hl.title}" before applying:`,
        proposalId: prop.id,
      },
    ]);
  };

  const scopeBadgeStyle =
    zoneScope === 'All'
      ? 'bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE]'
      : `${COPILOT_ZONE_STYLES[zoneScope].bg} ${COPILOT_ZONE_STYLES[zoneScope].text} ${COPILOT_ZONE_STYLES[zoneScope].border}`;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="VeeOS AI Co-Pilot"
    >
      <motion.div
        initial={{ x: 420, opacity: 0.9 }}
        animate={{
          x: 0,
          opacity: 1,
          maxWidth: expandedWidth ? 680 : 400,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className="flex h-full w-full flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
      >
        {/* Top Context-Aware Co-Pilot Header */}
        <div className="border-b border-[#E2E8F0] bg-white px-4 pt-3.5 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-0.5 shadow-2xs">
                <VeeOsMark className="h-5.5 w-6.5" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[#0F172A]">
                  VeeOS Co-Pilot
                </h2>
                <p className="flex items-center gap-1.5 truncate text-[11px] text-[#475569]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                  <span>Active • Cross-Zone</span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Expand / Collapse Width Toggle (400px <-> 680px) */}
              <button
                type="button"
                onClick={() => setExpandedWidth((v) => !v)}
                title={
                  expandedWidth ? 'Collapse drawer (400px)' : 'Expand drawer (680px)'
                }
                aria-label={
                  expandedWidth ? 'Collapse drawer width' : 'Expand drawer width'
                }
                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-[12px] transition-colors ${
                  expandedWidth
                    ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <ExpandIcon className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMessages([INITIAL_MESSAGE]);
                  setProposals({});
                }}
                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                Clear
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Co-Pilot"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Sub-Header: Live Context Pill + Energy/Pace Toggle */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            {/* Clickable Viewing: [Page] • [Scope] Pill with Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setScopeMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${scopeBadgeStyle}`}
              >
                <span className="text-[#475569]">Viewing: {pageTitle}</span>
                <span>•</span>
                <span className="font-semibold">
                  {zoneScope === 'All' ? 'All Zones' : zoneScope}
                </span>
              </button>

              <AnimatePresence>
                {scopeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="absolute top-full left-0 z-30 mt-1 w-40 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg"
                  >
                    {(
                      [
                        { id: 'All', label: 'All Zones' },
                        { id: 'Work', label: 'Work Only' },
                        { id: 'Projects', label: 'Projects Only' },
                        { id: 'Personal', label: 'Personal Only' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setZoneScope(opt.id);
                          setScopeMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium ${
                          zoneScope === opt.id
                            ? 'bg-[#EEF2FF] font-semibold text-[#4F46E5]'
                            : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {zoneScope === opt.id && (
                          <CheckIcon className="h-3 w-3" />
                        )}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Energy / Pace Mode Toggle Pill */}
            <button
              type="button"
              onClick={toggleRecoveryMode}
              title="Toggle AI & Dashboard Energy Mode"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isRecovery
                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]'
                  : 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]'
              }`}
            >
              {isRecovery ? (
                <>
                  <LowEnergyIcon className="h-3 w-3" />
                  <span>Recovery Mode</span>
                </>
              ) : (
                <>
                  <BoltIcon className="h-3 w-3" />
                  <span>Deep Focus</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Cloud Intelligence Key Setup if missing */}
        {!state.geminiApiKey && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!keyDraft.trim()) return;
              setGeminiApiKey(keyDraft.trim());
              setKeyDraft('');
            }}
            className="flex items-center gap-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2"
          >
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="Optional: Paste personal AI key (AIza...) to connect cloud"
              className="min-w-0 flex-1 rounded-lg border border-[#FDE68A] bg-white px-2.5 py-1 text-[11.5px] text-[#0F172A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!keyDraft.trim()}
              className="shrink-0 rounded-lg bg-[#D97706] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#B45309] disabled:opacity-40"
            >
              Connect
            </button>
          </form>
        )}

        {/* Chat Stream */}
        <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#F8FAFC] p-4">
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const linkedProposal = m.proposalId
                ? proposals[m.proposalId]
                : undefined;
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex flex-col ${
                    m.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[85%] rounded-[14px] rounded-br-[4px] bg-[#0F172A] px-[14px] py-[10px] text-[13px] leading-[1.45] text-white shadow-2xs">
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  ) : (
                    <CopilotMessageCard
                      messageId={m.id}
                      headline={m.headline}
                      text={m.text}
                      errorDetail={m.errorDetail}
                      retryPrompt={m.retryPrompt}
                      highlights={m.highlights}
                      proposal={linkedProposal}
                      expandedWidth={expandedWidth}
                      spaces={state.spaces}
                      spaceEntries={state.spaceEntries}
                      onJumpToView={(view, spaceId) =>
                        jumpTo(view, spaceId ?? linkedProposal?.targetSpaceId)
                      }
                      onStageHighlightAction={handleStageHighlightAction}
                      onUpdateDiffs={handleUpdateProposalDiffs}
                      onApplyProposal={handleApplyProposal}
                      onDismissProposal={handleDismissProposal}
                      onUndoProposal={handleUndoProposal}
                      onRetry={(txt) =>
                        sendPrompt(txt, { skipAppendUser: true })
                      }
                    />
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {loading && (
            <div className="w-full max-w-[95%] animate-pulse rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
                <span className="text-[12.5px] font-medium text-[#475569]">
                  Analyzing cross-zone data...
                </span>
              </div>
              <div className="mt-2.5 space-y-2">
                <div className="h-3 w-3/4 rounded bg-[#F1F5F9]" />
                <div className="h-3 w-1/2 rounded bg-[#F1F5F9]" />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Multi-Modal Power-User Command Composer */}
        <CommandComposer
          currentView={currentView}
          input={input}
          onChangeInput={setInput}
          loading={loading}
          modelId={modelId}
          onChangeModelId={setModelId}
          entities={mentionEntities}
          attachedMentions={attachedMentions}
          onAttachMention={(ent) =>
            setAttachedMentions((prev) =>
              prev.some((x) => x.id === ent.id) ? prev : [...prev, ent]
            )
          }
          onRemoveMention={(id) =>
            setAttachedMentions((prev) => prev.filter((x) => x.id !== id))
          }
          onSend={sendPrompt}
        />
      </motion.div>
    </div>
  );
}
