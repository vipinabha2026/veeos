import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBin6Line,
  RiDraggable,
  RiFilter3Line,
  RiFocus3Line,
  RiInboxLine,
  RiLayoutGridLine,
  RiLineChartLine,
  RiListCheck2,
  RiMoreFill,
  RiPencilLine,
  RiSearchLine,
  RiSendPlane2Line,
  RiSideBarLine,
  RiTimeLine,
  RiWallet3Line,
} from 'react-icons/ri';
import { useCadence } from '../context/CadenceContext';
import {
  ENERGY_LEVELS,
  PROJECT_STATUSES,
  formatEnergyLabel,
  formatMoney,
  type EnergyLevel,
  type Project,
  type ProjectStatus,
  type Task,
} from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isAnyDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { formatTimeRangeText12h } from '../utils/timeFormat';
import {
  getBoardStatusStyle,
  getProjectStatusStyle,
  getTaskBoardColumnId,
  resolveBoardStatuses,
} from '../utils/statusStyles';
import { BrandLogo } from './BrandLogo';
import { ScheduleSlotPicker } from './ScheduleSlotPicker';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import {
  DeleteProjectTransferModal,
  RenameProjectModal,
} from './ProjectManageModals';

const STAGES: NonNullable<Project['stage']>[] = [
  'Idea',
  'MVP',
  'Revenue',
  'Scaling',
  'Parked',
];

const LEFT_PANEL_KEY = 'veeos_projects_left_width_v1';
const INSPECTOR_PANEL_KEY = 'veeos_projects_inspector_width_v1';
const DEFAULT_LEFT_WIDTH = 292;
const DEFAULT_INSPECTOR_WIDTH = 340;

function getPriorityStyle(priority?: string): string {
  switch ((priority ?? 'Medium').toLowerCase()) {
    case 'urgent':
      return 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]';
    case 'high':
      return 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]';
    case 'low':
      return 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]';
    case 'medium':
    default:
      return 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
  }
}

function getInitials(name?: string): string {
  const clean = (name ?? 'Me').trim();
  if (!clean) return 'M';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 1).toUpperCase();
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function getShortTaskKey(projectName: string | undefined, taskId: string): string {
  const prefix = (projectName ?? 'PR')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 2)
    .toUpperCase() || 'PR';
  const suffix = taskId.replace(/[^a-zA-Z0-9]/g, '').slice(-3).toUpperCase();
  return `${prefix}-${suffix}`;
}

function estimateFocusHoursLabel(slot: string): {
  timeText: string;
  durationText: string;
  startPct: number;
  widthPct: number;
} {
  const formatted = formatTimeRangeText12h(slot);
  // Attempt to extract two times for visual window bar
  const match = formatted.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );
  if (match) {
    const toMins = (h: string, m: string, mer: string) => {
      let hr = Number(h) % 12;
      if (mer.toUpperCase() === 'PM') hr += 12;
      return hr * 60 + Number(m);
    };
    const start = toMins(match[1], match[2], match[3]);
    let end = toMins(match[4], match[5], match[6]);
    if (end <= start) end += 60;
    const hrs = ((end - start) / 60).toFixed(end - start === 60 || (end - start) % 60 === 0 ? 0 : 1);
    return {
      timeText: `${match[1]}:${match[2]} ${match[3].toUpperCase()} – ${match[4]}:${match[5]} ${match[6].toUpperCase()}`,
      durationText: `${hrs} hr${hrs === '1' ? '' : 's'} focus window`,
      startPct: Math.max(0, Math.min(85, (start / 1440) * 100)),
      widthPct: Math.max(10, Math.min(100 - (start / 1440) * 100, ((end - start) / 1440) * 100)),
    };
  }
  return {
    timeText: formatted || 'Flexible schedule',
    durationText: 'Custom focus window',
    startPct: 37,
    widthPct: 18,
  };
}

