import { AnimatePresence, motion } from 'framer-motion';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import type { Task } from '../types/cadence';
import { RiDraggable, RiPencilLine } from 'react-icons/ri';
import {
  ENERGY_LEVELS,
  PILLAR_COLORS,
  PILLARS,
  formatDelegationLabel,
  formatEnergyLabel,
  formatMoney,
  formatPillarLabel,
  type AppMode,
  type EnergyLevel,
  type Pillar,
  type UpcomingEvent,
  type ViewId,
  type WishlistItem,
} from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isAnyDateInRange,
  isDateFilterActive,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { ConsiderFirstCard } from './ConsiderFirstCard';
import {
  playTaskCompleteSound,
  unlockAudioContext,
} from '../utils/soundEffects';
import { formatTime12h } from '../utils/timeFormat';
import {
  getBoardStatusStyle,
  getTaskBoardColumnId,
  resolveBoardStatuses,
} from '../utils/statusStyles';
import { SingleTimeDropdown } from './ScheduleSlotPicker';
import {
  computeProactiveSignals,
  isTaskSnoozedRecently,
} from '../utils/aiIntelligence';
import {
  collectProjectTagsForProjects,
  resolveTaskZone,
  selectAnchorsForZone,
  selectBrainDumpForZone,
  selectProjectsForZone,
  selectRemindersForZone,
  selectUpcomingForZone,
  zoneToAppMode,
} from '../utils/zoneFirewall';
import {
  BoltIcon,
  FilterIcon,
  GrowthIcon,
  LowEnergyIcon,
  NavIcon,
  PauseIcon,
  PlaneIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
  WalletIcon,
} from './Icons';
import { Modal } from './Modal';

interface DashboardViewProps {
  onNavigate: (view: ViewId) => void;
  onOpenRunningLateSettings?: () => void;
  openTaskModalExternal?: boolean;
  onCloseTaskModalExternal?: () => void;
}

type EnergyFilter = 'All' | EnergyLevel;

const FILTER_OPTIONS: { value: EnergyFilter; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Low Admin', label: 'Quick' },
  { value: 'Medium Ops', label: 'Steady' },
  { value: 'High Build', label: 'Deep' },
];

