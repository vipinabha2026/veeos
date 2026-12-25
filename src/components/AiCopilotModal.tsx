import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiCollapseDiagonalLine,
  RiDeleteBinLine,
  RiExpandDiagonalLine,
  RiFileTextLine,
  RiLayoutColumnLine,
  RiSearchLine,
  RiSideBarLine,
} from 'react-icons/ri';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  type AssetClass,
  type CalendarReminder,
  type NoteScope,
  type Project,
  type ViewId,
  type WishlistItem,
  type Zone,
} from '../types/cadence';
import {
  COPILOT_ZONE_STYLES,
  VIEW_DISPLAY_NAMES,
  type BreakdownTaskDraft,
  type ClarificationPromptPayload,
  type CopilotAction,
  type CopilotBadgeZone,
  type CopilotEntityMention,
  type CopilotFileAttachment,
  type CopilotLayoutMode,
  type CopilotModelId,
  type CopilotZoneFilter,
  type ExecutionProposal,
  type ExecutionStepItem,
  type OverdueTriageItem,
  type ProposedDiffRow,
  type StrategicDecisionPayload,
} from '../types/copilot';
import {
  analyzeConsiderFirst,
  analyzeSilentPatterns,
  buildAiSystemContext,
  checkScheduleConflictsAndBuffers,
  classifyCaptureCrossZone,
  computeProactiveSignals,
  getDynamicSuggestedPrompts,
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
  resolveProjectEntity,
  resolveProjectZone,
  zoneToAppMode,
  zoneToDefaultNoteScope,
  zoneToDefaultPillar,
  zoneToDefaultReminderCategory,
} from '../utils/zoneFirewall';
import { MODE_ALLOWED_VIEWS } from './TopHeader';
import { CommandComposer } from './CommandComposer';
import {
  CopilotMessageCard,
  type CopilotEntityJumpTarget,
} from './CopilotMessageCard';
import {
  BoltIcon,
  CheckIcon,
  CloseIcon,
  LowEnergyIcon,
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
  createdAt?: string;
  attachments?: CopilotFileAttachment[];
  errorDetail?: string;
  retryPrompt?: string;
  highlights?: CopilotHighlightItem[];
  proposalId?: string;
  clarification?: ClarificationPromptPayload;
  breakdown?: {
    items: BreakdownTaskDraft[];
    applied?: boolean;
    appliedSummary?: string;
    canUndo?: boolean;
    previousState?: ReturnType<typeof useCadence>['state'];
  };
  triage?: {
    items: OverdueTriageItem[];
    applied?: boolean;
    appliedSummary?: string;
    canUndo?: boolean;
    previousState?: ReturnType<typeof useCadence>['state'];
  };
  decision?: StrategicDecisionPayload;
}

interface SavedConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
  proposals: Record<string, ExecutionProposal>;
}

const COPILOT_CONVS_KEY = 'veeos_copilot_conversations_v1';
const COPILOT_LAYOUT_KEY = 'veeos_copilot_layout_v1';