function parseNumericMetric(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function MiniAreaSparkline({
  color = '#6366F1',
  id,
}: {
  color?: string;
  id: string;
}) {
  return (
    <svg
      viewBox="0 0 220 34"
      preserveAspectRatio="none"
      className="h-8 w-full"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path
        d="M0 30 C 40 28, 70 24, 110 20 C 145 16, 175 18, 220 5 L220 34 L0 34 Z"
        fill={`url(#spark-${id})`}
      />
      <path
        d="M0 30 C 40 28, 70 24, 110 20 C 145 16, 175 18, 220 5"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.78"
      />
    </svg>
  );
}

function getActiveDayFlags(slot: string): boolean[] {
  // [M, T, W, T, F, S, S]
  const l = (slot ?? '').toLowerCase();
  if (l.includes('daily')) return [true, true, true, true, true, true, true];
  if (l.includes('mon–sat') || l.includes('mon-sat'))
    return [true, true, true, true, true, true, false];
  if (l.includes('mon–fri') || l.includes('mon-fri') || l.includes('weekday'))
    return [true, true, true, true, true, false, false];
  if (l.includes('weekend'))
    return [false, false, false, false, false, true, true];
  if (l.includes('sunday'))
    return [false, false, false, false, false, false, true];
  if (l.includes('saturday'))
    return [false, false, false, false, false, true, false];
  const flags = [false, false, false, false, false, false, false];
  if (l.includes('mon')) flags[0] = true;
  if (l.includes('tue')) flags[1] = true;
  if (l.includes('wed')) flags[2] = true;
  if (l.includes('thu')) flags[3] = true;
  if (l.includes('fri')) flags[4] = true;
  if (l.includes('sat')) flags[5] = true;
  if (l.includes('sun')) flags[6] = true;
  if (flags.some(Boolean)) return flags;
  return [true, false, true, false, true, false, false];
}

interface ProjectsWorkspaceProps {
  mode: 'overview' | 'board';
  isWorkZone?: boolean;
  startups: Project[];
  selectedStartup: Project | undefined;
  onSelectProject: (id: string) => void;
  onOpenAddProject: () => void;
  onOpenAddGoal: () => void;
}

export function ProjectsWorkspace({
  mode,
  isWorkZone = false,
  startups,
  selectedStartup,
  onSelectProject,
  onOpenAddProject,
  onOpenAddGoal,
}: ProjectsWorkspaceProps) {
  const {
    state,
    updateProjectStatus,
    updateStartupFields,
    updateStartupMetric,
    deleteStartupMetric,
    addTask,
    updateTask,
    toggleTask,
    reorderTasks,
    deleteTask,
    addTaskComment,
    moveTaskToProject,
    copilotFocusTarget,
    setCopilotFocusTarget,
  } = useCadence();

  useEffect(() => {
    if (!copilotFocusTarget) return;
    if (copilotFocusTarget.kind === 'project') {
      const targetTitle = copilotFocusTarget.title?.toLowerCase() ?? '';
      const proj =
        state.projects.find((p) => p.id === copilotFocusTarget.id) ??
        (targetTitle
          ? state.projects.find((p) => p.name.toLowerCase().includes(targetTitle))
          : undefined);
      if (proj) {
        onSelectProject(proj.id);
      }
      setCopilotFocusTarget(null);
    } else if (copilotFocusTarget.kind === 'task') {
      const targetTitle = copilotFocusTarget.title?.toLowerCase() ?? '';
      const task =
        state.tasks.find((t) => t.id === copilotFocusTarget.id) ??
        (targetTitle
          ? state.tasks.find((t) => t.title.toLowerCase().includes(targetTitle))
          : undefined);
      if (task) {
        if (task.projectId) onSelectProject(task.projectId);
        setDetailTask(task);
      }
      setCopilotFocusTarget(null);
    }
  }, [copilotFocusTarget, state.projects, state.tasks, onSelectProject, setCopilotFocusTarget]);

  const boardColumns = useMemo(() => resolveBoardStatuses(state), [state]);
  const defaultActiveBoardId =
    boardColumns.find((c) => c.kind === 'active')?.id ??
    boardColumns[0]?.id ??
    'Actionable';
  const doneColId =
    boardColumns.find((c) => c.kind === 'done')?.id ?? 'Completed';

  // --- Resizable Panels (Drag handles + collapse + persisted in localStorage) ---
  const [leftWidth, setLeftWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LEFT_PANEL_KEY));
      if (saved >= 220 && saved <= 480) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_LEFT_WIDTH;
  });
  const [leftCollapsed, setLeftCollapsed] = useState(false);

  const [inspectorWidth, setInspectorWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(INSPECTOR_PANEL_KEY));
      if (saved >= 270 && saved <= 520) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_INSPECTOR_WIDTH;
  });

  const resizingRef = useRef<{
    side: 'left' | 'inspector';
    startX: number;
    startWidth: number;
  } | null>(null);
  const [isDraggingDivider, setIsDraggingDivider] = useState<
    'left' | 'inspector' | null
  >(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const active = resizingRef.current;
      if (!active) return;
      if (active.side === 'left') {
        const next = Math.max(
          220,
          Math.min(480, active.startWidth + (e.clientX - active.startX))
        );
        setLeftWidth(next);
        try {
          localStorage.setItem(LEFT_PANEL_KEY, String(Math.round(next)));
        } catch {
          // ignore
        }
      } else {
        const next = Math.max(
          270,
          Math.min(520, active.startWidth - (e.clientX - active.startX))
        );
        setInspectorWidth(next);
        try {
          localStorage.setItem(INSPECTOR_PANEL_KEY, String(Math.round(next)));
        } catch {
          // ignore
        }
      }
    };
    const onUp = () => {
      if (!resizingRef.current) return;
      resizingRef.current = null;
      setIsDraggingDivider(null);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const startResize = (
    side: 'left' | 'inspector',
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    resizingRef.current = {
      side,
      startX: e.clientX,
      startWidth: side === 'left' ? leftWidth : inspectorWidth,
    };
    setIsDraggingDivider(side);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  // --- Shared UI State ---
  const [innerTab, setInnerTab] = useState<'tasks' | 'analytics'>('tasks');
  const [projectStatusFilter, setProjectStatusFilter] = useState<
    'All' | ProjectStatus
  >('All');
  const [projectFilterMenuOpen, setProjectFilterMenuOpen] = useState(false);
  const [focusPickerOpen, setFocusPickerOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState(false);
  const [milestoneDraft, setMilestoneDraft] = useState('');
  const [openGoalMenuId, setOpenGoalMenuId] = useState<string | null>(null);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);

  const [taskViewFilter, setTaskViewFilter] = useState<
    'all' | 'open' | 'completed'
  >('all');
  const [taskDateFilter, setTaskDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  // Add Task bar (inside Projects & Tasks)
  const [vTaskTitle, setVTaskTitle] = useState('');
  const [vTaskAssignee, setVTaskAssignee] = useState('Me');
  const [vTaskPriority, setVTaskPriority] = useState('Medium');
  const [vTaskBoardStatus, setVTaskBoardStatus] = useState<string>(
    defaultActiveBoardId
  );
  const [vTaskEnergy, setVTaskEnergy] = useState<EnergyLevel>('Medium Ops');
  const [vTaskMinutes, setVTaskMinutes] = useState(30);
  const effectiveVTaskBoardStatus = boardColumns.some(
    (c) => c.id === vTaskBoardStatus
  )
    ? vTaskBoardStatus
    : defaultActiveBoardId;

  // Modals / Drawers
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Team Board State
  const [boardDisplayMode, setBoardDisplayMode] = useState<'board' | 'list'>(
    'board'
  );
  const [boardProjectFilter, setBoardProjectFilter] = useState<string>('ALL');
  const [boardSearch, setBoardSearch] = useState('');
  const [boardAssigneeFilter, setBoardAssigneeFilter] = useState('ALL');
  const [boardPriorityFilter, setBoardPriorityFilter] = useState('ALL');
  const [collapsedCols, setCollapsedCols] = useState<Record<string, boolean>>({});
  const [collapsedListGroups, setCollapsedListGroups] = useState<
    Record<string, boolean>
  >({});
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [draggingOpenTaskId, setDraggingOpenTaskId] = useState<string | null>(null);
  const [dragOverOpenTaskId, setDragOverOpenTaskId] = useState<string | null>(null);
  const [quickAddColId, setQuickAddColId] = useState<string | null>(null);
  const [quickAddTitle, setQuickAddTitle] = useState('');
  const [boardAddOpen, setBoardAddOpen] = useState(false);
  const [boardAddProjectId, setBoardAddProjectId] = useState('');
  const [boardAddTitle, setBoardAddTitle] = useState('');

  // Right Task Inspector (Team Board List view)
  const [inspectedTaskId, setInspectedTaskId] = useState<string | null>(null);
  const [inspectorComment, setInspectorComment] = useState('');

  // Filtered projects for left rail
  const visibleProjects = useMemo(() => {
    if (projectStatusFilter === 'All') return startups;
    return startups.filter((p) => p.status === projectStatusFilter);
  }, [startups, projectStatusFilter]);

  const startupIds = useMemo(
    () => new Set(startups.map((s) => s.id)),
    [startups]
  );

  // Tasks for selected project
  const allProjectTasks = useMemo(
    () =>
      selectedStartup
        ? state.tasks.filter(
            (t) =>
              t.projectId === selectedStartup.id &&
              t.status !== 'Deleted' &&
              isAnyDateInRange([t.createdAt, t.completedAt], taskDateFilter)
          )
        : [],
    [state.tasks, selectedStartup, taskDateFilter]
  );

  const openProjectTasks = useMemo(
    () => allProjectTasks.filter((t) => t.status !== 'Completed'),
    [allProjectTasks]
  );
  const completedProjectTasks = useMemo(
    () => allProjectTasks.filter((t) => t.status === 'Completed'),
    [allProjectTasks]
  );

  const handleAddVentureTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !vTaskTitle.trim()) return;
    const pickedCol = boardColumns.find(
      (c) => c.id === effectiveVTaskBoardStatus
    );
    addTask({
      title: vTaskTitle.trim(),
      projectId: selectedStartup.id,
      energy: vTaskEnergy,
      priority: vTaskPriority,
      durationMinutes: vTaskMinutes,
      assignee: vTaskAssignee.trim() || 'Me',
      delegationStatus:
        pickedCol?.kind === 'waiting' ? 'Waiting On' : 'Actionable',
      boardStatus: effectiveVTaskBoardStatus,
    });
    setVTaskTitle('');
  };

  // Board filtered tasks
  const allStartupTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) => t.status !== 'Deleted' && startupIds.has(t.projectId)
      ),
    [state.tasks, startupIds]
  );

  const filteredBoardTasks = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    return allStartupTasks.filter((t) => {
      if (boardProjectFilter !== 'ALL' && t.projectId !== boardProjectFilter)
        return false;
      if (
        boardAssigneeFilter !== 'ALL' &&
        (t.assignee ?? 'Me') !== boardAssigneeFilter
      )
        return false;
      if (
        boardPriorityFilter !== 'ALL' &&
        (t.priority ?? 'Medium') !== boardPriorityFilter
      )
        return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [
    allStartupTasks,
    boardProjectFilter,
    boardAssigneeFilter,
    boardPriorityFilter,
    boardSearch,
  ]);

  const boardGroups = useMemo(
    () =>
      boardColumns.map((col) => ({
        ...col,
        items: filteredBoardTasks.filter(
          (t) => getTaskBoardColumnId(t, boardColumns) === col.id
        ),
      })),
    [boardColumns, filteredBoardTasks]
  );

  const inspectedTask = useMemo(
    () =>
      inspectedTaskId
        ? allStartupTasks.find((t) => t.id === inspectedTaskId) ?? null
        : null,
    [inspectedTaskId, allStartupTasks]
  );

  const handleQuickAddInColumn = (colId: string) => {
    const title = quickAddTitle.trim();
    const targetProject =
      boardProjectFilter !== 'ALL'
        ? startups.find((s) => s.id === boardProjectFilter)
        : selectedStartup ?? startups[0];
    if (!title || !targetProject) return;
    const pickedCol = boardColumns.find((c) => c.id === colId);
    addTask({
      title,
      projectId: targetProject.id,
      energy: 'Medium Ops',
      priority: 'Medium',
      durationMinutes: 25,
      assignee: 'Me',
      delegationStatus:
        pickedCol?.kind === 'waiting' ? 'Waiting On' : 'Actionable',
      boardStatus: colId,
    });
    setQuickAddTitle('');
    setQuickAddColId(null);
  };

  const handleBoardHeaderAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId =
      boardAddProjectId ||
      (boardProjectFilter !== 'ALL' ? boardProjectFilter : '') ||
      selectedStartup?.id ||
      startups[0]?.id;
    if (!boardAddTitle.trim() || !targetId) return;
    addTask({
      title: boardAddTitle.trim(),
      projectId: targetId,
      energy: 'Medium Ops',
      priority: 'Medium',
      durationMinutes: 25,
      assignee: 'Me',
      delegationStatus: 'Actionable',
      boardStatus: defaultActiveBoardId,
    });
    setBoardAddTitle('');
    setBoardAddOpen(false);
  };

  // =========================================================================
  // MODE: PROJECTS & TASKS (Images 1 & 2)
  // =========================================================================
  if (mode === 'overview') {
    const focusInfo = selectedStartup
      ? estimateFocusHoursLabel(selectedStartup.slot)
      : null;
    const revenue = selectedStartup?.monthlyRevenue ?? 0;
    const expenses = selectedStartup?.monthlyBurn ?? 0;
    const netProfit = revenue - expenses;
    const netMargin = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;

    return (
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:gap-0">
        {/* LEFT PANEL: SIDE PROJECTS */}
        {!leftCollapsed ? (
          <div
            style={{ width: undefined }}
            className="w-full shrink-0 space-y-2.5 lg:w-[var(--left-w)]"
            data-panel="side-projects"
            ref={(el) => {
              if (el) el.style.setProperty('--left-w', `${leftWidth}px`);
            }}
          >
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
              <h2 className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                {isWorkZone ? 'Office Projects' : 'Side Projects'} ({visibleProjects.length})
              </h2>
              <div className="flex shrink-0 items-center gap-1">
                {startups.length > 1 && (
                  <select
                    aria-label="Quick select project"
                    value={selectedStartup?.id ?? ''}
                    onChange={(e) => onSelectProject(e.target.value)}
                    className="max-w-[116px] truncate rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1E293B] focus:border-[#4F46E5] focus:outline-none"
                  >
                    {startups.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setProjectFilterMenuOpen((v) => !v)}
                    aria-label="Filter projects"
                    title="Filter by status"
                    className={`inline-flex h-6.5 w-6.5 items-center justify-center rounded-lg border text-[#64748B] transition-colors ${
                      projectStatusFilter !== 'All'
                        ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]'
                        : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <RiFilter3Line className="h-3.5 w-3.5" />
                  </button>
                  {projectFilterMenuOpen && (
                    <div className="absolute right-0 top-8 z-30 w-36 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg">
                      {(['All', ...PROJECT_STATUSES] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => {
                            setProjectStatusFilter(status);
                            setProjectFilterMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium ${
                            projectStatusFilter === status
                              ? 'bg-[#EEF2FF] text-[#4338CA]'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span>{status}</span>
                          {projectStatusFilter === status && (
                            <RiCheckLine className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLeftCollapsed(true)}
                  aria-label="Collapse projects panel"
                  title="Collapse panel"
                  className="hidden h-6.5 w-6.5 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] lg:inline-flex"
                >
                  <RiArrowLeftSLine className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Project Cards */}
            {visibleProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 text-center">
                <p className="text-[12px] text-[#64748B]">
                  No projects match this filter.
                </p>
                {projectStatusFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setProjectStatusFilter('All')}
                    className="mt-2 text-[11.5px] font-medium text-[#4F46E5] hover:underline"
                  >
                    Show all projects
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {visibleProjects.map((st) => {
                  const isSelected = selectedStartup?.id === st.id;
                  const openCount = state.tasks.filter(
                    (t) => t.projectId === st.id && t.status === 'Todo'
                  ).length;
                  const doneCount = state.tasks.filter(
                    (t) => t.projectId === st.id && t.status === 'Completed'
                  ).length;
                  const stStyle = getProjectStatusStyle(st.status);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSelectProject(st.id)}
                      className={`w-full rounded-xl border px-3.5 py-3 text-left transition-all ${
                        isSelected
                          ? 'border-[#6366F1]/70 bg-[#F8F9FF] shadow-[0_1px_3px_rgba(79,70,229,0.08)] ring-1 ring-[#6366F1]/20'
                          : 'border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#FCFDFE]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <BrandLogo name={st.name} kind="project" size="sm" />
                          <span className="truncate text-[13px] font-semibold text-[#0F172A]">
                            {st.name}
                          </span>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${stStyle.pillClass}`}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: stStyle.dotColor }}
                          />
                          {st.status}
                        </span>
                      </div>
                      {isWorkZone ? (
                        <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-[#64748B] tabular-nums">
                          <span>
                            {state.tasks.filter((t) => t.projectId === st.id && t.status === 'Todo').length} open
                          </span>
                          <span className="font-medium text-[#334155]">
                            {doneCount} completed
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-[#64748B] tabular-nums">
                            <span>Stage: {st.stage ?? 'Idea'}</span>
                            <span className="font-medium text-[#334155]">
                              Income: {formatMoney(st.monthlyRevenue ?? 0, state.currency)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
                            <span className="font-semibold text-[#4F46E5]">
                              {openCount} open task{openCount === 1 ? '' : 's'}
                            </span>
                            {doneCount > 0 && (
                              <span className="text-[#94A3B8]">
                                {doneCount} completed
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenAddProject}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-[12px] font-medium text-[#334155] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <RiAddLine className="h-3.5 w-3.5" />
              <span>{isWorkZone ? 'Add Office Project' : 'Add Side Project'}</span>
            </button>
          </div>
        ) : (
          <div className="hidden shrink-0 flex-col items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-1.5 py-2.5 lg:flex">
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              title="Expand projects panel"
              aria-label="Expand projects panel"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <RiSideBarLine className="h-3.5 w-3.5" />
            </button>
            <div className="space-y-1.5 pt-1">
              {visibleProjects.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  title={`${st.name} (${st.status})`}
                  onClick={() => onSelectProject(st.id)}
                  className={`rounded-lg p-1 transition-all ${
                    selectedStartup?.id === st.id
                      ? 'bg-[#EEF2FF] ring-1 ring-[#6366F1]/40'
                      : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <BrandLogo name={st.name} kind="project" size="sm" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* DRAGGABLE RESIZE HANDLE */}
        {!leftCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize projects panel"
            title="Drag to resize panel (double-click to reset)"
            onMouseDown={(e) => startResize('left', e)}
            onDoubleClick={() => {
              setLeftWidth(DEFAULT_LEFT_WIDTH);
              try {
                localStorage.setItem(LEFT_PANEL_KEY, String(DEFAULT_LEFT_WIDTH));
              } catch {
                // ignore
              }
            }}
            className="group relative hidden w-4 shrink-0 cursor-col-resize items-center justify-center lg:flex"
          >
            <span
              className={`h-16 w-[3px] rounded-full transition-colors ${
                isDraggingDivider === 'left'
                  ? 'bg-[#4F46E5]'
                  : 'bg-transparent group-hover:bg-[#CBD5E1]'
              }`}
            />
          </div>
        )}
        {leftCollapsed && <div className="hidden w-3 shrink-0 lg:block" />}

        {/* RIGHT PANEL: SELECTED PROJECT WORKSPACE */}
        <div className="min-w-0 flex-1 rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {!selectedStartup ? (
            <div className="flex flex-col items-center justify-center p-16 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]">
                <RiInboxLine className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-[#0F172A]">
                No side project selected
              </p>
              <p className="mt-1 text-[12.5px] text-[#64748B]">
                Create a side project to manage tasks, analytics, and goals.
              </p>
              <button
                type="button"
                onClick={onOpenAddProject}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#1E293B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#0F172A]"
              >
                <RiAddLine className="h-4 w-4" /> New Project
              </button>
            </div>
          ) : (
            <div className="p-5 sm:p-6">
              {/* Project Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BrandLogo
                    name={selectedStartup.name}
                    kind="project"
                    size="md"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A]">
                        {selectedStartup.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRenameModalOpen(true)}
                        title="Rename or edit project"
                        aria-label="Rename or edit project"
                        className="rounded-md p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
                      >
                        <RiPencilLine className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {!isWorkZone ? (
                      <div className="mt-0.5 flex items-center gap-1 text-[12px] text-[#64748B]">
                        <span>Stage:</span>
                        <select
                          aria-label="Project stage"
                          value={selectedStartup.stage ?? 'Idea'}
                          onChange={(e) =>
                            updateStartupFields(selectedStartup.id, {
                              stage: e.target.value as Project['stage'],
                            })
                          }
                          className="cursor-pointer bg-transparent font-medium text-[#334155] focus:outline-none"
                        >
                          {STAGES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[12px] text-[#64748B]">
                        Office Project · {openProjectTasks.length} open
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Controls: Active Pill + Focus Time Dropdown + Delete Project */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Project status"
                    value={selectedStartup.status}
                    onChange={(e) =>
                      updateProjectStatus(
                        selectedStartup.id,
                        e.target.value as ProjectStatus
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                      getProjectStatusStyle(selectedStartup.status).selectClass
                    }`}
                  >
                    {PROJECT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        • {s}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setFocusPickerOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      <span>
                        Focus:{' '}
                        {(() => {
                          const match = formatTimeRangeText12h(
                            selectedStartup.slot
                          ).match(
                            /(\d{1,2}:\d{2}\s*[AP]M)\s*[–-]\s*(\d{1,2}:\d{2}\s*[AP]M)/i
                          );
                          return match
                            ? `${match[1]} – ${match[2]}`
                            : 'Custom';
                        })()}
                      </span>
                      <RiArrowDownSLine className="h-3.5 w-3.5 text-[#64748B]" />
                    </button>
                    {focusPickerOpen && (
                      <div className="absolute right-0 top-9 z-30 w-[420px] max-w-[92vw] rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_12px_36px_rgba(15,23,42,0.12)]">
                        <div className="mb-2.5 flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-[#0F172A]">
                            Schedule / Focus Time
                          </span>
                          <button
                            type="button"
                            onClick={() => setFocusPickerOpen(false)}
                            className="rounded-md p-0.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
                          >
                            <RiCloseLine className="h-4 w-4" />
                          </button>
                        </div>
                        <ScheduleSlotPicker
                          value={selectedStartup.slot}
                          defaultWork={isWorkZone}
                          compact
                          onChange={(nextSlot) =>
                            updateStartupFields(selectedStartup.id, {
                              slot: nextSlot,
                            })
                          }
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                  >
                    <RiDeleteBin6Line className="h-3.5 w-3.5" />
                    <span>Delete Project</span>
                  </button>
                </div>
              </div>

              {/* Inner Underline Tabs: Tasks | Analytics & Goals */}
              <div className="mt-5 flex items-center justify-between border-b border-[#E5E7EB]">
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => setInnerTab('tasks')}
                    className={`relative inline-flex items-center gap-1.5 pb-2.5 text-[12.5px] font-semibold transition-colors ${
                      innerTab === 'tasks'
                        ? 'text-[#0F172A]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <RiListCheck2 className="h-3.5 w-3.5" />
                    <span>Tasks</span>
                    <span className="rounded-full bg-[#334155] px-1.5 py-0.2 text-[10px] font-semibold text-white tabular-nums">
                      {allProjectTasks.filter((t) => t.status === 'Todo').length} open
                    </span>
                    {innerTab === 'tasks' && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#334155]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInnerTab('analytics')}
                    className={`relative inline-flex items-center gap-1.5 pb-2.5 text-[12.5px] font-semibold transition-colors ${
                      innerTab === 'analytics'
                        ? 'text-[#0F172A]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <RiLineChartLine className="h-3.5 w-3.5" />
                    <span>{isWorkZone ? 'Schedule & Goals' : 'Analytics & Goals'}</span>
                    {innerTab === 'analytics' && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#334155]" />
                    )}
                  </button>
                </div>
              </div>

              {/* === INNER TAB 1: TASKS (Image 1) === */}
              {innerTab === 'tasks' && (
                <div className="mt-4 space-y-4">
                  {/* Filter Pills + All Dates */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-0.5 text-[11.5px] font-medium">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          {
                            id: 'open',
                            label: `Open (${openProjectTasks.length})`,
                          },
                          {
                            id: 'completed',
                            label: `Completed (${completedProjectTasks.length})`,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTaskViewFilter(tab.id)}
                          className={`rounded-md px-2.5 py-1 transition-all ${
                            taskViewFilter === tab.id
                              ? 'bg-white text-[#0F172A] shadow-2xs ring-1 ring-[#E2E8F0]'
                              : 'text-[#64748B] hover:text-[#0F172A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <DateRangeFilter
                      value={taskDateFilter}
                      onChange={setTaskDateFilter}
                      variant="popover"
                      align="right"
                      label="All Dates"
                    />
                  </div>

                  {/* Quick Add Task Bar */}
                  <form
                    onSubmit={handleAddVentureTask}
                    className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] p-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={vTaskTitle}
                        onChange={(e) => setVTaskTitle(e.target.value)}
                        placeholder={`Add task for ${selectedStartup.name}...`}
                        className="min-w-[200px] flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#6366F1] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!vTaskTitle.trim()}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#334155] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-40"
                      >
                        <RiAddLine className="h-3.5 w-3.5" />
                        <span>Add Task</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label="Assignee"
                        value={vTaskAssignee}
                        onChange={(e) => setVTaskAssignee(e.target.value)}
                        className="shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                      >
                        {state.teamMembers.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Priority"
                        value={vTaskPriority}
                        onChange={(e) => setVTaskPriority(e.target.value)}
                        className="shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                      >
                        {state.priorityLevels.map((pr) => (
                          <option key={pr} value={pr}>
                            {pr}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Status"
                        value={effectiveVTaskBoardStatus}
                        onChange={(e) => setVTaskBoardStatus(e.target.value)}
                        className="max-w-[165px] shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                      >
                        {boardColumns
                          .filter((c) => c.kind !== 'done')
                          .map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.label}
                            </option>
                          ))}
                      </select>
                      <select
                        aria-label="Focus level"
                        value={vTaskEnergy}
                        onChange={(e) =>
                          setVTaskEnergy(e.target.value as EnergyLevel)
                        }
                        className="shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                      >
                        {ENERGY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {formatEnergyLabel(lvl)}
                          </option>
                        ))}
                      </select>
                      <div className="inline-flex shrink-0 items-center rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] text-[#334155]">
                        <input
                          type="number"
                          min={5}
                          step={5}
                          aria-label="Duration minutes"
                          value={vTaskMinutes}
                          onChange={(e) =>
                            setVTaskMinutes(
                              Math.max(5, Number(e.target.value) || 15)
                            )
                          }
                          className="w-8 bg-transparent text-right font-medium tabular-nums focus:outline-none"
                        />
                        <span className="ml-0.5 text-[#94A3B8]">m</span>
                      </div>
                    </div>
                  </form>

                  {/* Open Tasks Card List */}
                  {taskViewFilter !== 'completed' && (
                    <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                      {openProjectTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center text-[12.5px] text-[#94A3B8]">
                          No open tasks yet. Add one above to get started.
                        </div>
                      ) : (
                        <ul className="divide-y divide-[#F1F5F9]">
                          {openProjectTasks.map((task) => {
                            const colId = getTaskBoardColumnId(
                              task,
                              boardColumns
                            );
                            const activeCol =
                              boardColumns.find((c) => c.id === colId) ??
                              boardColumns[0];
                            const colStyle = getBoardStatusStyle(
                              activeCol?.color ?? 'slate'
                            );
                            const assignee = task.assignee ?? 'Me';
                            return (
                              <li
                                key={task.id}
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/plain', task.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggingOpenTaskId(task.id);
                                }}
                                onDragOver={(e) => {
                                  if (!draggingOpenTaskId || draggingOpenTaskId === task.id) return;
                                  e.preventDefault();
                                  if (dragOverOpenTaskId !== task.id) setDragOverOpenTaskId(task.id);
                                }}
                                onDragLeave={() => {
                                  if (dragOverOpenTaskId === task.id) setDragOverOpenTaskId(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const sourceId = e.dataTransfer.getData('text/plain') || draggingOpenTaskId;
                                  if (sourceId && sourceId !== task.id) {
                                    reorderTasks(sourceId, task.id);
                                  }
                                  setDraggingOpenTaskId(null);
                                  setDragOverOpenTaskId(null);
                                }}
                                onDragEnd={() => {
                                  setDraggingOpenTaskId(null);
                                  setDragOverOpenTaskId(null);
                                }}
                                className={`group flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px] transition-colors hover:bg-[#F8FAFC] ${
                                  dragOverOpenTaskId === task.id
                                    ? 'bg-[#EEF2FF]/60 ring-1 ring-inset ring-[#4F46E5]/50'
                                    : ''
                                } ${draggingOpenTaskId === task.id ? 'opacity-45' : ''}`}
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                  <span
                                    title="Drag to reorder task"
                                    className="cursor-grab text-[#CBD5E1] transition-colors group-hover:text-[#64748B] active:cursor-grabbing"
                                  >
                                    <RiDraggable className="h-3.5 w-3.5" />
                                  </span>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={false}
                                    onClick={() => toggleTask(task.id)}
                                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#CBD5E1] bg-white transition-colors hover:border-[#4F46E5]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setDetailTask(task)}
                                    className="truncate text-left font-medium text-[#0F172A] hover:text-[#4F46E5]"
                                  >
                                    {task.title}
                                  </button>
                                  {!isWorkZone &&
                                    task.linkedExpense &&
                                    task.linkedExpense.amount > 0 && (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9] tabular-nums">
                                        ₹
                                        {task.linkedExpense.amount.toLocaleString(
                                          'en-IN'
                                        )}
                                      </span>
                                    )}
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  <select
                                    aria-label={`Priority for ${task.title}`}
                                    value={task.priority ?? 'Medium'}
                                    onChange={(e) =>
                                      updateTask(task.id, {
                                        priority: e.target.value,
                                      })
                                    }
                                    className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold focus:outline-none ${getPriorityStyle(
                                      task.priority
                                    )}`}
                                  >
                                    {state.priorityLevels.map((pr) => (
                                      <option key={pr} value={pr}>
                                        {pr}
                                      </option>
                                    ))}
                                  </select>

                                  <div className="flex items-center gap-1.5 text-[11.5px] text-[#334155]">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[9.5px] font-semibold text-[#334155]">
                                      {getInitials(assignee)}
                                    </span>
                                    <select
                                      aria-label={`Assignee for ${task.title}`}
                                      value={assignee}
                                      onChange={(e) =>
                                        updateTask(task.id, {
                                          assignee: e.target.value,
                                        })
                                      }
                                      className="max-w-[78px] cursor-pointer bg-transparent text-[11.5px] font-medium text-[#334155] focus:outline-none"
                                    >
                                      {!state.teamMembers.includes(assignee) && (
                                        <option value={assignee}>
                                          {assignee}
                                        </option>
                                      )}
                                      {state.teamMembers.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <select
                                    aria-label={`Status for ${task.title}`}
                                    value={colId}
                                    onChange={(e) =>
                                      updateTask(task.id, {
                                        boardStatus: e.target.value,
                                      })
                                    }
                                    className={`max-w-[165px] cursor-pointer truncate rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold focus:outline-none ${colStyle.pillClass}`}
                                  >
                                    {boardColumns.map((col) => (
                                      <option key={col.id} value={col.id}>
                                        {col.label}
                                      </option>
                                    ))}
                                  </select>

                                  <span className="w-8 text-right text-[11px] text-[#64748B] tabular-nums">
                                    {task.durationMinutes}m
                                  </span>

                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => setDetailTask(task)}
                                      aria-label={`Edit task ${task.title}`}
                                      title="Edit task, move project, attachments or expense"
                                      className="rounded p-1 text-[#94A3B8] opacity-60 transition-opacity hover:bg-[#EEF2FF] hover:text-[#4F46E5] group-hover:opacity-100"
                                    >
                                      <RiPencilLine className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteTask(task.id)}
                                      aria-label={`Delete task ${task.title}`}
                                      title="Delete task"
                                      className="rounded p-1 text-[#94A3B8] opacity-60 transition-opacity hover:bg-[#FEF2F2] hover:text-[#DC2626] group-hover:opacity-100"
                                    >
                                      <RiDeleteBin6Line className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Completed Tasks Section */}
                  {taskViewFilter !== 'open' &&
                    completedProjectTasks.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="px-0.5 text-[12px] font-semibold text-[#334155]">
                          Completed ({completedProjectTasks.length})
                        </div>
                        <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                          <ul className="divide-y divide-[#F1F5F9]">
                            {completedProjectTasks.map((task) => {
                              const assignee = task.assignee ?? 'Me';
                              return (
                                <li
                                  key={task.id}
                                  className="group flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px] transition-colors hover:bg-[#F8FAFC]"
                                >
                                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <button
                                      type="button"
                                      role="checkbox"
                                      aria-checked={true}
                                      onClick={() => toggleTask(task.id)}
                                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#16A34A] bg-[#16A34A] text-white"
                                    >
                                      <RiCheckLine className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDetailTask(task)}
                                      className="truncate text-left font-medium text-[#475569] hover:text-[#0F172A]"
                                    >
                                      {task.title}
                                    </button>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${getPriorityStyle(
                                        task.priority
                                      )}`}
                                    >
                                      {task.priority ?? 'Medium'}
                                    </span>
                                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#475569]">
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[9.5px] font-semibold text-[#334155]">
                                        {getInitials(assignee)}
                                      </span>
                                      <span>{assignee}</span>
                                    </div>
                                    <span className="rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#15803D]">
                                      Completed
                                    </span>
                                    <span className="w-8 text-right text-[11px] text-[#64748B] tabular-nums">
                                      {task.durationMinutes}m
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => deleteTask(task.id)}
                                      aria-label={`Delete task ${task.title}`}
                                      className="rounded p-1 text-[#94A3B8] opacity-60 hover:bg-[#FEF2F2] hover:text-[#DC2626] group-hover:opacity-100"
                                    >
                                      <RiDeleteBin6Line className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* === INNER TAB 2: ANALYTICS & GOALS (Matches Reference Design) === */}
              {innerTab === 'analytics' && (() => {
                const revTarget = Math.max(15000, revenue);
                const expBudget = Math.max(5000, expenses);
                const targetPct = revenue > 0 ? Math.round((revenue / revTarget) * 100) : 0;
                const budgetDiff = expBudget - expenses;
                const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
                const activeDays = getActiveDayFlags(selectedStartup.slot);
                return (
                  <div className="mt-5 space-y-4">
                    {/* 3 KPI Cards with Status Pills & Gradient Area Sparklines */}
                    {isWorkZone ? (
                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                          <div className="px-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-medium text-[#64748B]">
                                Open Tasks
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#4338CA]">
                                Active queue
                              </span>
                            </div>
                            <div className="mt-1.5 text-[22px] font-bold tracking-tight text-[#0F172A] tabular-nums">
                              {openProjectTasks.length}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                              Total tasks: {allProjectTasks.length}
                            </div>
                          </div>
                          <div className="mt-2 px-1">
                            <MiniAreaSparkline id="work-open" color="#6366F1" />
                          </div>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                          <div className="px-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-medium text-[#64748B]">
                                Completed
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-semibold text-[#059669]">
                                Finished
                              </span>
                            </div>
                            <div className="mt-1.5 text-[22px] font-bold tracking-tight text-[#0F172A] tabular-nums">
                              {completedProjectTasks.length}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                              Across {selectedStartup.name}
                            </div>
                          </div>
                          <div className="mt-2 px-1">
                            <MiniAreaSparkline id="work-done" color="#059669" />
                          </div>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                          <div className="px-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-medium text-[#64748B]">
                                Completion Rate
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold text-[#475569] tabular-nums">
                                {allProjectTasks.length > 0
                                  ? `${Math.round((completedProjectTasks.length / allProjectTasks.length) * 100)}%`
                                  : '0%'}
                              </span>
                            </div>
                            <div className="mt-1.5 text-[22px] font-bold tracking-tight text-[#0F172A] tabular-nums">
                              {allProjectTasks.length > 0
                                ? `${Math.round((completedProjectTasks.length / allProjectTasks.length) * 100)}%`
                                : '0%'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                              {completedProjectTasks.length} of {allProjectTasks.length} done
                            </div>
                          </div>
                          <div className="mt-2 px-1">
                            <MiniAreaSparkline id="work-rate" color="#2563EB" />
                          </div>
                        </div>
                      </div>
                    ) : (
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                      {/* Monthly Income */}
                      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                        <div className="px-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-medium text-[#64748B]">
                              Monthly Income
                            </span>
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-semibold text-[#059669] tabular-nums">
                              {targetPct}% of target
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-baseline gap-0.5">
                            <span className="text-[21px] font-bold text-[#0F172A]">₹</span>
                            <input
                              type="number"
                              min={0}
                              aria-label="Monthly Income"
                              value={revenue}
                              onChange={(e) =>
                                updateStartupFields(selectedStartup.id, {
                                  monthlyRevenue: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full bg-transparent text-[22px] font-bold tracking-tight text-[#0F172A] tabular-nums focus:outline-none"
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                            Target: {formatMoney(revTarget, state.currency)} / mo
                          </div>
                        </div>
                        <div className="mt-2 px-1">
                          <MiniAreaSparkline id="income" color="#6366F1" />
                        </div>
                      </div>

                      {/* Monthly Expenses */}
                      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                        <div className="px-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-medium text-[#64748B]">
                              Monthly Expenses
                            </span>
                            <span
                              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                budgetDiff >= 0
                                  ? 'bg-[#F1F5F9] text-[#475569]'
                                  : 'bg-[#FEF2F2] text-[#DC2626]'
                              }`}
                            >
                              {budgetDiff >= 0
                                ? `${formatMoney(budgetDiff, state.currency)} under`
                                : `${formatMoney(Math.abs(budgetDiff), state.currency)} over`}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-baseline gap-0.5">
                            <span className="text-[21px] font-bold text-[#0F172A]">₹</span>
                            <input
                              type="number"
                              min={0}
                              aria-label="Monthly Expenses"
                              value={expenses}
                              onChange={(e) =>
                                updateStartupFields(selectedStartup.id, {
                                  monthlyBurn: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full bg-transparent text-[22px] font-bold tracking-tight text-[#0F172A] tabular-nums focus:outline-none"
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                            Budget: {formatMoney(expBudget, state.currency)} / mo
                          </div>
                        </div>
                        <div className="mt-2 px-1">
                          <MiniAreaSparkline id="expenses" color="#64748B" />
                        </div>
                      </div>

                      {/* Net Profit */}
                      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                        <div className="px-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-medium text-[#64748B]">
                              Net Profit
                            </span>
                            <span
                              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                netProfit >= 0
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : 'bg-[#FEF2F2] text-[#DC2626]'
                              }`}
                            >
                              {netMargin}% margin
                            </span>
                          </div>
                          <div
                            className={`mt-1.5 text-[22px] font-bold tracking-tight tabular-nums ${
                              netProfit >= 0 ? 'text-[#0F172A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {formatMoney(netProfit, state.currency)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                            Net margin: {netMargin}%
                          </div>
                        </div>
                        <div className="mt-2 px-1">
                          <MiniAreaSparkline
                            id="profit"
                            color={netProfit >= 0 ? '#059669' : '#DC2626'}
                          />
                        </div>
                      </div>
                    </div>
                    )}

                    {/* 2-Column Row: Next Milestone | Schedule / Focus Time */}
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                      {/* Left: Next Milestone */}
                      <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <RiFocus3Line className="h-4 w-4 text-[#475569]" />
                              <span className="text-[12.5px] font-semibold text-[#0F172A]">
                                Next Milestone
                              </span>
                            </div>
                            {!editingMilestone && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMilestoneDraft(selectedStartup.nextMilestone ?? '');
                                  setEditingMilestone(true);
                                }}
                                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                              >
                                {selectedStartup.nextMilestone ? 'Edit' : '+ Define'}
                              </button>
                            )}
                          </div>

                          {editingMilestone ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                updateStartupFields(selectedStartup.id, {
                                  nextMilestone: milestoneDraft.trim(),
                                });
                                setEditingMilestone(false);
                              }}
                              className="mt-3 space-y-2"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={milestoneDraft}
                                onChange={(e) => setMilestoneDraft(e.target.value)}
                                placeholder="Define milestone deliverables and target..."
                                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingMilestone(false)}
                                  className="rounded-lg px-2.5 py-1 text-[11px] text-[#64748B] hover:text-[#0F172A]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className="rounded-lg bg-[#0F172A] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#1E293B]"
                                >
                                  Save
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="mt-3 text-[13.5px] font-semibold leading-snug text-[#0F172A]">
                              {selectedStartup.nextMilestone ||
                                'Define milestone — Set core project deliverables and timeline'}
                            </p>
                          )}
                        </div>

                        <div className="mt-3">
                          <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[10.5px] font-medium text-[#64748B]">
                            Target Milestone
                          </span>
                        </div>
                      </div>

                      {/* Right: Schedule / Focus Time with Day Chips & Clock Picker */}
                      <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <RiTimeLine className="h-4 w-4 text-[#475569]" />
                              <span className="text-[12.5px] font-semibold text-[#0F172A]">
                                Schedule / Focus Time
                              </span>
                              <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-medium text-[#475569]">
                                Flexible
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setFocusPickerOpen((v) => !v)}
                              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                            >
                              Edit
                            </button>
                          </div>

                          <div className="mt-3 text-[13.5px] font-semibold text-[#0F172A] tabular-nums">
                            {focusInfo?.timeText}
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-[#64748B]">
                            {focusInfo?.durationText}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5">
                          {dayLabels.map((lbl, idx) => (
                            <span
                              key={idx}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10.5px] font-semibold ${
                                activeDays[idx]
                                  ? 'bg-[#EEF2FF] text-[#4338CA] ring-1 ring-[#C7D2FE]'
                                  : 'bg-[#F8FAFC] text-[#94A3B8]'
                              }`}
                            >
                              {lbl}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Goals & Numbers Section (3-Column Grid) */}
                    <div className="space-y-3 pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[14.5px] font-semibold text-[#0F172A]">
                            Goals &amp; Numbers for {selectedStartup.name}
                          </h3>
                          <p className="text-[11.5px] text-[#64748B]">
                            {isWorkZone
                              ? 'Track work KPIs, delivery targets, and sprint metrics'
                              : 'Track any goal (signups, visitors, sales, or active clients)'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onOpenAddGoal}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#0F172A] px-3.5 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B]"
                        >
                          <RiAddLine className="h-3.5 w-3.5" /> Add Goal
                        </button>
                      </div>

                      {(selectedStartup.metrics ?? []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#FAFBFD] p-8 text-center text-[12.5px] text-[#64748B]">
                          No goals added yet. Click <strong>+ Add Goal</strong> to track milestones or KPIs.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                          {(selectedStartup.metrics ?? []).map((m) => {
                            const curNum = parseNumericMetric(m.value);
                            const tgtNum = parseNumericMetric(m.target);
                            const pct =
                              curNum !== null && tgtNum !== null && tgtNum > 0
                                ? Math.min(100, Math.max(0, Math.round((curNum / tgtNum) * 100)))
                                : null;
                            const isHigh = (pct ?? 0) >= 65;
                            const isEditingGoal = editingGoalId === m.id;
                            return (
                              <div
                                key={m.id}
                                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="text-[12.5px] font-semibold leading-snug text-[#334155]">
                                      {m.label}
                                    </span>
                                    <div className="relative shrink-0">
                                      <button
                                        type="button"
                                        aria-label={`More options for ${m.label}`}
                                        onClick={() =>
                                          setOpenGoalMenuId((id) => (id === m.id ? null : m.id))
                                        }
                                        className="rounded-md p-0.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
                                      >
                                        <RiMoreFill className="h-4 w-4" />
                                      </button>
                                      {openGoalMenuId === m.id && (
                                        <div className="absolute right-0 top-6 z-20 w-32 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingGoalId(m.id);
                                              setOpenGoalMenuId(null);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] text-[#334155] hover:bg-[#F8FAFC]"
                                          >
                                            <RiPencilLine className="h-3 w-3" /> Edit
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              deleteStartupMetric(selectedStartup.id, m.id);
                                              setOpenGoalMenuId(null);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] text-[#DC2626] hover:bg-[#FEF2F2]"
                                          >
                                            <RiDeleteBin6Line className="h-3 w-3" /> Delete
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {pct !== null && (
                                    <div className="mt-1.5">
                                      <span
                                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                                          isHigh
                                            ? 'bg-[#ECFDF5] text-[#059669]'
                                            : 'bg-[#EEF2FF] text-[#4338CA]'
                                        }`}
                                      >
                                        {pct}% completed
                                      </span>
                                    </div>
                                  )}

                                  {isEditingGoal ? (
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                      <input
                                        type="text"
                                        autoFocus
                                        value={m.value}
                                        onChange={(e) =>
                                          updateStartupMetric(selectedStartup.id, m.id, {
                                            value: e.target.value,
                                          })
                                        }
                                        placeholder="Current"
                                        className="w-20 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[12px] tabular-nums focus:border-[#4F46E5] focus:outline-none"
                                      />
                                      <span className="text-[12px] text-[#94A3B8]">/</span>
                                      <input
                                        type="text"
                                        value={m.target ?? ''}
                                        onChange={(e) =>
                                          updateStartupMetric(selectedStartup.id, m.id, {
                                            target: e.target.value,
                                          })
                                        }
                                        placeholder="Target"
                                        className="w-20 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[12px] tabular-nums focus:border-[#4F46E5] focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setEditingGoalId(null)}
                                        className="rounded-lg bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium text-white"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="mt-2">
                                      <div className="flex items-baseline gap-1.5 tabular-nums">
                                        <span className="text-[20px] font-bold text-[#0F172A]">
                                          {m.value || '0'}
                                        </span>
                                        {m.target && (
                                          <span className="text-[12.5px] font-medium text-[#64748B]">
                                            / {m.target}
                                          </span>
                                        )}
                                      </div>
                                      {m.target && (
                                        <div className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
                                          Target: {m.target}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="mt-3 space-y-2.5">
                                  {pct !== null && (
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                          isHigh ? 'bg-[#10B981]' : 'bg-[#6366F1]'
                                        }`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  )}
                                  {!isEditingGoal && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingGoalId(m.id)}
                                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                                    >
                                      Update
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Shared Drawers & Project Modals */}
        <TaskDetailDrawer
          task={detailTask}
          onClose={() => setDetailTask(null)}
        />
        {renameModalOpen && selectedStartup && (
          <RenameProjectModal
            project={selectedStartup}
            onClose={() => setRenameModalOpen(false)}
          />
        )}
        {deleteModalOpen && selectedStartup && (
          <DeleteProjectTransferModal
            project={selectedStartup}
            onClose={() => setDeleteModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE: TEAM BOARD — BOARD & LIST + RESIZABLE INSPECTOR (Images 3 & 4)
  // =========================================================================
  return (
    <section className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {isWorkZone ? 'Office Task Board' : 'Shared Team Task Board'}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Synced directly with Waiting tasks on Home across all projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <RiSearchLine className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={boardSearch}
              onChange={(e) => setBoardSearch(e.target.value)}
              placeholder="Filter tasks..."
              className="w-40 rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-2.5 text-[12px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none sm:w-48"
            />
          </div>

          <select
            aria-label="Filter by assignee"
            value={boardAssigneeFilter}
            onChange={(e) => setBoardAssigneeFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#334155]"
          >
            <option value="ALL">Assignee: All</option>
            {state.teamMembers.map((m) => (
              <option key={m} value={m}>
                Assignee: {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={boardPriorityFilter}
            onChange={(e) => setBoardPriorityFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#334155]"
          >
            <option value="ALL">Priority: All</option>
            {state.priorityLevels.map((pr) => (
              <option key={pr} value={pr}>
                Priority: {pr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setBoardAddProjectId(
                boardProjectFilter !== 'ALL'
                  ? boardProjectFilter
                  : selectedStartup?.id ?? startups[0]?.id ?? ''
              );
              setBoardAddOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
          >
            <RiAddLine className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Inline Quick Add Drawer (when + Add Task clicked) */}
      {boardAddOpen && (
        <form
          onSubmit={handleBoardHeaderAdd}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#F8F9FF] p-3"
        >
          <input
            type="text"
            autoFocus
            value={boardAddTitle}
            onChange={(e) => setBoardAddTitle(e.target.value)}
            placeholder="Task title..."
            className="min-w-[200px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12.5px] focus:border-[#4F46E5] focus:outline-none"
          />
          <select
            value={boardAddProjectId}
            onChange={(e) => setBoardAddProjectId(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
          >
            {startups.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!boardAddTitle.trim()}
            className="rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#4338CA] disabled:opacity-40"
          >
            Save Task
          </button>
          <button
            type="button"
            onClick={() => setBoardAddOpen(false)}
            className="rounded-lg px-2 py-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A]"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Toolbar Row: Board / List Switcher + Project Filter Pills */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-[#E5E7EB] pb-3">
        <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[12px] font-medium">
          <button
            type="button"
            onClick={() => setBoardDisplayMode('board')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-all ${
              boardDisplayMode === 'board'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <RiLayoutGridLine className="h-3.5 w-3.5" />
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => setBoardDisplayMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-all ${
              boardDisplayMode === 'list'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <RiListCheck2 className="h-3.5 w-3.5" />
            <span>List</span>
          </button>
        </div>

        <span className="hidden h-5 w-px bg-[#E2E8F0] sm:block" />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBoardProjectFilter('ALL')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-all ${
              boardProjectFilter === 'ALL'
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <span>All Projects</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                boardProjectFilter === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {allStartupTasks.length}
            </span>
          </button>
          {startups.map((st) => {
            const count = allStartupTasks.filter(
              (t) => t.projectId === st.id
            ).length;
            const active = boardProjectFilter === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setBoardProjectFilter(st.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-all ${
                  active
                    ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#4338CA]'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{st.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                    active
                      ? 'bg-[#4F46E5]/15 text-[#4338CA]'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* === BOARD VIEW (Image 3) === */}
      {boardDisplayMode === 'board' && (
        <div className="flex flex-col gap-3.5 overflow-x-auto pb-2 md:flex-row md:items-start">
          {boardGroups.map((col) => {
            const colStyle = getBoardStatusStyle(col.color);
            const isCollapsed = Boolean(collapsedCols[col.id]);
            const isDropTarget = dragOverColId === col.id;

            if (isCollapsed) {
              return (
                <div
                  key={col.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCollapsedCols((prev) => ({ ...prev, [col.id]: false }));
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverColId(col.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverColId === col.id) setDragOverColId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId =
                      e.dataTransfer.getData('text/plain') || draggingTaskId;
                    setDragOverColId(null);
                    setDraggingTaskId(null);
                    if (droppedId)
                      updateTask(droppedId, { boardStatus: col.id });
                  }}
                  className={`flex w-full shrink-0 cursor-pointer items-center justify-between rounded-xl border bg-[#FAFBFD] px-3 py-2.5 md:min-h-[260px] md:w-12 md:flex-col md:justify-start md:gap-3 md:px-1.5 md:py-3 ${colStyle.columnBorder} ${
                    isDropTarget ? 'ring-2 ring-[#4F46E5]/40' : ''
                  }`}
                  onClick={() =>
                    setCollapsedCols((prev) => ({ ...prev, [col.id]: false }))
                  }
                  title={`Expand ${col.label}`}
                >
                  <RiArrowRightSLine className="h-4 w-4 text-[#64748B]" />
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: colStyle.dotColor }}
                  />
                  <span className="text-[11px] font-semibold text-[#475569] tabular-nums">
                    {col.items.length}
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#334155] md:[writing-mode:vertical-rl]">
                    {col.label}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverColId !== col.id) setDragOverColId(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverColId === col.id) setDragOverColId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId =
                    e.dataTransfer.getData('text/plain') || draggingTaskId;
                  setDragOverColId(null);
                  setDraggingTaskId(null);
                  if (droppedId) updateTask(droppedId, { boardStatus: col.id });
                }}
                className={`min-w-[270px] flex-1 rounded-2xl border bg-[#FAFBFD] p-3 transition-all ${colStyle.columnBorder} ${
                  isDropTarget ? 'ring-2 ring-[#4F46E5]/40 bg-[#F4F6FF]' : ''
                }`}
              >
                {/* Column Header */}
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: colStyle.dotColor }}
                    />
                    <span className="text-[12.5px] font-semibold text-[#0F172A]">
                      {col.label}
                    </span>
                    <span className="rounded-full bg-[#E2E8F0]/80 px-2 py-0.5 text-[10.5px] font-semibold text-[#475569] tabular-nums">
                      {col.items.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddColId(
                          quickAddColId === col.id ? null : col.id
                        );
                        setQuickAddTitle('');
                      }}
                      title={`Add task to ${col.label}`}
                      aria-label={`Add task to ${col.label}`}
                      className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                    >
                      <RiAddLine className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCols((prev) => ({
                          ...prev,
                          [col.id]: true,
                        }))
                      }
                      title={`Collapse ${col.label}`}
                      aria-label={`Collapse ${col.label}`}
                      className="hidden rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A] md:inline-flex"
                    >
                      <RiArrowLeftSLine className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline quick add inside column */}
                {quickAddColId === col.id && (
                  <div className="mb-2.5 space-y-1.5 rounded-xl border border-[#C7D2FE] bg-white p-2.5 shadow-xs">
                    <input
                      type="text"
                      autoFocus
                      value={quickAddTitle}
                      onChange={(e) => setQuickAddTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickAddInColumn(col.id);
                        } else if (e.key === 'Escape') {
                          setQuickAddColId(null);
                        }
                      }}
                      placeholder={`New task in ${col.label}...`}
                      className="w-full rounded-md border border-[#E2E8F0] px-2.5 py-1.5 text-[12px] focus:border-[#4F46E5] focus:outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickAddColId(null)}
                        className="rounded px-2 py-1 text-[11px] text-[#64748B]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAddInColumn(col.id)}
                        className="rounded bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}

                {/* Column Body */}
                <div className="space-y-2.5">
                  {col.items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 px-4 py-10 text-center">
                      <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#94A3B8]">
                        <RiInboxLine className="h-4.5 w-4.5" />
                      </div>
                      <p className="text-[12.5px] font-semibold text-[#334155]">
                        No items in {col.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                        Drag tasks here or create a new one.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddColId(col.id);
                          setQuickAddTitle('');
                        }}
                        className="mt-3 inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                      >
                        <RiAddLine className="h-3.5 w-3.5" /> Create Task
                      </button>
                    </div>
                  ) : (
                    col.items.map((task) => {
                      const venture = startups.find(
                        (s) => s.id === task.projectId
                      );
                      const assignee = task.assignee ?? 'Me';
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', task.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingTaskId(task.id);
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverColId(null);
                          }}
                          className={`cursor-grab rounded-xl border border-[#E5E7EB] bg-white p-3 transition-all hover:border-[#A5B4FC] hover:shadow-[0_2px_8px_rgba(79,70,229,0.08)] active:cursor-grabbing ${
                            draggingTaskId === task.id ? 'opacity-50' : ''
                          }`}
                        >
                          {/* Card Top Pills */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#4338CA]">
                              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#4F46E5] text-[8px] font-bold text-white">
                                {getInitials(venture?.name ?? 'P')}
                              </span>
                              <span className="max-w-[96px] truncate">
                                {venture?.name ?? 'Project'}
                              </span>
                            </span>
                            {task.priority && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${getPriorityStyle(
                                  task.priority
                                )}`}
                              >
                                {task.priority}
                              </span>
                            )}
                            <span className="text-[10.5px] font-medium text-[#64748B] tabular-nums">
                              {task.durationMinutes}m
                            </span>
                          </div>

                          {/* Card Title */}
                          <button
                            type="button"
                            onClick={() => setDetailTask(task)}
                            className="mt-2 block w-full text-left text-[13px] font-semibold leading-snug text-[#0F172A] hover:text-[#4F46E5]"
                          >
                            {task.title}
                          </button>

                          {/* Card Footer */}
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[9.5px] font-semibold text-[#334155]">
                                {getInitials(assignee)}
                              </span>
                              <span className="truncate text-[11px] font-medium text-[#475569]">
                                {assignee}
                              </span>
                              <span className="truncate rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                                {formatEnergyLabel(task.energy)}
                              </span>
                            </div>

                            {col.kind !== 'done' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(task.id, {
                                    boardStatus: doneColId,
                                  })
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#334155] transition-colors hover:border-[#BBF7D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
                              >
                                <RiCheckLine className="h-3 w-3" /> Done
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleTask(task.id)}
                                className="shrink-0 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[10.5px] font-medium text-[#64748B] hover:text-[#0F172A]"
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* === LIST VIEW + RESIZABLE RIGHT TASK INSPECTOR (Image 4) === */}
      {boardDisplayMode === 'list' && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-0">
          {/* Grouped Status Task List */}
          <div className="min-w-0 flex-1 space-y-3">
            {boardGroups.map((col) => {
              const colStyle = getBoardStatusStyle(col.color);
              const isGroupCollapsed = Boolean(collapsedListGroups[col.id]);
              return (
                <div
                  key={col.id}
                  className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedListGroups((prev) => ({
                        ...prev,
                        [col.id]: !prev[col.id],
                      }))
                    }
                    className="flex w-full items-center justify-between bg-[#FAFBFD] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F1F5F9]/70"
                  >
                    <div className="flex items-center gap-2">
                      {isGroupCollapsed ? (
                        <RiArrowRightSLine className="h-4 w-4 text-[#64748B]" />
                      ) : (
                        <RiArrowDownSLine className="h-4 w-4 text-[#64748B]" />
                      )}
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: colStyle.dotColor }}
                      />
                      <span className="text-[12.5px] font-semibold text-[#0F172A]">
                        {col.label}
                      </span>
                      <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                        ({col.items.length})
                      </span>
                    </div>
                  </button>

                  {!isGroupCollapsed && col.items.length > 0 && (
                    <ul className="divide-y divide-[#F1F5F9]">
                      {col.items.map((task) => {
                        const venture = startups.find(
                          (s) => s.id === task.projectId
                        );
                        const isDone = col.kind === 'done';
                        const isInspected = inspectedTaskId === task.id;
                        const assignee = task.assignee ?? 'Me';
                        return (
                          <li
                            key={task.id}
                            onClick={() => setInspectedTaskId(task.id)}
                            className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px] transition-colors ${
                              isInspected
                                ? 'bg-[#F5F6FF] ring-1 ring-inset ring-[#6366F1]/40'
                                : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isDone}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTask(task.id);
                                }}
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  isDone
                                    ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                    : 'border-[#CBD5E1] bg-white'
                                }`}
                              >
                                {isDone && <RiCheckLine className="h-3 w-3" />}
                              </button>
                              <span
                                className={`truncate font-medium ${
                                  isDone ? 'text-[#475569]' : 'text-[#0F172A]'
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#4338CA]">
                                {venture?.name ?? 'Project'}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${getPriorityStyle(
                                  task.priority
                                )}`}
                              >
                                {task.priority ?? 'Medium'}
                              </span>
                              <span className="w-8 text-right text-[11px] text-[#64748B] tabular-nums">
                                {task.durationMinutes}m
                              </span>
                              <div className="hidden items-center gap-1 text-[11px] text-[#475569] sm:flex">
                                <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#E2E8F0] text-[9px] font-semibold text-[#334155]">
                                  {getInitials(assignee)}
                                </span>
                                <span>{assignee}</span>
                              </div>
                              <span className="hidden rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] xl:inline">
                                {formatEnergyLabel(task.energy)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!isDone) {
                                    updateTask(task.id, {
                                      boardStatus: doneColId,
                                    });
                                  } else {
                                    toggleTask(task.id);
                                  }
                                }}
                                className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#334155] hover:bg-[#F8FAFC]"
                              >
                                {isDone ? 'Reopen' : 'Done'}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {/* DRAGGABLE DIVIDER + RIGHT TASK INSPECTOR */}
          {inspectedTask && (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize task inspector"
                title="Drag to resize inspector (double-click to reset)"
                onMouseDown={(e) => startResize('inspector', e)}
                onDoubleClick={() => {
                  setInspectorWidth(DEFAULT_INSPECTOR_WIDTH);
                  try {
                    localStorage.setItem(
                      INSPECTOR_PANEL_KEY,
                      String(DEFAULT_INSPECTOR_WIDTH)
                    );
                  } catch {
                    // ignore
                  }
                }}
                className="group relative hidden w-4 shrink-0 cursor-col-resize items-center justify-center lg:flex"
              >
                <span
                  className={`h-16 w-[3px] rounded-full transition-colors ${
                    isDraggingDivider === 'inspector'
                      ? 'bg-[#4F46E5]'
                      : 'bg-transparent group-hover:bg-[#CBD5E1]'
                  }`}
                />
              </div>

              <aside
                style={{ width: undefined }}
                className="w-full shrink-0 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:w-[var(--insp-w)]"
                ref={(el) => {
                  if (el)
                    el.style.setProperty('--insp-w', `${inspectorWidth}px`);
                }}
              >
                {(() => {
                  const venture = startups.find(
                    (s) => s.id === inspectedTask.projectId
                  );
                  const colId = getTaskBoardColumnId(
                    inspectedTask,
                    boardColumns
                  );
                  const isDone = inspectedTask.status === 'Completed';
                  return (
                    <div className="space-y-4">
                      {/* Inspector Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[#EEF2FF] text-[9px] font-bold text-[#4F46E5]">
                            {getInitials(venture?.name ?? 'P')}
                          </span>
                          <span className="truncate">
                            {venture?.name ?? 'Project'} /{' '}
                            {getShortTaskKey(venture?.name, inspectedTask.id)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTask(inspectedTask)}
                            title={
                              isWorkZone
                                ? 'Open full editor & attachments'
                                : 'Open full editor, attachments & expense'
                            }
                            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            <RiMoreFill className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectedTaskId(null)}
                            aria-label="Close inspector"
                            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            <RiCloseLine className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Title */}
                      <textarea
                        rows={2}
                        aria-label="Task title"
                        value={inspectedTask.title}
                        onChange={(e) =>
                          updateTask(inspectedTask.id, {
                            title: e.target.value,
                          })
                        }
                        className="w-full resize-none bg-transparent text-[15px] font-bold leading-snug text-[#0F172A] focus:outline-none"
                      />

                      {/* Quick Action Row */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleTask(inspectedTask.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                            isDone
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                          }`}
                        >
                          <RiCheckLine className="h-3.5 w-3.5" />
                          <span>{isDone ? 'Completed' : 'Mark as Done'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailTask(inspectedTask)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          <RiWallet3Line className="h-3.5 w-3.5" />
                          <span>{isWorkZone ? 'Files / Details' : 'Expense / Files'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteTask(inspectedTask.id);
                            setInspectedTaskId(null);
                          }}
                          title="Delete task"
                          className="ml-auto rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                        >
                          <RiDeleteBin6Line className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Properties Table */}
                      <div className="space-y-2.5 border-y border-[#F1F5F9] py-3 text-[12px]">
                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Project</span>
                          <select
                            value={inspectedTask.projectId}
                            onChange={(e) =>
                              moveTaskToProject(inspectedTask.id, e.target.value)
                            }
                            className="rounded-md px-1.5 py-0.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] focus:outline-none"
                          >
                            {startups.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Status</span>
                          <select
                            value={colId}
                            onChange={(e) =>
                              updateTask(inspectedTask.id, {
                                boardStatus: e.target.value,
                              })
                            }
                            className="rounded-md px-1.5 py-0.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] focus:outline-none"
                          >
                            {boardColumns.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Priority</span>
                          <div>
                            <select
                              value={inspectedTask.priority ?? 'Medium'}
                              onChange={(e) =>
                                updateTask(inspectedTask.id, {
                                  priority: e.target.value,
                                })
                              }
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold focus:outline-none ${getPriorityStyle(
                                inspectedTask.priority
                              )}`}
                            >
                              {state.priorityLevels.map((pr) => (
                                <option key={pr} value={pr}>
                                  {pr}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Estimate</span>
                          <div className="flex items-center gap-1 text-[12px] font-medium text-[#0F172A]">
                            <input
                              type="number"
                              min={5}
                              step={5}
                              value={inspectedTask.durationMinutes}
                              onChange={(e) =>
                                updateTask(inspectedTask.id, {
                                  durationMinutes: Math.max(
                                    5,
                                    Number(e.target.value) || 15
                                  ),
                                })
                              }
                              className="w-14 rounded-md px-1.5 py-0.5 tabular-nums hover:bg-[#F8FAFC] focus:outline-none"
                            />
                            <span className="text-[#64748B]">mins</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Focus</span>
                          <select
                            value={inspectedTask.energy}
                            onChange={(e) =>
                              updateTask(inspectedTask.id, {
                                energy: e.target.value as EnergyLevel,
                              })
                            }
                            className="rounded-md px-1.5 py-0.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] focus:outline-none"
                          >
                            {ENERGY_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {formatEnergyLabel(lvl)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Assignee</span>
                          <select
                            value={inspectedTask.assignee ?? 'Me'}
                            onChange={(e) =>
                              updateTask(inspectedTask.id, {
                                assignee: e.target.value,
                              })
                            }
                            className="rounded-md px-1.5 py-0.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] focus:outline-none"
                          >
                            {state.teamMembers.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                          <span className="text-[#64748B]">Created</span>
                          <span className="inline-flex items-center gap-1 px-1.5 text-[11.5px] text-[#475569]">
                            <RiCalendarLine className="h-3 w-3" />
                            {formatRelativeTime(inspectedTask.createdAt)}
                          </span>
                        </div>
                      </div>

                      {/* Description / Notes */}
                      <div className="space-y-1.5">
                        <div className="text-[11.5px] font-semibold text-[#0F172A]">
                          Description
                        </div>
                        <textarea
                          rows={3}
                          value={inspectedTask.notes ?? ''}
                          onChange={(e) =>
                            updateTask(inspectedTask.id, {
                              notes: e.target.value,
                            })
                          }
                          placeholder="Add implementation notes, scope, or links..."
                          className="w-full resize-none rounded-lg border border-[#E2E8F0] bg-[#FAFBFD] px-2.5 py-2 text-[12px] text-[#334155] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                        />
                      </div>

                      {/* Activity / Comments */}
                      <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
                        <div className="text-[11.5px] font-semibold text-[#0F172A]">
                          Activity · {(inspectedTask.comments ?? []).length}{' '}
                          comment
                          {(inspectedTask.comments ?? []).length === 1 ? '' : 's'}
                        </div>
                        <div className="max-h-36 space-y-1.5 overflow-y-auto">
                          {(inspectedTask.comments ?? []).map((c) => (
                            <div
                              key={c.id}
                              className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[11.5px]"
                            >
                              <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
                                <span className="font-semibold text-[#475569]">
                                  {c.author}
                                </span>
                                <span>{formatRelativeTime(c.createdAt)}</span>
                              </div>
                              <p className="mt-0.5 text-[#334155]">{c.text}</p>
                            </div>
                          ))}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!inspectorComment.trim()) return;
                            addTaskComment(
                              inspectedTask.id,
                              inspectorComment.trim()
                            );
                            setInspectorComment('');
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={inspectorComment}
                            onChange={(e) =>
                              setInspectorComment(e.target.value)
                            }
                            placeholder="Write a comment..."
                            className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11.5px] focus:border-[#4F46E5] focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Send comment"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white hover:bg-[#1E293B]"
                          >
                            <RiSendPlane2Line className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })()}
              </aside>
            </>
          )}
        </div>
      )}

      {/* Full Task Detail Drawer (Attachments, Linked Expense, Move Project) */}
      <TaskDetailDrawer
        task={detailTask}
        onClose={() => setDetailTask(null)}
      />
    </section>
  );
}