export function DashboardView({
  onNavigate,
  onOpenRunningLateSettings,
  openTaskModalExternal,
  onCloseTaskModalExternal,
}: DashboardViewProps) {
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);
  const {
    state,
    activeSprintTaskId,
    sprintPaused,
    setActiveSpaceId,
    startSprint,
    toggleSprintPause,
    unsnoozeTask,
    addTask,
    updateTask,
    shiftOnWorkOverrun,
    addProject,
    addTeamMember,
    addPriorityLevel,
    toggleTask,
    reorderTasks,
    parkTask,
    unparkTask,
    deleteTask,
    restoreTask,
    permanentlyDeleteTask,
    addBrainDump,
    deleteBrainDump,
    copilotFocusTarget,
    setCopilotFocusTarget,
    toggleHabit,
    toggleGroceryItem,
    addWishlistItem,
    updateEnergyCheckIn,
    resolveBinaryDecision,
    triggerRunningLate,
    clearRunningLate,
    toggleRecoveryMode,
    addDailyAnchor,
    toggleDailyAnchorDone,
    deleteDailyAnchor,
    addUpcomingEvent,
    deleteUpcomingEvent,
  } = useCadence();

  useEffect(() => {
    if (!copilotFocusTarget || copilotFocusTarget.kind !== 'task') return;
    const targetTitle = copilotFocusTarget.title?.toLowerCase() ?? '';
    const match =
      state.tasks.find((t) => t.id === copilotFocusTarget.id) ??
      (targetTitle
        ? state.tasks.find((t) => t.title.toLowerCase().includes(targetTitle))
        : undefined);
    if (match) {
      setDetailTask(match);
    }
    setCopilotFocusTarget(null);
  }, [copilotFocusTarget, state.tasks, setCopilotFocusTarget]);

  const [anchorModalOpen, setAnchorModalOpen] = useState(false);
  const [newAnchorTitle, setNewAnchorTitle] = useState('');
  const [newAnchorTime, setNewAnchorTime] = useState('18:30');

  const [anchorCardTab, setAnchorCardTab] = useState<'today' | 'upcoming'>(
    'today'
  );
  const [upcomingModalOpen, setUpcomingModalOpen] = useState(false);
  const [upTitle, setUpTitle] = useState('');
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [wealthOverride, setWealthOverride] = useState<boolean | null>(null);
  const [upDate, setUpDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [upKind, setUpKind] = useState<UpcomingEvent['kind']>('Birthday');
  const [upNote, setUpNote] = useState('');

  const [rippleToast, setRippleToast] = useState<string | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const [latePopoverOpen, setLatePopoverOpen] = useState(false);

  const showToast = useCallback((msg: string, ms = 3500) => {
    setRippleToast(msg);
    if (rippleTimerRef.current !== null) {
      window.clearTimeout(rippleTimerRef.current);
    }
    rippleTimerRef.current = window.setTimeout(() => {
      setRippleToast(null);
      rippleTimerRef.current = null;
    }, ms);
  }, []);
  const [lateCustomMins, setLateCustomMins] = useState<string>(() =>
    String(state.burnout.runningLateMinutes ?? 45)
  );
  const latePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!latePopoverOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        latePopoverRef.current &&
        !latePopoverRef.current.contains(e.target as Node)
      ) {
        setLatePopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLatePopoverOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [latePopoverOpen]);

  const isPartner = state.partnerMode;
  const effectiveZone = isPartner ? 'Personal' : state.activeZone;
  const mode = zoneToAppMode(effectiveZone);

  const isPillarInMode = useCallback(
    (pillar: Pillar): boolean => {
      if (effectiveZone === 'Work') return pillar === 'Core Job & Ops';
      if (effectiveZone === 'Projects') return pillar === 'Startup Sprints';
      return pillar === 'Personal & Family' || pillar === 'Wealth & Assets';
    },
    [effectiveZone]
  );

  const allProjectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );

  const activeProjects = useMemo(
    () => state.projects.filter((p) => p.status === 'Active'),
    [state.projects]
  );

  const modeActiveProjects = useMemo(
    () => activeProjects.filter((p) => isPillarInMode(p.pillar)),
    [activeProjects, isPillarInMode]
  );

  const startups = useMemo(
    () => selectProjectsForZone(state.projects, 'Projects'),
    [state.projects]
  );

  const workProjects = useMemo(
    () => selectProjectsForZone(state.projects, 'Work'),
    [state.projects]
  );

  const projectTags = useMemo(
    () => collectProjectTagsForProjects(state.projects),
    [state.projects]
  );

  const [projectTagFilter, setProjectTagFilter] = useState<string>('All');
  const activeProjectTagFilter =
    effectiveZone === 'Projects' &&
    (projectTagFilter === 'All' || projectTags.includes(projectTagFilter))
      ? projectTagFilter
      : 'All';

  // Wealth & Finance Metrics
  const totalInvestments = useMemo(
    () => state.investments.reduce((s, i) => s + i.currentValue, 0),
    [state.investments]
  );
  const totalOwnedAssets = useMemo(
    () =>
      state.ownedAssets.reduce(
        (s, a) => s + (a.valuation * a.ownershipPct) / 100,
        0
      ),
    [state.ownedAssets]
  );
  const netWorth = totalInvestments + totalOwnedAssets;

  const monthlyIncome = useMemo(
    () =>
      state.transactions
        .filter((t) => t.type === 'Income' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0),
    [state.transactions]
  );

  const monthlyExpense = useMemo(
    () =>
      state.transactions
        .filter((t) => t.type === 'Expense' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0),
    [state.transactions]
  );

  const netSurplus = monthlyIncome - monthlyExpense;
  const savingsRate =
    monthlyIncome > 0 ? Math.round((netSurplus / monthlyIncome) * 100) : 0;

  const totalStartupMrr = useMemo(
    () => startups.reduce((s, st) => s + (st.monthlyRevenue ?? 0), 0),
    [startups]
  );

  // 6-Month Cashflow Trend Data (Jul–Nov historical + Dec live)
  const monthlyTrend = useMemo(() => {
    const baseIncome = Math.max(1000, monthlyIncome);
    const baseExpense = Math.max(500, monthlyExpense);
    return [
      { month: 'Jul', income: Math.round(baseIncome * 0.86), expense: Math.round(baseExpense * 0.92) },
      { month: 'Aug', income: Math.round(baseIncome * 0.9), expense: Math.round(baseExpense * 0.89) },
      { month: 'Sep', income: Math.round(baseIncome * 0.93), expense: Math.round(baseExpense * 0.95) },
      { month: 'Oct', income: Math.round(baseIncome * 0.96), expense: Math.round(baseExpense * 0.91) },
      { month: 'Nov', income: Math.round(baseIncome * 0.98), expense: Math.round(baseExpense * 0.96) },
      { month: 'Dec', income: baseIncome, expense: baseExpense },
    ];
  }, [monthlyIncome, monthlyExpense]);

  const maxTrendVal = useMemo(
    () =>
      Math.max(
        1,
        ...monthlyTrend.flatMap((m) => [m.income, m.expense])
      ),
    [monthlyTrend]
  );

  // Allocation Donut Segments
  const allocationSegments = useMemo(() => {
    const equity = state.investments
      .filter((i) => i.assetClass === 'Equity / Index')
      .reduce((s, i) => s + i.currentValue, 0);
    const realEstate =
      state.investments
        .filter((i) => i.assetClass === 'Real Estate / Land')
        .reduce((s, i) => s + i.currentValue, 0) +
      state.ownedAssets
        .filter((a) => a.category === 'Real Estate')
        .reduce((s, a) => s + (a.valuation * a.ownershipPct) / 100, 0);
    const digitalIp = state.ownedAssets
      .filter((a) => a.category === 'Digital IP' || a.category === 'Equity')
      .reduce((s, a) => s + (a.valuation * a.ownershipPct) / 100, 0);
    const liquidGold = state.investments
      .filter(
        (i) =>
          i.assetClass === 'Cash / Liquid' ||
          i.assetClass === 'Gold / Commodity' ||
          i.assetClass === 'Fixed Income'
      )
      .reduce((s, i) => s + i.currentValue, 0);

    const total = Math.max(1, equity + realEstate + digitalIp + liquidGold);
    const raw = [
      { label: 'Stocks & Funds', value: equity, color: '#3B82F6' },
      { label: 'Property & Land', value: realEstate, color: '#8B5CF6' },
      { label: 'Projects & Equity', value: digitalIp, color: '#14B8A6' },
      { label: 'Cash & Gold', value: liquidGold, color: '#10B981' },
    ];

    let cumulativePct = 0;
    return raw.map((seg) => {
      const pct = (seg.value / total) * 100;
      const offset = cumulativePct;
      cumulativePct += pct;
      return {
        ...seg,
        pct: Math.round(pct),
        rawPct: pct,
        offset,
      };
    });
  }, [state.investments, state.ownedAssets]);

  const nextTrip =
    state.trips.find((t) => t.status === 'Booked') ??
    state.trips.find((t) => t.status === 'Planning') ??
    state.trips[0];

  const topWishlist = state.wishlist.filter((w) => !w.purchased).slice(0, 2);

  // Local UI & Modals
  const [taskTab, setTaskTab] = useState<
    'Todo' | 'Parked' | 'Completed' | 'Deleted'
  >('Todo');
  const [queueScope, setQueueScope] = useState<'my' | 'delegated'>('my');
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>('All');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [memberFilter, setMemberFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [taskDateFilter, setTaskDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [brainDumpInput, setBrainDumpInput] = useState('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [wishModalOpen, setWishModalOpen] = useState(false);

  const [taskTitle, setTaskTitle] = useState('');
  const [taskProjectId, setTaskProjectId] = useState(
    activeProjects[0]?.id ?? ''
  );
  const [taskEnergy, setTaskEnergy] = useState<EnergyLevel>('Low Admin');
  const [taskPriority, setTaskPriority] = useState<string>('Medium');
  const [taskMinutes, setTaskMinutes] = useState(30);
  const [taskAssignee, setTaskAssignee] = useState('Me');
  const [taskDelegationStatus, setTaskDelegationStatus] = useState<
    'Actionable' | 'Waiting On'
  >('Actionable');
  const [taskBoardStatusId, setTaskBoardStatusId] = useState<string>('');
  const boardColumns = useMemo(() => resolveBoardStatuses(state), [state]);
  const [inlineNewProjOpen, setInlineNewProjOpen] = useState(false);
  const [inlineProjName, setInlineProjName] = useState('');
  const [inlineProjPillar, setInlineProjPillar] = useState<Pillar>('Startup Sprints');
  const [inlineNewMemberOpen, setInlineNewMemberOpen] = useState(false);
  const [inlineMemberName, setInlineMemberName] = useState('');
  const [inlineNewPriorityOpen, setInlineNewPriorityOpen] = useState(false);
  const [inlinePriorityName, setInlinePriorityName] = useState('');

  const [wishTitle, setWishTitle] = useState('');
  const [wishCategory, setWishCategory] =
    useState<WishlistItem['category']>('Travel');
  const [wishTarget, setWishTarget] = useState('');
  const [wishSaved, setWishSaved] = useState('');
  const [wishNote, setWishNote] = useState('');

  const isTaskModalVisible = taskModalOpen || Boolean(openTaskModalExternal);
  const closeTaskModal = () => {
    setTaskModalOpen(false);
    onCloseTaskModalExternal?.();
  };

  const recoveryLimit = state.settings.recoveryMaxMinutes ?? 15;
  const recoveryActive = state.burnout.recoveryModeActive;

  const myTodoTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (task.status !== 'Todo') return false;
      if (resolveTaskZone(task, allProjectMap) !== effectiveZone) return false;
      const proj = allProjectMap.get(task.projectId);
      if (proj && (proj.status === 'Parked' || proj.status === 'Completed')) {
        return false;
      }
      const isMine = (task.assignee ?? 'Me') === 'Me';
      const isActionable = (task.delegationStatus ?? 'Actionable') === 'Actionable';
      if (!isMine || !isActionable) return false;
      if (task.deferredToSunday) return false;
      if (recoveryActive) {
        if (
          task.energy === 'High Build' ||
          task.durationMinutes > Math.min(20, recoveryLimit)
        ) {
          return false;
        }
      }
      if (energyFilter !== 'All' && task.energy !== energyFilter) return false;
      if (projectFilter !== 'All' && task.projectId !== projectFilter) return false;
      if (
        activeProjectTagFilter !== 'All' &&
        (task.projectTag ?? allProjectMap.get(task.projectId)?.name) !==
          activeProjectTagFilter
      ) {
        return false;
      }
      if (memberFilter !== 'All' && (task.assignee ?? 'Me') !== memberFilter) {
        return false;
      }
      if (priorityFilter !== 'All' && (task.priority ?? 'Medium') !== priorityFilter) {
        return false;
      }
      if (!isAnyDateInRange([task.createdAt, task.completedAt], taskDateFilter)) {
        return false;
      }
      return true;
    });
  }, [
    state.tasks,
    allProjectMap,
    effectiveZone,
    energyFilter,
    projectFilter,
    memberFilter,
    priorityFilter,
    taskDateFilter,
    activeProjectTagFilter,
    recoveryActive,
    recoveryLimit,
  ]);

  const delegatedTodoTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (task.status !== 'Todo') return false;
      if (resolveTaskZone(task, allProjectMap) !== effectiveZone) return false;
      const proj = allProjectMap.get(task.projectId);
      if (proj && (proj.status === 'Parked' || proj.status === 'Completed')) {
        return false;
      }
      const isDelegated =
        (task.assignee && task.assignee !== 'Me') ||
        task.delegationStatus === 'Waiting On';
      if (!isDelegated) return false;
      if (energyFilter !== 'All' && task.energy !== energyFilter) return false;
      if (projectFilter !== 'All' && task.projectId !== projectFilter) return false;
      if (
        activeProjectTagFilter !== 'All' &&
        (task.projectTag ?? allProjectMap.get(task.projectId)?.name) !==
          activeProjectTagFilter
      ) {
        return false;
      }
      if (memberFilter !== 'All' && (task.assignee ?? 'Me') !== memberFilter) {
        return false;
      }
      if (priorityFilter !== 'All' && (task.priority ?? 'Medium') !== priorityFilter) {
        return false;
      }
      if (!isAnyDateInRange([task.createdAt, task.completedAt], taskDateFilter)) {
        return false;
      }
      return true;
    });
  }, [
    state.tasks,
    allProjectMap,
    effectiveZone,
    energyFilter,
    projectFilter,
    memberFilter,
    priorityFilter,
    taskDateFilter,
    activeProjectTagFilter,
  ]);

  const visibleTodoTasks =
    queueScope === 'my' ? myTodoTasks : delegatedTodoTasks;

  const parkedModeTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (task.status !== 'Parked') return false;
      if (resolveTaskZone(task, allProjectMap) !== effectiveZone) return false;
      return isAnyDateInRange([task.createdAt], taskDateFilter);
    });
  }, [state.tasks, allProjectMap, effectiveZone, taskDateFilter]);

  const completedModeTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (task.status !== 'Completed') return false;
      if (resolveTaskZone(task, allProjectMap) !== effectiveZone) return false;
      return isAnyDateInRange([task.completedAt, task.createdAt], taskDateFilter);
    });
  }, [state.tasks, allProjectMap, effectiveZone, taskDateFilter]);

  const deletedModeTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (task.status !== 'Deleted') return false;
      if (resolveTaskZone(task, allProjectMap) !== effectiveZone) return false;
      return isAnyDateInRange([task.deletedAt, task.createdAt], taskDateFilter);
    });
  }, [state.tasks, allProjectMap, effectiveZone, taskDateFilter]);

  const displayedQueueTasks =
    taskTab === 'Todo'
      ? visibleTodoTasks
      : taskTab === 'Parked'
        ? parkedModeTasks
        : taskTab === 'Completed'
          ? completedModeTasks
          : deletedModeTasks;

  const effectiveTaskProjectId = modeActiveProjects.some(
    (p) => p.id === taskProjectId
  )
    ? taskProjectId
    : (modeActiveProjects[0]?.id ?? activeProjects[0]?.id ?? '');

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const pid = effectiveTaskProjectId;
    if (!taskTitle.trim()) return;
    const pickedCol = taskBoardStatusId
      ? boardColumns.find((c) => c.id === taskBoardStatusId)
      : undefined;
    addTask({
      title: taskTitle,
      projectId: pid,
      energy: taskEnergy,
      priority: taskPriority,
      durationMinutes: taskMinutes,
      assignee: taskAssignee.trim() || 'Me',
      delegationStatus: pickedCol
        ? pickedCol.kind === 'waiting'
          ? 'Waiting On'
          : 'Actionable'
        : taskDelegationStatus,
      boardStatus: taskBoardStatusId || undefined,
    });
    setTaskTitle('');
    setTaskAssignee('Me');
    setTaskPriority('Medium');
    setTaskDelegationStatus('Actionable');
    setTaskBoardStatusId('');
    closeTaskModal();
  };

  const handleSaveWish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wishTitle.trim()) return;
    addWishlistItem({
      title: wishTitle,
      category: wishCategory,
      targetAmount: Number(wishTarget) || 0,
      savedAmount: Number(wishSaved) || 0,
      priority: 'High',
      note: wishNote.trim() || 'Added from dashboard',
      purchased: false,
    });
    setWishTitle('');
    setWishTarget('');
    setWishSaved('');
    setWishNote('');
    setWishModalOpen(false);
  };

  const handleBrainDumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brainDumpInput.trim()) return;
    addBrainDump(brainDumpInput, effectiveZone);
    setBrainDumpInput('');
  };

  const MODE_META: Record<
    AppMode,
    { title: string; subtitle: string; badgeBg: string; badgeText: string }
  > = {
    all: {
      title: "Today's Overview",
      subtitle:
        'Your daily priorities, schedule, and active projects in one calm view.',
      badgeBg: 'bg-[#ECFDF5]',
      badgeText: 'text-[#065F46]',
    },
    office: {
      title: 'Work Focus',
      subtitle:
        'Work tasks, deliverables, and office schedule — personal items hidden.',
      badgeBg: 'bg-[#EFF6FF]',
      badgeText: 'text-[#1E40AF]',
    },
    startup: {
      title: 'Projects Focus',
      subtitle:
        'Project sprints, team tasks, and venture milestones.',
      badgeBg: 'bg-[#ECFDF5]',
      badgeText: 'text-[#065F46]',
    },
    personal: {
      title: 'Personal & Family',
      subtitle:
        'Home tasks, couple plans, household reminders, and personal finances.',
      badgeBg: 'bg-[#FFFBEB]',
      badgeText: 'text-[#92400E]',
    },
    travel: {
      title: 'Travel & Plans',
      subtitle:
        'Upcoming trips, travel fund progress, and packing checklists.',
      badgeBg: 'bg-[#F0FDFA]',
      badgeText: 'text-[#115E59]',
    },
  };

  const currentMeta = MODE_META[mode];

  const activeWorkProjectsCount = workProjects.filter(
    (p) => p.status === 'Active'
  ).length;
  const waitingWorkTeamCount = state.tasks.filter(
    (t) =>
      (t.zone ?? 'Personal') === 'Work' &&
      t.status === 'Todo' &&
      t.delegationStatus === 'Waiting On'
  ).length;
  const totalStartupBurn = startups.reduce(
    (s, st) => s + (st.monthlyBurn ?? 0),
    0
  );
  const digitalIpValue = state.ownedAssets
    .filter((a) => a.category === 'Digital IP' || a.category === 'Equity')
    .reduce((s, a) => s + (a.valuation * a.ownershipPct) / 100, 0);

  const modeAnchors = useMemo(
    () => selectAnchorsForZone(state.dailyAnchors, state.activeZone, isPartner),
    [state.dailyAnchors, state.activeZone, isPartner]
  );

  const filteredReminders = useMemo(
    () =>
      selectRemindersForZone(
        state.calendarReminders,
        state.activeZone,
        isPartner
      ),
    [state.calendarReminders, state.activeZone, isPartner]
  );

  const zoneBrainDump = useMemo(
    () => selectBrainDumpForZone(state.brainDump, state.activeZone, isPartner),
    [state.brainDump, state.activeZone, isPartner]
  );

  const activeDecisions = useMemo(() => {
    return state.binaryDecisions.filter((d) => {
      if (d.resolvedChoice) return false;
      if (mode === 'all') return true;
      if (mode === 'startup') return d.category === 'Startup';
      if (mode === 'personal')
        return d.category === 'Architect' || d.category === 'Festival';
      return false;
    });
  }, [state.binaryDecisions, mode]);

  const upcoming30Days = useMemo(() => {
    const today = new Date(`${todayIso}T00:00:00`);

    const calcDaysLeft = (isoDate: string): number | null => {
      const parsed = new Date(`${isoDate}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) return null;
      return Math.round(
        (parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
    };

    const items: {
      id: string;
      title: string;
      kind: string;
      dateLabel: string;
      daysLeft: number;
      note?: string;
      deletable?: boolean;
    }[] = [];

    selectUpcomingForZone(
      state.upcomingEvents,
      state.activeZone,
      isPartner
    ).forEach((ev) => {
      const days = calcDaysLeft(ev.date);
      if (days !== null && days >= 0 && days <= 30) {
        items.push({
          id: ev.id,
          title: ev.title,
          kind: ev.kind,
          dateLabel: ev.date,
          daysLeft: days,
          note: ev.note,
          deletable: true,
        });
      }
    });

    if (effectiveZone !== 'Work') {
      state.bills
        .filter((b) => {
          if (b.paidThisMonth) return false;
          if (effectiveZone === 'Projects') return b.category === 'Startup SaaS';
          return b.category !== 'Startup SaaS';
        })
        .forEach((bill) => {
          const candidate = new Date(
            today.getFullYear(),
            today.getMonth(),
            bill.dueDay
          );
          if (candidate < today) {
            candidate.setMonth(candidate.getMonth() + 1);
          }
          const days = Math.round(
            (candidate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
          );
          if (days >= 0 && days <= 30) {
            items.push({
              id: `bill-${bill.id}`,
              title: `${bill.title} (${formatMoney(bill.amount, state.currency)})`,
              kind: 'Bill Due',
              dateLabel: candidate.toISOString().slice(0, 10),
              daysLeft: days,
            });
          }
        });

      state.vaultDocs
        .filter((doc) => {
          if (effectiveZone === 'Projects') return doc.category === 'Startup Legal';
          return doc.category !== 'Startup Legal';
        })
        .forEach((doc) => {
          const days = calcDaysLeft(doc.expiryOrRenewal);
          if (days !== null && days >= 0 && days <= 30) {
            items.push({
              id: `doc-${doc.id}`,
              title: `${doc.title} Renewal`,
              kind: 'Renewal',
              dateLabel: doc.expiryOrRenewal,
              daysLeft: days,
            });
          }
        });
    }

    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [
    state.upcomingEvents,
    state.bills,
    state.vaultDocs,
    state.currency,
    state.activeZone,
    isPartner,
    effectiveZone,
    todayIso,
  ]);

  const latePresets = useMemo(() => {
    const raw = state.settings.runningLatePresets;
    return Array.isArray(raw) && raw.length > 0 ? raw : [5, 10, 15, 30];
  }, [state.settings.runningLatePresets]);
  const allowCustomLate = state.settings.runningLateAllowCustom !== false;
  const isRunningLateActive = Boolean(state.burnout.runningLateAppliedAt);
  const activeLateMins = state.burnout.runningLateMinutes ?? latePresets[0] ?? 15;

  const handleRunningLate = (customMinutes?: number) => {
    const mins = Math.min(
      240,
      Math.max(
        1,
        Math.round(Number(customMinutes ?? lateCustomMins) || 15)
      )
    );
    const { shiftedAnchors, trimmedTasks } = triggerRunningLate(mins);
    const overrunPlan = shiftOnWorkOverrun(mins);
    setLateCustomMins(String(mins));
    setLatePopoverOpen(false);
    showToast(
      `Running Late (+${mins}m) — Shifted ${shiftedAnchors} event(s) & ${overrunPlan.impactedEvents.length} block(s), deferred ${trimmedTasks + overrunPlan.impactedTasks.length} task(s).`,
      3800
    );
  };

  const handleClearRunningLate = () => {
    clearRunningLate();
    setLatePopoverOpen(false);
    showToast('Running Late cleared — today’s schedule restored.');
  };

  const handleToggleRecoveryMode = () => {
    const nextActive = !state.burnout.recoveryModeActive;
    toggleRecoveryMode();
    showToast(
      nextActive
        ? `Low-Energy Mode ON — Showing quick tasks under ${recoveryLimit} mins.`
        : 'Low-Energy Mode turned off.'
    );
  };

  const activeFocusTracksCount = startups.filter(
    (p) => p.status === 'Active'
  ).length;

  const wealthExpanded = wealthOverride !== null ? wealthOverride : false;
  const proactiveSignals = useMemo(() => computeProactiveSignals(state), [state]);

  return (
    <motion.div
      key={`${mode}-${isPartner ? 'partner' : 'founder'}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5"
    >
      {/* TOP ROW: Compact Context & Mode Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#18191B]">
              {isPartner
                ? 'Shared Household Overview'
                : currentMeta.title}
            </h1>
          </div>
          <p className="mt-0.5 text-[12.5px] text-[#6C6E68]">
            {isPartner
              ? 'Shared trips, Home & Tenants, Joint Savings, and upcoming reminders.'
              : currentMeta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isPartner && (
            <>
              <div className="relative inline-flex items-center rounded-full border border-[#E5E7E0] bg-white p-0.5 text-[11.5px] font-medium" ref={latePopoverRef}>
                <button
                  type="button"
                  onClick={() => setLatePopoverOpen((v) => !v)}
                  aria-expanded={latePopoverOpen}
                  aria-label="Running Late delay options"
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                    isRunningLateActive || latePopoverOpen
                      ? 'bg-[#FFF1F2] font-semibold text-[#9F1239]'
                      : 'text-[#6C6E68] hover:bg-[#FAFBF8] hover:text-[#18191B]'
                  }`}
                >
                  <span>
                    {isRunningLateActive
                      ? `Running Late (+${activeLateMins}m)`
                      : 'Running Late'}
                  </span>
                </button>
                {isRunningLateActive && (
                  <button
                    type="button"
                    onClick={handleClearRunningLate}
                    title="Deselect Running Late and restore schedule"
                    aria-label="Deselect Running Late"
                    className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFE4E6] text-[12px] font-bold text-[#9F1239] transition-colors hover:bg-[#FECDD3]"
                  >
                    ×
                  </button>
                )}
                <AnimatePresence>
                  {latePopoverOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 30 }}
                      className="absolute top-full left-0 z-30 mt-2 w-72 origin-top-left rounded-2xl border border-[#E5E7E0] bg-white p-3.5 shadow-xl"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11.5px] font-semibold text-[#18191B]">
                          Running Late — Shift Schedule
                        </div>
                        {onOpenRunningLateSettings && (
                          <button
                            type="button"
                            onClick={() => {
                              setLatePopoverOpen(false);
                              onOpenRunningLateSettings();
                            }}
                            className="text-[10.5px] font-medium text-[#6C6E68] underline hover:text-[#18191B]"
                          >
                            Edit options
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-[#6C6E68]">
                        {isRunningLateActive
                          ? 'Pick a new delay, or click the active option to turn off:'
                          : 'Choose how many minutes you are running behind:'}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5 tabular-nums">
                        {latePresets.map((m, idx) => {
                          const isSelected =
                            isRunningLateActive && activeLateMins === m;
                          return (
                            <motion.button
                              key={m}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.03, duration: 0.14 }}
                              whileTap={{ scale: 0.94 }}
                              type="button"
                              onClick={() =>
                                isSelected
                                  ? handleClearRunningLate()
                                  : handleRunningLate(m)
                              }
                              className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                                isSelected
                                  ? 'border-[#E11D48] bg-[#FFF1F2] text-[#9F1239]'
                                  : 'border-[#E5E7E0] bg-[#FAFBF8] text-[#18191B] hover:border-[#18191B] hover:bg-white'
                              }`}
                            >
                              {m} min{isSelected ? ' ✓' : ''}
                            </motion.button>
                          );
                        })}
                      </div>
                      {allowCustomLate && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleRunningLate(Number(lateCustomMins));
                          }}
                          className="mt-2.5 flex items-center gap-1.5 border-t border-[#F3F4F6] pt-2.5"
                        >
                          <input
                            type="number"
                            min={1}
                            max={240}
                            step={1}
                            aria-label="Custom running late minutes"
                            value={lateCustomMins}
                            onChange={(e) => setLateCustomMins(e.target.value)}
                            placeholder="Custom"
                            className="w-20 rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1 text-[12px] font-semibold text-[#18191B] tabular-nums focus:border-[#059669] focus:bg-white focus:outline-none"
                          />
                          <span className="text-[11px] text-[#6C6E68]">min</span>
                          <button
                            type="submit"
                            className="ml-auto rounded-full bg-[#18191B] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#2A2C30]"
                          >
                            Apply
                          </button>
                        </form>
                      )}
                      {isRunningLateActive && (
                        <button
                          type="button"
                          onClick={handleClearRunningLate}
                          className="mt-2.5 w-full rounded-xl border border-[#FECDD3] bg-[#FFF1F2] py-1.5 text-[11.5px] font-semibold text-[#9F1239] transition-colors hover:bg-[#FFE4E6]"
                        >
                          Turn Off Running Late (Restore)
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.burnout.recoveryModeActive}
                  aria-label="Low-Energy Mode"
                  onClick={handleToggleRecoveryMode}
                  title={
                    state.burnout.recoveryModeActive
                      ? 'Low-Energy Mode is ON — click to turn off'
                      : 'Low-Energy Mode — hide heavy tasks'
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors ${
                    state.burnout.recoveryModeActive
                      ? 'bg-[#FFFBEB] font-semibold text-[#92400E]'
                      : 'text-[#6C6E68] hover:bg-[#FAFBF8] hover:text-[#18191B]'
                  }`}
                >
                  <LowEnergyIcon
                    className={`h-3.5 w-3.5 ${
                      state.burnout.recoveryModeActive
                        ? 'text-[#D97706]'
                        : 'text-[#6C6E68]'
                    }`}
                  />
                  <span>Low-Energy</span>
                  <span
                    aria-hidden="true"
                    className={`relative ml-0.5 inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      state.burnout.recoveryModeActive
                        ? 'bg-[#D97706]'
                        : 'bg-[#D1D5DB]'
                    }`}
                  >
                    <motion.span
                      layout
                      transition={{
                        type: 'spring',
                        stiffness: 500,
                        damping: 32,
                      }}
                      className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs ${
                        state.burnout.recoveryModeActive
                          ? 'translate-x-3.5'
                          : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTaskModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#2A2C30]"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Add Task</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Floating Auto-Hiding Notification Toast */}
      <AnimatePresence>
        {rippleToast && (
          <motion.div
            key="ripple-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed right-5 bottom-6 z-50 flex max-w-md items-center gap-2.5 rounded-2xl border border-[#334155]/70 bg-[#18191B] px-4 py-2.5 text-[12px] font-medium text-white shadow-xl"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
            <span className="leading-snug">{rippleToast}</span>
            <button
              type="button"
              onClick={() => setRippleToast(null)}
              aria-label="Dismiss notification"
              className="ml-1 shrink-0 rounded-full px-1.5 py-0.5 text-[11px] text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dedicated Live AI Smart Radar & Reminders Section */}
      {proactiveSignals.length > 0 && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#4F46E5]" />
              <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[#0F172A]">
                AI Smart Radar &amp; Reminders
              </h2>
              <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#4F46E5] tabular-nums">
                {proactiveSignals.length}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {proactiveSignals.map((sig) => (
              <div
                key={sig.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (sig.focusTarget?.kind === 'task' && sig.focusTarget.id) {
                    const t = state.tasks.find((x) => x.id === sig.focusTarget?.id);
                    if (t) {
                      setDetailTask(t);
                      return;
                    }
                  }
                  if (sig.focusTarget) {
                    setCopilotFocusTarget(sig.focusTarget);
                  }
                  onNavigate(sig.targetView);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (sig.focusTarget) setCopilotFocusTarget(sig.focusTarget);
                    onNavigate(sig.targetView);
                  }
                }}
                className="group flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFC] px-3 py-2.5 transition-all hover:border-[#C7D2FE] hover:bg-white"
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
                    <span className="truncate text-[12.5px] font-semibold text-[#0F172A] group-hover:text-[#4F46E5]">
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
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTask(sig.completeTaskId!);
                      }}
                      className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[10.5px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                    >
                      Done
                    </button>
                  )}
                  <span className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[10.5px] font-medium text-[#334155]">
                    {sig.actionLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* "What Should I Consider First?" Priority & One-Click Scheduling Card */}
      <ConsiderFirstCard onNavigate={onNavigate} />

      {/* PRIMARY FOLD: 65% / 35% Daily Execution First */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        {/* LEFT (65%): Today's Focus Queue */}
        <section className="flex flex-col overflow-hidden rounded-[20px] border border-[#E5E7E0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECE5] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#18191B]">
                Today&apos;s Tasks
              </h2>
              <p className="text-[11.5px] text-[#6C6E68] tabular-nums">
                {visibleTodoTasks.length} open · {parkedModeTasks.length} parked ·{' '}
                {completedModeTasks.length} completed · {deletedModeTasks.length}{' '}
                in trash
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <DateRangeFilter
                value={taskDateFilter}
                onChange={setTaskDateFilter}
                variant="popover"
                align="right"
                label="Date"
              />
              <div className="flex rounded-full border border-[#E5E7E0] bg-[#F3F4EE] p-0.5 text-[11px] font-medium">
                {(
                  [
                    { id: 'Todo', label: `Open (${visibleTodoTasks.length})` },
                    {
                      id: 'Parked',
                      label: `Parked (${parkedModeTasks.length})`,
                    },
                    {
                      id: 'Completed',
                      label: `Done (${completedModeTasks.length})`,
                    },
                    {
                      id: 'Deleted',
                      label: `Trash (${deletedModeTasks.length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTaskTab(tab.id)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      taskTab === tab.id
                        ? 'bg-white text-[#18191B] ring-1 ring-[#E5E7E0]'
                        : 'text-[#6C6E68] hover:text-[#18191B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {!isPartner && (
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(true)}
                  aria-label="Add task"
                  className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  +
                </button>
              )}
            </div>
          </div>

          {taskTab === 'Todo' && (() => {
            const activeExtraFilters =
              (effectiveZone === 'Projects' && activeProjectTagFilter !== 'All'
                ? 1
                : 0) +
              (projectFilter !== 'All' ? 1 : 0) +
              (memberFilter !== 'All' ? 1 : 0) +
              (priorityFilter !== 'All' ? 1 : 0) +
              (isDateFilterActive(taskDateFilter) ? 1 : 0);
            return (
            <div className="space-y-2 border-b border-[#EAECE5] bg-[#FAFBF8] px-5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full border border-[#E5E7E0] bg-white p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setQueueScope('my')}
                      className={`rounded-full px-2.5 py-0.5 transition-colors ${
                        queueScope === 'my'
                          ? 'bg-[#18191B] text-white'
                          : 'text-[#6C6E68] hover:text-[#18191B]'
                      }`}
                    >
                      My Tasks ({myTodoTasks.length})
                    </button>
                    {!isPartner && (
                      <button
                        type="button"
                        onClick={() => setQueueScope('delegated')}
                        className={`rounded-full px-2.5 py-0.5 transition-colors ${
                          queueScope === 'delegated'
                            ? 'bg-[#18191B] text-white'
                            : 'text-[#6C6E68] hover:text-[#18191B]'
                        }`}
                      >
                        Waiting ({delegatedTodoTasks.length})
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEnergyFilter(opt.value)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          energyFilter === opt.value
                            ? 'bg-[#18191B] text-white'
                            : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen || activeExtraFilters > 0}
                  aria-label="Toggle task filters"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    filtersOpen || activeExtraFilters > 0
                      ? 'border-[#18191B] bg-white text-[#18191B]'
                      : 'border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                  }`}
                >
                  <FilterIcon className="h-3 w-3" />
                  <span>Filters</span>
                  {activeExtraFilters > 0 && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#18191B] text-[9.5px] font-semibold text-white tabular-nums">
                      {activeExtraFilters}
                    </span>
                  )}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {(filtersOpen || activeExtraFilters > 0) && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 border-t border-[#EAECE5] pt-2">
                      {effectiveZone === 'Projects' && projectTags.length > 0 && (
                        <div
                          role="group"
                          aria-label="Filter by Project Tag"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => setProjectTagFilter('All')}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                              activeProjectTagFilter === 'All'
                                ? 'bg-[#0D9488] text-white'
                                : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                            }`}
                          >
                            All Projects
                          </button>
                          {projectTags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setProjectTagFilter(tag)}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                activeProjectTagFilter === tag
                                  ? 'bg-[#0D9488] text-white'
                                  : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                              }`}
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by Project"
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-medium text-[#18191B]"
                  >
                    <option value="All">All Projects</option>
                    {modeActiveProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  {!isPartner && (
                    <select
                      aria-label="Filter by Team Member"
                      value={memberFilter}
                      onChange={(e) => setMemberFilter(e.target.value)}
                      className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-medium text-[#18191B]"
                    >
                      <option value="All">All Team Members</option>
                      {state.teamMembers.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    aria-label="Filter by Priority Level"
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-medium text-[#18191B]"
                  >
                    <option value="All">All Priorities</option>
                    {state.priorityLevels.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr} Priority
                      </option>
                    ))}
                  </select>

                  {activeExtraFilters > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setProjectTagFilter('All');
                        setProjectFilter('All');
                        setMemberFilter('All');
                        setPriorityFilter('All');
                        setTaskDateFilter(DEFAULT_DATE_RANGE);
                      }}
                      className="text-[11px] font-medium text-[#6C6E68] hover:text-[#18191B]"
                    >
                      Clear
                    </button>
                  )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            );
          })()}

          <ul className="divide-y divide-[#F3F4F6]">
            <AnimatePresence initial={false}>
              {displayedQueueTasks.length === 0 ? (
                <li className="px-5 py-10 text-center text-[12.5px] text-[#6B7280]">
                  {taskTab === 'Todo'
                    ? 'No open tasks match this filter.'
                    : taskTab === 'Completed'
                      ? 'No completed tasks yet.'
                      : 'Trash is empty.'}
                </li>
              ) : (
                displayedQueueTasks.map((task) => {
                  const project = state.projects.find(
                    (p) => p.id === task.projectId
                  );
                  const isDone = task.status === 'Completed';
                  const isTrash = task.status === 'Deleted';
                  const isThisActive = activeSprintTaskId === task.id;
                  const isThisRunning = isThisActive && !sprintPaused;
                  const isThisPaused = isThisActive && sprintPaused;
                  const isSnoozed = !isDone && !isTrash && isTaskSnoozedRecently(task);

                  return (
                    <motion.li
                      key={task.id}
                      layout
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -18 }}
                      transition={{ duration: 0.16 }}
                      draggable={!isTrash && !isDone}
                      onDragStart={(e) => {
                        if (isTrash || isDone) return;
                        const dt = (e as unknown as React.DragEvent).dataTransfer;
                        if (dt) {
                          dt.setData('text/plain', task.id);
                          dt.effectAllowed = 'move';
                        }
                        setDraggingTaskId(task.id);
                      }}
                      onDragOver={(e) => {
                        if (!draggingTaskId || draggingTaskId === task.id || isTrash || isDone) return;
                        e.preventDefault();
                        if (dragOverTaskId !== task.id) setDragOverTaskId(task.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverTaskId === task.id) setDragOverTaskId(null);
                      }}
                      onDrop={(e) => {
                        if (!draggingTaskId || isTrash || isDone) return;
                        e.preventDefault();
                        const sourceId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                        if (sourceId && sourceId !== task.id) {
                          reorderTasks(sourceId, task.id);
                        }
                        setDraggingTaskId(null);
                        setDragOverTaskId(null);
                      }}
                      onDragEnd={() => {
                        setDraggingTaskId(null);
                        setDragOverTaskId(null);
                      }}
                      className={`group flex flex-col gap-2.5 px-4 py-3 hover:bg-[#FAFAFA] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 ${
                        isDone ? 'opacity-65' : ''
                      } ${
                        dragOverTaskId === task.id
                          ? 'bg-[#EEF2FF]/60 ring-1 ring-inset ring-[#4F46E5]/50'
                          : ''
                      } ${draggingTaskId === task.id ? 'opacity-45' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {!isTrash && !isDone && (
                          <span
                            title="Drag to reorder task"
                            className="hidden cursor-grab text-[#CBD5E1] transition-colors group-hover:text-[#64748B] active:cursor-grabbing sm:inline-flex"
                          >
                            <RiDraggable className="h-4 w-4" />
                          </span>
                        )}
                        {!isTrash && (
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            onClick={() => {
                              unlockAudioContext();
                              toggleTask(task.id);
                            }}
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              isDone
                                ? 'border-[#059669] bg-[#059669]'
                                : 'border-[#D1D5DB] bg-white hover:border-[#059669]'
                            }`}
                          >
                            {isDone && (
                              <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                            )}
                          </motion.button>
                        )}
                        <div className="min-w-0">
                          <div
                            className={`break-words text-[13.5px] font-medium leading-snug sm:truncate ${
                              isDone
                                ? 'text-[#6B7280] line-through'
                                : 'text-[#111827]'
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B7280]">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: project
                                  ? PILLAR_COLORS[project.pillar]
                                  : '#9CA3AF',
                              }}
                            />
                            <span className="truncate">
                              {project?.name ?? 'General'}
                            </span>
                            <span className="text-[#D1D5DB]">·</span>
                            <span>{formatEnergyLabel(task.energy)}</span>
                            {task.createdAt && (
                              <>
                                <span className="text-[#D1D5DB]">·</span>
                                <span className="tabular-nums text-[#8C8E87]">
                                  {new Date(task.createdAt).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </span>
                              </>
                            )}
                            {!isTrash && (() => {
                              const currPr = task.priority ?? 'Medium';
                              const list = state.priorityLevels.length > 0 ? state.priorityLevels : ['Low', 'Medium', 'High', 'Urgent'];
                              const nextPr = list[(list.indexOf(currPr) + 1) % list.length];
                              const dotColor =
                                currPr === 'Urgent'
                                  ? '#E11D48'
                                  : currPr === 'High'
                                    ? '#D97706'
                                    : currPr === 'Low'
                                      ? '#9CA3AF'
                                      : '#4F46E5';
                              return (
                                <button
                                  type="button"
                                  title="Click to change priority"
                                  onClick={() => updateTask(task.id, { priority: nextPr })}
                                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.2 text-[10.5px] font-medium text-[#6C6E68] transition-colors hover:bg-[#F3F4EE] hover:text-[#18191B]"
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: dotColor }}
                                  />
                                  <span>{currPr}</span>
                                </button>
                              );
                            })()}
                            {(() => {
                              const colId = getTaskBoardColumnId(task, boardColumns);
                              const matchedCol = boardColumns.find((c) => c.id === colId);
                              const showChip =
                                (task.assignee && task.assignee !== 'Me') ||
                                task.delegationStatus === 'Waiting On' ||
                                matchedCol?.kind === 'custom';
                              if (!showChip) return null;
                              const style = getBoardStatusStyle(matchedCol?.color ?? 'amber');
                              return (
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(task.id, {
                                    delegationStatus:
                                      (task.delegationStatus ?? 'Actionable') ===
                                      'Waiting On'
                                        ? 'Actionable'
                                        : 'Waiting On',
                                  })
                                }
                                title="Click to switch status"
                                className={`rounded-full border px-2 py-0.2 text-[10px] font-medium ${style.pillClass}`}
                              >
                                {task.assignee ?? 'Me'} ·{' '}
                                {matchedCol?.label ??
                                  formatDelegationLabel(task.delegationStatus)}
                              </button>
                              );
                            })()}
                            {isSnoozed && (
                              <button
                                type="button"
                                onClick={() => {
                                  unsnoozeTask(task.id);
                                  showToast(`Woke "${task.title}" back into Focus Now.`);
                                }}
                                title="Snoozed in Focus Now — click to bring back now"
                                className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.2 text-[10px] font-medium text-[#92400E] hover:bg-[#FEF3C7]"
                              >
                                Snoozed
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 sm:pl-0">
                        {task.status === 'Parked' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                unparkTask(task.id);
                                showToast(`Moved "${task.title}" back to Open.`);
                              }}
                              className="rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#18191B] hover:bg-[#18191B] hover:text-white transition-colors"
                            >
                              Unpark
                            </button>
                            <span className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-1 text-[11px] font-medium text-[#6C6E68] tabular-nums">
                              {task.durationMinutes}m
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailTask(task)}
                              title="Edit task, move project, or add expense"
                              className="rounded-xl border border-[#EAECE5] bg-white p-1.5 text-[#6C6E68] hover:border-[#CBD5E1] hover:text-[#111827]"
                            >
                              <RiPencilLine className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              aria-label={`Move ${task.title} to Trash`}
                              className="rounded-full p-1 text-[#8C8E87] opacity-0 transition-opacity hover:bg-[#FFF1F2] hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : isTrash ? (
                          <>
                            <button
                              type="button"
                              onClick={() => restoreTask(task.id)}
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => permanentlyDeleteTask(task.id)}
                              aria-label={`Permanently delete ${task.title}`}
                              className="rounded p-1 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            {!isDone && (
                              <motion.button
                                whileTap={{ scale: 0.95 }}
                                type="button"
                                onClick={() => {
                                  unlockAudioContext();
                                  if (isThisActive) {
                                    toggleSprintPause();
                                  } else {
                                    startSprint(task.id);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-[11px] font-medium shadow-2xs transition-all ${
                                  isThisRunning
                                    ? 'border-[#F59E0B]/60 bg-[#FEF3C7] font-semibold text-[#92400E] hover:bg-[#FDE68A]'
                                    : isThisPaused
                                      ? 'border-[#059669] bg-[#059669] font-semibold text-white hover:bg-[#047857]'
                                      : 'border-[#E5E7E0] bg-white text-[#18191B] hover:border-[#18191B] hover:bg-[#18191B] hover:text-white'
                                }`}
                              >
                                {isThisRunning ? (
                                  <>
                                    <PauseIcon className="h-3 w-3" />
                                    <span>Pause</span>
                                  </>
                                ) : isThisPaused ? (
                                  <>
                                    <PlayIcon className="h-3 w-3" />
                                    <span>Resume</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayIcon className="h-3 w-3" />
                                    <span>Start Now</span>
                                  </>
                                )}
                              </motion.button>
                            )}
                            <span className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-1 text-[11px] font-medium text-[#6C6E68] tabular-nums">
                              {task.durationMinutes}m
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailTask(task)}
                              title="Edit task, move project, or add expense"
                              className="rounded-xl border border-[#EAECE5] bg-white p-1.5 text-[#6C6E68] hover:border-[#CBD5E1] hover:text-[#111827]"
                            >
                              <RiPencilLine className="h-3.5 w-3.5" />
                            </button>
                            {!isDone && (
                              <button
                                type="button"
                                onClick={() => {
                                  parkTask(task.id);
                                  showToast(`Parked "${task.title}" to backlog.`);
                                }}
                                title="Park task to backlog"
                                className="rounded-full px-2 py-0.5 text-[10.5px] font-medium text-[#6C6E68] opacity-0 transition-opacity hover:bg-[#F3F4EE] hover:text-[#18191B] group-hover:opacity-100 focus:opacity-100"
                              >
                                Park
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              aria-label={`Move ${task.title} to Trash`}
                              className="rounded-full p-1 text-[#8C8E87] opacity-0 transition-opacity hover:bg-[#FFF1F2] hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </motion.li>
                  );
                })
              )}
            </AnimatePresence>
          </ul>
        </section>

        {/* RIGHT (35%): Daily Events & Anchors + Active Side Startups */}
        <div className="min-w-0 space-y-5">
          {/* Daily Events */}
          <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#18191B]">
                Daily Events
              </h2>
              <button
                type="button"
                onClick={() =>
                  anchorCardTab === 'upcoming' && (isPartner || mode !== 'office')
                    ? setUpcomingModalOpen(true)
                    : setAnchorModalOpen(true)
                }
                className="rounded-full border border-[#E5E7E0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
              >
                +
              </button>
            </div>

            {isPartner || mode !== 'office' ? (
              <div className="mt-3 flex rounded-full border border-[#E5E7E0] bg-[#F3F4EE] p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setAnchorCardTab('today')}
                  className={`flex-1 rounded-full py-1 transition-colors ${
                    anchorCardTab === 'today'
                      ? 'bg-white text-[#18191B] ring-1 ring-[#E5E7E0]'
                      : 'text-[#6C6E68] hover:text-[#18191B]'
                  }`}
                >
                  Today ({modeAnchors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAnchorCardTab('upcoming')}
                  className={`flex-1 rounded-full py-1 transition-colors ${
                    anchorCardTab === 'upcoming'
                      ? 'bg-white text-[#18191B] ring-1 ring-[#E5E7E0]'
                      : 'text-[#6C6E68] hover:text-[#18191B]'
                  }`}
                >
                  Upcoming (30d) ({upcoming30Days.length})
                </button>
              </div>
            ) : (
              <div className="mt-2 text-[11px] font-medium text-[#6B7280]">
                Office schedule only ({modeAnchors.length})
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {anchorCardTab === 'today' || (!isPartner && mode === 'office') ? (
                <motion.div
                  key="anchors-today"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                >
                  {modeAnchors.length === 0 ? (
                    <p className="mt-3 text-[12px] text-[#6B7280]">
                      No daily events for this mode. Click + to create one.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#F3F4F6]">
                      {modeAnchors.map((anc) => (
                        <li
                          key={anc.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <motion.button
                              whileTap={{ scale: 0.85 }}
                              type="button"
                              role="checkbox"
                              aria-checked={anc.doneToday}
                              onClick={() => {
                                unlockAudioContext();
                                if (!anc.doneToday) playTaskCompleteSound();
                                toggleDailyAnchorDone(anc.id);
                              }}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                anc.doneToday
                                  ? 'border-[#059669] bg-[#059669]'
                                  : 'border-[#D1D5DB] bg-white'
                              }`}
                            >
                              {anc.doneToday && (
                                <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                              )}
                            </motion.button>
                            <div className="min-w-0">
                              <div
                                className={`truncate text-[12.5px] font-medium ${
                                  anc.doneToday
                                    ? 'text-[#9CA3AF] line-through'
                                    : 'text-[#111827]'
                                }`}
                              >
                                {anc.title}
                              </div>
                              <div className="text-[11px] text-[#6B7280] tabular-nums">
                                {formatTime12h(anc.time)}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteDailyAnchor(anc.id)}
                            aria-label={`Delete ${anc.title}`}
                            className="rounded p-1 text-[#9CA3AF] hover:text-red-600"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="anchors-upcoming"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                >
                  {upcoming30Days.length === 0 ? (
                    <p className="mt-3 text-[12px] text-[#6B7280]">
                      No upcoming birthdays, renewals, or bills in the next 30 days.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#F3F4F6]">
                      {upcoming30Days.map((ev) => (
                        <li
                          key={ev.id}
                          className="flex items-start justify-between gap-2 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-medium text-[#111827]">
                              {ev.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                              {ev.kind} · {ev.dateLabel}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                ev.daysLeft <= 3
                                  ? 'bg-[#FFF1F2] text-[#9F1239] ring-1 ring-[#FECDD3]'
                                  : ev.daysLeft <= 7
                                    ? 'bg-[#FFFBEB] text-[#92400E] ring-1 ring-[#FDE68A]'
                                    : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#4B5563]'
                              }`}
                            >
                              {ev.daysLeft === 0
                                ? 'Today'
                                : `${ev.daysLeft}d left`}
                            </span>
                            {ev.deletable && (
                              <button
                                type="button"
                                onClick={() => deleteUpcomingEvent(ev.id)}
                                aria-label={`Delete ${ev.title}`}
                                className="rounded p-0.5 text-[#9CA3AF] hover:text-red-600"
                              >
                                <TrashIcon className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Active Office Projects / Active Side Startups / Shared Trip */}
          {!isPartner && mode === 'office' ? (
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#18191B]">
                    Office Projects
                  </h2>
                  <p className="text-[11.5px] text-[#6C6E68] tabular-nums">
                    {activeWorkProjectsCount} active · {waitingWorkTeamCount} waiting on team
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  Open Board
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {workProjects
                  .filter((p) => p.status === 'Active')
                  .map((wp) => {
                    const wpOpenTasks = state.tasks.filter(
                      (t) => t.projectId === wp.id && t.status === 'Todo'
                    ).length;
                    return (
                      <div
                        key={wp.id}
                        className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium text-[#18191B]">
                            {wp.name}
                          </span>
                          <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10.5px] font-medium text-[#1E40AF] tabular-nums">
                            {wpOpenTasks} open
                          </span>
                        </div>
                        <div className="mt-1 text-[11.5px] text-[#6C6E68]">
                          {wp.slot} · Next: {wp.nextMilestone}
                        </div>
                      </div>
                    );
                  })}
                {workProjects.filter((p) => p.status === 'Active').length === 0 && (
                  <p className="rounded-xl border border-dashed border-[#E5E7EB] px-3 py-4 text-center text-[12px] text-[#6B7280]">
                    No active office projects yet. Click Open Board to add one.
                  </p>
                )}
              </div>
            </section>
          ) : !isPartner && (mode === 'all' || mode === 'startup') ? (
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#18191B]">
                    Active Projects
                  </h2>
                  <p className="text-[11.5px] text-[#6C6E68] tabular-nums">
                    Focus Limit: {activeFocusTracksCount} / 3 · Monthly Income{' '}
                    {formatMoney(totalStartupMrr, state.currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  View All
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {startups
                  .filter((s) => s.status === 'Active')
                  .map((st, stIdx) => (
                    <motion.div
                      key={st.id}
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.15 }}
                      className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8]/75 p-4 transition-colors hover:border-[#D1D5DB] hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[#18191B]">
                          {st.name}
                        </span>
                        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#15803D] tabular-nums">
                          {st.stage} ·{' '}
                          {formatMoney(st.monthlyRevenue ?? 0, state.currency)}
                        </span>
                      </div>
                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11.5px] tabular-nums">
                        {(st.metrics ?? []).slice(0, 2).map((m, mIdx) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#EAECE5] bg-white px-2.5 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[10.5px] text-[#6C6E68]">
                                {m.label}
                              </div>
                              <div className="font-semibold text-[#18191B]">
                                {m.value}
                              </div>
                            </div>
                            <svg
                              viewBox="0 0 36 16"
                              fill="none"
                              aria-hidden="true"
                              className="h-4 w-8 shrink-0"
                            >
                              <path
                                d={
                                  mIdx === 0
                                    ? 'M2 13 L10 9 L18 11 L26 5 L34 2'
                                    : 'M2 12 L10 10 L18 7 L26 8 L34 3'
                                }
                                stroke={
                                  (stIdx + mIdx) % 2 === 0
                                    ? '#10B981'
                                    : '#4F46E5'
                                }
                                strokeWidth="1.6"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#EAECE5]">
                        <div
                          className="h-full rounded-full bg-[#10B981]"
                          style={{
                            width: `${Math.min(100, Math.max(25, 85 - stIdx * 18))}%`,
                          }}
                        />
                      </div>
                    </motion.div>
                  ))}
              </div>
            </section>
          ) : (
            <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#111827]">
                  Next Escape &amp; Couple
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('life')}
                  className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                >
                  Open Travel
                </button>
              </div>
              {nextTrip && (
                <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 tabular-nums">
                  <div className="text-[13.5px] font-semibold text-[#111827]">
                    {nextTrip.destination}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#6B7280]">
                    {nextTrip.dates} · {nextTrip.status}
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#059669]"
                      style={{
                        width: `${Math.min(100, Math.round((nextTrip.saved / Math.max(1, nextTrip.budget)) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11.5px] font-medium text-[#059669]">
                    {Math.round(
                      (nextTrip.saved / Math.max(1, nextTrip.budget)) * 100
                    )}
                    % funded ({formatMoney(nextTrip.saved, state.currency)} /{' '}
                    {formatMoney(nextTrip.budget, state.currency)})
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* COLLAPSIBLE INSIGHTS, CHARTS & QUICK NOTES STRIP (Keeps Home Clutter-Free) */}
      <section className="rounded-[20px] border border-[#E5E7E0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#18191B]">
              {!isPartner && mode === 'office'
                ? 'Work Summary & Office Projects'
                : !isPartner && mode === 'startup'
                  ? 'Project Income & Quick Notes'
                  : 'Financial Summary, Charts & Notes'}
            </h2>
            <span className="text-[12px] text-[#6C6E68] tabular-nums">
              {!isPartner && mode === 'office'
                ? `Office Projects: ${activeWorkProjectsCount} · Waiting on Team: ${waitingWorkTeamCount} · Today: ${visibleTodoTasks.length}`
                : !isPartner && mode === 'startup'
                  ? `Monthly Income: ${formatMoney(totalStartupMrr, state.currency)} · Monthly Expenses: ${formatMoney(totalStartupBurn, state.currency)}`
                  : `Net Worth: ${formatMoney(netWorth, state.currency)} · Monthly Balance: ${
                      isPartner
                        ? '••••••'
                        : formatMoney(netSurplus, state.currency)
                    }`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWealthOverride(!wealthExpanded)}
            className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
          >
            {wealthExpanded ? 'Hide Details' : 'Show Details'}
          </button>
        </div>

        {wealthExpanded && (
          <div className="space-y-5 border-t border-[#EAECE5] p-5">
            {mode === 'office' && !isPartner ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Active Office Projects
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {activeWorkProjectsCount}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#1D4ED8]">
                    Office Projects &amp; Tasks
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Waiting on Team
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {waitingWorkTeamCount}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#E11D48]">
                    Open Team Board
                  </div>
                </button>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left">
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Work Tasks Today
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {visibleTodoTasks.length}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#059669]">
                    Work tasks only
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAnchorModalOpen(true)}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Next Daily Event
                  </div>
                  <div className="mt-2 truncate text-[16px] font-semibold text-[#111827]">
                    {modeAnchors[0]?.title ?? 'Add Daily Event'}
                  </div>
                  <div className="mt-1.5 text-[11.5px] text-[#6B7280] tabular-nums">
                    {modeAnchors[0]
                      ? `${modeAnchors[0].time} · Click to customize`
                      : 'Customize in Daily Events'}
                  </div>
                </button>
              </div>
            ) : mode === 'startup' && !isPartner ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Monthly Project Income
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {formatMoney(totalStartupMrr, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#0D9488]">
                    Recurring side project income
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('startups')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Monthly Project Expenses
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {formatMoney(totalStartupBurn, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#E11D48]">
                    Tools, hosting &amp; domains
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('assets')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left hover:bg-white"
                >
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Projects &amp; Ownership Value
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {formatMoney(digitalIpValue, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#6D28D9]">
                    {state.assetPipeline.length} active plans
                  </div>
                </button>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left">
                  <div className="text-[12px] font-medium text-[#6B7280]">
                    Project Tasks Due
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-[#111827] tabular-nums">
                    {visibleTodoTasks.length}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#059669]">
                    Ready for evening / Sunday focus
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => onNavigate('assets')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left transition-colors hover:bg-white"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280]">
                      <WalletIcon className="h-4 w-4 text-[#6D28D9]" />
                      Total Net Worth
                    </span>
                    <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#6D28D9]">
                      +11.4% YoY
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatMoney(netWorth, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
                    {state.investments.length} investments ·{' '}
                    {state.ownedAssets.length} owned assets
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left transition-colors hover:bg-white"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280]">
                      <GrowthIcon className="h-4 w-4 text-[#059669]" />
                      Monthly Net Cashflow
                    </span>
                    {!isPartner && (
                      <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#059669] tabular-nums">
                        {savingsRate}% surplus
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {isPartner
                      ? '••••••'
                      : formatMoney(netSurplus, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#6B7280] tabular-nums">
                    {isPartner
                      ? 'Masked in Partner View'
                      : `In: ${formatMoney(monthlyIncome, state.currency)} · Out: ${formatMoney(monthlyExpense, state.currency)}`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate(isPartner ? 'assets' : 'startups')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left transition-colors hover:bg-white"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280]">
                      <NavIcon view="startups" className="h-4 w-4 text-[#0D9488]" />
                      {isPartner ? 'Joint Property & Savings' : 'Monthly Project Income'}
                    </span>
                    <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#0D9488]">
                      {isPartner
                        ? '2027 Goal'
                        : `${startups.filter((s) => s.status === 'Active').length} Active`}
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {isPartner
                      ? formatMoney(
                          state.reserveGoals.find((r) => r.key === 'emergency')
                            ?.currentBalance ?? 0,
                          state.currency
                        )
                      : formatMoney(totalStartupMrr, state.currency)}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#6B7280]">
                    {isPartner
                      ? `${state.landPlots.length} Land Plots · Emergency & Baby Reserve`
                      : 'Track custom per-startup KPIs'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('life')}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 text-left transition-colors hover:bg-white"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280]">
                      <PlaneIcon className="h-4 w-4 text-[#E11D48]" />
                      Next Escape &amp; Couple
                    </span>
                    <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#E11D48]">
                      {nextTrip?.status ?? 'Plan'}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-[14.5px] font-semibold text-[#111827]">
                    {nextTrip ? nextTrip.destination : 'Plan Next Escape'}
                  </div>
                  <div className="mt-1.5 text-[11.5px] text-[#6B7280] tabular-nums">
                    {nextTrip
                      ? `${nextTrip.dates} · ${Math.round((nextTrip.saved / Math.max(1, nextTrip.budget)) * 100)}% funded`
                      : 'Add a trip in Married Life & Travel'}
                  </div>
                </button>
              </div>
            )}

            {(mode === 'all' || mode === 'personal' || isPartner) && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                        6-Month Cashflow Trajectory
                      </h3>
                      <p className="text-[11.5px] text-[#6B7280]">
                        {isPartner
                          ? 'Monthly shared household cashflow'
                          : 'Monthly income vs outflow across job, startups & living'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11.5px] text-[#6B7280]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#059669]" />
                        Income
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#93C5FD]" />
                        Outflow
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex h-40 items-end justify-between gap-3 border-b border-[#E5E7EB] pb-2">
                    {monthlyTrend.map((m) => {
                      const incHeight = Math.max(
                        10,
                        Math.round((m.income / maxTrendVal) * 100)
                      );
                      const expHeight = Math.max(
                        8,
                        Math.round((m.expense / maxTrendVal) * 100)
                      );
                      return (
                        <div
                          key={m.month}
                          className="flex flex-1 flex-col items-center gap-2"
                        >
                          <div className="flex h-28 w-full items-end justify-center gap-1.5">
                            <div
                              className="w-3.5 rounded-t bg-[#059669] transition-all sm:w-5"
                              style={{ height: `${incHeight}%` }}
                              title={`${m.month} Income: ${formatMoney(m.income, state.currency)}`}
                            />
                            <div
                              className="w-3.5 rounded-t bg-[#93C5FD] transition-all sm:w-5"
                              style={{ height: `${expHeight}%` }}
                              title={`${m.month} Outflow: ${formatMoney(m.expense, state.currency)}`}
                            />
                          </div>
                          <span className="text-[11.5px] font-medium text-[#6B7280]">
                            {m.month}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                        Wealth Allocation
                      </h3>
                      <p className="text-[11.5px] text-[#6B7280]">
                        Live split across investments &amp; owned assets
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('assets')}
                      className="text-[12px] font-medium text-[#6D28D9] hover:underline"
                    >
                      Details
                    </button>
                  </div>

                  <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
                    <div className="relative h-36 w-36 shrink-0">
                      <svg
                        viewBox="0 0 36 36"
                        className="h-full w-full -rotate-90"
                      >
                        <circle
                          cx="18"
                          cy="18"
                          r="14"
                          fill="none"
                          stroke="#E5E7EB"
                          strokeWidth="4.2"
                        />
                        {allocationSegments.map((seg) => (
                          <circle
                            key={seg.label}
                            cx="18"
                            cy="18"
                            r="14"
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="4.2"
                            strokeDasharray={`${seg.rawPct * 0.8796} 87.96`}
                            strokeDashoffset={-seg.offset * 0.8796}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
                          Net Worth
                        </span>
                        <span className="text-[12px] font-semibold text-[#111827] tabular-nums">
                          {formatMoney(netWorth, state.currency)}
                        </span>
                      </div>
                    </div>

                    <div className="w-full flex-1 space-y-2">
                      {allocationSegments.map((seg) => (
                        <div
                          key={seg.label}
                          className="flex items-center justify-between text-[12px]"
                        >
                          <span className="flex items-center gap-2 text-[#4B5563]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span className="truncate">{seg.label}</span>
                          </span>
                          <span className="font-semibold text-[#111827] tabular-nums">
                            {seg.pct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECONDARY ROW (Expanded inside Insights so Home opens completely clutter-free) */}
      {wealthExpanded && (
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
        {!isPartner && activeDecisions.length > 0 && (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {activeDecisions.slice(0, 1).map((dec) => (
                <motion.div
                  key={dec.id}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.25}
                  whileDrag={{ rotate: 2, scale: 1.01 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 110) resolveBinaryDecision(dec.id, 'A');
                    else if (info.offset.x < -110)
                      resolveBinaryDecision(dec.id, 'B');
                  }}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 100 }}
                  className="cursor-grab rounded-xl border border-[#E5E7EB] bg-white p-5 active:cursor-grabbing"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#5B21B6]">
                      Pick A or B · {dec.category}
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                      {dec.impactNote}
                    </span>
                  </div>
                  <div className="mt-2 text-[14px] font-semibold text-[#111827]">
                    {dec.title}
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#6B7280]">
                    {dec.context}
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => resolveBinaryDecision(dec.id, 'A')}
                      className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-left text-[12px] font-medium text-[#111827] hover:bg-white"
                    >
                      <span className="font-semibold text-[#059669]">A:</span>{' '}
                      {dec.optionA}
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveBinaryDecision(dec.id, 'B')}
                      className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-left text-[12px] font-medium text-[#111827] hover:bg-white"
                    >
                      <span className="font-semibold text-[#6B7280]">B:</span>{' '}
                      {dec.optionB}
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {(mode === 'all' || mode === 'personal' || isPartner) && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                Wishlist Progress
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveSpaceId('space-wishlist-movies');
                  onNavigate('spaces');
                }}
                className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
              >
                View All
              </button>
            </div>
            <div className="mt-3 space-y-3">
              {topWishlist.map((w) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (w.savedAmount / Math.max(1, w.targetAmount)) * 100
                  )
                );
                return (
                  <div
                    key={w.id}
                    className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="truncate font-medium text-[#111827]">
                        {w.title}
                      </span>
                      <span className="shrink-0 font-semibold text-[#111827] tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-[#059669]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-[#6B7280] tabular-nums">
                      {formatMoney(w.savedAmount, state.currency)} of{' '}
                      {formatMoney(w.targetAmount, state.currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {isPartner && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                Shared Household &amp; Groceries
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-[12px] font-medium text-[#059669] hover:underline"
              >
                ₹94k Roadmap
              </button>
            </div>

            {(() => {
              const em = state.reserveGoals.find((r) => r.key === 'emergency');
              const baby = state.reserveGoals.find((r) => r.key === 'baby');
              const famSi = state.standingInstructions.find(
                (s) => s.kind === 'family'
              );
              return (
                <div className="mt-3 space-y-2 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-[12px] tabular-nums">
                  {em && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#4B5563]">Emergency Fund</span>
                      <span className="font-semibold text-[#111827]">
                        {formatMoney(em.currentBalance, state.currency)} /{' '}
                        {formatMoney(em.targetAmount, state.currency)}
                      </span>
                    </div>
                  )}
                  {baby && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#4B5563]">Baby Reserve</span>
                      <span className="font-semibold text-[#6D28D9]">
                        {formatMoney(baby.currentBalance, state.currency)} /{' '}
                        {formatMoney(baby.targetAmount, state.currency)}
                      </span>
                    </div>
                  )}
                  {famSi && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#4B5563]">Family Support</span>
                      <span
                        className={`font-medium ${
                          famSi.executedThisMonth
                            ? 'text-[#059669]'
                            : 'text-[#D97706]'
                        }`}
                      >
                        {formatMoney(famSi.amount, state.currency)} ·{' '}
                        {famSi.executedThisMonth ? 'Logged' : 'Pending'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11.5px] text-[#6B7280]">
                <span>Shared Grocery &amp; Meal Prep</span>
                <button
                  type="button"
                  onClick={() => onNavigate('life')}
                  className="font-medium text-[#111827] hover:underline"
                >
                  Open List
                </button>
              </div>
              <ul className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
                {state.groceries.slice(0, 4).map((g) => (
                  <li key={g.id} className="flex items-center gap-2 px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => toggleGroceryItem(g.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                          g.done
                            ? 'border-[#059669] bg-[#059669]'
                            : 'border-[#D1D5DB] bg-white'
                        }`}
                      >
                        {g.done && (
                          <span className="h-1.5 w-2 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                        )}
                      </span>
                      <span
                        className={`truncate text-[12px] ${
                          g.done ? 'text-[#9CA3AF] line-through' : 'text-[#111827]'
                        }`}
                      >
                        {g.name}
                      </span>
                    </button>
                    <span className="shrink-0 text-[10.5px] text-[#6B7280]">
                      {g.category}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {!isPartner && mode !== 'office' && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                <BoltIcon className="h-4 w-4 text-[#059669]" />
                Daily Energy &amp; Quick Notes
              </h2>
              <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-semibold text-[#111827] tabular-nums">
                {state.energyCheckIn.score}/10
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] text-[#6B7280] tabular-nums">
                  <span>Energy Level</span>
                  <span>{state.energyCheckIn.sleepHours}h sleep</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  aria-label="Daily energy score"
                  value={state.energyCheckIn.score}
                  onChange={(e) => {
                    const score = Number(e.target.value);
                    updateEnergyCheckIn({ score });
                    if (score <= 5) setEnergyFilter('Low Admin');
                  }}
                  className="mt-1 w-full accent-[#059669]"
                />
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[#374151]">
                <input
                  type="checkbox"
                  checked={state.energyCheckIn.workoutDone}
                  onChange={(e) =>
                    updateEnergyCheckIn({ workoutDone: e.target.checked })
                  }
                  className="accent-[#059669]"
                />
                Workout / Walk Done
              </label>
            </div>

            <form
              onSubmit={handleBrainDumpSubmit}
              className="mt-4 flex gap-1.5 border-t border-[#F3F4F6] pt-3"
            >
              <input
                type="text"
                value={brainDumpInput}
                onChange={(e) => setBrainDumpInput(e.target.value)}
                placeholder="Quick commute note..."
                className="min-w-0 flex-1 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1.5 text-[12px]"
              />
              <button
                type="submit"
                className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
              >
                Save
              </button>
            </form>
            {zoneBrainDump.length > 0 && (
              <ul className="mt-2 divide-y divide-[#F3F4F6]">
                {zoneBrainDump.slice(0, 3).map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-2 py-1.5 text-[12px] text-[#4B5563]"
                  >
                    <span className="truncate">{b.text}</span>
                    <button
                      type="button"
                      onClick={() => deleteBrainDump(b.id)}
                      aria-label={`Delete note ${b.text}`}
                      className="rounded p-1 text-[#9CA3AF] hover:text-red-600"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {!isPartner && mode === 'office' && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                Office Calendar Reminders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
              >
                Open Calendar
              </button>
            </div>
            {filteredReminders.length === 0 ? (
              <p className="mt-3 text-[12px] text-[#6B7280]">
                No upcoming Office calendar reminders scheduled.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F3F4F6]">
                {filteredReminders.slice(0, 4).map((r) => (
                  <li key={r.id} className="py-2">
                    <div className="truncate text-[12.5px] font-medium text-[#111827]">
                      {r.title}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                      <span>
                        {r.date} · {formatTime12h(r.time)}
                      </span>
                      <span
                        className={
                          r.syncedToGoogle ? 'text-[#059669]' : 'text-[#D97706]'
                        }
                      >
                        {r.syncedToGoogle ? 'Google Synced' : 'Pending'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {(mode === 'all' || mode === 'personal' || isPartner) && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111827]">
                Daily Rhythm &amp; Reminders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('life')}
                className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
              >
                Life &amp; Travel
              </button>
            </div>
            <ul className="mt-3 divide-y divide-[#F3F4F6]">
              {state.habits.map((h) => (
                <li key={h.id} className="flex items-center gap-2.5 py-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={h.completedToday}
                    onClick={() => toggleHabit(h.id)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      h.completedToday
                        ? 'border-[#059669] bg-[#059669]'
                        : 'border-[#D1D5DB] bg-white'
                    }`}
                  >
                    {h.completedToday && (
                      <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                    )}
                  </button>
                  <span
                    className={`truncate text-[12.5px] ${
                      h.completedToday
                        ? 'text-[#9CA3AF] line-through'
                        : 'text-[#111827]'
                    }`}
                  >
                    {h.title}
                  </span>
                </li>
              ))}
            </ul>
            <ul className="mt-2 divide-y divide-[#F3F4F6] border-t border-[#F3F4F6] pt-2">
              {filteredReminders.slice(0, 2).map((r) => (
                <li key={r.id} className="py-1.5">
                  <div className="truncate text-[12px] font-medium text-[#111827]">
                    {r.title}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                    <span>
                      {r.date} · {formatTime12h(r.time)}
                    </span>
                    <span
                      className={
                        r.syncedToGoogle ? 'text-[#059669]' : 'text-[#D97706]'
                      }
                    >
                      {r.syncedToGoogle ? 'GCal Synced' : 'Pending'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      )}

      {/* MODAL POPUP 1: ADD TASK */}
      <Modal
        open={isTaskModalVisible}
        onClose={closeTaskModal}
        title="Add New Task"
        subtitle="1. What needs doing -> 2. Effort & time -> 3. Project & ownership"
        accentColor="#059669"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          {/* 1. Primary Task Intent */}
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Task Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Finalize Kyoto hotel bookings with spouse"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] focus:border-[#059669] focus:bg-white focus:outline-none"
            />
          </div>

          {/* 2. Effort & Est. Minutes Paired Together (Changing Effort Updates Minutes) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-medium text-[#334155]">
                Effort Level
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {ENERGY_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setTaskEnergy(lvl);
                      if (lvl === 'Low Admin') setTaskMinutes(30);
                      if (lvl === 'Medium Ops') setTaskMinutes(45);
                      if (lvl === 'High Build') setTaskMinutes(120);
                    }}
                    className={`rounded-lg border py-2 text-[11.5px] font-medium ${
                      taskEnergy === lvl
                        ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    {formatEnergyLabel(lvl)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Est. Minutes
              </label>
              <input
                type="number"
                min={5}
                max={480}
                step={5}
                value={taskMinutes}
                onChange={(e) => setTaskMinutes(Number(e.target.value) || 30)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          {/* 3. Project & Priority Paired Together */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-[12px] font-medium text-[#334155]">
                  Project
                </label>
                <button
                  type="button"
                  onClick={() => setInlineNewProjOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#059669] hover:underline"
                >
                  {inlineNewProjOpen ? 'Close' : '+ New Project'}
                </button>
              </div>
              <select
                aria-label="Task Project"
                value={effectiveTaskProjectId}
                onChange={(e) => setTaskProjectId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {modeActiveProjects.length === 0 ? (
                  <option value="">General (No Project Yet)</option>
                ) : (
                  modeActiveProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
              {inlineNewProjOpen && (
                <div className="mt-2 flex gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                  <input
                    type="text"
                    value={inlineProjName}
                    onChange={(e) => setInlineProjName(e.target.value)}
                    placeholder="Project name..."
                    className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                  />
                  <select
                    aria-label="New Project Pillar"
                    value={inlineProjPillar}
                    onChange={(e) =>
                      setInlineProjPillar(e.target.value as Pillar)
                    }
                    className="rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-[11px]"
                  >
                    {PILLARS.map((pl) => (
                      <option key={pl} value={pl}>
                        {formatPillarLabel(pl)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlineProjName.trim()) return;
                      addProject({
                        name: inlineProjName,
                        pillar: inlineProjPillar,
                        status: 'Active',
                        slot: 'Custom',
                        nextMilestone: 'Initial milestone',
                        isStartup: inlineProjPillar === 'Startup Sprints',
                      });
                      setInlineProjName('');
                      setInlineNewProjOpen(false);
                    }}
                    className="rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-[12px] font-medium text-[#334155]">
                  Priority Level
                </label>
                <button
                  type="button"
                  onClick={() => setInlineNewPriorityOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#059669] hover:underline"
                >
                  {inlineNewPriorityOpen ? 'Close' : '+ Priority'}
                </button>
              </div>
              <select
                aria-label="Task Priority Level"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {state.priorityLevels.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
              {inlineNewPriorityOpen && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={inlinePriorityName}
                    onChange={(e) => setInlinePriorityName(e.target.value)}
                    placeholder="e.g. P0 Critical"
                    className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlinePriorityName.trim()) return;
                      addPriorityLevel(inlinePriorityName);
                      setTaskPriority(inlinePriorityName.trim());
                      setInlinePriorityName('');
                      setInlineNewPriorityOpen(false);
                    }}
                    className="rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-[12px] font-medium text-[#334155]">
                  Team Member
                </label>
                <button
                  type="button"
                  onClick={() => setInlineNewMemberOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#059669] hover:underline"
                >
                  {inlineNewMemberOpen ? 'Close' : '+ Add Member'}
                </button>
              </div>
              <select
                aria-label="Task Team Member"
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {state.teamMembers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {inlineNewMemberOpen && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={inlineMemberName}
                    onChange={(e) => setInlineMemberName(e.target.value)}
                    placeholder="Member name..."
                    className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlineMemberName.trim()) return;
                      addTeamMember(inlineMemberName);
                      setTaskAssignee(inlineMemberName.trim());
                      setInlineMemberName('');
                      setInlineNewMemberOpen(false);
                    }}
                    className="rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Task Status
              </label>
              <select
                value={
                  taskBoardStatusId ||
                  (taskDelegationStatus === 'Waiting On'
                    ? boardColumns.find((c) => c.kind === 'waiting')?.id ?? 'Waiting On'
                    : boardColumns.find((c) => c.kind === 'active')?.id ?? 'Actionable')
                }
                onChange={(e) => {
                  const pickedId = e.target.value;
                  setTaskBoardStatusId(pickedId);
                  const col = boardColumns.find((c) => c.id === pickedId);
                  setTaskDelegationStatus(
                    col?.kind === 'waiting' ? 'Waiting On' : 'Actionable'
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {boardColumns
                  .filter((c) => c.kind !== 'done')
                  .map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeTaskModal}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Task
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL POPUP 3: ADD WISHLIST */}
      <Modal
        open={wishModalOpen}
        onClose={() => setWishModalOpen(false)}
        title="Add Wishlist / Bucket List Item"
        subtitle="Track gear, travel dreams, or couple goals"
        accentColor="#D97706"
      >
        <form onSubmit={handleSaveWish} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Item or Experience
            </label>
            <input
              type="text"
              autoFocus
              required
              value={wishTitle}
              onChange={(e) => setWishTitle(e.target.value)}
              placeholder="e.g. Switzerland Glacier Express with Spouse"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={wishCategory}
                onChange={(e) =>
                  setWishCategory(e.target.value as WishlistItem['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px]"
              >
                <option value="Travel">Travel</option>
                <option value="Tech & Gear">Tech & Gear</option>
                <option value="Home & Couple">Home & Couple</option>
                <option value="Lifestyle">Lifestyle</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Cost
              </label>
              <input
                type="number"
                min={0}
                value={wishTarget}
                onChange={(e) => setWishTarget(e.target.value)}
                placeholder="50000"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Saved So Far
              </label>
              <input
                type="number"
                min={0}
                value={wishSaved}
                onChange={(e) => setWishSaved(e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Note
            </label>
            <input
              type="text"
              value={wishNote}
              onChange={(e) => setWishNote(e.target.value)}
              placeholder="Why this matters or target date..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWishModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#D97706] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#B45309]"
            >
              Add to Wishlist
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL POPUP 4: ADD CUSTOM DAILY EVENT */}
      <Modal
        open={anchorModalOpen}
        onClose={() => setAnchorModalOpen(false)}
        title="Add Daily Recurring Event"
        subtitle="Create any daily routine, pickup, standup, or habit for this mode"
        accentColor="#059669"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newAnchorTitle.trim()) return;
            addDailyAnchor({
              title: newAnchorTitle,
              time: newAnchorTime,
              mode,
              doneToday: false,
            });
            setNewAnchorTitle('');
            setAnchorModalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Event / Task Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={newAnchorTitle}
              onChange={(e) => setNewAnchorTitle(e.target.value)}
              placeholder="e.g. Evening Walk, Wife Pickup, or Standup"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Daily Time
            </label>
            <SingleTimeDropdown
              value={newAnchorTime}
              onChange={setNewAnchorTime}
              ariaLabel="Daily recurring event time"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAnchorModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Daily Event
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL POPUP 5: ADD UPCOMING BIRTHDAY / RENEWAL */}
      <Modal
        open={upcomingModalOpen}
        onClose={() => setUpcomingModalOpen(false)}
        title="Add Upcoming Birthday or Renewal"
        subtitle="Surfaces in the 30-day Upcoming countdown inside Daily Events"
        accentColor="#D97706"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!upTitle.trim() || !upDate) return;
            addUpcomingEvent({
              title: upTitle,
              date: upDate,
              kind: upKind,
              note: upNote.trim() || undefined,
            });
            setUpTitle('');
            setUpNote('');
            setUpcomingModalOpen(false);
            setAnchorCardTab('upcoming');
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={upTitle}
              onChange={(e) => setUpTitle(e.target.value)}
              placeholder="e.g. Spouse Birthday, Tenant Rent, Domain Renewal"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Date
              </label>
              <input
                type="date"
                required
                value={upDate}
                onChange={(e) => setUpDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Type
              </label>
              <select
                value={upKind}
                onChange={(e) =>
                  setUpKind(e.target.value as UpcomingEvent['kind'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="Birthday">Birthday</option>
                <option value="Anniversary">Anniversary</option>
                <option value="Rent Collection">Rent Collection</option>
                <option value="Bill Due">Bill Due</option>
                <option value="Renewal">Renewal</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Note (Optional)
            </label>
            <input
              type="text"
              value={upNote}
              onChange={(e) => setUpNote(e.target.value)}
              placeholder="Gift idea, amount, or reminder detail..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUpcomingModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#D97706] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#B45309]"
            >
              Save Reminder
            </button>
          </div>
        </form>
      </Modal>
      <TaskDetailDrawer
        task={detailTask}
        onClose={() => setDetailTask(null)}
      />
    </motion.div>
  );
}