function loadSavedConversations(): SavedConversation[] {
  try {
    const raw = localStorage.getItem(COPILOT_CONVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveConversationsSafe(convs: SavedConversation[]) {
  try {
    const trimmed = convs.slice(0, 30).map((c) => ({
      ...c,
      messages: c.messages.map((m) => ({
        ...m,
        // Strip large base64 payloads from localStorage so quota never overflows
        attachments: m.attachments?.map((a) => ({
          ...a,
          base64Data: undefined,
          dataUrl: a.dataUrl && a.dataUrl.length < 150000 ? a.dataUrl : undefined,
        })),
      })),
    }));
    localStorage.setItem(COPILOT_CONVS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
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

function extractDelegationFromText(
  text: string,
  teamMembers: string[]
): {
  assignee?: string;
  delegationStatus?: 'Actionable' | 'Waiting On';
  cleanedText: string;
} {
  let cleaned = text;
  let assignee: string | undefined;
  let delegationStatus: 'Actionable' | 'Waiting On' | undefined;

  const isWaitingPhrase = /\b(waiting(?:\s+on|\s+for)?|pending\s+review|in\s+review)\b/i.test(
    text
  );
  if (isWaitingPhrase) {
    delegationStatus = 'Waiting On';
  }

  const explicitMatch = text.match(
    /\b(?:assign(?:ed)?\s+to|delegate(?:d)?\s+to|for\s+teammate)\s+([a-z][a-z.'-]{1,24})\b/i
  );
  if (explicitMatch?.[1]) {
    const rawName = explicitMatch[1].trim();
    const known = teamMembers.find(
      (m) => m.toLowerCase() === rawName.toLowerCase()
    );
    assignee =
      known ?? rawName.charAt(0).toUpperCase() + rawName.slice(1);
    if (!delegationStatus && assignee.toLowerCase() !== 'me') {
      delegationStatus = 'Waiting On';
    }
    cleaned = cleaned
      .replace(explicitMatch[0], '')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    for (const member of teamMembers) {
      if (member.toLowerCase() === 'me') continue;
      const escaped = member.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
        assignee = member;
        if (!delegationStatus) delegationStatus = 'Waiting On';
        break;
      }
    }
  }

  cleaned = cleaned
    .replace(/\b(?:mark\s+as\s+waiting(?:\s+on)?|status\s*:?\s*waiting)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { assignee, delegationStatus, cleanedText: cleaned };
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
    parkTask,
    unparkTask,
    updateTask,
    toggleTask,
    deleteTask,
    permanentlyDeleteTask,
    snoozeTask,
    addProject,
    updateProjectStatus,
    renameProject,
    updateStartupFields,
    deleteProject,
    scheduleTaskToSlot,
    googleAccessToken,
    logFocusTime,
    toggleHabit,
    addHabit,
    deleteHabit,
    shiftOnWorkOverrun,
    aiScheduleWithConflictCheck,
    updateCalendarReminder,
    deleteCalendarReminder,
    addNote,
    updateNote,
    appendNoteContent,
    toggleNoteArchive,
    deleteNote,
    addSpaceEntry,
    updateSpaceEntry,
    deleteSpaceEntry,
    addTransaction,
    deleteTransaction,
    addBill,
    toggleBillPaid,
    deleteBill,
    addBirthdayEvent,
    updateBirthdayEvent,
    deleteBirthdayEvent,
    addScheduleBlock,
    updateScheduleBlock,
    deleteScheduleBlock,
    addInvestment,
    updateInvestmentValue,
    deleteInvestment,
    updateLandPlot,
    updateReserveGoal,
    addStandingInstruction,
    deleteStandingInstruction,
    executeStandingInstruction,
    addBankAccount,
    updateBankAccountBalance,
    deleteBankAccount,
    addCreditCard,
    updateCreditCardSpend,
    settleCreditCardInternal,
    deleteCreditCard,
    addOwnedAsset,
    deleteOwnedAsset,
    addAssetBuild,
    updateAssetBuildProgress,
    deleteAssetBuild,
    addCommitment,
    updateCommitmentStatus,
    deleteCommitment,
    addProDeliverable,
    updateProDeliverable,
    deleteProDeliverable,
    addGroceryItem,
    addWishlistItem,
    updateWishlistItem,
    deleteWishlistItem,
    addTrip,
    updateTrip,
    contributeToTripJar,
    deleteTrip,
    addBrainDump,
    assignBrainDumpToTask,
    deleteBrainDump,
    setCopilotFocusTarget,
  } = useCadence();

  const [layoutMode, setLayoutMode] = useState<CopilotLayoutMode>(() => {
    try {
      const saved = localStorage.getItem(COPILOT_LAYOUT_KEY);
      if (saved === 'compact' || saved === 'half' || saved === 'full') return saved;
    } catch {
      // ignore
    }
    return 'compact';
  });
  const expandedWidth = layoutMode !== 'compact';
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [conversations, setConversations] = useState<SavedConversation[]>(() =>
    loadSavedConversations()
  );
  const [activeConvId, setActiveConvId] = useState<string>(() => {
    const existing = loadSavedConversations();
    return existing[0]?.id ?? makeCopilotId('conv');
  });
  const [copilotSettingsOpen, setCopilotSettingsOpen] = useState(false);
  const [zoneOverride, setZoneOverride] = useState<{
    forZone: Zone;
    scope: CopilotZoneFilter;
  } | null>(null);
  const zoneScope: CopilotZoneFilter =
    zoneOverride && zoneOverride.forZone === state.activeZone
      ? zoneOverride.scope
      : state.activeZone;
  const setZoneScope = (scope: CopilotZoneFilter) =>
    setZoneOverride({ forZone: state.activeZone, scope });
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
  const [attachedFiles, setAttachedFiles] = useState<CopilotFileAttachment[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const existing = loadSavedConversations();
    return existing[0]?.messages?.length ? existing[0].messages : [INITIAL_MESSAGE];
  });
  const [proposals, setProposals] = useState<Record<string, ExecutionProposal>>(
    () => {
      const existing = loadSavedConversations();
      return existing[0]?.proposals ?? {};
    }
  );

  useEffect(() => {
    try {
      localStorage.setItem(COPILOT_LAYOUT_KEY, layoutMode);
    } catch {
      // ignore
    }
  }, [layoutMode]);

  useEffect(() => {
    const hasUserMessage = messages.some((m) => m.role === 'user');
    if (!hasUserMessage) return;
    const firstUser = messages.find((m) => m.role === 'user');
    const title =
      (firstUser?.text || firstUser?.attachments?.[0]?.name || 'New Conversation')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 48) || 'New Conversation';
    setConversations((prev) => {
      const nowIso = new Date().toISOString();
      const idx = prev.findIndex((c) => c.id === activeConvId);
      const updated: SavedConversation = {
        id: activeConvId,
        title,
        updatedAt: nowIso,
        messages,
        proposals,
      };
      const next =
        idx >= 0
          ? [updated, ...prev.filter((c) => c.id !== activeConvId)]
          : [updated, ...prev];
      saveConversationsSafe(next);
      return next;
    });
  }, [messages, proposals, activeConvId]);

  const startNewConversation = () => {
    const newId = makeCopilotId('conv');
    setActiveConvId(newId);
    setMessages([INITIAL_MESSAGE]);
    setProposals({});
    setAttachedFiles([]);
    setAttachedMentions([]);
    setInput('');
  };

  const switchConversation = (conv: SavedConversation) => {
    setActiveConvId(conv.id);
    setMessages(conv.messages.length > 0 ? conv.messages : [INITIAL_MESSAGE]);
    setProposals(conv.proposals ?? {});
    setAttachedFiles([]);
    setAttachedMentions([]);
    if (layoutMode !== 'full') setHistoryOpen(false);
  };

  const deleteConversation = (convId: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== convId);
      saveConversationsSafe(next);
      return next;
    });
    if (convId === activeConvId) {
      startNewConversation();
    }
  };

  const clearAllConversations = () => {
    setConversations([]);
    saveConversationsSafe([]);
    startNewConversation();
    setHistoryOpen(false);
  };

  const endRef = useRef<HTMLDivElement | null>(null);
  const isRecovery = state.burnout.recoveryModeActive;
  const pageTitle = VIEW_DISPLAY_NAMES[currentView] ?? 'Home';

  const proactiveSignals = useMemo(
    () => computeProactiveSignals(state),
    [state]
  );
  const dynamicSuggestedPrompts = useMemo(
    () => getDynamicSuggestedPrompts(state, currentView),
    [state, currentView]
  );
  const [radarDismissed, setRadarDismissed] = useState(false);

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

  const jumpTo = (
    view: ViewId,
    spaceId?: string,
    focusTarget?: CopilotEntityJumpTarget
  ) => {
    if (focusTarget) {
      setCopilotFocusTarget(focusTarget);
    }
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

  const resolveActionProject = (
    act: CopilotAction,
    fallbackZone: Zone
  ): { project: Project | null; unresolvedName: string | null } => {
    if (act.projectId) {
      const byId = state.projects.find((p) => p.id === act.projectId);
      if (byId) return { project: byId, unresolvedName: null };
    }
    const hint = (act.projectTag || act.projectName || '').trim();
    if (hint) {
      const res = resolveProjectEntity(hint, state.projects);
      if (res.matched) return { project: res.matched, unresolvedName: null };
      return { project: null, unresolvedName: hint };
    }
    if (act.title) {
      const titleRes = resolveProjectEntity(act.title, state.projects);
      if (titleRes.matched) {
        return { project: titleRes.matched, unresolvedName: null };
      }
    }
    const fallbackProj =
      state.projects.find(
        (p) => resolveProjectZone(p) === fallbackZone && p.status === 'Active'
      ) ??
      state.projects.find((p) => resolveProjectZone(p) === fallbackZone) ??
      state.projects[0] ??
      null;
    return { project: fallbackProj, unresolvedName: null };
  };

  const formatProjectBadge = (proj: Project | null, fallbackZone: Zone) => {
    if (!proj) return fallbackZone;
    const pz = resolveProjectZone(proj);
    return pz === 'Projects' ? `Projects > ${proj.name}` : `${pz} > ${proj.name}`;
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

      if (kind === 'LOG_TIME') {
        const mins =
          act.durationMinutes ?? (act.hours ? Math.round(act.hours * 60) : 60);
        const hrsText =
          mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)}h` : `${mins}m`;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? 'Focus Session',
          currentValue: act.diffFrom ?? 'Not logged',
          proposedValue:
            act.diffTo ??
            `Log ${hrsText}${act.projectTag ? ` on ${act.projectTag}` : ''} (${zone})`,
          action: {
            ...act,
            type: 'LOG_TIME',
            durationMinutes: mins,
            zone: zone === 'Finances' ? 'Projects' : zone,
          },
        };
      }

      if (kind === 'LOG_HABIT') {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Personal',
          itemTitle: act.habitTitle ?? act.title ?? 'Daily Routine',
          currentValue: act.diffFrom ?? 'Pending today',
          proposedValue: act.diffTo ?? 'Mark done today (Personal)',
          action: { ...act, type: 'LOG_HABIT', zone: 'Personal' },
        };
      }

      if (kind === 'COMPLETE_TASK') {
        const task = state.tasks.find(
          (t) =>
            t.id === act.taskId ||
            (act.title &&
              t.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(task?.zone ?? act.zone),
          itemTitle: task?.title ?? act.title ?? 'Task',
          currentValue: act.diffFrom ?? 'Open',
          proposedValue: act.diffTo ?? 'Mark as Done',
          action: { ...act, type: 'COMPLETE_TASK', taskId: task?.id ?? act.taskId },
        };
      }

      if (kind === 'BULK_UPDATE_TASKS') {
        const count = act.taskIds?.length ?? 0;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? `Update ${count} task(s)`,
          currentValue: act.diffFrom ?? 'Due today',
          proposedValue:
            act.diffTo ?? `Move ${count} task(s) to ${act.targetDate ?? 'Tomorrow'}`,
          action: { ...act, type: 'BULK_UPDATE_TASKS' },
        };
      }

      if (kind === 'SAFE_DELETE_TASKS') {
        const count = act.taskIds?.length ?? 0;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? `Delete ${count} cancelled/trashed task(s)`,
          currentValue: `${count} item(s) in queue/trash`,
          proposedValue: 'Permanently remove selected items',
          action: { ...act, type: 'SAFE_DELETE_TASKS' },
        };
      }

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

      if (kind === 'PARK_TASK') {
        const count = act.taskIds?.length ?? (act.taskId ? 1 : 0);
        const targetTask = act.taskId
          ? state.tasks.find((t) => t.id === act.taskId)
          : undefined;
        const proj = targetTask
          ? state.projects.find((p) => p.id === targetTask.projectId) ?? null
          : null;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? targetTask?.title ?? `Park ${count} task(s)`,
          currentValue: act.diffFrom ?? (count > 1 ? `${count} open tasks` : 'Active / Todo'),
          proposedValue:
            act.diffTo ??
            (count > 1
              ? `Move ${count} task(s) to Parked & clear calendar slots`
              : 'Move to Parked & clear slot'),
          projectId: proj?.id,
          projectBadge: proj ? formatProjectBadge(proj, resolveProjectZone(proj)) : undefined,
          statusBadge: 'Parked' as const,
          action: { ...act, type: 'PARK_TASK' },
        };
      }

      if (kind === 'UNPARK_SCHEDULE_TASK') {
        const date = act.date ?? today;
        const startT = act.startTime ?? act.time ?? '10:00';
        const dur = act.durationMinutes ?? 45;
        const endT =
          act.endTime ??
          minutesToHHMM((parseTimeToMinutes(startT) ?? 600) + dur);
        const targetTask = act.taskId
          ? state.tasks.find((t) => t.id === act.taskId)
          : undefined;
        const proj = targetTask
          ? state.projects.find((p) => p.id === targetTask.projectId) ?? null
          : null;
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? targetTask?.title ?? 'Unpark & Schedule Task',
          currentValue: act.diffFrom ?? 'Parked',
          proposedValue:
            act.diffTo ?? `${date} · ${formatTimeRange12h(startT, endT)} (${dur}m)`,
          projectId: proj?.id,
          projectBadge: proj ? formatProjectBadge(proj, resolveProjectZone(proj)) : undefined,
          statusBadge: 'Scheduled' as const,
          calendarSyncedBadge: true,
          action: {
            ...act,
            type: 'UNPARK_SCHEDULE_TASK',
            date,
            time: startT,
            startTime: startT,
            endTime: endT,
            durationMinutes: dur,
          },
        };
      }

      if (kind === 'PARK_PROJECT') {
        const { project } = resolveActionProject(act, act.zone ?? 'Projects');
        const nextStatus = act.projectStatus ?? 'Parked';
        const projZone = project ? resolveProjectZone(project) : (act.zone ?? 'Projects');
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(projZone),
          itemTitle: project?.name ?? act.projectName ?? act.title ?? 'Project',
          currentValue: project?.status ?? 'Active',
          proposedValue: `Project status → ${nextStatus}`,
          projectId: project?.id,
          projectBadge: project ? formatProjectBadge(project, projZone) : undefined,
          statusBadge: nextStatus === 'Parked' ? ('Parked' as const) : ('Todo' as const),
          action: {
            ...act,
            type: 'PARK_PROJECT',
            projectId: project?.id ?? act.projectId,
            projectStatus: nextStatus,
          },
        };
      }

      if (kind === 'CREATE_PROJECT') {
        const projName = act.projectName ?? act.title ?? 'New Project';
        const targetZone: Zone =
          act.zone ?? (state.activeZone === 'Work' ? 'Work' : 'Projects');
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(targetZone),
          itemTitle: projName,
          currentValue: 'Not in project list',
          proposedValue:
            targetZone === 'Work'
              ? 'Create office project (Work · Team Board enabled)'
              : 'Create project',
          projectBadge: `${targetZone} > ${projName}`,
          statusBadge: 'Todo' as const,
          action: {
            ...act,
            type: 'CREATE_PROJECT',
            projectName: projName,
            zone: targetZone,
          },
        };
      }

      if (kind === 'CREATE_PROJECT_AND_TASK') {
        const projName = act.projectName ?? act.projectTag ?? 'New Project';
        const projZone: Zone = act.zone ?? 'Projects';
        const dur = act.durationMinutes ?? 30;
        const isParked = act.taskStatus === 'Parked';
        const delegSuffix = act.assignee
          ? ` · Assignee: ${act.assignee}${act.delegationStatus === 'Waiting On' ? ' (Waiting)' : ''}`
          : '';
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(projZone),
          itemTitle: act.title ?? 'New Task',
          currentValue: `New project "${projName}"`,
          proposedValue: `Create "${projName}" + ${isParked ? 'Park' : 'Add'} task (${dur}m)${delegSuffix}`,
          projectBadge: `${projZone} > ${projName}`,
          statusBadge: isParked ? ('Parked' as const) : ('Todo' as const),
          action: {
            ...act,
            type: 'CREATE_PROJECT_AND_TASK',
            projectName: projName,
            zone: projZone,
          },
        };
      }

      if (
        kind === 'UPDATE_TASK' ||
        kind === 'update_task' ||
        kind === 'updateTask' ||
        kind === 'edit_task'
      ) {
        const needle = act.title?.trim().toLowerCase() ?? '';
        const matchedTask =
          state.tasks.find((t) => t.id === act.taskId) ??
          (needle
            ? state.tasks.find((t) => t.title.toLowerCase() === needle) ??
              state.tasks.find(
                (t) =>
                  t.title.toLowerCase().includes(needle) ||
                  needle.includes(t.title.toLowerCase())
              )
            : undefined);
        const effZone: Zone =
          matchedTask?.zone ?? act.zone ?? state.activeZone;
        const proj = matchedTask
          ? state.projects.find((p) => p.id === matchedTask.projectId)
          : undefined;

        const currParts: string[] = [];
        const nextParts: string[] = [];
        if (act.durationMinutes !== undefined) {
          currParts.push(`${matchedTask?.durationMinutes ?? 30}m`);
          nextParts.push(`${act.durationMinutes}m`);
        }
        if (act.priority !== undefined) {
          currParts.push(matchedTask?.priority ?? 'Medium');
          nextParts.push(act.priority);
        }
        if (act.energy !== undefined) {
          currParts.push(matchedTask?.energy ?? 'Low Admin');
          nextParts.push(act.energy);
        }
        if (act.date !== undefined) {
          currParts.push(matchedTask?.dueDate ? `Due ${matchedTask.dueDate}` : 'No date');
          nextParts.push(`Due ${act.date}`);
        }
        if (act.assignee !== undefined || act.delegationStatus !== undefined || currParts.length === 0) {
          const currAssign = matchedTask?.assignee ?? 'Me';
          const currDel = matchedTask?.delegationStatus ?? 'Actionable';
          const nextAssign = act.assignee ?? currAssign;
          const nextDel = act.delegationStatus ?? currDel;
          currParts.push(`${currAssign} · ${currDel === 'Waiting On' ? 'Waiting' : 'Next Steps'}`);
          nextParts.push(`${nextAssign} · ${nextDel === 'Waiting On' ? 'Waiting' : 'Next Steps'}`);
        }

        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(effZone),
          itemTitle: matchedTask?.title ?? act.title ?? 'Update Task',
          currentValue: act.diffFrom ?? currParts.join(' · '),
          proposedValue: act.diffTo ?? nextParts.join(' · '),
          projectId: proj?.id,
          projectBadge: proj ? formatProjectBadge(proj, effZone) : undefined,
          statusBadge: act.taskStatus === 'Parked' ? ('Parked' as const) : ('Todo' as const),
          action: {
            ...act,
            type: 'UPDATE_TASK',
            taskId: matchedTask?.id ?? act.taskId,
            title: matchedTask?.title ?? act.title,
            zone: effZone,
          },
        };
      }

      if (
        kind === 'add_task' ||
        kind === 'createTask' ||
        kind === 'CREATE_TASK'
      ) {
        const dur = act.durationMinutes ?? 30;
        const targetZone: Zone =
          zone === 'Finances' ? 'Personal' : zone;
        const { project: matchedProj, unresolvedName } = resolveActionProject(
          act,
          targetZone
        );
        const effectiveZone: Zone = matchedProj
          ? resolveProjectZone(matchedProj)
          : targetZone;
        const isParked = act.taskStatus === 'Parked';
        const hasSlot = !isParked && Boolean(act.date && (act.time || act.startTime));
        const destLabel = unresolvedName
          ? `${effectiveZone} > ${unresolvedName}`
          : formatProjectBadge(matchedProj, effectiveZone);
        const delegSuffix = act.assignee
          ? ` · Assignee: ${act.assignee}${act.delegationStatus === 'Waiting On' ? ' (Waiting)' : ''}`
          : '';
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: toBadgeZone(effectiveZone),
          itemTitle: act.title ?? 'New Task',
          currentValue: act.diffFrom ?? 'Not in task queue',
          proposedValue:
            act.diffTo ??
            `${isParked ? 'Park task' : hasSlot ? `Schedule ${act.date} ${formatTime12h(act.startTime || act.time!)}` : 'Create task'} · ${dur}m (${destLabel})${delegSuffix}`,
          projectId: matchedProj?.id,
          projectBadge: destLabel,
          statusBadge: isParked
            ? ('Parked' as const)
            : hasSlot
              ? ('Scheduled' as const)
              : ('Todo' as const),
          calendarSyncedBadge: hasSlot,
          action: {
            ...act,
            type: 'CREATE_TASK',
            zone: effectiveZone,
            projectId: matchedProj?.id ?? act.projectId,
            projectTag: matchedProj?.name ?? act.projectTag,
          },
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
          projectBadge: act.projectTag ? `${zone} > ${act.projectTag}` : undefined,
          statusBadge: 'Scheduled' as const,
          calendarSyncedBadge: true,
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

      if (kind === 'add_transaction' || kind === 'LOG_EXPENSE') {
        const amt = act.amount ?? 500;
        const txType = act.txType ?? 'Expense';
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? act.category ?? 'Cashflow Entry',
          currentValue: 'Not logged',
          proposedValue: `${txType === 'Income' ? '+' : '-'}${formatMoney(amt, state.currency)} · ${act.category ?? act.bucket ?? 'Personal'}`,
          action: { ...act, type: 'add_transaction', amount: amt, txType },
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

      if (kind === 'UPDATE_NOTE' || kind === 'APPEND_NOTE' || kind === 'ARCHIVE_NOTE' || kind === 'DELETE_NOTE') {
        const target = state.notes.find(
          (n) =>
            n.id === act.noteId ||
            (act.title && n.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: target?.title ?? act.title ?? 'Note',
          currentValue: target ? `${target.scope} · ${target.folder}` : 'Note',
          proposedValue:
            kind === 'DELETE_NOTE'
              ? 'Delete Note'
              : kind === 'ARCHIVE_NOTE'
                ? 'Archive Note'
                : kind === 'APPEND_NOTE'
                  ? 'Append content to note'
                  : 'Update note',
          action: { ...act, noteId: act.noteId ?? target?.id },
        };
      }

      if (kind === 'UPDATE_PROJECT' || kind === 'DELETE_PROJECT') {
        const proj = state.projects.find(
          (p) =>
            p.id === act.projectId ||
            (act.projectName && p.name.toLowerCase().includes(act.projectName.toLowerCase())) ||
            (act.title && p.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: proj?.name ?? act.projectName ?? act.title ?? 'Project',
          currentValue: proj?.status ?? 'Project',
          proposedValue:
            kind === 'DELETE_PROJECT'
              ? 'Delete Project'
              : `Status → ${act.projectStatus ?? 'Updated'}`,
          action: { ...act, projectId: act.projectId ?? proj?.id },
        };
      }

      if (kind === 'DELETE_TRANSACTION') {
        const tx = state.transactions.find(
          (t) =>
            t.id === act.transactionId ||
            (act.title && t.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: tx?.title ?? act.title ?? 'Transaction',
          currentValue: tx ? formatMoney(tx.amount, state.currency) : 'Logged entry',
          proposedValue: 'Remove transaction',
          action: { ...act, transactionId: act.transactionId ?? tx?.id },
        };
      }

      if (kind === 'ADD_BILL' || kind === 'TOGGLE_BILL_PAID') {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? 'Recurring Bill',
          currentValue: kind === 'ADD_BILL' ? 'New bill' : 'Unpaid',
          proposedValue:
            kind === 'ADD_BILL'
              ? `Add bill ${formatMoney(act.amount ?? 0, state.currency)}/mo`
              : 'Toggle Paid status',
          action: act,
        };
      }

      if (kind === 'ADD_BIRTHDAY_EVENT' || kind === 'DELETE_BIRTHDAY_EVENT') {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Personal',
          itemTitle: act.title ?? 'Birthday / Event',
          currentValue: kind === 'ADD_BIRTHDAY_EVENT' ? 'New event' : 'Saved event',
          proposedValue:
            kind === 'ADD_BIRTHDAY_EVENT'
              ? `Add event on ${act.date ?? 'TBD'}`
              : 'Remove event',
          action: act,
        };
      }

      if (
        kind === 'ADD_SCHEDULE_BLOCK' ||
        kind === 'UPDATE_SCHEDULE_BLOCK' ||
        kind === 'DELETE_SCHEDULE_BLOCK'
      ) {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? 'Weekly Plan Block',
          currentValue: act.timeRange ?? 'Weekly Plan',
          proposedValue:
            kind === 'DELETE_SCHEDULE_BLOCK'
              ? 'Remove Weekly Plan block'
              : kind === 'UPDATE_SCHEDULE_BLOCK'
                ? 'Update Weekly Plan block'
                : `Add to ${act.column ?? 'weekday'}`,
          action: act,
        };
      }

      if (kind === 'OPEN_VIEW' && act.targetView) {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: `Open ${VIEW_DISPLAY_NAMES[act.targetView] ?? act.targetView}`,
          currentValue: 'Navigation',
          proposedValue: `Go to ${VIEW_DISPLAY_NAMES[act.targetView] ?? act.targetView}`,
          action: act,
        };
      }

      if (kind === 'UPDATE_PROJECT_DETAILS') {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.projectName ?? act.title ?? 'Project Details',
          currentValue: 'Current project settings',
          proposedValue: act.nextMilestone ? `Milestone → ${act.nextMilestone}` : 'Update project details',
          action: act,
        };
      }

      if (
        kind === 'EXECUTE_STANDING_INSTRUCTION' ||
        kind === 'ADD_STANDING_INSTRUCTION' ||
        kind === 'DELETE_STANDING_INSTRUCTION' ||
        kind === 'ADD_BANK_ACCOUNT' ||
        kind === 'UPDATE_BANK_BALANCE' ||
        kind === 'DELETE_BANK_ACCOUNT' ||
        kind === 'ADD_CREDIT_CARD' ||
        kind === 'UPDATE_CREDIT_CARD_SPEND' ||
        kind === 'SETTLE_CREDIT_CARD' ||
        kind === 'DELETE_CREDIT_CARD' ||
        kind === 'DELETE_INVESTMENT' ||
        kind === 'DELETE_BILL'
      ) {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? act.investmentName ?? 'Finance Update',
          currentValue: 'Finance Ledger',
          proposedValue:
            kind === 'EXECUTE_STANDING_INSTRUCTION'
              ? 'Execute monthly ritual'
              : kind === 'SETTLE_CREDIT_CARD'
                ? 'Settle credit card bill'
                : typeof act.amount === 'number' || typeof act.balance === 'number'
                  ? formatMoney(act.balance ?? act.amount ?? 0, state.currency)
                  : kind.replace(/_/g, ' ').toLowerCase(),
          action: act,
        };
      }

      if (
        kind === 'ADD_OWNED_ASSET' ||
        kind === 'DELETE_OWNED_ASSET' ||
        kind === 'ADD_ASSET_BUILD' ||
        kind === 'UPDATE_ASSET_BUILD_PROGRESS' ||
        kind === 'DELETE_ASSET_BUILD'
      ) {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone: 'Finances',
          itemTitle: act.title ?? 'Asset / Pipeline',
          currentValue: 'Assets Portfolio',
          proposedValue:
            typeof act.progressPct === 'number'
              ? `Progress → ${act.progressPct}%`
              : kind.replace(/_/g, ' ').toLowerCase(),
          action: act,
        };
      }

      if (
        kind === 'ADD_COMMITMENT' ||
        kind === 'UPDATE_COMMITMENT_STATUS' ||
        kind === 'DELETE_COMMITMENT' ||
        kind === 'ADD_PRO_DELIVERABLE' ||
        kind === 'UPDATE_PRO_DELIVERABLE' ||
        kind === 'DELETE_PRO_DELIVERABLE' ||
        kind === 'UPDATE_TRIP' ||
        kind === 'CONTRIBUTE_TRIP_JAR' ||
        kind === 'DELETE_TRIP' ||
        kind === 'UPDATE_WISHLIST_ITEM' ||
        kind === 'DELETE_WISHLIST_ITEM' ||
        kind === 'UPDATE_SPACE_ENTRY' ||
        kind === 'DELETE_SPACE_ENTRY' ||
        kind === 'ADD_BRAIN_DUMP' ||
        kind === 'ASSIGN_BRAIN_DUMP' ||
        kind === 'DELETE_BRAIN_DUMP' ||
        kind === 'DELETE_HABIT' ||
        kind === 'UPDATE_BIRTHDAY_EVENT'
      ) {
        return {
          id: makeCopilotId(`diff-${idx}`),
          zone,
          itemTitle: act.title ?? act.destination ?? 'Workspace Update',
          currentValue: 'Current record',
          proposedValue: kind.replace(/_/g, ' ').toLowerCase(),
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
  const commitProposalActions = (
    actions: CopilotAction[]
  ): {
    summary: string;
    createdTaskByIndex: Record<number, { taskId: string; projectId: string; projectBadge: string }>;
  } => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultProjId =
      state.projects.find((p) => p.status === 'Active')?.id ??
      state.projects[0]?.id ??
      '';
    const summaries: string[] = [];
    const createdTaskByIndex: Record<
      number,
      { taskId: string; projectId: string; projectBadge: string }
    > = {};

    actions.forEach((act, actionIdx) => {
      const kind = act.actionType || act.type;
      if (kind === 'PARK_PROJECT') {
        const { project } = resolveActionProject(act, act.zone ?? 'Projects');
        const targetId = project?.id ?? act.projectId;
        if (targetId) {
          const nextStatus = act.projectStatus ?? 'Parked';
          updateProjectStatus(targetId, nextStatus);
          summaries.push(
            `${project?.name ?? 'Project'} marked ${nextStatus}`
          );
        }
      } else if (kind === 'CREATE_PROJECT' && (act.projectName || act.title)) {
        const projName = (act.projectName ?? act.title ?? '').trim();
        const targetZone: Zone =
          act.zone ?? (state.activeZone === 'Work' ? 'Work' : 'Projects');
        const existing = state.projects.find(
          (p) => p.name.toLowerCase() === projName.toLowerCase()
        );
        if (!existing && projName) {
          addProject({
            name: projName,
            pillar: zoneToDefaultPillar(targetZone),
            status: act.projectStatus ?? 'Active',
            slot:
              act.slot ??
              (targetZone === 'Work'
                ? 'Mon–Sat · 9:00 AM – 6:00 PM'
                : 'Sundays · 9:00 AM – 12:00 PM'),
            nextMilestone:
              act.title && act.title !== projName
                ? act.title
                : 'Kickoff milestone',
            isStartup: targetZone === 'Projects',
          });
          summaries.push(`Created ${targetZone} project "${projName}"`);
        }
      } else if (kind === 'PARK_TASK') {
        const ids = act.taskIds?.length
          ? act.taskIds
          : act.taskId
            ? [act.taskId]
            : [];
        ids.forEach((id) => parkTask(id));
        if (ids.length > 0) {
          summaries.push(
            ids.length === 1
              ? `Parked "${act.title ?? 'task'}"`
              : `Parked ${ids.length} task(s)`
          );
        }
      } else if (kind === 'UNPARK_SCHEDULE_TASK' && act.taskId) {
        const targetDate = act.date ?? today;
        const startT = act.startTime ?? act.time ?? '10:00';
        const dur = act.durationMinutes ?? 45;
        const endT =
          act.endTime ??
          minutesToHHMM((parseTimeToMinutes(startT) ?? 600) + dur);
        unparkTask(act.taskId, {
          date: targetDate,
          time: startT,
          endTime: endT,
        });
        summaries.push(
          `Unparked & scheduled "${act.title ?? 'task'}" (${targetDate} ${formatTime12h(startT)})`
        );
      } else if (kind === 'CREATE_PROJECT_AND_TASK' && act.projectName) {
        const targetZone: Zone = act.zone ?? 'Projects';
        const newProjId = addProject({
          name: act.projectName,
          pillar: zoneToDefaultPillar(targetZone),
          status: 'Active',
          slot:
            targetZone === 'Work'
              ? 'Mon–Sat · 9:00 AM – 6:00 PM'
              : 'Sundays · 9:00 AM – 12:00 PM',
          nextMilestone: act.title || 'Kickoff task',
          isStartup: targetZone === 'Projects',
        });
        const newTaskId = addTask({
          title: act.title || `Initial task for ${act.projectName}`,
          projectId: newProjId,
          zone: targetZone,
          projectTag: act.projectName,
          energyRequired: act.energyRequired,
          energy: act.energy ?? 'Low Admin',
          durationMinutes: act.durationMinutes ?? 30,
          assignee: act.assignee,
          delegationStatus: act.delegationStatus,
          status: act.taskStatus ?? 'Todo',
          dueDate: act.taskStatus === 'Parked' ? undefined : act.date,
        });
        createdTaskByIndex[actionIdx] = {
          taskId: newTaskId,
          projectId: newProjId,
          projectBadge: `${targetZone} > ${act.projectName}`,
        };
        summaries.push(
          `Created project "${act.projectName}" + ${act.taskStatus === 'Parked' ? 'parked' : 'added'} "${act.title}"${act.assignee ? ` (Assignee: ${act.assignee})` : ''}`
        );
      } else if (
        kind === 'UPDATE_TASK' ||
        kind === 'update_task' ||
        kind === 'updateTask' ||
        kind === 'edit_task'
      ) {
        const needle = act.title?.trim().toLowerCase() ?? '';
        const targetTask =
          state.tasks.find((t) => t.id === act.taskId) ??
          (needle
            ? state.tasks.find((t) => t.title.toLowerCase() === needle) ??
              state.tasks.find(
                (t) =>
                  t.title.toLowerCase().includes(needle) ||
                  needle.includes(t.title.toLowerCase())
              )
            : undefined);
        if (targetTask) {
          const cleanDur =
            typeof act.durationMinutes === 'number' && act.durationMinutes > 0
              ? Math.max(5, Math.round(act.durationMinutes))
              : undefined;
          updateTask(targetTask.id, {
            ...(cleanDur !== undefined ? { durationMinutes: cleanDur } : {}),
            ...(act.priority !== undefined ? { priority: act.priority } : {}),
            ...(act.energy !== undefined ? { energy: act.energy } : {}),
            ...(act.energyRequired !== undefined
              ? { energyRequired: act.energyRequired }
              : {}),
            ...(act.assignee !== undefined ? { assignee: act.assignee } : {}),
            ...(act.delegationStatus
              ? { delegationStatus: act.delegationStatus }
              : {}),
            ...(act.taskStatus ? { status: act.taskStatus } : {}),
            ...(act.date ? { dueDate: act.date } : {}),
          });
          const changeNotes = [
            cleanDur !== undefined ? `${cleanDur}m` : '',
            act.priority ?? '',
            act.assignee ?? '',
            act.delegationStatus === 'Waiting On' ? 'Waiting' : '',
            act.date ? `Due ${act.date}` : '',
          ].filter(Boolean);
          summaries.push(
            `Updated "${targetTask.title}"${changeNotes.length ? ` (${changeNotes.join(' · ')})` : ''}`
          );
        }
      } else if (kind === 'ADD_SPACE_ITEMS') {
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
        const fallbackZone: Zone =
          act.zone ??
          (() => {
            const p = state.projects.find((pr) => pr.id === act.projectId);
            return p ? resolveProjectZone(p) : state.activeZone;
          })();
        const { project: resolvedProj } = resolveActionProject(act, fallbackZone);
        const inferredZone: Zone = resolvedProj
          ? resolveProjectZone(resolvedProj)
          : fallbackZone;
        const validProj = resolvedProj?.id ?? defaultProjId;
        const resolvedTag = resolvedProj?.name ?? act.projectTag;
        const isParked = act.taskStatus === 'Parked';
        const newTaskId = addTask({
          title: act.title,
          projectId: validProj,
          zone: inferredZone,
          projectTag: resolvedTag,
          energyRequired: act.energyRequired,
          energy: act.energy ?? 'Low Admin',
          durationMinutes: act.durationMinutes ?? 30,
          assignee: act.assignee,
          delegationStatus: act.delegationStatus,
          status: isParked ? 'Parked' : 'Todo',
          dueDate: isParked ? undefined : act.date,
          recurrenceRule: act.recurrenceRule,
          recurrenceLabel: act.recurrenceLabel,
        });
        if (!isParked && act.date && (act.time || act.startTime)) {
          const st = act.startTime ?? act.time!;
          const dur = act.durationMinutes ?? 30;
          const et =
            act.endTime ??
            minutesToHHMM((parseTimeToMinutes(st) ?? 540) + dur);
          scheduleTaskToSlot(newTaskId, act.date, st, et);
        }
        const badge = formatProjectBadge(resolvedProj, inferredZone);
        createdTaskByIndex[actionIdx] = {
          taskId: newTaskId,
          projectId: validProj,
          projectBadge: badge,
        };
        summaries.push(
          `${isParked ? 'Parked' : 'Added'} "${act.title}" in ${badge}${act.assignee ? ` · ${act.assignee}` : ''}${act.delegationStatus === 'Waiting On' ? ' (Waiting)' : ''}${act.recurrenceRule ? ` · ${act.recurrenceRule}` : ''}`
        );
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
            recurrenceRule: act.recurrenceRule,
            recurrenceLabel: act.recurrenceLabel,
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
      } else if (kind === 'LOG_TIME') {
        const mins =
          act.durationMinutes ?? (act.hours ? Math.round(act.hours * 60) : 60);
        const targetZone: Zone =
          act.zone ?? (zoneScope === 'All' ? state.activeZone : zoneScope);
        logFocusTime({
          title: act.title || 'Focused work',
          minutes: mins,
          zone: targetZone,
          projectId: act.projectId,
          projectTag: act.projectTag,
          date: act.date ?? today,
        });
        summaries.push(
          `Logged ${mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)}h` : `${mins}m`} on "${act.title || 'Focused work'}" (${targetZone})`
        );
      } else if (kind === 'LOG_HABIT') {
        const hTitle = (act.habitTitle || act.title || 'Daily routine').trim();
        const existing = state.habits.find(
          (h) =>
            h.title.toLowerCase().includes(hTitle.toLowerCase()) ||
            hTitle.toLowerCase().includes(h.title.toLowerCase())
        );
        if (existing) {
          if (!existing.completedToday) toggleHabit(existing.id);
          summaries.push(
            `Logged "${existing.title}" (streak: ${existing.completedToday ? existing.streakDays : existing.streakDays + 1}d)`
          );
        } else {
          addHabit(hTitle, 'Personal Routine');
          summaries.push(`Logged routine "${hTitle}" under Personal`);
        }
      } else if (kind === 'COMPLETE_TASK') {
        const target = state.tasks.find(
          (t) =>
            t.id === act.taskId ||
            (act.title &&
              t.status === 'Todo' &&
              t.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (target && target.status === 'Todo') {
          toggleTask(target.id);
          summaries.push(`Completed "${target.title}"`);
        }
      } else if (kind === 'BULK_UPDATE_TASKS' && act.taskIds?.length) {
        const targetDate = act.targetDate ?? act.date ?? today;
        act.taskIds.forEach((id) => {
          updateTask(id, {
            dueDate: targetDate,
            deferredToSunday: false,
          });
        });
        summaries.push(
          `Moved ${act.taskIds.length} task(s) to ${targetDate}`
        );
      } else if (kind === 'SAFE_DELETE_TASKS' && act.taskIds?.length) {
        act.taskIds.forEach((id) => permanentlyDeleteTask(id));
        summaries.push(`Deleted ${act.taskIds.length} task(s)`);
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
        (act.title || act.category || typeof act.amount === 'number')
      ) {
        const amt = act.amount ?? 0;
        const txTitle = act.title || act.category || 'Expense';
        addTransaction({
          title: txTitle,
          type: act.txType ?? 'Expense',
          bucket: act.bucket ?? 'Personal',
          category: act.category ?? 'General',
          amount: amt,
          date: act.date ?? today,
          recurring: false,
        });
        summaries.push(
          `Logged ${formatMoney(amt, state.currency)} for "${txTitle}"`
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
      } else if (
        (kind === 'UPDATE_NOTE' || kind === 'APPEND_NOTE' || kind === 'ARCHIVE_NOTE' || kind === 'DELETE_NOTE')
      ) {
        const target = state.notes.find(
          (n) =>
            n.id === act.noteId ||
            (act.title && n.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (target) {
          if (kind === 'DELETE_NOTE') {
            deleteNote(target.id);
            summaries.push(`Deleted note "${target.title}"`);
          } else if (kind === 'ARCHIVE_NOTE') {
            toggleNoteArchive(target.id);
            summaries.push(`Archived note "${target.title}"`);
          } else if (kind === 'APPEND_NOTE' && act.content) {
            appendNoteContent(target.id, act.content);
            summaries.push(`Appended to note "${target.title}"`);
          } else {
            updateNote(target.id, {
              ...(act.title ? { title: act.title } : {}),
              ...(act.content !== undefined ? { content: act.content } : {}),
              ...(act.projectTag ? { projectTag: act.projectTag } : {}),
            });
            summaries.push(`Updated note "${target.title}"`);
          }
        }
      } else if (kind === 'UPDATE_PROJECT' || kind === 'DELETE_PROJECT') {
        const proj = state.projects.find(
          (p) =>
            p.id === act.projectId ||
            (act.projectName && p.name.toLowerCase().includes(act.projectName.toLowerCase())) ||
            (act.title && p.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (proj) {
          if (kind === 'DELETE_PROJECT') {
            deleteProject(proj.id);
            summaries.push(`Removed project "${proj.name}"`);
          } else if (act.projectStatus) {
            updateProjectStatus(proj.id, act.projectStatus);
            summaries.push(`Updated "${proj.name}" → ${act.projectStatus}`);
          }
        }
      } else if (kind === 'DELETE_TRANSACTION') {
        const tx = state.transactions.find(
          (t) =>
            t.id === act.transactionId ||
            (act.title && t.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (tx) {
          deleteTransaction(tx.id);
          summaries.push(`Deleted transaction "${tx.title}"`);
        }
      } else if (kind === 'ADD_BILL' && act.title) {
        addBill({
          title: act.title,
          category: act.category ?? 'Rent / Home',
          amount: act.amount ?? 0,
          dueDay: act.dueDay ?? 5,
          autopay: false,
          paidThisMonth: false,
        });
        summaries.push(`Added recurring bill "${act.title}"`);
      } else if (kind === 'TOGGLE_BILL_PAID') {
        const bill = state.bills.find(
          (b) =>
            b.id === act.billId ||
            (act.title && b.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (bill) {
          toggleBillPaid(bill.id);
          summaries.push(`Updated bill "${bill.title}"`);
        }
      } else if (kind === 'ADD_BIRTHDAY_EVENT' && act.title) {
        addBirthdayEvent({
          name: act.title,
          date: act.date ?? today,
          recurring: true,
          giftIdea: act.giftIdea,
          budgetAmount: act.budget ?? act.amount ?? 2000,
          status: 'Idea',
        });
        summaries.push(`Added Birthday/Event "${act.title}"`);
      } else if (kind === 'DELETE_BIRTHDAY_EVENT') {
        const ev = (state.birthdaysEvents ?? []).find(
          (b) =>
            b.id === act.birthdayId ||
            (act.title && b.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (ev) {
          deleteBirthdayEvent(ev.id);
          summaries.push(`Removed event "${ev.name}"`);
        }
      } else if (kind === 'ADD_SCHEDULE_BLOCK' && act.title) {
        addScheduleBlock({
          column: act.column ?? 'weekday',
          title: act.title,
          timeRange: act.timeRange ?? '9:00 – 10:00 AM',
          type: act.blockType ?? 'sprint-slot',
          assignedProjectId: act.projectId,
        });
        summaries.push(`Added Weekly Plan block "${act.title}"`);
      } else if (kind === 'UPDATE_SCHEDULE_BLOCK') {
        const blk = state.scheduleBlocks.find(
          (b) =>
            b.id === act.blockId ||
            (act.title && b.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (blk) {
          updateScheduleBlock(blk.id, {
            ...(act.title ? { title: act.title } : {}),
            ...(act.timeRange ? { timeRange: act.timeRange } : {}),
            ...(act.projectId !== undefined ? { assignedProjectId: act.projectId } : {}),
          });
          summaries.push(`Updated Weekly Plan block "${blk.title}"`);
        }
      } else if (kind === 'DELETE_SCHEDULE_BLOCK') {
        const blk = state.scheduleBlocks.find(
          (b) =>
            b.id === act.blockId ||
            (act.title && b.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (blk) {
          deleteScheduleBlock(blk.id);
          summaries.push(`Removed Weekly Plan block "${blk.title}"`);
        }
      } else if (kind === 'OPEN_VIEW' && act.targetView) {
        jumpTo(act.targetView);
        summaries.push(`Opened ${VIEW_DISPLAY_NAMES[act.targetView] ?? act.targetView}`);
      } else if (kind === 'UPDATE_PROJECT_DETAILS') {
        const proj = state.projects.find(
          (p) =>
            p.id === act.projectId ||
            (act.projectName && p.name.toLowerCase().includes(act.projectName.toLowerCase())) ||
            (act.title && p.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (proj) {
          if (act.projectName && act.projectName !== proj.name) {
            renameProject(proj.id, { name: act.projectName });
          }
          updateStartupFields(proj.id, {
            ...(act.nextMilestone !== undefined ? { nextMilestone: act.nextMilestone } : {}),
            ...(act.stage ? { stage: act.stage } : {}),
            ...(typeof act.monthlyRevenue === 'number' ? { monthlyRevenue: act.monthlyRevenue } : {}),
            ...(typeof act.monthlyBurn === 'number' ? { monthlyBurn: act.monthlyBurn } : {}),
            ...(act.slot ? { slot: act.slot } : {}),
          });
          summaries.push(`Updated project "${proj.name}"`);
        }
      } else if (kind === 'EXECUTE_STANDING_INSTRUCTION') {
        const si = state.standingInstructions.find(
          (s) =>
            s.id === act.instructionId ||
            (act.title && s.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (si) {
          executeStandingInstruction(si.id);
          summaries.push(`Executed ritual "${si.title}"`);
        }
      } else if (kind === 'ADD_STANDING_INSTRUCTION' && act.title) {
        addStandingInstruction({
          title: act.title,
          targetAccount: act.autoPaySource ?? 'Investments Account',
          bucket: act.bucket ?? 'Personal',
          amount: act.amount ?? 5000,
          kind: 'invest',
        });
        summaries.push(`Added monthly ritual "${act.title}"`);
      } else if (kind === 'DELETE_STANDING_INSTRUCTION') {
        const si = state.standingInstructions.find(
          (s) =>
            s.id === act.instructionId ||
            (act.title && s.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (si) {
          deleteStandingInstruction(si.id);
          summaries.push(`Deleted ritual "${si.title}"`);
        }
      } else if (kind === 'ADD_BANK_ACCOUNT' && act.title) {
        addBankAccount({
          label: act.category ?? act.title,
          bankName: act.title,
          role: act.role ?? 'Income / Ops',
          upiStatus: 'Active',
          monthlyIn: 0,
          monthlyOut: 0,
          balance: act.balance ?? act.amount ?? 0,
        });
        summaries.push(`Added bank account "${act.title}"`);
      } else if (kind === 'UPDATE_BANK_BALANCE') {
        const acc = state.bankAccounts.find(
          (b) =>
            b.id === act.bankAccountId ||
            (act.title && b.bankName.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (acc && typeof (act.balance ?? act.amount) === 'number') {
          updateBankAccountBalance(acc.id, act.balance ?? act.amount ?? acc.balance);
          summaries.push(`Updated balance for "${acc.bankName}"`);
        }
      } else if (kind === 'DELETE_BANK_ACCOUNT') {
        const acc = state.bankAccounts.find(
          (b) =>
            b.id === act.bankAccountId ||
            (act.title && b.bankName.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (acc) {
          deleteBankAccount(acc.id);
          summaries.push(`Removed bank account "${acc.bankName}"`);
        }
      } else if (kind === 'ADD_CREDIT_CARD' && act.title) {
        addCreditCard({
          cardName: act.title,
          unbilledSpend: act.unbilledSpend ?? act.amount ?? 0,
          statementDay: act.statementDay ?? 15,
          dueDay: act.dueDay ?? 5,
          autoPaySource: act.autoPaySource ?? 'Salary Account',
        });
        summaries.push(`Added credit card "${act.title}"`);
      } else if (kind === 'UPDATE_CREDIT_CARD_SPEND') {
        const card = state.creditCards.find(
          (c) =>
            c.id === act.cardId ||
            (act.title && c.cardName.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (card && typeof (act.unbilledSpend ?? act.amount) === 'number') {
          updateCreditCardSpend(card.id, act.unbilledSpend ?? act.amount ?? card.unbilledSpend);
          summaries.push(`Updated spend on "${card.cardName}"`);
        }
      } else if (kind === 'SETTLE_CREDIT_CARD') {
        const card = state.creditCards.find(
          (c) =>
            c.id === act.cardId ||
            (act.title && c.cardName.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (card) {
          settleCreditCardInternal(card.id);
          summaries.push(`Settled card "${card.cardName}"`);
        }
      } else if (kind === 'DELETE_CREDIT_CARD') {
        const card = state.creditCards.find(
          (c) =>
            c.id === act.cardId ||
            (act.title && c.cardName.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (card) {
          deleteCreditCard(card.id);
          summaries.push(`Removed card "${card.cardName}"`);
        }
      } else if (kind === 'DELETE_INVESTMENT') {
        const inv = state.investments.find(
          (i) =>
            i.id === act.id ||
            (act.investmentName && i.name.toLowerCase().includes(act.investmentName.toLowerCase())) ||
            (act.title && i.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (inv) {
          deleteInvestment(inv.id);
          summaries.push(`Removed investment "${inv.name}"`);
        }
      } else if (kind === 'DELETE_BILL') {
        const bill = state.bills.find(
          (b) =>
            b.id === act.billId ||
            (act.title && b.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (bill) {
          deleteBill(bill.id);
          summaries.push(`Deleted bill "${bill.title}"`);
        }
      } else if (kind === 'ADD_OWNED_ASSET' && act.title) {
        addOwnedAsset({
          name: act.title,
          category: (act.category as 'Real Estate' | 'Digital IP' | 'Equity' | 'Liquid Reserve') ?? 'Digital IP',
          valuation: act.valuation ?? act.amount ?? 0,
          monthlyYield: act.monthlyYield ?? 0,
          ownershipPct: 100,
          notes: act.notes ?? 'Added via Co-Pilot',
        });
        summaries.push(`Added asset "${act.title}"`);
      } else if (kind === 'DELETE_OWNED_ASSET') {
        const asset = state.ownedAssets.find(
          (a) =>
            a.id === act.assetId ||
            (act.title && a.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (asset) {
          deleteOwnedAsset(asset.id);
          summaries.push(`Deleted asset "${asset.name}"`);
        }
      } else if (kind === 'ADD_ASSET_BUILD' && act.title) {
        addAssetBuild({
          name: act.title,
          category: (act.category as 'Digital IP' | 'Real Estate' | 'Equity' | 'Audience') ?? 'Digital IP',
          targetValue: act.targetAmount ?? act.amount ?? 100000,
          progressPct: act.progressPct ?? 10,
          nextAction: act.nextMilestone ?? 'Define first milestone',
        });
        summaries.push(`Added asset build "${act.title}"`);
      } else if (kind === 'UPDATE_ASSET_BUILD_PROGRESS') {
        const b = state.assetPipeline.find(
          (x) =>
            x.id === act.buildId ||
            (act.title && x.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (b && typeof act.progressPct === 'number') {
          updateAssetBuildProgress(b.id, act.progressPct);
          summaries.push(`Updated "${b.name}" to ${act.progressPct}%`);
        }
      } else if (kind === 'DELETE_ASSET_BUILD') {
        const b = state.assetPipeline.find(
          (x) =>
            x.id === act.buildId ||
            (act.title && x.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (b) {
          deleteAssetBuild(b.id);
          summaries.push(`Removed asset build "${b.name}"`);
        }
      } else if (kind === 'ADD_COMMITMENT' && act.title) {
        addCommitment({
          title: act.title,
          date: act.date ?? today,
          area: (act.category as 'Couple & Date' | 'Family' | 'Travel' | 'Health' | 'Home') ?? 'Family',
          status: 'Upcoming',
        });
        summaries.push(`Added commitment "${act.title}"`);
      } else if (kind === 'UPDATE_COMMITMENT_STATUS') {
        const c = state.commitments.find(
          (x) =>
            x.id === act.commitmentId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (c) {
          updateCommitmentStatus(c.id, (act.statusText as 'Upcoming' | 'Confirmed' | 'Done') ?? 'Done');
          summaries.push(`Updated commitment "${c.title}"`);
        }
      } else if (kind === 'DELETE_COMMITMENT') {
        const c = state.commitments.find(
          (x) =>
            x.id === act.commitmentId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (c) {
          deleteCommitment(c.id);
          summaries.push(`Removed commitment "${c.title}"`);
        }
      } else if (kind === 'ADD_PRO_DELIVERABLE' && act.title) {
        addProDeliverable({
          title: act.title,
          stakeholder: act.assignee ?? 'Manager',
          dueDate: act.date ?? today,
          status: 'On Track',
          progressPct: act.progressPct ?? 0,
        });
        summaries.push(`Added career deliverable "${act.title}"`);
      } else if (kind === 'UPDATE_PRO_DELIVERABLE') {
        const d = state.proDeliverables.find(
          (x) =>
            x.id === act.deliverableId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (d) {
          updateProDeliverable(d.id, {
            ...(act.statusText ? { status: act.statusText as 'On Track' | 'At Risk' | 'Done' } : {}),
            ...(act.date ? { dueDate: act.date } : {}),
            ...(typeof act.progressPct === 'number' ? { progressPct: act.progressPct } : {}),
          });
          summaries.push(`Updated deliverable "${d.title}"`);
        }
      } else if (kind === 'DELETE_PRO_DELIVERABLE') {
        const d = state.proDeliverables.find(
          (x) =>
            x.id === act.deliverableId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (d) {
          deleteProDeliverable(d.id);
          summaries.push(`Deleted deliverable "${d.title}"`);
        }
      } else if (kind === 'UPDATE_TRIP') {
        const trip = state.trips.find(
          (t) =>
            t.id === act.tripId ||
            (act.destination && t.destination.toLowerCase().includes(act.destination.toLowerCase())) ||
            (act.title && t.destination.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (trip) {
          updateTrip(trip.id, {
            ...(act.dates ? { dates: act.dates } : {}),
            ...(typeof act.budget === 'number' ? { budget: act.budget } : {}),
            ...(act.statusText ? { status: act.statusText as 'Dreaming' | 'Planning' | 'Booked' | 'Completed' } : {}),
          });
          summaries.push(`Updated trip "${trip.destination}"`);
        }
      } else if (kind === 'CONTRIBUTE_TRIP_JAR' && typeof act.amount === 'number') {
        const trip = state.trips.find(
          (t) =>
            t.id === act.tripId ||
            (act.destination && t.destination.toLowerCase().includes(act.destination.toLowerCase())) ||
            (act.title && t.destination.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (trip) {
          contributeToTripJar(trip.id, act.amount, act.notes);
          summaries.push(`Added ${formatMoney(act.amount, state.currency)} to "${trip.destination}"`);
        }
      } else if (kind === 'DELETE_TRIP') {
        const trip = state.trips.find(
          (t) =>
            t.id === act.tripId ||
            (act.destination && t.destination.toLowerCase().includes(act.destination.toLowerCase())) ||
            (act.title && t.destination.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (trip) {
          deleteTrip(trip.id);
          summaries.push(`Removed trip "${trip.destination}"`);
        }
      } else if (kind === 'UPDATE_WISHLIST_ITEM') {
        const w = state.wishlist.find(
          (x) =>
            x.id === act.wishlistId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (w) {
          updateWishlistItem(w.id, {
            ...(typeof act.savedAmount === 'number' ? { savedAmount: act.savedAmount } : {}),
            ...(typeof act.targetAmount === 'number' ? { targetAmount: act.targetAmount } : {}),
            ...(act.statusText === 'Purchased' ? { purchased: true } : {}),
          });
          summaries.push(`Updated wishlist "${w.title}"`);
        }
      } else if (kind === 'DELETE_WISHLIST_ITEM') {
        const w = state.wishlist.find(
          (x) =>
            x.id === act.wishlistId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (w) {
          deleteWishlistItem(w.id);
          summaries.push(`Removed wishlist "${w.title}"`);
        }
      } else if (kind === 'UPDATE_SPACE_ENTRY') {
        const entry = state.spaceEntries.find(
          (e) =>
            e.id === act.entryId ||
            (act.title && e.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (entry) {
          updateSpaceEntry(entry.id, {
            ...(act.statusText ? { status: act.statusText } : {}),
            ...(act.notes ? { notes: act.notes } : {}),
          });
          summaries.push(`Updated space item "${entry.title}"`);
        }
      } else if (kind === 'DELETE_SPACE_ENTRY') {
        const entry = state.spaceEntries.find(
          (e) =>
            e.id === act.entryId ||
            (act.title && e.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (entry) {
          deleteSpaceEntry(entry.id);
          summaries.push(`Deleted space item "${entry.title}"`);
        }
      } else if (kind === 'ADD_BRAIN_DUMP' && act.title) {
        addBrainDump(act.title, act.zone, act.projectTag);
        summaries.push(`Captured "${act.title}" to Inbox`);
      } else if (kind === 'ASSIGN_BRAIN_DUMP') {
        const item = state.brainDump.find(
          (b) =>
            b.id === act.brainDumpId ||
            (act.title && b.text.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (item) {
          const targetProj = act.projectId ?? defaultProjId;
          assignBrainDumpToTask(item.id, targetProj, act.energy ?? 'Medium Ops', act.durationMinutes ?? 30);
          summaries.push(`Converted inbox item "${item.text}" to task`);
        }
      } else if (kind === 'DELETE_BRAIN_DUMP') {
        const item = state.brainDump.find(
          (b) =>
            b.id === act.brainDumpId ||
            (act.title && b.text.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (item) {
          deleteBrainDump(item.id);
          summaries.push(`Removed inbox item "${item.text}"`);
        }
      } else if (kind === 'DELETE_HABIT') {
        const h = state.habits.find(
          (x) =>
            x.id === act.habitId ||
            (act.title && x.title.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (h) {
          deleteHabit(h.id);
          summaries.push(`Deleted habit "${h.title}"`);
        }
      } else if (kind === 'UPDATE_BIRTHDAY_EVENT') {
        const ev = (state.birthdaysEvents ?? []).find(
          (b) =>
            b.id === act.birthdayId ||
            (act.title && b.name.toLowerCase().includes(act.title.toLowerCase()))
        );
        if (ev) {
          updateBirthdayEvent(ev.id, {
            ...(act.date ? { date: act.date } : {}),
            ...(act.giftIdea ? { giftIdea: act.giftIdea } : {}),
            ...(typeof (act.budget ?? act.amount) === 'number' ? { budgetAmount: act.budget ?? act.amount } : {}),
            ...(act.statusText ? { status: act.statusText as 'Idea' | 'Planned' | 'Purchased' } : {}),
          });
          summaries.push(`Updated event "${ev.name}"`);
        }
      }
    });

    return {
      summary: summaries.join(' · ') || 'Changes applied.',
      createdTaskByIndex,
    };
  };

  const handleApplyProposal = (proposalId: string) => {
    const prop = proposals[proposalId];
    if (!prop || prop.status === 'applied') return;
    unlockAudioContext();
    playTaskCompleteSound();

    // Capture exact pre-mutation snapshot for bulletproof Undo
    const previousState = structuredClone(state);
    const { summary: appliedSummary, createdTaskByIndex } =
      commitProposalActions(prop.diffs.map((d) => d.action));

    const nextDiffs = prop.diffs.map((d, idx) => {
      const created = createdTaskByIndex[idx];
      return created
        ? {
            ...d,
            createdTaskId: created.taskId,
            projectId: created.projectId,
            projectBadge: created.projectBadge,
          }
        : d;
    });

    setProposals((prev) => ({
      ...prev,
      [proposalId]: {
        ...prop,
        diffs: nextDiffs,
        status: 'applied',
        appliedSummary,
        previousState,
      },
    }));
  };

  const handleChangeRowProject = (
    proposalId: string,
    diffId: string,
    nextProjectId: string
  ) => {
    const targetProj = state.projects.find((p) => p.id === nextProjectId);
    if (!targetProj) return;
    const prop = proposals[proposalId];
    if (!prop) return;
    const row = prop.diffs.find((d) => d.id === diffId);
    const nextZone = resolveProjectZone(targetProj);
    const nextBadge = formatProjectBadge(targetProj, nextZone);

    if (row?.createdTaskId) {
      updateTask(row.createdTaskId, {
        projectId: targetProj.id,
        zone: nextZone,
        projectTag: targetProj.name,
      });
    }

    setProposals((prev) => {
      const curr = prev[proposalId];
      if (!curr) return prev;
      return {
        ...prev,
        [proposalId]: {
          ...curr,
          appliedSummary: `Moved "${row?.itemTitle ?? 'task'}" to ${nextBadge}`,
          diffs: curr.diffs.map((d) =>
            d.id === diffId
              ? {
                  ...d,
                  zone: toBadgeZone(nextZone),
                  projectId: targetProj.id,
                  projectBadge: nextBadge,
                }
              : d
          ),
        },
      };
    });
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

  const handleResolveClarification = (
    messageId: string,
    values: Record<string, string>,
    extra?: { date?: string; note?: string }
  ) => {
    const targetMsg = messages.find((m) => m.id === messageId);
    const clar = targetMsg?.clarification;
    if (!clar) return;

    unlockAudioContext();
    playTaskCompleteSound();

    const previousState = structuredClone(state);
    const today = new Date().toISOString().slice(0, 10);
    const draft = clar.draft_data;
    const rawZone = values.workspace || values.zone || draft.zone || state.activeZone;
    const resolvedZone: Zone = rawZone.toLowerCase().includes('work')
      ? 'Work'
      : rawZone.toLowerCase().includes('project')
        ? 'Projects'
        : 'Personal';
    const targetDate = extra?.date || draft.date || today;
    let resolvedSummary = `${clar.draft_summary} saved`;

    const inferredExpenseType =
      draft.log_type === 'expense' ||
      draft.log_type === 'income' ||
      typeof draft.amount === 'number' ||
      Boolean(values.category);

    if (
      inferredExpenseType &&
      draft.log_type !== 'time_log' &&
      draft.log_type !== 'multi_capture'
    ) {
      const amtMatch = clar.draft_summary
        .replace(/,/g, '')
        .match(/(\d+(?:\.\d+)?)/);
      const amt = draft.amount ?? (amtMatch ? Number(amtMatch[1]) : 0);
      const cat = values.category || 'Other';
      const txType = draft.log_type === 'income' ? 'Income' : 'Expense';
      addTransaction({
        title:
          extra?.note ||
          (draft.title && draft.title !== 'Recorded Expense'
            ? draft.title
            : cat),
        type: txType,
        bucket: resolvedZone === 'Projects' ? 'Startup' : 'Personal',
        category: cat,
        amount: amt,
        date: targetDate,
        recurring: false,
      });
      resolvedSummary = `${txType} · ${formatMoney(amt, state.currency)} · ${cat} · ${resolvedZone} (${targetDate})`;
    } else if (draft.log_type === 'time_log') {
      const mins =
        draft.durationMinutes ??
        (draft.hours ? Math.round(draft.hours * 60) : 60);
      const selectedProj = state.projects.find(
        (p) => p.id === values.projectId || p.name === values.projectId
      );
      logFocusTime({
        title: draft.title || 'Focused work session',
        minutes: mins,
        zone: selectedProj ? resolveProjectZone(selectedProj) : resolvedZone,
        projectId: selectedProj?.id,
        projectName: selectedProj?.name,
        projectTag: selectedProj?.projectTag || draft.projectTag,
        date: targetDate,
      });
      resolvedSummary = `Logged ${mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)}h` : `${mins}m`} on ${selectedProj?.name || draft.title || resolvedZone}`;
    } else if (draft.log_type === 'task_reschedule') {
      const pickedTask = state.tasks.find((t) => t.id === values.taskId);
      if (pickedTask) {
        updateTask(pickedTask.id, {
          dueDate: targetDate,
          deferredToSunday: false,
        });
        resolvedSummary = `Rescheduled "${pickedTask.title}" to ${targetDate}`;
      }
    } else if (draft.log_type === 'event_create') {
      const slotStr = values.timeSlot || draft.time || '17:00';
      const [slotDatePart, slotTimePart] = slotStr.includes('|')
        ? slotStr.split('|')
        : [targetDate, slotStr];
      const dur = draft.durationMinutes ?? 60;
      const endTime = minutesToHHMM(
        (parseTimeToMinutes(slotTimePart) ?? 1020) + dur
      );
      aiScheduleWithConflictCheck(
        {
          title: draft.title || 'Focused Block',
          date: slotDatePart,
          time: slotTimePart,
          endTime,
          category: zoneToDefaultReminderCategory(resolvedZone),
          zone: resolvedZone,
          projectTag: draft.projectTag,
          recurrenceRule: draft.recurrenceRule,
          syncedToGoogle: false,
        },
        { autoShiftOnConflict: false, bufferMinutes: 10 }
      );
      resolvedSummary = `Scheduled "${draft.title}" · ${slotDatePart} at ${formatTime12h(slotTimePart)}`;
    } else if (draft.log_type === 'multi_capture' && draft.batchItems?.length) {
      const patched = draft.batchItems.map((item) =>
        item.type === 'add_transaction' &&
        (!item.category || item.category === 'Needs Info')
          ? {
              ...item,
              category: values.category || 'Home & Utilities',
              bucket: (resolvedZone === 'Projects'
                ? 'Startup'
                : 'Personal') as CopilotAction['bucket'],
              date: targetDate,
            }
          : item
      );
      resolvedSummary = commitProposalActions(patched).summary;
    } else if (draft.log_type === 'project_resolution') {
      const picked = values.projectId || '';
      const taskTitle = draft.title || 'Follow-up focus item';
      const taskStatus =
        (draft.taskStatus as 'Todo' | 'Parked' | undefined) ?? 'Todo';
      if (picked.startsWith('__create__:')) {
        const newProjName = picked.replace('__create__:', '').trim();
        const newProjId = addProject({
          name: newProjName,
          pillar: zoneToDefaultPillar(resolvedZone),
          status: 'Active',
          slot:
            resolvedZone === 'Work'
              ? 'Mon–Sat · 9:00 AM – 6:00 PM'
              : 'Sundays · 9:00 AM – 12:00 PM',
          nextMilestone: taskTitle,
          isStartup: resolvedZone === 'Projects',
        });
        addTask({
          title: taskTitle,
          projectId: newProjId,
          zone: resolvedZone,
          projectTag: newProjName,
          energy: 'Low Admin',
          durationMinutes: draft.durationMinutes ?? 30,
          assignee:
            typeof draft.assignee === 'string' ? draft.assignee : undefined,
          delegationStatus:
            draft.delegationStatus === 'Waiting On' ||
            draft.delegationStatus === 'Actionable'
              ? draft.delegationStatus
              : undefined,
          status: taskStatus,
          dueDate: taskStatus === 'Parked' ? undefined : targetDate,
        });
        resolvedSummary = `Created "${newProjName}" & ${taskStatus === 'Parked' ? 'parked' : 'added'} "${taskTitle}" (${resolvedZone} > ${newProjName})`;
      } else {
        const proj = state.projects.find((p) => p.id === picked);
        const pz = proj ? resolveProjectZone(proj) : resolvedZone;
        if (proj) {
          addTask({
            title: taskTitle,
            projectId: proj.id,
            zone: pz,
            projectTag: proj.name,
            energy: 'Low Admin',
            durationMinutes: draft.durationMinutes ?? 30,
            assignee:
              typeof draft.assignee === 'string' ? draft.assignee : undefined,
            delegationStatus:
              draft.delegationStatus === 'Waiting On' ||
              draft.delegationStatus === 'Actionable'
                ? draft.delegationStatus
                : undefined,
            status: taskStatus,
            dueDate: taskStatus === 'Parked' ? undefined : targetDate,
          });
          resolvedSummary = `${taskStatus === 'Parked' ? 'Parked' : 'Added'} "${taskTitle}" → ${formatProjectBadge(proj, pz)}`;
        }
      }
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.clarification
          ? {
              ...m,
              clarification: {
                ...m.clarification,
                resolved: true,
                resolvedSummary,
                previousState,
              },
            }
          : m
      )
    );
  };

  const handleEditClarification = (messageId: string) => {
    const targetMsg = messages.find((m) => m.id === messageId);
    const clar = targetMsg?.clarification;
    if (!clar) return;
    if (clar.previousState) {
      restoreStateSnapshot(clar.previousState);
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.clarification
          ? {
              ...m,
              clarification: {
                ...m.clarification,
                resolved: false,
                resolvedSummary: undefined,
                previousState: undefined,
              },
            }
          : m
      )
    );
  };

  const handleApplyBreakdown = (
    messageId: string,
    selectedItems: BreakdownTaskDraft[]
  ) => {
    if (selectedItems.length === 0) return;
    unlockAudioContext();
    playTaskCompleteSound();
    const previousState = structuredClone(state);
    const defaultProjId =
      state.projects.find(
        (p) =>
          resolveProjectZone(p) === selectedItems[0].zone &&
          p.status === 'Active'
      )?.id ??
      state.projects[0]?.id ??
      '';
    selectedItems.forEach((item) => {
      addTask({
        title: item.title,
        projectId: defaultProjId,
        zone: item.zone,
        projectTag: item.projectTag,
        energy:
          item.energyLabel === 'High focus'
            ? 'High Build'
            : item.energyLabel === 'Medium'
              ? 'Medium Ops'
              : 'Low Admin',
        energyRequired:
          item.energyLabel === 'High focus'
            ? 'Deep Focus'
            : item.energyLabel === 'Medium'
              ? 'Quick Admin'
              : 'Recovery',
        durationMinutes: item.durationMinutes,
      });
    });

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.breakdown
          ? {
              ...m,
              breakdown: {
                ...m.breakdown,
                applied: true,
                appliedSummary: `Added ${selectedItems.length} task(s) to ${selectedItems[0].zone}`,
                canUndo: true,
                previousState,
              },
            }
          : m
      )
    );
  };

  const handleApplyTriage = (
    messageId: string,
    decisions: Record<string, 'do_today' | 'reschedule' | 'drop'>
  ) => {
    const msg = messages.find((m) => m.id === messageId);
    if (!msg?.triage) return;
    unlockAudioContext();
    playTaskCompleteSound();
    const previousState = structuredClone(state);
    const today = new Date().toISOString().slice(0, 10);
    const tmr = new Date();
    tmr.setDate(tmr.getDate() + 1);
    const tomorrow = tmr.toISOString().slice(0, 10);

    let todayCount = 0;
    let reschedCount = 0;
    let dropCount = 0;
    msg.triage.items.forEach((item) => {
      const act = decisions[item.id] ?? 'reschedule';
      if (act === 'do_today') {
        updateTask(item.id, {
          dueDate: today,
          deferredToSunday: false,
          priority: 'Urgent',
        });
        todayCount++;
      } else if (act === 'reschedule') {
        updateTask(item.id, {
          dueDate: tomorrow,
          deferredToSunday: false,
        });
        reschedCount++;
      } else {
        deleteTask(item.id);
        dropCount++;
      }
    });

    const parts = [
      todayCount ? `${todayCount} Do Today` : '',
      reschedCount ? `${reschedCount} Rescheduled` : '',
      dropCount ? `${dropCount} Dropped` : '',
    ].filter(Boolean);

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.triage
          ? {
              ...m,
              triage: {
                ...m.triage,
                applied: true,
                appliedSummary: parts.join(' · ') || 'Overdue tasks triaged',
                canUndo: true,
                previousState,
              },
            }
          : m
      )
    );
  };

  const handleApplyDecisionOption = (messageId: string, optionId: string) => {
    const msg = messages.find((m) => m.id === messageId);
    const opt = msg?.decision?.options.find((o) => o.id === optionId);
    if (!msg?.decision || !opt) return;
    unlockAudioContext();
    playTaskCompleteSound();
    const previousState = structuredClone(state);
    commitProposalActions(opt.actions);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.decision
          ? {
              ...m,
              decision: {
                ...m.decision,
                appliedOptionId: optionId,
                previousState,
              },
            }
          : m
      )
    );
  };

  const handleUndoInteractive = (
    messageId: string,
    kind: 'clarification' | 'breakdown' | 'triage' | 'decision'
  ) => {
    const msg = messages.find((m) => m.id === messageId);
    if (!msg) return;
    if (kind === 'clarification' && msg.clarification?.previousState) {
      restoreStateSnapshot(msg.clarification.previousState);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.clarification
            ? {
                ...m,
                clarification: {
                  ...m.clarification,
                  resolved: false,
                  resolvedSummary: undefined,
                  previousState: undefined,
                },
              }
            : m
        )
      );
    } else if (kind === 'breakdown' && msg.breakdown?.previousState) {
      restoreStateSnapshot(msg.breakdown.previousState);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.breakdown
            ? {
                ...m,
                breakdown: {
                  ...m.breakdown,
                  applied: false,
                  appliedSummary: undefined,
                  canUndo: false,
                  previousState: undefined,
                },
              }
            : m
        )
      );
    } else if (kind === 'triage' && msg.triage?.previousState) {
      restoreStateSnapshot(msg.triage.previousState);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.triage
            ? {
                ...m,
                triage: {
                  ...m.triage,
                  applied: false,
                  appliedSummary: undefined,
                  canUndo: false,
                  previousState: undefined,
                },
              }
            : m
        )
      );
    } else if (kind === 'decision' && msg.decision?.previousState) {
      restoreStateSnapshot(msg.decision.previousState);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.decision
            ? {
                ...m,
                decision: {
                  ...m.decision,
                  appliedOptionId: undefined,
                  previousState: undefined,
                },
              }
            : m
        )
      );
    }
  };

  const runLocalFallback = (
    prompt: string,
    conversationHistory: ChatMessage[]
  ): {
    headline?: string;
    text: string;
    highlights?: CopilotHighlightItem[];
    proposal?: ExecutionProposal;
    clarification?: ClarificationPromptPayload;
    breakdown?: ChatMessage['breakdown'];
    triage?: ChatMessage['triage'];
    decision?: StrategicDecisionPayload;
  } => {
    const raw = prompt.trim();
    const q = raw.toLowerCase();
    const sysCtx = buildAiSystemContext(state);
    const todayDate = new Date();
    const today = sysCtx.todayIso;
    const tomorrowDate = new Date(todayDate);
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const isCrossZoneExplicit =
      /\b(all zones|across zones|cross-zone|full day|full-day|entire day|whole week|all tasks)\b/i.test(
        q
      );
    const strictZone: Zone | undefined = isCrossZoneExplicit
      ? undefined
      : zoneScope === 'All'
        ? undefined
        : zoneScope;

    // 00. Multi-Item Brain Dump (e.g., "Spent 850 on groceries, 300 auto fare, and remind me to pay electricity bill tomorrow")
    const splitClauses = raw
      .split(/\s*(?:,|;|\band\b)\s*/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);
    const hasMultiSignals =
      splitClauses.length >= 2 &&
      splitClauses.filter((c) =>
        /\b(spent|paid|log|remind|task|park|schedule|book|buy|pay|\d{2,})\b/i.test(
          c
        )
      ).length >= 2;
    if (hasMultiSignals && !q.startsWith('/')) {
      const inferExpenseCategory = (txt: string): string | null => {
        const l = txt.toLowerCase();
        if (/(grocer|veggie|milk|supermarket)/i.test(l)) return 'Home & Groceries';
        if (/(auto|cab|uber|ola|petrol|fuel|fare|metro|bus|commute)/i.test(l))
          return 'Fuel & Commute';
        if (/(dinner|lunch|breakfast|coffee|tea|food|restaurant|swiggy|zomato)/i.test(l))
          return 'Food & Dining';
        if (/(electricity|water|wifi|broadband|internet|gas|rent|utility|bill)/i.test(l))
          return 'Home & Utilities';
        if (/(hosting|domain|saas|software|cloud|subscription)/i.test(l))
          return 'Software & SaaS';
        if (/(medicine|doctor|health|pharmacy|clinic)/i.test(l)) return 'Health';
        return null;
      };

      const batchActions: CopilotAction[] = [];
      let anyMissingCategory = false;
      splitClauses.forEach((clause) => {
        const cl = clause.toLowerCase();
        const isParkClause = /\b(park|someday|later|backlog)\b/i.test(cl);
        const isScheduleClause =
          /\b(schedule|book|block|call|meeting)\b/i.test(cl) &&
          /\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(cl);
        const isRemindOrTask =
          isParkClause ||
          isScheduleClause ||
          /\b(remind|todo|task)\b/i.test(cl) ||
          (/^\s*(?:to\s+)?pay\b/i.test(cl) && !/\d{2,}/.test(cl));
        const amtMatch = !isRemindOrTask
          ? clause.replace(/,/g, '').match(/\b(\d{2,6})\b/)
          : null;
        if (amtMatch) {
          const amt = Number(amtMatch[1]);
          const cat = inferExpenseCategory(clause);
          if (!cat) anyMissingCategory = true;
          const cleanLabel =
            clause
              .replace(/\b(spent|paid|logged|log|on|for|rs\.?|inr)\b/gi, '')
              .replace(/[₹$€]?\s*[\d,]+/g, '')
              .trim() || cat || 'Expense';
          batchActions.push({
            type: 'add_transaction',
            title: cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1),
            txType: 'Expense',
            bucket: strictZone === 'Projects' ? 'Startup' : 'Personal',
            category: cat ?? 'Needs Info',
            amount: amt,
            date: today,
          });
        } else if (isScheduleClause) {
          const tMatch = clause.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
          let st = '16:00';
          if (tMatch) {
            let hr = Number(tMatch[1]);
            const min = tMatch[2] ?? '00';
            const mer = tMatch[3].toLowerCase();
            if (mer === 'pm' && hr < 12) hr += 12;
            if (mer === 'am' && hr === 12) hr = 0;
            st = `${String(hr).padStart(2, '0')}:${min}`;
          }
          const evDate = cl.includes('tomorrow') ? tomorrow : today;
          const cleanTitle =
            clause
              .replace(/^(schedule|book|block)\s+(a\s+)?/i, '')
              .replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)\b/gi, '')
              .replace(/\b(today|tomorrow)\b/gi, '')
              .replace(/\s+/g, ' ')
              .trim() || 'Scheduled Call';
          const projRes = resolveProjectEntity(clause, state.projects);
          const evZone = projRes.matched
            ? resolveProjectZone(projRes.matched)
            : classifyCaptureCrossZone(cleanTitle, state)?.zone ??
              strictZone ??
              'Work';
          batchActions.push({
            type: 'CREATE_EVENT',
            title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
            date: evDate,
            time: st,
            startTime: st,
            endTime: minutesToHHMM((parseTimeToMinutes(st) ?? 960) + 30),
            durationMinutes: 30,
            zone: evZone,
            projectTag: projRes.matched?.name,
            category: zoneToDefaultReminderCategory(evZone),
          });
        } else {
          const projRes = resolveProjectEntity(clause, state.projects);
          const cleanTaskTitle =
            clause
              .replace(
                /^(remind me to|remind to|remind me|park\s+(?:an\s+idea\s+(?:for|in)|this\s+task|to|it)?|add\s+to\s+parked|task:?|to)\s+/i,
                ''
              )
              .replace(/\b(today|tomorrow)\b/gi, '')
              .replace(/\s+/g, ' ')
              .trim() || 'Follow-up item';
          const taskDate = isParkClause
            ? undefined
            : cl.includes('tomorrow')
              ? tomorrow
              : today;
          const classified = classifyCaptureCrossZone(cleanTaskTitle, state);
          const taskZone = projRes.matched
            ? resolveProjectZone(projRes.matched)
            : classified?.zone ?? strictZone ?? 'Personal';
          batchActions.push({
            type: 'CREATE_TASK',
            title:
              cleanTaskTitle.charAt(0).toUpperCase() + cleanTaskTitle.slice(1),
            date: taskDate,
            projectId: projRes.matched?.id,
            projectTag: projRes.matched?.name ?? classified?.projectTag,
            taskStatus: isParkClause ? 'Parked' : 'Todo',
            zone: taskZone,
            durationMinutes: classified?.durationMinutes ?? 20,
            energy: 'Low Admin',
            energyRequired: 'Recovery',
          });
        }
      });

      if (batchActions.length >= 2) {
        if (anyMissingCategory) {
          return {
            headline: 'Confirm Brain Dump Items',
            text: `Parsed ${batchActions.length} items from your note. Pick the missing expense category below to save all in 1 click:`,
            clarification: {
              type: 'clarification_prompt',
              draft_summary: `Brain Dump · ${batchActions.length} items`,
              draft_data: {
                log_type: 'multi_capture',
                date: today,
                zone: strictZone ?? 'Personal',
                batchItems: batchActions,
              },
              missing_fields: [
                {
                  key: 'category',
                  label: 'Category for uncategorized expense',
                  control: 'dropdown',
                  required: true,
                  options: [
                    'Food & Dining',
                    'Fuel & Commute',
                    'Home & Groceries',
                    'Home & Utilities',
                    'Shopping',
                    'Health',
                    'Other',
                  ],
                },
                {
                  key: 'workspace',
                  label: 'Workspace',
                  control: 'chips',
                  required: true,
                  default: strictZone ?? 'Personal',
                  options: ['Personal', 'Work', 'Projects'],
                },
              ],
            },
          };
        }

        const prop = buildProposalFromActions(
          `Save ${batchActions.length} Brain Dump Items`,
          batchActions,
          'dashboard',
          [
            {
              id: makeCopilotId('st-bd'),
              description: `Split brain dump into ${batchActions.length} discrete items`,
              zone: toBadgeZone(strictZone ?? 'Personal'),
              completed: true,
            },
          ]
        );
        return {
          headline: `Split into ${batchActions.length} Items`,
          text: 'Review the parsed expense logs and tasks below, then click Apply Change to save all at once:',
          proposal: prop,
        };
      }
    }

    // 0C. Habit, Health & Routine Check-ins (e.g., "Log morning workout done", "Watered balcony plants", "Cooked breakfast")
    if (
      /\b(workout|walk|run|yoga|gym|meditat|watered\s+.*plant|balcony\s+plant|cooked\s+breakfast|morning\s+routine|habit)\b/i.test(
        q
      ) &&
      !q.includes('schedule') &&
      !q.includes('remind')
    ) {
      const cleanHabit = raw
        .replace(/^(log|mark|completed|finished|did)\s+/i, '')
        .replace(/\s+(done|completed|today)$/i, '')
        .trim();
      const habitTitle =
        cleanHabit.charAt(0).toUpperCase() + cleanHabit.slice(1);
      const previousState = structuredClone(state);
      const existingHabit = state.habits.find(
        (h) =>
          h.title.toLowerCase().includes(cleanHabit.toLowerCase()) ||
          cleanHabit.toLowerCase().includes(h.title.toLowerCase())
      );
      if (existingHabit) {
        if (!existingHabit.completedToday) toggleHabit(existingHabit.id);
      } else {
        addHabit(habitTitle, 'Personal Routine');
      }
      const nextStreak = existingHabit
        ? existingHabit.completedToday
          ? existingHabit.streakDays
          : existingHabit.streakDays + 1
        : 1;
      const receiptProp: ExecutionProposal = {
        id: makeCopilotId('prop-hab'),
        title: 'Routine Check-In',
        steps: [
          {
            id: makeCopilotId('st-hab'),
            description: `Logged "${habitTitle}" under Personal`,
            zone: 'Personal',
            completed: true,
          },
        ],
        diffs: [
          {
            id: makeCopilotId('diff-hab'),
            zone: 'Personal',
            itemTitle: habitTitle,
            currentValue: 'Pending today',
            proposedValue: `Done · ${nextStreak}d streak`,
            action: {
              type: 'LOG_HABIT',
              habitTitle,
              zone: 'Personal',
            },
          },
        ],
        status: 'applied',
        appliedSummary: `Logged "${habitTitle}" under Personal (${nextStreak}d streak)`,
        previousState,
        targetView: 'life',
      };
      setProposals((prev) => ({ ...prev, [receiptProp.id]: receiptProp }));
      return {
        headline: 'Routine Logged',
        text: `Checked in "${habitTitle}" under Personal.`,
        proposal: receiptProp,
      };
    }

    // 0D. Time & Deep-Work Logging (e.g., "Log 2.5 hours on landing page design under Projects")
    const timeLogMatch = raw.match(
      /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|mins?|minutes?)\b/i
    );
    if (
      timeLogMatch &&
      /\b(log|logged|track|worked|spent)\b/i.test(q) &&
      !/[₹$€]\s*\d/.test(raw) &&
      !q.includes('expense') &&
      !q.includes('payment')
    ) {
      const numVal = Number(timeLogMatch[1]);
      const isHours = /^h/i.test(timeLogMatch[2]);
      const mins = Math.max(
        5,
        Math.round(isHours ? numVal * 60 : numVal)
      );
      const targetZone: Zone = /\bprojects?\b/i.test(q)
        ? 'Projects'
        : /\bwork|office\b/i.test(q)
          ? 'Work'
          : /\bpersonal\b/i.test(q)
            ? 'Personal'
            : strictZone ?? state.activeZone;
      const zoneProjects = state.projects.filter(
        (p) => resolveProjectZone(p) === targetZone && p.status !== 'Parked'
      );
      const matchedProj = zoneProjects.find((p) =>
        q.includes(p.name.toLowerCase())
      );
      const cleanTitle =
        raw
          .replace(/^(log|logged|track|worked|spent)\s+/i, '')
          .replace(/\b\d+(?:\.\d+)?\s*(hours?|hrs?|h|mins?|minutes?)\b/i, '')
          .replace(/\b(on|for|under|in)\s+(projects?|work|personal)\b/gi, '')
          .replace(/^(on|for)\s+/i, '')
          .trim() || 'Focused work session';

      if (!matchedProj && zoneProjects.length > 0) {
        return {
          headline: 'Assign Project for Time Log',
          text: `Captured ${isHours ? `${numVal}h` : `${mins}m`} for "${cleanTitle}" in ${targetZone}. Pick the active project below:`,
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `Time Log · ${isHours ? `${numVal}h` : `${mins}m`} · ${targetZone}`,
            draft_data: {
              log_type: 'time_log',
              title: cleanTitle,
              durationMinutes: mins,
              hours: isHours ? numVal : Number((mins / 60).toFixed(2)),
              zone: targetZone,
              date: today,
            },
            missing_fields: [
              {
                key: 'projectId',
                label: `${targetZone} Project`,
                control: 'dropdown',
                required: true,
                options: zoneProjects.map((p) => ({
                  value: p.id,
                  label: p.name,
                })),
              },
              {
                key: 'workspace',
                label: 'Workspace',
                control: 'chips',
                required: true,
                default: targetZone,
                options: ['Personal', 'Work', 'Projects'],
              },
            ],
          },
        };
      }

      const prop = buildProposalFromActions(
        'Log Focus Time',
        [
          {
            type: 'LOG_TIME',
            title: cleanTitle,
            durationMinutes: mins,
            zone: targetZone,
            projectId: matchedProj?.id,
            projectTag: matchedProj?.name,
            date: today,
          },
        ],
        'reports'
      );
      return {
        headline: 'Time Log Ready',
        text: `Ready to record ${mins >= 60 ? `${(mins / 60).toFixed(1)}h` : `${mins}m`} on "${cleanTitle}" (${matchedProj?.name ?? targetZone}).`,
        proposal: prop,
      };
    }

    // 0E. Incomplete vs. Complete Expense & Income Logs
    if (
      q.startsWith('/expense') ||
      q.includes('log asset payment') ||
      q.startsWith('log ₹') ||
      q.startsWith('log $') ||
      q.startsWith('spent ') ||
      /\b(add a log|log of|expense|expenses|received\s+\d+|income\s+\d+|payment\s+received)\b/i.test(
        q
      )
    ) {
      const numMatch = raw.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
      const amount = numMatch ? Math.round(Number(numMatch[1])) : 1200;
      const isIncome = /\b(received|income|earned|salary|payout|refund)\b/i.test(
        q
      );
      const txType: 'Income' | 'Expense' = isIncome ? 'Income' : 'Expense';
      const inferredZone: Zone | null = /\bpersonal\b/i.test(q)
        ? 'Personal'
        : /\bprojects?\b/i.test(q)
          ? 'Projects'
          : /\bwork|office\b/i.test(q)
            ? 'Work'
            : null;
      const inferredCategory = (() => {
        if (/(petrol|diesel|fuel|auto|cab|uber|ola|commute|metro)/i.test(q))
          return 'Fuel & Commute';
        if (/(hosting|domain|saas|software|tool|cloud|aws|vercel)/i.test(q))
          return 'Software & SaaS';
        if (/(grocer|milk|veggie|supermarket)/i.test(q))
          return 'Home & Groceries';
        if (/(dinner|lunch|breakfast|coffee|food|swiggy|zomato)/i.test(q))
          return 'Food & Dining';
        if (/(ads|marketing|meta ads|google ads)/i.test(q))
          return 'Ads & Marketing';
        if (/(electricity|water|wifi|rent|repair|utility)/i.test(q))
          return 'Home & Utilities';
        if (/(health|doctor|medicine|pharmacy)/i.test(q)) return 'Health';
        if (/(client|retainer|consulting|sales|template)/i.test(q))
          return 'Client Payment';
        if (/(salary|bonus)/i.test(q)) return 'Salary';
        if (q.includes('log asset payment') || currentView === 'assets')
          return 'Property & Plot';
        return null;
      })();

      const cleanTitle =
        raw
          .replace(/^\/expense\s*/i, '')
          .replace(/^(add a log of|add log|log|spent|paid|received)\s*/i, '')
          .replace(/[₹$€]?\s*[\d,]+/g, '')
          .replace(/\b(expenses?|income|payment|on|for|under)\b/gi, '')
          .replace(/\b(personal|work|projects?)\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim() || inferredCategory || (isIncome ? 'Payment Received' : 'Expense');

      if (!inferredCategory || (!inferredZone && !q.startsWith('/expense'))) {
        const defaultZone = inferredZone ?? strictZone ?? 'Personal';
        const missingFields: ClarificationPromptPayload['missing_fields'] = [];
        if (!inferredCategory) {
          missingFields.push({
            key: 'category',
            label: 'Category',
            control: 'dropdown',
            required: true,
            options: [
              'Food & Dining',
              'Fuel & Commute',
              'Home & Groceries',
              'Home & Utilities',
              'Software & SaaS',
              'Shopping',
              'Health',
              'Other',
            ],
          });
        }
        if (!inferredZone) {
          missingFields.push({
            key: 'workspace',
            label: 'Workspace',
            control: 'chips',
            required: true,
            default: defaultZone,
            options: ['Personal', 'Work', 'Projects'],
          });
        }
        return {
          headline: 'Complete This Log',
          text: `Locked ${txType.toLowerCase()} amount (${formatMoney(amount, state.currency)}). Select the missing details below:`,
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `${txType} · ${formatMoney(amount, state.currency)}`,
            draft_data: {
              log_type: isIncome ? 'income' : 'expense',
              amount,
              title: cleanTitle,
              date: today,
              zone: defaultZone,
            },
            missing_fields: missingFields,
          },
        };
      }

      const resolvedZone = inferredZone ?? 'Personal';
      const resolvedCat = inferredCategory ?? 'General';
      const previousState = structuredClone(state);
      addTransaction({
        title: cleanTitle,
        type: txType,
        bucket: resolvedZone === 'Projects' ? 'Startup' : 'Personal',
        category: resolvedCat,
        amount,
        date: today,
        recurring: false,
      });
      const receiptProp: ExecutionProposal = {
        id: makeCopilotId('prop-tx'),
        title: 'Cashflow Receipt',
        steps: [
          {
            id: makeCopilotId('st-tx'),
            description: `Saved ${txType.toLowerCase()} to ${resolvedZone} (${resolvedCat})`,
            zone: 'Finances',
            completed: true,
          },
        ],
        diffs: [
          {
            id: makeCopilotId('diff-tx'),
            zone: 'Finances',
            itemTitle: cleanTitle,
            currentValue: 'Not logged',
            proposedValue: `${txType === 'Income' ? '+' : '-'}${formatMoney(amount, state.currency)} · ${resolvedCat}`,
            action: {
              type: 'add_transaction',
              title: cleanTitle,
              txType,
              bucket: resolvedZone === 'Projects' ? 'Startup' : 'Personal',
              category: resolvedCat,
              amount,
              date: today,
            },
          },
        ],
        status: 'applied',
        appliedSummary: `Saved ${formatMoney(amount, state.currency)} (${resolvedCat}) under ${resolvedZone} · Today`,
        previousState,
        targetView: 'finance',
      };
      setProposals((prev) => ({ ...prev, [receiptProp.id]: receiptProp }));
      return {
        headline: 'Saved Receipt',
        text: `Recorded ${formatMoney(amount, state.currency)} under ${resolvedZone} (${resolvedCat}).`,
        proposal: receiptProp,
      };
    }

    // 0F. Deep Analysis: Expense & Spend Insights
    if (
      /\b(analyze|analyse|breakdown|overspend|overspending|spend insights?|spending)\b/i.test(
        q
      ) &&
      /\b(expense|expenses|spend|spending|money|budget|month)\b/i.test(q)
    ) {
      const expenses = state.transactions.filter((t) => t.type === 'Expense');
      const totalSpend = expenses.reduce((s, t) => s + t.amount, 0);
      const byCat = new Map<string, number>();
      expenses.forEach((t) => {
        byCat.set(t.category || 'Other', (byCat.get(t.category || 'Other') ?? 0) + t.amount);
      });
      const topDrivers = [...byCat.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
      return {
        headline: 'Monthly Spend Insights',
        text:
          expenses.length > 0
            ? `Total expenses tracked: ${formatMoney(totalSpend, state.currency)} across ${expenses.length} entries. Top driver is ${topDrivers[0][0]} (${Math.round((topDrivers[0][1] / Math.max(1, totalSpend)) * 100)}%). Concrete action: cap discretionary ${topDrivers[0][0]} by 15% this month to save ~${formatMoney(Math.round(topDrivers[0][1] * 0.15), state.currency)}.`
            : 'No expenses logged yet this month. Use quick capture (e.g., "Log 500 petrol under Personal") to track spend.',
        highlights: topDrivers.map(([cat, amt], idx) => ({
          label: `TOP #${idx + 1}`,
          title: cat,
          meta: `${formatMoney(amt, state.currency)} · ${Math.round((amt / Math.max(1, totalSpend)) * 100)}% of spend`,
          tone: idx === 0 ? 'rose' : idx === 1 ? 'amber' : 'violet',
          view: 'finance' as ViewId,
        })),
      };
    }

    // 0G. Deep Analysis: Workload & Burnout Diagnosis
    if (
      /\b(overcommitted|workload|burnout|capacity|analyze my week|analyse my week)\b/i.test(
        q
      )
    ) {
      const openTasks = state.tasks.filter((t) => t.status === 'Todo');
      const totalTaskMins = openTasks.reduce(
        (s, t) => s + (t.durationMinutes || 30),
        0
      );
      const minsByZone: Record<Zone, number> = {
        Work: 0,
        Projects: 0,
        Personal: 0,
      };
      openTasks.forEach((t) => {
        const z = t.zone ?? 'Personal';
        minsByZone[z] += t.durationMinutes || 30;
      });
      const totalHours = (totalTaskMins / 60).toFixed(1);
      const weeklyAvailHours = 18;
      const overloaded = totalTaskMins / 60 > weeklyAvailHours;
      const lowPrioTasks = openTasks
        .filter((t) => t.priority === 'Low' || t.priority === 'Medium')
        .slice(0, 3);
      const prop =
        lowPrioTasks.length > 0
          ? buildProposalFromActions(
              'Defer Low-Leverage Tasks',
              lowPrioTasks.map((t) => ({
                type: 'defer_task',
                taskId: t.id,
                title: t.title,
                zone: t.zone ?? 'Projects',
              })),
              'dashboard'
            )
          : undefined;
      return {
        headline: overloaded
          ? 'Capacity Alert: Slightly Overcommitted'
          : 'Weekly Workload Balanced',
        text: `${openTasks.length} open tasks require ~${totalHours}h (Work ${(minsByZone.Work / 60).toFixed(1)}h · Projects ${(minsByZone.Projects / 60).toFixed(1)}h · Personal ${(minsByZone.Personal / 60).toFixed(1)}h) against ~${weeklyAvailHours}h open focus capacity.${overloaded && lowPrioTasks.length > 0 ? ' Review below to defer lower-priority items:' : ''}`,
        highlights: [
          {
            label: 'WORK',
            title: 'Work Queue Load',
            meta: `${(minsByZone.Work / 60).toFixed(1)}h open`,
            tone: 'blue',
            view: 'dashboard',
          },
          {
            label: 'PROJECTS',
            title: 'Side Projects Load',
            meta: `${(minsByZone.Projects / 60).toFixed(1)}h open`,
            tone: 'emerald',
            view: 'startups',
          },
          {
            label: 'PERSONAL',
            title: 'Personal Queue Load',
            meta: `${(minsByZone.Personal / 60).toFixed(1)}h open`,
            tone: 'amber',
            view: 'life',
          },
        ],
        proposal: overloaded ? prop : undefined,
      };
    }

    // 0H. Strategic Trade-Off Decision Support
    if (
      /\b(should i|trade-?off|weekend|worth spending)\b/i.test(q) &&
      /\b(or|rest|resting|catching up|projects?|personal|feature)\b/i.test(q)
    ) {
      const projOpen = state.tasks.filter(
        (t) => t.status === 'Todo' && (t.zone ?? 'Personal') === 'Projects'
      );
      const persOpen = state.tasks.filter(
        (t) => t.status === 'Todo' && (t.zone ?? 'Personal') === 'Personal'
      );
      const recentFocusMins = state.focusLogs.reduce(
        (s, l) => s + l.actualMinutes,
        0
      );
      const heavyProjTasks = projOpen
        .filter((t) => t.energy === 'High Build' || t.durationMinutes >= 45)
        .slice(0, 2);
      const preferRest = isRecovery || projOpen.length <= 2 || persOpen.length >= 3;

      return {
        headline: 'Weekend Trade-Off Analysis',
        text: 'Structured recommendation using your live task queue and recent focus load:',
        decision: {
          recommendation: preferRest
            ? 'Split the weekend: Protect Personal rest & errands first, and run one focused 90m Projects sprint Sunday morning.'
            : 'Commit Sunday morning (2h) to your top Projects milestone while keeping Saturday afternoon free for Personal recovery.',
          factors: [
            `Projects queue: ${projOpen.length} open task(s) · Personal queue: ${persOpen.length} open task(s)`,
            `Recent focus logged: ${(recentFocusMins / 60).toFixed(1)}h across ${state.focusLogs.length} session(s)`,
            `Active energy status: ${isRecovery ? 'Low energy (Recovery Mode)' : 'Normal / High focus'}`,
          ],
          tradeOffs: {
            gain: preferRest
              ? 'Clears personal errands and avoids Monday burnout'
              : 'Moves core Projects milestone forward without weekday rush',
            slip: preferRest
              ? 'Heavy Projects build items shift cleanly to next week'
              : 'Less unplanned weekend downtime on Sunday morning',
          },
          options: [
            {
              id: 'opt_protect_personal',
              label: 'Protect Personal & Defer Heavy Builds',
              summary: 'Defer heavy Projects tasks to Sunday focus and clear Personal queue',
              actions:
                heavyProjTasks.length > 0
                  ? heavyProjTasks.map((t) => ({
                      type: 'defer_task',
                      taskId: t.id,
                      title: t.title,
                      zone: 'Projects',
                    }))
                  : [
                      {
                        type: 'CREATE_EVENT',
                        title: 'Protected Weekend Rest & Personal Reset',
                        date: tomorrow,
                        startTime: '10:00',
                        durationMinutes: 120,
                        zone: 'Personal',
                      },
                    ],
            },
            {
              id: 'opt_sunday_sprint',
              label: 'Book 90m Sunday Projects Sprint',
              summary: 'Lock Sunday 9:00 AM - 10:30 AM for top Projects build',
              actions: [
                {
                  type: 'CREATE_EVENT',
                  title: heavyProjTasks[0]?.title || 'Weekend Projects Deep Focus',
                  date: tomorrow,
                  startTime: '09:00',
                  durationMinutes: 90,
                  zone: 'Projects',
                },
              ],
            },
          ],
        },
      };
    }

    // 0I. Weekly / End-of-Day Review
    if (/\b(weekly review|end of day review|eod review|day review)\b/i.test(q)) {
      const doneTasks = state.tasks.filter((t) => t.status === 'Completed');
      const overdueTasks = state.tasks.filter(
        (t) => t.status === 'Todo' && t.dueDate && t.dueDate < today
      );
      const totalFocusMins = state.focusLogs.reduce(
        (s, l) => s + l.actualMinutes,
        0
      );
      const topNext = state.tasks
        .filter(
          (t) =>
            t.status === 'Todo' &&
            (!strictZone || (t.zone ?? state.activeZone) === strictZone)
        )
        .slice(0, 3);
      return {
        headline: 'Weekly Review Summary',
        text: `Completed ${doneTasks.length} task(s) (${(totalFocusMins / 60).toFixed(1)}h focused). ${overdueTasks.length} overdue item(s) need triage. Suggested starting queue for tomorrow:`,
        highlights: [
          {
            label: 'WINS',
            title: `${doneTasks.length} Completed Tasks`,
            meta: `${(totalFocusMins / 60).toFixed(1)}h total focus time logged`,
            tone: 'emerald',
            view: 'reports',
          },
          {
            label: 'ATTENTION',
            title: `${overdueTasks.length} Slipped / Overdue`,
            meta:
              overdueTasks.length > 0
                ? 'Type "Clean up my overdue tasks" to triage'
                : 'Zero slipped tasks',
            tone: overdueTasks.length > 0 ? 'amber' : 'blue',
            view: 'dashboard',
          },
          ...topNext.map((t) => ({
            label: (t.zone ?? 'Personal').toUpperCase(),
            title: `Next: ${t.title}`,
            meta: `${t.durationMinutes}m · ${t.priority}`,
            tone: 'violet' as const,
            view: 'dashboard' as ViewId,
          })),
        ],
      };
    }

    // 0J. Goal Breakdown
    if (
      /\b(break down|breakdown|sub-?tasks|split into tasks|steps for)\b/i.test(
        q
      )
    ) {
      const goalTitle =
        raw
          .replace(/^(please\s+)?(break\s+down|breakdown|split)\s+/i, '')
          .replace(/\s+into\s+(sub-?)?tasks$/i, '')
          .trim() || 'Launch project milestone';
      const targetZone: Zone = /\bwork|office|client\b/i.test(q)
        ? 'Work'
        : /\bpersonal|home|trip\b/i.test(q)
          ? 'Personal'
          : strictZone ?? 'Projects';
      const items: BreakdownTaskDraft[] = [
        {
          id: makeCopilotId('bd-1'),
          title: `Outline core goal & checklist for ${goalTitle}`,
          durationMinutes: 20,
          energyLabel: 'Low energy',
          zone: targetZone,
          selected: true,
        },
        {
          id: makeCopilotId('bd-2'),
          title: `Draft main content / wireframe for ${goalTitle}`,
          durationMinutes: 60,
          energyLabel: 'High focus',
          zone: targetZone,
          selected: true,
        },
        {
          id: makeCopilotId('bd-3'),
          title: `Build & integrate key assets for ${goalTitle}`,
          durationMinutes: 45,
          energyLabel: 'Medium',
          zone: targetZone,
          selected: true,
        },
        {
          id: makeCopilotId('bd-4'),
          title: `QA test mobile & desktop flow for ${goalTitle}`,
          durationMinutes: 25,
          energyLabel: 'Medium',
          zone: targetZone,
          selected: true,
        },
        {
          id: makeCopilotId('bd-5'),
          title: `Publish & verify final live link`,
          durationMinutes: 15,
          energyLabel: 'Low energy',
          zone: targetZone,
          selected: true,
        },
      ];
      return {
        headline: `Action Plan: ${goalTitle}`,
        text: `Broke "${goalTitle}" into ${items.length} concrete steps for ${targetZone}. Uncheck any you don't need and click Add to save:`,
        breakdown: { items },
      };
    }

    // 0K. Overdue Task Triage
    if (/\b(overdue|stale|backlog cleanup|clean up.*tasks?)\b/i.test(q)) {
      const candidates = state.tasks
        .filter(
          (t) =>
            t.status === 'Todo' &&
            (!strictZone || (t.zone ?? state.activeZone) === strictZone) &&
            ((t.dueDate && t.dueDate < today) || (t.snoozeCount ?? 0) >= 1)
        )
        .slice(0, 6);
      const fallbackTodo =
        candidates.length > 0
          ? candidates
          : state.tasks
              .filter(
                (t) =>
                  t.status === 'Todo' &&
                  (!strictZone || (t.zone ?? state.activeZone) === strictZone)
              )
              .slice(0, 4);
      if (fallbackTodo.length === 0) {
        return {
          headline: 'Backlog Is Clean',
          text: `No overdue or stale tasks found in ${strictZone ?? 'any workspace'}.`,
        };
      }
      return {
        headline: `Overdue Triage (${fallbackTodo.length})`,
        text: 'Pick Do Today, Reschedule, or Drop for each task and apply in one click:',
        triage: {
          items: fallbackTodo.map((t) => ({
            id: t.id,
            title: t.title,
            zone: t.zone ?? state.activeZone,
            dueDate: t.dueDate,
            priority: t.priority,
            decision: t.priority === 'Urgent' ? 'do_today' : 'reschedule',
          })),
        },
      };
    }

    // 0L. Safe Deletion
    if (
      /\b(delete|remove|purge|clear)\b.*\b(cancelled|canceled|trashed|deleted)\b/i.test(
        q
      )
    ) {
      const cancelledTasks = state.tasks.filter(
        (t) =>
          t.status === 'Deleted' ||
          t.priority?.toLowerCase() === 'cancelled' ||
          t.title.toLowerCase().includes('cancelled')
      );
      if (cancelledTasks.length === 0) {
        return {
          headline: 'Nothing to Delete',
          text: 'No cancelled or trashed tasks found in your workspace.',
        };
      }
      const prop = buildProposalFromActions(
        `Confirm Permanent Removal (${cancelledTasks.length})`,
        [
          {
            type: 'SAFE_DELETE_TASKS',
            title: `Permanently delete ${cancelledTasks.length} cancelled/trashed task(s)`,
            taskIds: cancelledTasks.map((t) => t.id),
            zone: strictZone ?? state.activeZone,
          },
        ],
        'dashboard',
        cancelledTasks.slice(0, 4).map((t) => ({
          id: makeCopilotId('st-del'),
          description: `Affected: ${t.title}`,
          zone: toBadgeZone(t.zone ?? 'Personal'),
          completed: true,
        }))
      );
      return {
        headline: 'Confirm Safe Deletion',
        text: `Found ${cancelledTasks.length} task(s): ${cancelledTasks
          .slice(0, 5)
          .map((t) => `"${t.title}"`)
          .join(', ')}. Review and click Apply Change to permanently remove:`,
        proposal: prop,
      };
    }

    // 0M. Single & Bulk Updates + Ambiguous Disambiguation
    if (
      /\b(push|move)\b.*\bunfinished\b.*\btomorrow\b/i.test(q) ||
      /\b(push|move)\b.*\btoday\b.*\btomorrow\b/i.test(q)
    ) {
      const todayTodo = state.tasks.filter(
        (t) =>
          t.status === 'Todo' &&
          (!strictZone || (t.zone ?? state.activeZone) === strictZone) &&
          (!t.dueDate || t.dueDate <= today)
      );
      if (todayTodo.length === 0) {
        return {
          headline: 'No Tasks to Move',
          text: `All tasks for today in ${strictZone ?? 'your workspace'} are already cleared.`,
        };
      }
      const prop = buildProposalFromActions(
        `Move ${todayTodo.length} Task(s) to Tomorrow`,
        [
          {
            type: 'BULK_UPDATE_TASKS',
            title: `Push ${todayTodo.length} unfinished task(s) to tomorrow`,
            taskIds: todayTodo.map((t) => t.id),
            targetDate: tomorrow,
            zone: strictZone ?? state.activeZone,
            diffFrom: `${todayTodo.length} open today`,
            diffTo: `Due ${tomorrow}`,
          },
        ],
        'dashboard'
      );
      return {
        headline: 'Bulk Reschedule Ready',
        text: `Ready to move ${todayTodo.length} unfinished task(s) to tomorrow (${tomorrow}).`,
        proposal: prop,
      };
    }

    if (/\bmark\b.+\b(as\s+)?done\b/i.test(q)) {
      const targetPhrase = raw
        .replace(/^mark\s+/i, '')
        .replace(/\s+(as\s+)?done$/i, '')
        .trim()
        .toLowerCase();
      const matches = state.tasks.filter(
        (t) =>
          t.status === 'Todo' &&
          t.title.toLowerCase().includes(targetPhrase)
      );
      if (matches.length === 1) {
        const prop = buildProposalFromActions(
          `Complete: ${matches[0].title}`,
          [
            {
              type: 'COMPLETE_TASK',
              taskId: matches[0].id,
              title: matches[0].title,
              zone: matches[0].zone ?? 'Personal',
            },
          ],
          'dashboard'
        );
        return {
          headline: 'Mark Task Done',
          text: `Confirm marking "${matches[0].title}" as complete:`,
          proposal: prop,
        };
      }
    }

    // Ambiguous task match on reschedule/move without a specific time (shows exact Project badges!)
    if (
      /\b(reschedule|move)\b/i.test(q) &&
      !/\d{1,2}(:\d{2})?\s*(am|pm)/i.test(q) &&
      !/\bunfinished\b/i.test(q)
    ) {
      const kw = raw
        .replace(/^(please\s+)?(reschedule|move)\s+(the\s+)?/i, '')
        .replace(/\b(to\s+(today|tomorrow|friday|monday|next week))\b/gi, '')
        .replace(/\s+task$/i, '')
        .trim()
        .toLowerCase();
      const matchingTasks = state.tasks.filter(
        (t) =>
          (t.status === 'Todo' || t.status === 'Parked') &&
          kw.length >= 3 &&
          t.title.toLowerCase().includes(kw)
      );
      if (matchingTasks.length >= 2) {
        const targetMoveDate = q.includes('tomorrow') ? tomorrow : today;
        return {
          headline: 'Which Task Should I Update?',
          text: `Found ${matchingTasks.length} matching tasks for "${kw}". Pick the exact one:`,
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `Move · ${matchingTasks.length} matches`,
            draft_data: {
              log_type: 'task_reschedule',
              date: targetMoveDate,
              candidateTasks: matchingTasks.map((t) => ({
                id: t.id,
                title: t.title,
                zone: t.zone ?? state.activeZone,
                dueDate: t.dueDate,
              })),
            },
            missing_fields: [
              {
                key: 'taskId',
                label: 'Select matching task',
                control: 'radio',
                required: true,
                options: matchingTasks.map((t) => {
                  const p = state.projects.find((pr) => pr.id === t.projectId);
                  const badge = p
                    ? `${resolveProjectZone(p)} > ${p.name}`
                    : (t.zone ?? state.activeZone);
                  return {
                    value: t.id,
                    label: t.title,
                    meta: `${badge}${t.dueDate ? ` · ${t.dueDate}` : ''}`,
                  };
                }),
              },
            ],
          },
        };
      }
    }

    // 0N. Scoped "What's left today?", Energy Filtering ("I'm tired"), and Window ("45 minutes free")
    const isTiredPrompt =
      /\b(i'm tired|im tired|low energy|low-energy|exhausted|drained)\b/i.test(
        q
      );
    const freeMinMatch = q.match(
      /\b(\d{1,3})\s*(?:min|mins|minutes?)\s*(?:free|available|left|window)\b/i
    );
    if (
      q.includes("what's left") ||
      q.includes('whats left') ||
      q.includes('left today') ||
      q.includes('plan my day') ||
      isTiredPrompt ||
      Boolean(freeMinMatch)
    ) {
      const scopedZone = isCrossZoneExplicit
        ? undefined
        : strictZone ?? state.activeZone;
      const maxWindow = freeMinMatch ? Number(freeMinMatch[1]) : undefined;
      const pool = state.tasks.filter((t) => {
        if (t.status !== 'Todo') return false;
        if (scopedZone && (t.zone ?? state.activeZone) !== scopedZone)
          return false;
        if (isTiredPrompt && (t.energy === 'High Build' || t.energyRequired === 'Deep Focus'))
          return false;
        if (maxWindow && (t.durationMinutes || 30) > maxWindow) return false;
        return true;
      });
      const ranked = [...pool]
        .sort((a, b) => {
          const pScore = (p?: string) =>
            p === 'Urgent' ? 3 : p === 'High' ? 2 : p === 'Medium' ? 1 : 0;
          return pScore(b.priority) - pScore(a.priority);
        })
        .slice(0, freeMinMatch || isTiredPrompt ? 3 : 6);

      if (ranked.length === 0) {
        return {
          headline: `Nothing Left (${scopedZone ?? 'All Zones'})`,
          text: isTiredPrompt
            ? `No light, low-energy tasks remaining in ${scopedZone ?? 'your queue'} — take a rest!`
            : `All matching tasks in ${scopedZone ?? 'your workspace'} are cleared.`,
        };
      }
      return {
        headline: isTiredPrompt
          ? `Low-Energy Wins (${scopedZone ?? 'All Zones'})`
          : freeMinMatch
            ? `Best Picks for Your ${freeMinMatch[1]}m Window`
            : `Left Today · ${scopedZone ?? 'All Zones'}`,
        text: isTiredPrompt
          ? 'Filtered out heavy analytical tasks and kept only quick, low-friction items:'
          : freeMinMatch
            ? `Ranked top ${ranked.length} task(s) fitting <=${freeMinMatch[1]}m by deadline & priority:`
            : `Showing ${ranked.length} open task(s) in ${scopedZone ?? 'Work, Projects & Personal'}:`,
        highlights: ranked.map((t, idx) => ({
          label: `#${idx + 1} · ${t.zone ?? state.activeZone}`,
          title: t.title,
          meta: `${t.durationMinutes}m · ${t.energy === 'High Build' ? 'High focus' : t.energy === 'Medium Ops' ? 'Medium' : 'Quick win'}${t.dueDate === today ? ' · Due today' : ''}`,
          tone:
            (t.zone ?? state.activeZone) === 'Work'
              ? 'blue'
              : (t.zone ?? state.activeZone) === 'Projects'
                ? 'emerald'
                : 'amber',
          view: 'dashboard' as ViewId,
        })),
      };
    }

    // 0P. Park / Unpark Lifecycle & Parking a Project ("lets parked this", "park all unfinished low-priority tasks", "unpark [task] and schedule...")
    if (
      /\bunpark\b/i.test(q)
    ) {
      const parkedList = state.tasks.filter((t) => t.status === 'Parked');
      const kw = raw
        .replace(/^(please\s+)?unpark\s+/i, '')
        .replace(/\s+(and\s+schedule|for\s+tomorrow|at\s+\d.*).*$/i, '')
        .trim()
        .toLowerCase();
      const matched = parkedList.find(
        (t) => kw && t.title.toLowerCase().includes(kw)
      ) ?? parkedList[0];
      if (!matched) {
        return {
          headline: 'No Parked Tasks Found',
          text: 'Your Parked backlog is currently empty.',
        };
      }
      const timeMatchUnpark = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
      let startTime = '10:00';
      if (timeMatchUnpark) {
        let hr = Number(timeMatchUnpark[1]);
        const min = timeMatchUnpark[2] ?? '00';
        const mer = timeMatchUnpark[3].toLowerCase();
        if (mer === 'pm' && hr < 12) hr += 12;
        if (mer === 'am' && hr === 12) hr = 0;
        startTime = `${String(hr).padStart(2, '0')}:${min}`;
      }
      const targetDate = q.includes('tomorrow') ? tomorrow : today;
      const prop = buildProposalFromActions(
        'Unpark & Schedule Task',
        [
          {
            type: 'UNPARK_SCHEDULE_TASK',
            taskId: matched.id,
            title: matched.title,
            date: targetDate,
            time: startTime,
            startTime,
            durationMinutes: matched.durationMinutes ?? 45,
            zone: matched.zone ?? 'Projects',
            projectTag: matched.projectTag,
          },
        ],
        'calendar'
      );
      return {
        headline: 'Unpark & Schedule Ready',
        text: `Ready to move "${matched.title}" from Parked → Scheduled (${targetDate} at ${formatTime12h(startTime)}) and sync to Google Calendar:`,
        proposal: prop,
      };
    }

    if (
      /\b(park all|park unfinished|park low-priority)\b/i.test(q)
    ) {
      const lowPrioToday = state.tasks.filter(
        (t) =>
          t.status === 'Todo' &&
          (!strictZone || (t.zone ?? state.activeZone) === strictZone) &&
          (t.priority === 'Low' || t.priority === 'Medium' || !t.priority)
      );
      if (lowPrioToday.length === 0) {
        return {
          headline: 'Nothing to Park',
          text: 'No open low/medium-priority tasks found in Today’s queue.',
        };
      }
      const prop = buildProposalFromActions(
        `Park ${lowPrioToday.length} Low-Priority Task(s)`,
        [
          {
            type: 'PARK_TASK',
            title: `Park ${lowPrioToday.length} unfinished task(s)`,
            taskIds: lowPrioToday.map((t) => t.id),
            zone: strictZone ?? state.activeZone,
          },
        ],
        'dashboard'
      );
      return {
        headline: `Park ${lowPrioToday.length} Task(s)`,
        text: 'Moves matching tasks to Parked and clears any scheduled calendar blocks:',
        proposal: prop,
      };
    }

    if (/\b(lets?\s+park(ed)?\s+this|park\s+this\s+project)\b/i.test(q)) {
      const recentProj = (() => {
        for (const msg of [...conversationHistory].reverse()) {
          if (msg.highlights?.length) {
            const r = resolveProjectEntity(msg.highlights[0].title, state.projects);
            if (r.matched) return r.matched;
          }
          const r2 = resolveProjectEntity(msg.text, state.projects);
          if (r2.matched) return r2.matched;
        }
        return state.projects.find(
          (p) => resolveProjectZone(p) === 'Projects' && p.status === 'Active'
        );
      })();
      if (recentProj) {
        const prop = buildProposalFromActions(
          `Park Project: ${recentProj.name}`,
          [
            {
              type: 'PARK_PROJECT',
              projectId: recentProj.id,
              projectName: recentProj.name,
              projectStatus: 'Parked',
              title: recentProj.name,
              zone: resolveProjectZone(recentProj),
            },
          ],
          'startups'
        );
        return {
          headline: `Park ${recentProj.name}?`,
          text: `Review below to move ${recentProj.name} to Parked status:`,
          proposal: prop,
        };
      }
    }

    if (
      /\b(park this task|add to parked|save for later|park an? (?:idea|task)|park it)\b/i.test(
        q
      ) ||
      (/^park\s+/i.test(q) && !/\bproject\b/i.test(q))
    ) {
      const projRes = resolveProjectEntity(raw, state.projects);
      if (projRes.extractedName && !projRes.matched) {
        return {
          headline: `Project "${projRes.extractedName}" Not Found`,
          text: `Could not find "${projRes.extractedName}" in your projects. Choose an existing project or create it inline:`,
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `Parked Task · ${projRes.extractedName}`,
            draft_data: {
              log_type: 'project_resolution',
              title: raw.replace(/^park\s+(?:this\s+task|an?\s+idea|to\s+parked)?\s*/i, '').trim(),
              zone: 'Projects',
              taskStatus: 'Parked',
              missingProjectName: projRes.extractedName,
            },
            missing_fields: [
              {
                key: 'projectId',
                label: 'Project',
                control: 'dropdown',
                required: true,
                options: [
                  {
                    value: `__create__:${projRes.extractedName}`,
                    label: `+ Create "${projRes.extractedName}"`,
                  },
                  ...state.projects.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${p.status})`,
                  })),
                ],
              },
            ],
          },
        };
      }

      const cleanTitle =
        raw
          .replace(
            /^(park this task|add to parked|save for later|park an? (?:idea|task)(?: for| in)?|park)\s*/i,
            ''
          )
          .replace(
            projRes.matched
              ? new RegExp(
                  `\\b(?:in|under|for)\\s+${projRes.matched.name}\\b(?:\\s+project)?`,
                  'gi'
                )
              : /^$/,
            ''
          )
          .replace(/\s+/g, ' ')
          .trim() || 'Parked Backlog Item';
      const targetProj = projRes.matched;
      const targetZone = targetProj
        ? resolveProjectZone(targetProj)
        : strictZone ?? state.activeZone;
      const prop = buildProposalFromActions(
        'Save to Parked Backlog',
        [
          {
            type: 'CREATE_TASK',
            title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
            projectId: targetProj?.id,
            projectTag: targetProj?.name,
            zone: targetZone,
            taskStatus: 'Parked',
            durationMinutes: 30,
            energy: 'Low Admin',
            energyRequired: 'Recovery',
          },
        ],
        'dashboard'
      );
      return {
        headline: 'Park Task Ready',
        text: `Ready to save "${cleanTitle}" in Parked${targetProj ? ` (${formatProjectBadge(targetProj, targetZone)})` : ''} without cluttering Today's queue:`,
        proposal: prop,
      };
    }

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

    // 0N. Work / Office Project Creation & Team Board Queries / Delegation
    if (
      (/\b(create|add|new|start)\s+(an?\s+)?(office\s+|work\s+|team\s+)?project\b/i.test(
        q
      ) ||
        q.startsWith('/project ')) &&
      !/\btask\b/i.test(q)
    ) {
      const projName = raw
        .replace(
          /^(\/project\s+|(?:please\s+)?(?:create|add|new|start)\s+(?:an?\s+)?(?:office\s+|work\s+|team\s+)?project(?:\s+called|\s+named)?\s*)/i,
          ''
        )
        .replace(/^[:-\s]+/, '')
        .trim();
      if (projName) {
        const isExplicitWork =
          /\b(office|work|core job|team)\b/i.test(q) ||
          (strictZone ?? state.activeZone) === 'Work';
        const targetZone: Zone = isExplicitWork ? 'Work' : 'Projects';
        const existing = state.projects.find(
          (p) => p.name.toLowerCase() === projName.toLowerCase()
        );
        if (existing) {
          return {
            headline: `Project Already Exists (${existing.name})`,
            text: `"${existing.name}" is already in ${resolveProjectZone(existing)} with status ${existing.status}.`,
          };
        }
        const prop = buildProposalFromActions(
          `Create ${targetZone === 'Work' ? 'Office Project' : 'Project'}: ${projName}`,
          [
            {
              type: 'CREATE_PROJECT',
              projectName: projName,
              title: projName,
              zone: targetZone,
              slot:
                targetZone === 'Work'
                  ? 'Mon–Sat · 9:00 AM – 6:00 PM'
                  : 'Sundays · 9:00 AM – 12:00 PM',
            },
          ],
          'startups',
          [
            {
              id: makeCopilotId('st-proj'),
              description: `Prepared ${targetZone === 'Work' ? 'Office Project (no finance metrics)' : 'Project'} + Team Board workspace`,
              zone: toBadgeZone(targetZone),
              completed: true,
            },
          ]
        );
        return {
          headline: `New ${targetZone === 'Work' ? 'Office Project' : 'Project'} Ready`,
          text: `Ready to create "${projName}" in ${targetZone}${targetZone === 'Work' ? ' with Projects & Tasks + Team Board enabled (finance hidden)' : ''}. Review and click Apply Change:`,
          proposal: prop,
        };
      }
    }

    const askedMember = state.teamMembers.find(
      (m) =>
        m.toLowerCase() !== 'me' &&
        new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(
          raw
        )
    );
    if (
      !/\b(add|create)\s+(a\s+)?task\b/i.test(q) &&
      (/\b(team\s*board|delegat(ed|ion)|waiting\s*on|team\s*tasks|shared\s*board)\b/i.test(
        q
      ) ||
        (Boolean(askedMember) && /\b(working on|tasks|assigned|status|queue)\b/i.test(q)))
    ) {
      const boardZone: Zone | undefined = /\b(work|office)\b/i.test(q)
        ? 'Work'
        : /\b(projects?|side)\b/i.test(q)
          ? 'Projects'
          : strictZone;
      const scopedProjects = state.projects.filter(
        (p) => !boardZone || resolveProjectZone(p) === boardZone
      );
      const scopedProjIds = new Set(scopedProjects.map((p) => p.id));
      const boardTasks = state.tasks.filter((t) => {
        if (t.status === 'Deleted') return false;
        if (boardZone) {
          const tz = t.zone ?? state.activeZone;
          if (tz !== boardZone && !scopedProjIds.has(t.projectId)) return false;
        }
        if (askedMember) {
          return (t.assignee ?? '').toLowerCase() === askedMember.toLowerCase();
        }
        return true;
      });
      const waitingTasks = boardTasks.filter(
        (t) =>
          t.status === 'Todo' &&
          (t.delegationStatus === 'Waiting On' ||
            (t.assignee && t.assignee.toLowerCase() !== 'me'))
      );
      const activeTasks = boardTasks.filter(
        (t) =>
          t.status === 'Todo' &&
          t.delegationStatus !== 'Waiting On' &&
          (!t.assignee || t.assignee.toLowerCase() === 'me')
      );
      const doneTasks = boardTasks.filter((t) => t.status === 'Completed');
      const prioritized = [...waitingTasks, ...activeTasks, ...doneTasks].slice(0, 6);
      const scopeLabel = askedMember
        ? `${askedMember}${boardZone ? ` (${boardZone})` : ''}`
        : `${boardZone ?? 'All'} Team Board`;
      if (prioritized.length === 0) {
        return {
          headline: `${scopeLabel} Clear`,
          text: `No tasks found on ${scopeLabel} yet. Say "Add a task in <Project> assign to <Name> <task title>" to add one.`,
        };
      }
      return {
        headline: `${scopeLabel} · ${waitingTasks.length} Waiting · ${activeTasks.length} Next Steps`,
        text: `Team Board snapshot across ${scopedProjects.length} project(s): ${waitingTasks.length} Waiting (Team / Review), ${activeTasks.length} Next Steps, ${doneTasks.length} Completed.`,
        highlights: prioritized.map((t) => {
          const p = state.projects.find((pr) => pr.id === t.projectId);
          const tz = t.zone ?? (p ? resolveProjectZone(p) : 'Work');
          const statusTxt =
            t.status === 'Completed'
              ? 'Completed'
              : t.delegationStatus === 'Waiting On'
                ? 'Waiting'
                : 'Next Steps';
          return {
            label: `${tz}${p ? ` · ${p.name}` : ''}`,
            title: t.title,
            meta: `${t.assignee ?? 'Me'} · ${statusTxt} · ${t.durationMinutes}m`,
            tone: (tz === 'Work'
              ? 'blue'
              : tz === 'Projects'
                ? 'emerald'
                : 'amber') as 'blue' | 'emerald' | 'amber',
            view: 'startups' as ViewId,
          };
        }),
      };
    }

    if (
      /\b(assign|delegate|reassign)\b/i.test(q) &&
      !/\b(add|create)\s+(a\s+)?task\b/i.test(q)
    ) {
      const delInfo = extractDelegationFromText(raw, state.teamMembers);
      if (delInfo.assignee) {
        const cleanTaskKw = delInfo.cleanedText
          .replace(/^(please\s+)?(assign|delegate|reassign)\s+(the\s+)?/i, '')
          .replace(/\s+task$/i, '')
          .trim()
          .toLowerCase();
        const candidate = state.tasks.find(
          (t) =>
            t.status === 'Todo' &&
            (!strictZone || (t.zone ?? state.activeZone) === strictZone) &&
            (cleanTaskKw.length >= 3
              ? t.title.toLowerCase().includes(cleanTaskKw)
              : false)
        );
        if (candidate) {
          const prop = buildProposalFromActions(
            `Assign to ${delInfo.assignee}`,
            [
              {
                type: 'UPDATE_TASK',
                taskId: candidate.id,
                title: candidate.title,
                assignee: delInfo.assignee,
                delegationStatus: delInfo.delegationStatus ?? 'Waiting On',
                zone: candidate.zone ?? state.activeZone,
              },
            ],
            'startups'
          );
          return {
            headline: `Delegate "${candidate.title}"`,
            text: `Ready to assign "${candidate.title}" to ${delInfo.assignee} (${delInfo.delegationStatus === 'Waiting On' ? 'Waiting on Team Board' : 'Next Steps'}). Review and apply:`,
            proposal: prop,
          };
        }
      }
    }

    // Update existing task duration (e.g. "increase duration for Confirm estate check-in timing to 40 minutes", "make it 45m")
    const durUpdateMatch = raw.match(
      /\b(?:increase|change|update|extend|reduce|set|make)\b.*?\b(\d{1,3})\s*(?:m|min|mins|minutes?|hrs?|hours?)\b/i
    );
    if (durUpdateMatch && !/\b(add|create|schedule)\s+(a\s+)?(?:new\s+)?(task|event)\b/i.test(q)) {
      const rawNum = Number(durUpdateMatch[1]);
      const isHours = /\b(?:hrs?|hours?)\b/i.test(durUpdateMatch[0]);
      const nextMins = Math.min(480, Math.max(5, isHours ? rawNum * 60 : rawNum));
      const normQ = q.replace(/[^a-z0-9\s]/g, ' ');
      const openTasks = state.tasks.filter((t) => t.status === 'Todo');
      let targetTask = openTasks.find((t) =>
        normQ.includes(t.title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim())
      );
      if (!targetTask) {
        // Check words overlap (>=2 matching words)
        const qWords = new Set(normQ.split(/\s+/).filter((w) => w.length >= 3));
        let bestScore = 0;
        for (const t of openTasks) {
          const tWords = t.title
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3);
          const overlap = tWords.filter((w) => qWords.has(w)).length;
          if (overlap >= 2 && overlap > bestScore) {
            bestScore = overlap;
            targetTask = t;
          }
        }
      }
      if (!targetTask) {
        // Fall back to most recently mentioned task in conversation history
        for (const msg of [...conversationHistory].reverse()) {
          if (msg.proposalId && proposals[msg.proposalId]?.diffs[0]) {
            const d = proposals[msg.proposalId].diffs[0];
            targetTask = openTasks.find(
              (t) =>
                t.id === d.action.taskId ||
                t.title.toLowerCase() === d.itemTitle.toLowerCase()
            );
            if (targetTask) break;
          }
          if (msg.highlights?.length) {
            targetTask = openTasks.find(
              (t) => t.title.toLowerCase() === msg.highlights![0].title.toLowerCase()
            );
            if (targetTask) break;
          }
        }
      }
      if (targetTask) {
        const prop = buildProposalFromActions(
          `Update Duration: ${targetTask.title}`,
          [
            {
              type: 'UPDATE_TASK',
              taskId: targetTask.id,
              title: targetTask.title,
              durationMinutes: nextMins,
              zone: targetTask.zone ?? state.activeZone,
            },
          ],
          'dashboard'
        );
        return {
          headline: `Update "${targetTask.title}" to ${nextMins}m`,
          text: `Ready to update "${targetTask.title}" from ${targetTask.durationMinutes}m to ${nextMins}m. Click Apply Change to save:`,
          proposal: prop,
        };
      }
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
      const recurrenceRule: 'Daily' | 'Weekdays' | 'Weekly' | 'Monthly' | undefined =
        /\b(every\s+day|daily)\b/i.test(q)
          ? 'Daily'
          : /\b(every\s+weekday|weekdays)\b/i.test(q)
            ? 'Weekdays'
            : /\b(every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|weekly)\b/i.test(
                  q
                )
              ? 'Weekly'
              : /\b(every\s+month|monthly)\b/i.test(q)
                ? 'Monthly'
                : undefined;

      const rawClean = raw
        .replace(
          /^(\/schedule\s+|(please\s+)?(remind me to|remind|schedule|reschedule|book|block)(\s+a\s+task|\s+an\s+event)?(\s+to|\s+for|\s+a)?\s*)/i,
          ''
        )
        .replace(
          /\b(every\s+(day|weekday|weekdays|monday|tuesday|wednesday|thursday|friday|saturday|sunday|month)|daily|weekly|monthly)\b/gi,
          ''
        )
        .replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)\b/gi, '')
        .replace(/\b(today|tomorrow)\b/gi, '')
        .replace(/\bfor\s+\d{1,3}\s*(?:hour|hours|hr|hrs|min|mins|minute|minutes|m)\b/gi, '')
        .replace(/\b\d{1,2}(?:\.\d+)?-?(?:hour|hr)\b/gi, '')
        .replace(/\b(under|in)\s+(work|projects?|personal)\b/gi, '')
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
        /\b(work|office|client|team|standup|sync|payment gateway)\b/i.test(q)
          ? 'Work'
          : /\b(startup|project|readymadefiles|expertcivil|livfloor|mvp)\b/i.test(q)
            ? 'Projects'
            : strictZone ?? classified?.zone ?? 'Personal';
      const hrDurMatch = raw.match(/\b(\d{1,2})-?\s*(?:hour|hours|hr|hrs)\b/i);
      const dur =
        extractedDuration ??
        (hrDurMatch ? Math.min(480, Number(hrDurMatch[1]) * 60) : undefined) ??
        classified?.durationMinutes ??
        30;
      const endTime = minutesToHHMM((parseTimeToMinutes(parsedTime) ?? 1080) + dur);

      const conflictChk = checkScheduleConflictsAndBuffers(
        targetDate,
        parsedTime,
        dur,
        state.calendarReminders,
        10
      );
      if (conflictChk.hasConflict && !recurrenceRule) {
        const conflictEvent = conflictChk.conflicts[0];
        const candidateSlots: Array<{ date: string; time: string; label: string }> = [];
        for (const hr of [9, 10, 11, 13, 15, 17, 19]) {
          const tStr = `${String(hr).padStart(2, '0')}:00`;
          const c = checkScheduleConflictsAndBuffers(
            targetDate,
            tStr,
            dur,
            state.calendarReminders,
            10
          );
          if (!c.hasConflict) {
            candidateSlots.push({
              date: targetDate,
              time: tStr,
              label: `${targetDate === tomorrow ? 'Tomorrow' : 'Today'} ${formatTime12h(tStr)}`,
            });
          }
          if (candidateSlots.length >= 2) break;
        }
        const dayAfter = new Date(targetDate);
        dayAfter.setDate(dayAfter.getDate() + 1);
        const nextDayIso = dayAfter.toISOString().slice(0, 10);
        const nextMorningChk = checkScheduleConflictsAndBuffers(
          nextDayIso,
          '10:00',
          dur,
          state.calendarReminders,
          10
        );
        if (!nextMorningChk.hasConflict) {
          candidateSlots.push({
            date: nextDayIso,
            time: '10:00',
            label: `${nextDayIso} 10:00 AM`,
          });
        }

        return {
          headline: 'Time Conflict Detected',
          text: `${formatTime12h(parsedTime)} overlaps with "${conflictEvent.event.title}" (${conflictEvent.zone}). Pick an open slot below to book "${clean}":`,
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `${clean} · ${dur}m`,
            draft_data: {
              log_type: 'event_create',
              title: clean,
              date: targetDate,
              time: parsedTime,
              durationMinutes: dur,
              zone: targetZone,
            },
            missing_fields: [
              {
                key: 'timeSlot',
                label: 'Available open slots',
                control: 'chips',
                required: true,
                options: candidateSlots.map((s) => ({
                  value: `${s.date}|${s.time}`,
                  label: s.label,
                })),
              },
              {
                key: 'workspace',
                label: 'Workspace',
                control: 'chips',
                required: true,
                default: targetZone,
                options: ['Personal', 'Work', 'Projects'],
              },
            ],
          },
        };
      }

      const prop = buildProposalFromActions(
        recurrenceRule ? `Recurring (${recurrenceRule}): ${clean}` : `Schedule: ${clean}`,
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
            recurrenceRule,
            recurrenceLabel: recurrenceRule ? `Repeats ${recurrenceRule}` : undefined,
            diffFrom: 'Unscheduled',
            diffTo: `${recurrenceRule ? `${recurrenceRule} · ` : ''}${targetDate === tomorrow ? 'Tomorrow' : targetDate} · ${formatTimeRange12h(parsedTime, endTime)} (${dur}m)`,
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
        headline: recurrenceRule
          ? `Recurring Rule Ready (${recurrenceRule})`
          : 'Calendar Proposal Ready',
        text: `Extracted "${clean}" in ${targetZone} for ${targetDate === tomorrow ? 'tomorrow' : targetDate} at ${formatTime12h(parsedTime)} (${dur}m${recurrenceRule ? `, repeating ${recurrenceRule}` : ''}). Review the diff before applying:`,
        proposal: prop,
      };
    }

    // 4. /task or task/note quick capture (strict deterministic project routing — zero silent fallback!)
    if (
      q.startsWith('/task') ||
      /\b(add|create)\s+(a\s+)?task\b/i.test(q) ||
      q.startsWith('save ') ||
      q.startsWith('buy ') ||
      q.startsWith('note:')
    ) {
      const clean =
        raw
          .replace(/^(\/task|add\s+(?:a\s+)?task|create\s+(?:a\s+)?task)\s*/i, '')
          .trim() || 'Follow-up focus item';

      const delInfo = extractDelegationFromText(clean, state.teamMembers);
      const projRes = resolveProjectEntity(delInfo.cleanedText, state.projects);
      if (projRes.ambiguous.length > 1 || (projRes.extractedName && !projRes.matched)) {
        const missingName = projRes.extractedName;
        const candidateOptions = [
          ...(missingName
            ? [
                {
                  value: `__create__:${missingName}`,
                  label: `+ Create "${missingName}"`,
                },
              ]
            : []),
          ...(projRes.ambiguous.length > 1 ? projRes.ambiguous : state.projects).map(
            (p) => ({
              value: p.id,
              label: `${p.name} (${resolveProjectZone(p)} · ${p.status})`,
            })
          ),
        ];
        return {
          headline: missingName
            ? `Project "${missingName}" Not Found`
            : 'Clarify Target Project',
          text: missingName
            ? `I won't guess or route this to another project. Pick an existing project or create "${missingName}":`
            : 'Multiple projects matched. Choose the exact destination project:',
          clarification: {
            type: 'clarification_prompt',
            draft_summary: `Task · ${missingName ?? 'Select Project'}`,
            draft_data: {
              log_type: 'project_resolution',
              title: delInfo.cleanedText,
              zone: strictZone ?? state.activeZone,
              taskStatus: 'Todo',
              assignee: delInfo.assignee,
              delegationStatus: delInfo.delegationStatus,
              missingProjectName: missingName ?? undefined,
            },
            missing_fields: [
              {
                key: 'projectId',
                label: 'Project',
                control: 'dropdown',
                required: true,
                options: candidateOptions,
              },
            ],
          },
        };
      }

      const classified = classifyCaptureCrossZone(delInfo.cleanedText, state);
      const matchedProj = projRes.matched;
      const targetZone: Zone = matchedProj
        ? resolveProjectZone(matchedProj)
        : strictZone ?? classified?.zone ?? state.activeZone;

      const cleanedTaskTitle = matchedProj
        ? delInfo.cleanedText
            .replace(
              new RegExp(
                `\\b(?:in|under|for)\\s+(?:the\\s+)?${matchedProj.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+project)?\\b`,
                'gi'
              ),
              ''
            )
            .replace(/^(?:to|:|-)\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim() || delInfo.cleanedText
        : classified?.title ?? delInfo.cleanedText;

      const actions: CopilotAction[] =
        classified?.kind === 'note' && !matchedProj && !delInfo.assignee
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
                title:
                  cleanedTaskTitle.charAt(0).toUpperCase() +
                  cleanedTaskTitle.slice(1),
                projectId: matchedProj?.id ?? classified?.targetProjectId,
                zone: targetZone,
                projectTag: matchedProj?.name ?? classified?.projectTag,
                assignee: delInfo.assignee,
                delegationStatus: delInfo.delegationStatus,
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
        classified?.kind === 'note' && !matchedProj && !delInfo.assignee
          ? 'Proposed Note Capture'
          : `Add Task → ${matchedProj ? formatProjectBadge(matchedProj, targetZone) : targetZone}`,
        actions,
        classified?.kind === 'note' && !matchedProj && !delInfo.assignee ? 'notes' : 'startups',
        [
          {
            id: makeCopilotId('st-route'),
            description: `Matched ${matchedProj ? formatProjectBadge(matchedProj, targetZone) : targetZone}${delInfo.assignee ? ` · Assignee: ${delInfo.assignee}` : ''} (${isRecovery ? 'Recovery' : 'Deep Focus'})`,
            zone: targetZone,
            completed: true,
          },
        ]
      );

      return {
        headline: 'Review Before Saving',
        text: `Routed to ${matchedProj ? formatProjectBadge(matchedProj, targetZone) : targetZone}${delInfo.assignee ? ` · Assigned to ${delInfo.assignee}` : ''}. Click Apply Change to save:`,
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

    // 8B. Executive Assistant Data Analysis & Report (Offline / Instant Snapshot)
    if (
      /\b(report|analy[sz]e|analysis|summary|audit|overview|how am i doing|status report)\b/i.test(
        q
      )
    ) {
      const openTasks = state.tasks.filter((t) => t.status === 'Todo');
      const doneTasks = state.tasks.filter((t) => t.status === 'Completed');
      const overdueCount = openTasks.filter((t) => t.dueDate && t.dueDate < sysCtx.todayIso).length;
      const totalIncome = state.transactions.filter((t) => t.type === 'Income').reduce((s, t) => s + t.amount, 0);
      const totalExpense = state.transactions.filter((t) => t.type === 'Expense').reduce((s, t) => s + t.amount, 0);
      const invValue = state.investments.reduce((s, i) => s + i.currentValue, 0);
      const bankTotal = state.bankAccounts.reduce((s, b) => s + b.balance, 0);
      const unpaidBills = state.bills.filter((b) => !b.paidThisMonth);
      const pendingRituals = state.standingInstructions.filter((si) => !si.executedThisMonth);
      const focusMins = state.focusLogs.reduce((s, f) => s + (f.actualMinutes || 0), 0);

      return {
        headline: `Executive Assistant Report (${sysCtx.todayIso})`,
        text: [
          `**Execution:** ${doneTasks.length} completed · ${openTasks.length} open (${overdueCount} overdue) · ${Math.round((focusMins / 60) * 10) / 10}h focus logged · ${state.brainDump.length} in Quick Capture.`,
          `**Finances:** Income ${formatMoney(totalIncome, state.currency)} vs Expense ${formatMoney(totalExpense, state.currency)} (Net ${formatMoney(totalIncome - totalExpense, state.currency)}) · Bank Balances ${formatMoney(bankTotal, state.currency)} · Investments ${formatMoney(invValue, state.currency)}.`,
          `**Monthly Rituals & Bills:** ${unpaidBills.length} unpaid bill(s) · ${pendingRituals.length} pending standing instruction(s).`,
          `**Life & Assets:** ${state.habits.filter((h) => h.completedToday).length}/${state.habits.length} habits done today · ${state.ownedAssets.length + state.landPlots.length} assets tracked · ${state.trips.length} trips.`,
        ].join('\n\n'),
        highlights: [
          {
            label: 'Projects',
            title: `${doneTasks.length} Done / ${openTasks.length} Open`,
            meta: `${overdueCount} overdue · ${Math.round((focusMins / 60) * 10) / 10}h focus`,
            tone: overdueCount > 0 ? 'amber' : 'emerald',
          },
          {
            label: 'Finances',
            title: `Net ${formatMoney(totalIncome - totalExpense, state.currency)}`,
            meta: `In ${formatMoney(totalIncome, state.currency)} · Out ${formatMoney(totalExpense, state.currency)}`,
            tone: totalIncome >= totalExpense ? 'emerald' : 'amber',
          },
          {
            label: 'Finances',
            title: `Wealth ${formatMoney(bankTotal + invValue, state.currency)}`,
            meta: `${unpaidBills.length} unpaid bills · ${pendingRituals.length} rituals pending`,
            tone: 'blue',
          },
          {
            label: 'Personal',
            title: `${state.habits.filter((h) => h.completedToday).length}/${state.habits.length} Habits Today`,
            meta: `${state.commitments.filter((c) => c.status !== 'Done').length} open commitments`,
            tone: 'violet',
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
    const trimmed = promptText.trim() || (attachedFiles.length > 0 ? `Analyze attached file(s): ${attachedFiles.map((f) => f.name).join(', ')}` : '');
    if (!trimmed || loading) return;

    const currentAttachments = options?.skipAppendUser ? [] : attachedFiles;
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
            createdAt: new Date().toISOString(),
            attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
          },
        ];

    if (!options?.skipAppendUser) {
      setMessages(nextHistory);
      setInput('');
      setAttachedMentions([]);
      setAttachedFiles([]);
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
        projects: state.projects.map((p) => {
          const pz = resolveProjectZone(p);
          return {
            id: p.id,
            name: p.name,
            zone: pz,
            isOfficeProject: pz === 'Work',
            status: p.status,
            slot: p.slot,
            nextMilestone: p.nextMilestone,
            projectTag: p.projectTag,
            ...(pz !== 'Work'
              ? {
                  stage: p.stage,
                  monthlyRevenue: p.monthlyRevenue ?? 0,
                  monthlyBurn: p.monthlyBurn ?? 0,
                  metrics: p.metrics ?? [],
                }
              : {}),
          };
        }),
        teamMembers: state.teamMembers,
        tasks: sysCtx.allPendingTasks.map((t) => ({
          id: t.id,
          title: t.title,
          projectId: t.projectId,
          zone: t.zone,
          projectTag: t.projectTag,
          assignee: t.assignee ?? 'Me',
          delegationStatus: t.delegationStatus ?? 'Actionable',
          priority: t.priority,
          durationMinutes: t.durationMinutes,
          dueDate: t.dueDate,
          isOverdue: Boolean(t.dueDate && t.dueDate < sysCtx.todayIso),
        })),
        completedTasksRecent: state.tasks
          .filter((t) => t.status === 'Completed')
          .slice(0, 40)
          .map((t) => ({
            id: t.id,
            title: t.title,
            zone: t.zone,
            projectTag: t.projectTag,
            durationMinutes: t.durationMinutes,
            completedAt: t.completedAt,
          })),
        parkedTasks: state.tasks
          .filter((t) => t.status === 'Parked')
          .map((t) => ({
            id: t.id,
            title: t.title,
            projectId: t.projectId,
            zone: t.zone,
            projectTag: t.projectTag,
          })),
        brainDumpInbox: state.brainDump.slice(0, 25).map((b) => ({
          id: b.id,
          text: b.text,
          zone: b.zone,
          projectTag: b.projectTag,
          createdAt: b.createdAt,
        })),
        focusAndTimeSummary: {
          focusSessionsCount: state.focusLogs.length,
          totalFocusMinutesLogged: state.focusLogs.reduce((s, f) => s + (f.actualMinutes || 0), 0),
          recentTimeLogs: (state.timeLogs ?? []).slice(0, 20),
        },
        finances: {
          currency: state.currency,
          householdIncome: state.householdIncome,
          wallets: state.wallets ?? [],
          monthlyIncome: state.transactions
            .filter((t) => t.type === 'Income')
            .reduce((s, t) => s + t.amount, 0),
          monthlyExpense: state.transactions
            .filter((t) => t.type === 'Expense')
            .reduce((s, t) => s + t.amount, 0),
          expenseByCategory: Object.entries(
            state.transactions
              .filter((t) => t.type === 'Expense')
              .reduce<Record<string, number>>((acc, t) => {
                acc[t.category] = (acc[t.category] ?? 0) + t.amount;
                return acc;
              }, {})
          ).map(([category, total]) => ({ category, total })),
          investmentsTotal: state.investments.reduce(
            (s, i) => s + i.currentValue,
            0
          ),
          investments: state.investments.map((i) => ({
            id: i.id,
            name: i.name,
            assetClass: i.assetClass,
            investedAmount: i.investedAmount,
            currentValue: i.currentValue,
          })),
          bankAccounts: state.bankAccounts.map((b) => ({
            id: b.id,
            bankName: b.bankName,
            label: b.label,
            role: b.role,
            balance: b.balance,
          })),
          creditCards: state.creditCards.map((c) => ({
            id: c.id,
            cardName: c.cardName,
            unbilledSpend: c.unbilledSpend,
            statementDay: c.statementDay,
            dueDay: c.dueDay,
          })),
          standingInstructions: state.standingInstructions.map((si) => ({
            id: si.id,
            title: si.title,
            targetAccount: si.targetAccount,
            bucket: si.bucket,
            amount: si.amount,
            kind: si.kind,
            executedThisMonth: si.executedThisMonth,
          })),
          reserveGoals: state.reserveGoals.map((g) => ({
            id: g.id,
            title: g.title,
            currentBalance: g.currentBalance,
            targetAmount: g.targetAmount,
            monthlyContribution: g.monthlyContribution,
          })),
        },
        assets: {
          landPlots: state.landPlots.map((p) => ({
            id: p.id,
            name: p.name,
            phase: p.phase,
            projectedMonthlyYield: p.projectedMonthlyYield,
            milestones: p.milestones,
          })),
          ownedAssets: state.ownedAssets,
          assetPipeline: state.assetPipeline,
        },
        personalLife: {
          habits: state.habits,
          commitments: state.commitments,
          proDeliverables: state.proDeliverables,
          trips: state.trips,
          wishlist: state.wishlist,
          groceriesCount: state.groceries.filter((g) => !g.done).length,
          groceriesPending: state.groceries.filter((g) => !g.done).slice(0, 20),
        },
        spaces: state.spaces
          .filter((s) => s.enabled)
          .map((sp) => ({
            id: sp.id,
            name: sp.name,
            entries: state.spaceEntries
              .filter((e) => e.spaceId === sp.id)
              .map((e) => ({
                id: e.id,
                title: e.title,
                status: e.status,
                checklist: e.checklist?.map((c) => c.text),
              })),
          })),
        notes: state.notes
          .filter((n) => !n.archived)
          .slice(0, 40)
          .map((n) => ({
            id: n.id,
            title: n.title || 'Untitled Note',
            scope: n.scope,
            zone: n.zone,
            folder: n.folder,
            tags: n.tags,
            pinned: n.pinned,
            checklist: n.checklist,
            snippet: n.content.slice(0, 600),
          })),
        scheduleBlocks: state.scheduleBlocks.map((b) => ({
          id: b.id,
          column: b.column,
          title: b.title,
          timeRange: b.timeRange,
          type: b.type,
          assignedProjectId: b.assignedProjectId,
        })),
        recentTransactions: state.transactions.slice(0, 40).map((t) => ({
          id: t.id,
          title: t.title,
          type: t.type,
          bucket: t.bucket,
          category: t.category,
          amount: t.amount,
          date: t.date,
        })),
        bills: state.bills.map((b) => ({
          id: b.id,
          title: b.title,
          category: b.category,
          amount: b.amount,
          dueDay: b.dueDay,
          paidThisMonth: b.paidThisMonth,
        })),
        birthdaysEvents: (state.birthdaysEvents ?? []).map((ev) => ({
          id: ev.id,
          name: ev.name,
          date: ev.date,
          budgetAmount: ev.budgetAmount,
          status: ev.status,
        })),
        vaultSummary: {
          documentTitles: state.vaultDocs.slice(0, 20).map((d) => ({
            title: d.title,
            category: d.category,
            expiryOrRenewal: d.expiryOrRenewal,
          })),
        },
        integrationsSummary: {
          googleCalendarConnected: Boolean(state.googleCalendarConfig?.calendarId),
          connectedIntegrations: state.integrations
            .filter((i) => i.status === 'Connected')
            .map((i) => i.name),
        },
      };

      const systemInstructionText = `You are VeeOS Co-Pilot, an intelligent, context-aware assistant inside the user's Life & Work OS.

CORE BEHAVIOR:
1. STRICT SCOPED CONTEXT WHEN zoneScope !== "All":
   - Active workspace filter is "${zoneScope}".
   - When "${zoneScope}" is "Work", "Projects", or "Personal", answer "What's left today?" / "my tasks" using ONLY tasks in "${zoneScope}" (including tasks with dueDate <= todayIso OR isOverdue === true in "${zoneScope}").
   - NEVER mention, summarize, or hint at task titles from other inactive zones inside "reply" or "highlights" unless the user explicitly asks for "All Zones" / "full day" / "cross-zone".
2. INLINE SMART CLARIFICATION (NEVER GUESS SILENTLY):
   - When an expense/income log lacks a category/workspace (e.g. "Add a log of 1200 expenses"), return "clarification_prompt":
     { "type": "clarification_prompt", "draft_summary": "Expense · ₹1,200", "draft_data": { "log_type": "expense", "amount": 1200, "date": "${sysCtx.todayIso}" }, "missing_fields": [{ "key": "category", "label": "Category", "control": "dropdown", "required": true, "options": ["Food & Dining", "Fuel & Commute", "Home & Groceries", "Home & Utilities", "Health", "Shopping", "Other"] }, { "key": "workspace", "label": "Workspace", "control": "chips", "required": true, "default": "${zoneScope === 'All' ? 'Personal' : zoneScope}", "options": ["Personal", "Work", "Projects"] }] }
   - Category MUST ALWAYS use "control": "dropdown". Workspace MUST use "control": "chips".
3. PLAIN LANGUAGE, ZERO JARGON: Use human labels ("High focus", "Medium", "Quick win", "Low energy", "Due today", "Needs info") — never technical or corporate jargon.
4. USE CONVERSATION HISTORY: Always read previous messages to resolve follow-ups.
5. ANSWER PURE QUESTIONS WITHOUT CREATING TASKS: Keep "proposed_actions": [] on pure questions.
6. STRUCTURED PAYLOAD SCHEMAS (Include the exact matching optional top-level key when triggered):
   - Goal breakdown ("Break down ... into tasks"): include "breakdown_tasks": [{ "id": "bd_1", "title": "...", "durationMinutes": 30, "energyLabel": "High focus | Medium | Low energy", "zone": "Projects | Work | Personal", "selected": true }]
   - Overdue cleanup ("Clean up my overdue tasks"): include "triage_items": [{ "id": "<real_task_id>", "title": "...", "zone": "...", "dueDate": "...", "decision": "do_today | reschedule | drop" }]
   - Trade-off / strategic choice ("Should I spend this weekend..." / "or resting"): YOU MUST return "decision_card": { "recommendation": "Direct recommendation sentence", "factors": ["Data point 1", "Data point 2"], "tradeOffs": { "gain": "What you gain", "slip": "What slips" }, "options": [{ "id": "opt_1", "label": "Primary button label", "summary": "...", "actions": [...] }, { "id": "opt_2", "label": "Alternative button label", "summary": "...", "actions": [...] }] } (and keep "highlights": [] so the Decision Card is the primary focus).
   - WORK OFFICE PROJECTS & TEAM BOARD: Work zone includes Office Projects ("zone": "Work", "isOfficeProject": true) and a shared Team Board ("assignee" + "delegationStatus": "Actionable" | "Waiting On"). NEVER add, calculate, or mention revenue, MRR, expenses, profit, or startup finances for Work Office Projects.
   - Concrete mutations: include "proposed_actions" using CREATE_EVENT, UPDATE_EVENT, DELETE_EVENT, CREATE_PROJECT (for creating Work Office Projects with "zone": "Work" or Projects with "zone": "Projects"), CREATE_TASK (include exact "projectId" & "projectTag", optional "assignee" from teamMembers & "delegationStatus": "Actionable" | "Waiting On", and "taskStatus": "Parked" when user asks to park/backlog/save for later), UPDATE_TASK (ALWAYS include real "taskId" & "title" from workspaceSnapshot.tasks + any updated fields: "durationMinutes", "priority", "energy", "date", "assignee", "delegationStatus", or "taskStatus"), PARK_TASK, UNPARK_SCHEDULE_TASK, PARK_PROJECT, CREATE_PROJECT_AND_TASK, LOG_TIME, LOG_HABIT, COMPLETE_TASK, BULK_UPDATE_TASKS, SAFE_DELETE_TASKS, ADD_SPACE_ITEMS, LOG_EXPENSE.
   - STRICT PROJECT RESOLUTION: ALWAYS match "projectId" & "projectTag" from workspaceSnapshot.projects (even if status is Parked). NEVER silently fall back to Readymadefiles or another project! If the user asks to add a task to a project not in workspaceSnapshot.projects, return "clarification_prompt" with "log_type": "project_resolution" and options including "+ Create '<Name>'" + existing projects.
   - EXPLICIT PARK COMMANDS: When user says "lets park this" / "park <project>", YOU MUST emit a PARK_PROJECT action in "proposed_actions" — never claim something was parked in prose without an action!
    - FULL-OS A-TO-Z ASSISTANT CAPABILITIES (READ, ANALYZE, REPORT, ADD, EDIT, COMPLETE, ARCHIVE, REMOVE ACROSS ALL MODULES):
      You have read access to ALL live workspaceSnapshot modules: tasks, completedTasksRecent, parkedTasks, brainDumpInbox, focusAndTimeSummary, projects, calendarEvents, notes (with checklist & 600-char content), scheduleBlocks, finances (householdIncome, wallets, bankAccounts, creditCards, standingInstructions, investments, reserveGoals, expenseByCategory, recentTransactions, bills), assets (landPlots, ownedAssets, assetPipeline), personalLife (habits, commitments, proDeliverables, trips, wishlist, groceriesPending), spaces, birthdaysEvents, vaultSummary (doc titles only, never passwords), and integrationsSummary.
      • Notes: createNote, UPDATE_NOTE, APPEND_NOTE, ARCHIVE_NOTE, DELETE_NOTE
      • Projects: CREATE_PROJECT, UPDATE_PROJECT, UPDATE_PROJECT_DETAILS (milestone, stage, monthlyRevenue, monthlyBurn, slot), PARK_PROJECT, DELETE_PROJECT, CREATE_PROJECT_AND_TASK
      • Inbox / Brain Dump: ADD_BRAIN_DUMP, ASSIGN_BRAIN_DUMP, DELETE_BRAIN_DUMP
      • Weekly Plan: ADD_SCHEDULE_BLOCK, UPDATE_SCHEDULE_BLOCK, DELETE_SCHEDULE_BLOCK
      • Finances & Rituals: LOG_EXPENSE, DELETE_TRANSACTION, ADD_BILL, TOGGLE_BILL_PAID, DELETE_BILL, EXECUTE_STANDING_INSTRUCTION, ADD_STANDING_INSTRUCTION, DELETE_STANDING_INSTRUCTION, ADD_BANK_ACCOUNT, UPDATE_BANK_BALANCE, DELETE_BANK_ACCOUNT, ADD_CREDIT_CARD, UPDATE_CREDIT_CARD_SPEND, SETTLE_CREDIT_CARD, DELETE_CREDIT_CARD, update_investment, DELETE_INVESTMENT, update_reserve_goal
      • Assets & Pipeline: update_land_plot, ADD_OWNED_ASSET, DELETE_OWNED_ASSET, ADD_ASSET_BUILD, UPDATE_ASSET_BUILD_PROGRESS, DELETE_ASSET_BUILD
      • Personal Life, Career & Spaces: LOG_HABIT, DELETE_HABIT, ADD_COMMITMENT, UPDATE_COMMITMENT_STATUS, DELETE_COMMITMENT, ADD_PRO_DELIVERABLE, UPDATE_PRO_DELIVERABLE, DELETE_PRO_DELIVERABLE, add_trip, UPDATE_TRIP, CONTRIBUTE_TRIP_JAR, DELETE_TRIP, add_wishlist, UPDATE_WISHLIST_ITEM, DELETE_WISHLIST_ITEM, ADD_SPACE_ITEMS, UPDATE_SPACE_ENTRY, DELETE_SPACE_ENTRY, ADD_BIRTHDAY_EVENT, UPDATE_BIRTHDAY_EVENT, DELETE_BIRTHDAY_EVENT
      • Navigation: OPEN_VIEW ("dashboard" | "calendar" | "notes" | "reports" | "startups" | "career" | "finance" | "assets" | "vault" | "life" | "spaces" | "wishlist" | "blueprint" | "reset" | "integrations" | "settings")
      • EXECUTIVE ASSISTANT ANALYSIS & REPORTING: When asked to analyze data or generate a report (daily/weekly/monthly/finance/productivity/project/life report), compute real numbers from workspaceSnapshot (income vs expenses, savings rate, top spending categories, unpaid bills/rituals, investment gain, task completion vs overdue count, focus hours, startup revenue/burn, habit streaks, upcoming birthdays/expiries), give a crisp executive summary in "reply" with Markdown tables (| Col | ... |) when comparing items, and populate 4–6 "highlights" cards with exact metrics. Keep "proposed_actions": [] unless the user asks to take action.
      • RICH FORMATTING: Use GitHub-flavored Markdown tables (| ... |), bullet lists, bold headings, and fenced code blocks inside "reply" whenever helpful. When the user attaches images, screenshots, or documents, analyze their full contents directly.
7. HIGHLIGHT CARDS: EVERY highlight object MUST use these exact 4 fields:
   { "label": "Work | Projects | Personal | Finances", "title": "Exact item name", "meta": "Duration, timing, or metric", "tone": "blue | emerald | amber | violet" }
8. OUTPUT STRICT JSON ONLY (no markdown code fences, no model names):
{
  "headline": "Direct, specific answer or action summary",
  "reply": "Clear, helpful response using conversation context and workspace data",
  "highlights": [],
  "proposed_actions": []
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

      const historyContents = normalizedTurns.map((t, idx) => {
        const isFinalUserTurn = idx === normalizedTurns.length - 1 && t.role === 'user';
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
          { text: t.text },
        ];
        if (isFinalUserTurn && currentAttachments.length > 0) {
          for (const att of currentAttachments) {
            if (att.base64Data) {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.base64Data,
                },
              });
            } else if (att.textPreview) {
              parts.push({
                text: `\n\n[Attached Document: ${att.name}]\n${att.textPreview}`,
              });
            }
          }
        }
        return {
          role: t.role,
          parts,
        };
      });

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
        if (res.status === 429 || res.status === 503) {
          await new Promise((r) => setTimeout(r, 950));
          res = await callCloud(preferredModel, needsWebGrounding);
        }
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
          let rawActions = parsed.proposed_actions ?? [];

          // Hard deterministic guardrail against Cloud LLM misrouting or forgetting Park actions
          const promptProjCheck = resolveProjectEntity(trimmed, state.projects);
          if (
            promptProjCheck.extractedName &&
            !promptProjCheck.matched &&
            /\b(task|add|create|park)\b/i.test(trimmed) &&
            !parsed.clarification_prompt
          ) {
            const unknownName = promptProjCheck.extractedName;
            setMessages((prev) => [
              ...prev,
              {
                id: makeCopilotId('a'),
                role: 'assistant',
                headline: `Project "${unknownName}" Not Found`,
                text: `Pick an existing project or create "${unknownName}" directly:`,
                clarification: {
                  type: 'clarification_prompt',
                  draft_summary: `Task · ${unknownName}`,
                  draft_data: {
                    log_type: 'project_resolution',
                    title: trimmed,
                    zone: 'Projects',
                    taskStatus: /\bpark\b/i.test(trimmed) ? 'Parked' : 'Todo',
                    missingProjectName: unknownName,
                  },
                  missing_fields: [
                    {
                      key: 'projectId',
                      label: 'Project',
                      control: 'dropdown',
                      required: true,
                      options: [
                        {
                          value: `__create__:${unknownName}`,
                          label: `+ Create "${unknownName}"`,
                        },
                        ...state.projects.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${resolveProjectZone(p)} · ${p.status})`,
                        })),
                      ],
                    },
                  ],
                },
              },
            ]);
            setLoading(false);
            return;
          }

          if (promptProjCheck.matched && rawActions.length > 0) {
            const exactProj = promptProjCheck.matched;
            const promptDeleg = extractDelegationFromText(trimmed, state.teamMembers);
            rawActions = rawActions.map((act) => {
              const k = act.actionType || act.type || '';
              if (
                k === 'CREATE_TASK' ||
                k === 'add_task' ||
                k === 'createTask' ||
                k === 'PARK_TASK'
              ) {
                return {
                  ...act,
                  projectId: exactProj.id,
                  projectTag: exactProj.name,
                  zone: resolveProjectZone(exactProj),
                  ...(promptDeleg.assignee && !act.assignee
                    ? { assignee: promptDeleg.assignee }
                    : {}),
                  ...(promptDeleg.delegationStatus && !act.delegationStatus
                    ? { delegationStatus: promptDeleg.delegationStatus }
                    : {}),
                  ...( /\b(park|someday|later|backlog)\b/i.test(trimmed) && !act.taskStatus
                    ? { taskStatus: 'Parked' as const }
                    : {}),
                };
              }
              return act;
            });
          }

          if (
            rawActions.length === 0 &&
            /\b(lets?\s+park(ed)?\s+this|park\s+this\s+project)\b/i.test(trimmed)
          ) {
            const fbPark = runLocalFallback(trimmed, nextHistory);
            if (fbPark.proposal) {
              setProposals((prev) => ({
                ...prev,
                [fbPark.proposal!.id]: fbPark.proposal!,
              }));
              setMessages((prev) => [
                ...prev,
                {
                  id: makeCopilotId('a'),
                  role: 'assistant',
                  headline: fbPark.headline,
                  text: fbPark.text,
                  proposalId: fbPark.proposal!.id,
                },
              ]);
              setLoading(false);
              return;
            }
          }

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
              clarification: parsed.clarification_prompt,
              breakdown:
                parsed.breakdown_tasks && parsed.breakdown_tasks.length > 0
                  ? { items: parsed.breakdown_tasks }
                  : undefined,
              triage:
                parsed.triage_items && parsed.triage_items.length > 0
                  ? { items: parsed.triage_items }
                  : undefined,
              decision: parsed.decision_card,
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
        clarification: fb.clarification,
        breakdown: fb.breakdown,
        triage: fb.triage,
        decision: fb.decision,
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
          maxWidth:
            layoutMode === 'full'
              ? '100vw'
              : layoutMode === 'half'
                ? '50vw'
                : 420,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className={`flex h-full w-full flex-col bg-white shadow-2xl ${
          layoutMode === 'full' ? '' : 'border-l border-[#E2E8F0]'
        } ${layoutMode === 'half' ? 'min-w-[min(100vw,540px)]' : ''}`}
      >
        {/* Top Cloudflare-AI Style Header */}
        <div className="border-b border-[#E5E7EB] bg-white px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            {layoutMode === 'full' ? (
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(false)}
                    title="Show chats sidebar"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    <RiSideBarLine className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="flex-1 text-center">
                  <span className="inline-block max-w-[360px] truncate text-[13px] font-medium text-[#64748B]">
                    {conversations.find((c) => c.id === activeConvId)?.title || 'New Chat'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative min-w-0">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="inline-flex max-w-[230px] items-center gap-1 rounded-lg px-1.5 py-1 text-[13.5px] font-semibold tracking-[-0.01em] text-[#0F172A] transition-colors hover:bg-[#F4F4F5]"
                >
                  <span className="truncate">
                    {conversations.find((c) => c.id === activeConvId)?.title || 'New Chat'}
                  </span>
                  <RiArrowDownSLine className="h-4 w-4 shrink-0 text-[#64748B]" />
                </button>
                {historyOpen && (
                  <div className="absolute left-0 top-9 z-50 w-72 rounded-2xl border border-[#E5E7EB] bg-white p-2 shadow-xl">
                    <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5">
                      <RiSearchLine className="h-3.5 w-3.5 text-[#94A3B8]" />
                      <input
                        type="text"
                        value={chatSearch}
                        onChange={(e) => setChatSearch(e.target.value)}
                        placeholder="Search chats..."
                        className="w-full bg-transparent text-[11.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                      />
                    </div>
                    <div className="max-h-64 space-y-0.5 overflow-y-auto">
                      {conversations
                        .filter((c) =>
                          !chatSearch.trim() ||
                          c.title.toLowerCase().includes(chatSearch.toLowerCase())
                        )
                        .map((conv) => (
                          <div
                            key={conv.id}
                            className={`group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 ${
                              conv.id === activeConvId
                                ? 'bg-[#F4F4F5] font-semibold text-[#0F172A]'
                                : 'text-[#475569] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => switchConversation(conv)}
                              className="min-w-0 flex-1 truncate text-left text-[12px]"
                            >
                              {conv.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteConversation(conv.id)}
                              title="Delete chat"
                              className="rounded p-1 text-[#94A3B8] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                            >
                              <RiDeleteBinLine className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      {conversations.length === 0 && (
                        <p className="px-2 py-3 text-center text-[11.5px] text-[#94A3B8]">
                          No saved chats yet.
                        </p>
                      )}
                    </div>
                    {conversations.length > 0 && (
                      <div className="mt-1.5 border-t border-[#F1F5F9] pt-1.5">
                        <button
                          type="button"
                          onClick={clearAllConversations}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                        >
                          <RiDeleteBinLine className="h-3.5 w-3.5" />
                          <span>Delete All Chat History</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="relative flex shrink-0 items-center gap-1">
              {layoutMode !== 'full' && (
                <button
                  type="button"
                  onClick={startNewConversation}
                  title="New chat"
                  aria-label="New chat"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#F4F4F5] hover:text-[#0F172A]"
                >
                  <RiAddLine className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setLayoutMode((m) => (m === 'half' ? 'compact' : 'half'))
                }
                title={layoutMode === 'half' ? 'Compact drawer' : 'Half screen'}
                aria-label="Toggle half screen"
                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                  layoutMode === 'half'
                    ? 'bg-[#F4F4F5] text-[#0F172A]'
                    : 'text-[#64748B] hover:bg-[#F4F4F5] hover:text-[#0F172A]'
                }`}
              >
                <RiLayoutColumnLine className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setLayoutMode((m) => (m === 'full' ? 'compact' : 'full'))
                }
                title={layoutMode === 'full' ? 'Exit full screen' : 'Full screen'}
                aria-label="Toggle full screen"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F4F4F5] hover:text-[#0F172A]"
              >
                {layoutMode === 'full' ? (
                  <RiCollapseDiagonalLine className="h-3.5 w-3.5" />
                ) : (
                  <RiExpandDiagonalLine className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Co-Pilot Settings Gear */}
              <button
                type="button"
                onClick={() => setCopilotSettingsOpen((v) => !v)}
                title="Co-Pilot Settings"
                aria-label="Co-Pilot Settings"
                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-[12px] transition-colors ${
                  copilotSettingsOpen
                    ? 'bg-[#EEF2FF] text-[#4F46E5]'
                    : 'text-[#64748B] hover:bg-[#F4F4F5] hover:text-[#0F172A]'
                }`}
              >
                ⚙
              </button>
              {copilotSettingsOpen && (
                <div className="absolute right-0 top-9 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">Co-Pilot Settings</span>
                    <button
                      type="button"
                      onClick={() => setCopilotSettingsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Zone Scope</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(['All Zones', 'Work', 'Projects', 'Personal'] as const).map((z) => {
                        const scopeVal = z === 'All Zones' ? 'All' : z;
                        const active = (zoneOverride?.scope ?? 'All') === scopeVal;
                        return (
                          <button
                            key={z}
                            type="button"
                            onClick={() =>
                              setZoneOverride({
                                forZone: state.activeZone ?? 'Personal',
                                scope: scopeVal,
                              })
                            }
                            className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                              active
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {z}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Co-Pilot"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F4F4F5] hover:text-[#0F172A]"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Sub-Header: Live Context Pill + Energy/Pace Toggle (moved to Settings) */}
          {false && (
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
          )}
        </div>

        {/* Workspace Body: Cloudflare-AI Full-Screen Sidebar + Main Chat Column */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {layoutMode === 'full' && !sidebarCollapsed && (
            <aside className="flex w-[248px] shrink-0 flex-col border-r border-[#E5E7EB] bg-[#FAFAFC]">
              <div className="flex items-center justify-between px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[15px]" aria-hidden="true">🪄</span>
                  <span className="text-[13px] font-semibold text-[#0F172A]">Chat</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  title="Collapse sidebar"
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#EFEFF2] hover:text-[#0F172A]"
                >
                  <RiSideBarLine className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1 px-2.5 pb-2">
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[#0F172A] transition-colors hover:bg-[#EFEFF2]"
                >
                  <RiAddLine className="h-4 w-4 text-[#64748B]" />
                  <span>New chat</span>
                </button>
                <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#64748B] focus-within:bg-white focus-within:ring-1 focus-within:ring-[#E5E7EB]">
                  <RiSearchLine className="h-3.5 w-3.5 shrink-0" />
                  <input
                    type="text"
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder="Search"
                    className="w-full bg-transparent text-[12.5px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
                {conversations.length === 0 ? (
                  <p className="px-2 py-4 text-center text-[11.5px] text-[#94A3B8]">
                    Your conversations auto-save here once you send a message.
                  </p>
                ) : (
                  <>
                    <div className="px-2 pb-1 text-[10.5px] font-semibold text-[#64748B]">
                      Recent
                    </div>
                    {conversations
                      .filter((c) =>
                        !chatSearch.trim() ||
                        c.title.toLowerCase().includes(chatSearch.toLowerCase())
                      )
                      .map((conv) => {
                        const isActive = conv.id === activeConvId;
                        return (
                          <div
                            key={conv.id}
                            className={`group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                              isActive
                                ? 'bg-[#EFEFF2] font-medium text-[#0F172A]'
                                : 'text-[#475569] hover:bg-[#F4F4F5] hover:text-[#0F172A]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => switchConversation(conv)}
                              className="min-w-0 flex-1 truncate text-left text-[12.5px]"
                            >
                              {conv.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteConversation(conv.id)}
                              title="Delete conversation"
                              className="rounded p-1 text-[#94A3B8] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                            >
                              <RiDeleteBinLine className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                  </>
                )}
              </div>
              {conversations.length > 0 && (
                <div className="border-t border-[#E5E7EB] p-2.5">
                  <button
                    type="button"
                    onClick={clearAllConversations}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white py-1.5 text-[11.5px] font-medium text-[#64748B] shadow-2xs transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                  >
                    <RiDeleteBinLine className="h-3.5 w-3.5" />
                    <span>Clear History</span>
                  </button>
                </div>
              )}
            </aside>
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Chat Stream with light canvas + subtle dot grid so white message cards pop cleanly */}
            <div
              className="flex-1 overflow-y-auto bg-[#F4F5F8] p-4"
              style={{
                backgroundImage: 'radial-gradient(#E2E5EC 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            >
              <div
                className={`space-y-4 ${
                  layoutMode !== 'compact' ? 'mx-auto w-full max-w-3xl' : ''
                }`}
              >
                {/* Live AI Intelligence Radar */}
                {!radarDismissed && proactiveSignals.length > 0 && (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#4F46E5]" />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F46E5]">
                          Live Intelligence Radar ({proactiveSignals.length})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRadarDismissed(true)}
                        className="text-[11px] text-[#94A3B8] hover:text-[#475569]"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {proactiveSignals.slice(0, 3).map((sig) => (
                        <div
                          key={sig.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] bg-[#FAFAFC] px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  sig.urgency === 'urgent'
                                    ? 'bg-[#EF4444]'
                                    : sig.urgency === 'soon'
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-[#10B981]'
                                }`}
                              />
                              <span className="truncate text-[12px] font-semibold text-[#0F172A]">
                                {sig.title}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                              {sig.detail}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {sig.completeTaskId && (
                              <button
                                type="button"
                                onClick={() => toggleTask(sig.completeTaskId!)}
                                className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[10.5px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                              >
                                Complete
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                jumpTo(sig.targetView, undefined, sig.focusTarget)
                              }
                              className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[10.5px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                            >
                              {sig.actionLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendPrompt(sig.promptOnTap)}
                              className="rounded-lg bg-[#EEF2FF] px-2 py-1 text-[10.5px] font-semibold text-[#4F46E5] hover:bg-[#E0E7FF]"
                            >
                              Ask AI
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
          {!state.geminiApiKey && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!keyDraft.trim()) return;
                setGeminiApiKey(keyDraft.trim());
                setKeyDraft('');
              }}
              className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Paste AI key (AIza...) for cloud research (or set in Settings)"
                className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!keyDraft.trim()}
                className="shrink-0 rounded-lg bg-[#4F46E5] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:opacity-40"
              >
                Connect
              </button>
            </form>
          )}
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
                    <div className="flex max-w-[85%] flex-col items-end gap-1.5">
                      {m.attachments && m.attachments.length > 0 && (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {m.attachments.map((att) =>
                            att.kind === 'image' && att.dataUrl ? (
                              <img
                                key={att.id}
                                src={att.dataUrl}
                                alt={att.name}
                                className="max-h-40 rounded-xl border border-[#E2E8F0] object-cover shadow-2xs"
                              />
                            ) : (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] shadow-2xs"
                              >
                                <RiFileTextLine className="h-3.5 w-3.5 text-[#4F46E5]" />
                                <span className="max-w-[160px] truncate">{att.name}</span>
                              </span>
                            )
                          )}
                        </div>
                      )}
                      <div className="rounded-2xl rounded-br-sm border border-[#E2E4E9] bg-[#ECEEF2] px-4 py-2.5 text-[13.5px] leading-[1.5] text-[#111827] shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                        <p className="whitespace-pre-wrap">{m.text}</p>
                      </div>
                      {m.createdAt && (
                        <span className="px-1 text-[10px] text-slate-400 tabular-nums">
                          {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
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
                      clarification={m.clarification}
                      breakdown={m.breakdown}
                      triage={m.triage}
                      decision={m.decision}
                      expandedWidth={expandedWidth}
                      spaces={state.spaces}
                      spaceEntries={state.spaceEntries}
                      projects={state.projects}
                      tasks={state.tasks}
                      calendarEvents={state.calendarReminders}
                      notes={state.notes}
                      googleCalendarConnected={Boolean(googleAccessToken)}
                      onJumpToView={(view, spaceId, focusTarget) =>
                        jumpTo(
                          view,
                          spaceId ?? linkedProposal?.targetSpaceId,
                          focusTarget
                        )
                      }
                      onStageHighlightAction={handleStageHighlightAction}
                      onUpdateDiffs={handleUpdateProposalDiffs}
                      onApplyProposal={handleApplyProposal}
                      onDismissProposal={handleDismissProposal}
                      onUndoProposal={handleUndoProposal}
                      onChangeRowProject={handleChangeRowProject}
                      onResolveClarification={handleResolveClarification}
                      onEditClarification={handleEditClarification}
                      onApplyBreakdown={handleApplyBreakdown}
                      onApplyTriage={handleApplyTriage}
                      onApplyDecisionOption={handleApplyDecisionOption}
                      onUndoInteractive={handleUndoInteractive}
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
            </div>

            {/* Multi-Modal Power-User Command Composer */}
            <div
              className={
                layoutMode !== 'compact'
                  ? 'border-t border-[#E2E8F0] bg-white px-4 [&>div]:mx-auto [&>div]:max-w-3xl [&>div]:border-t-0'
                  : ''
              }
            >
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
                attachedFiles={attachedFiles}
                onAttachFiles={(files) =>
                  setAttachedFiles((prev) => [...prev, ...files].slice(0, 5))
                }
                onRemoveFile={(id) =>
                  setAttachedFiles((prev) => prev.filter((x) => x.id !== id))
                }
                suggestedPrompts={dynamicSuggestedPrompts}
                onSend={sendPrompt}
              />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
