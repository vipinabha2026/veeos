import React, { useMemo, useState } from 'react';
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiDeleteBin6Line,
  RiDraggable,
  RiFilter3Line,
  RiLayoutGridLine,
  RiListCheck2,
  RiMoreFill,
  RiPencilLine,
  RiSearchLine,
  RiSettings3Line,
  RiSideBarLine,
  RiSortDesc,
  RiTimeLine,
} from 'react-icons/ri';
import { useCadence } from '../context/CadenceContext';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import {
  RenameProjectModal,
  DeleteProjectTransferModal,
} from './ProjectManageModals';
import {
  ENERGY_LEVELS,
  formatEnergyLabel,
  type EnergyLevel,
  type Project,
  type Task,
} from '../types/cadence';
import {
  getBoardStatusStyle,
  getProjectStatusStyle,
  getTaskBoardColumnId,
  resolveBoardStatuses,
} from '../utils/statusStyles';
import { BrandLogo } from './BrandLogo';

interface OfficeProjectsWorkspaceProps {
  startups: Project[];
  selectedStartup: Project | undefined;
  onSelectProject: (id: string) => void;
  onOpenAddProject: () => void;
  onOpenProjectSettings?: () => void;
}

const PRIORITY_BADGE_STYLES: Record<string, string> = {
  Urgent: 'bg-[#FFF1F2] text-[#BE123C]',
  High: 'bg-[#FFFBEB] text-[#B45309]',
  Medium: 'bg-[#FEF9C3]/70 text-[#854D0E]',
  Low: 'bg-[#F1F5F9] text-[#475569]',
};

const DURATION_CYCLE = [15, 30, 45, 60, 90];

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(d);
}

function formatCompletionTime(iso?: string): string {
  if (!iso) return 'Recently';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  const todayIso = new Date().toISOString().slice(0, 10);
  const timeStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
  if (iso.slice(0, 10) === todayIso) {
    return `Today, ${timeStr}`;
  }
  return `${formatShortDate(iso)} · ${timeStr}`;
}

export function OfficeProjectsWorkspace({
  startups,
  selectedStartup,
  onSelectProject,
  onOpenAddProject,
  onOpenProjectSettings,
}: OfficeProjectsWorkspaceProps) {
  const {
    state,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    updateProjectStatus,
    updateStartupFields,
    addNote,
  } = useCadence();

  // Left sidebar state
  const [projectSearch, setProjectSearch] = useState('');
  const [parkedExpanded, setParkedExpanded] = useState(true);

  // Center column state
  const [centerView, setCenterView] = useState<'list' | 'board' | 'timeline'>(
    'list'
  );
  const [taskSearch, setTaskSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'default' | 'priority' | 'duration'>(
    'default'
  );

  // Header menus & inline milestone editing
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState(false);
  const [milestoneDraft, setMilestoneDraft] = useState('');

  // Quick-add bar state (smart defaults: Me, Medium, Next Steps, Steady Focus, 30m)
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAssignee, setQuickAssignee] = useState<'Me' | 'Waiting'>('Me');
  const [quickPriority, setQuickPriority] = useState('Medium');
  const [quickEnergy, setQuickEnergy] = useState<EnergyLevel>('Medium Ops');
  const [quickDuration, setQuickDuration] = useState(30);

  // Collapsible task groups
  const [activeOpen, setActiveOpen] = useState(true);
  const [completedOpen, setCompletedOpen] = useState(true);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [backlogDraft, setBacklogDraft] = useState('');

  // Inline task edit
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');

  // Right overview panel
  const [overviewOpen, setOverviewOpen] = useState(true);
  const [quickNoteDraft, setQuickNoteDraft] = useState('');

  // Drag-and-drop on Board
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  const boardColumns = useMemo(() => resolveBoardStatuses(state), [state]);
  const startupIds = useMemo(
    () => new Set(startups.map((s) => s.id)),
    [startups]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return startups;
    return startups.filter((p) => p.name.toLowerCase().includes(q));
  }, [startups, projectSearch]);

  const activeListProjects = useMemo(
    () => filteredProjects.filter((p) => p.status !== 'Parked'),
    [filteredProjects]
  );
  const parkedListProjects = useMemo(
    () => filteredProjects.filter((p) => p.status === 'Parked'),
    [filteredProjects]
  );

  const projectTasks = useMemo(() => {
    if (!selectedStartup) return [];
    const q = taskSearch.trim().toLowerCase();
    const list = state.tasks.filter((t) => {
      if (t.projectId !== selectedStartup.id || t.status === 'Deleted') {
        return false;
      }
      if (priorityFilter !== 'All' && (t.priority ?? 'Medium') !== priorityFilter) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === 'priority') {
      const rank: Record<string, number> = {
        Urgent: 0,
        High: 1,
        Medium: 2,
        Low: 3,
      };
      return [...list].sort(
        (a, b) =>
          (rank[a.priority ?? 'Medium'] ?? 9) -
          (rank[b.priority ?? 'Medium'] ?? 9)
      );
    }
    if (sortBy === 'duration') {
      return [...list].sort((a, b) => a.durationMinutes - b.durationMinutes);
    }
    return list;
  }, [state.tasks, selectedStartup, taskSearch, priorityFilter, sortBy]);

  const activeTasks = useMemo(
    () => projectTasks.filter((t) => t.status === 'Todo'),
    [projectTasks]
  );
  const completedTasks = useMemo(
    () => projectTasks.filter((t) => t.status === 'Completed'),
    [projectTasks]
  );
  const backlogTasks = useMemo(
    () => projectTasks.filter((t) => t.status === 'Parked'),
    [projectTasks]
  );

  const totalForProgress = activeTasks.length + completedTasks.length;
  const progressPct =
    totalForProgress > 0
      ? Math.round((completedTasks.length / totalForProgress) * 100)
      : 0;

  const projectNotes = useMemo(() => {
    if (!selectedStartup) return [];
    const needle = selectedStartup.name.toLowerCase();
    return state.notes
      .filter(
        (n) =>
          !n.archived &&
          (n.projectTag?.toLowerCase() === needle ||
            n.title.toLowerCase().includes(needle))
      )
      .slice(0, 4);
  }, [state.notes, selectedStartup]);

  const upcomingDueTasks = useMemo(
    () =>
      activeTasks
        .filter((t) => Boolean(t.dueDate))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
        .slice(0, 3),
    [activeTasks]
  );

  const recentCompletions = useMemo(
    () =>
      [...completedTasks]
        .sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(
            a.completedAt ?? a.createdAt
          )
        )
        .slice(0, 4),
    [completedTasks]
  );

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !quickTitle.trim()) return;
    const activeColId =
      boardColumns.find((c) => c.kind === 'active')?.id ?? 'Actionable';
    const waitingColId =
      boardColumns.find((c) => c.kind === 'waiting')?.id ?? 'Waiting On';
    addTask({
      title: quickTitle,
      projectId: selectedStartup.id,
      zone: 'Work',
      projectTag: selectedStartup.name,
      energy: quickEnergy,
      priority: quickPriority,
      durationMinutes: quickDuration,
      assignee: 'Me',
      delegationStatus: quickAssignee === 'Waiting' ? 'Waiting On' : 'Actionable',
      boardStatus: quickAssignee === 'Waiting' ? waitingColId : activeColId,
    });
    setQuickTitle('');
  };

  const handleAddBacklog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !backlogDraft.trim()) return;
    addTask({
      title: backlogDraft,
      projectId: selectedStartup.id,
      zone: 'Work',
      projectTag: selectedStartup.name,
      energy: 'Medium Ops',
      priority: 'Low',
      durationMinutes: 30,
      assignee: 'Me',
      status: 'Parked',
    });
    setBacklogDraft('');
    setBacklogOpen(true);
  };

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !quickNoteDraft.trim()) return;
    addNote({
      title: `${selectedStartup.name}: ${quickNoteDraft.trim().slice(0, 48)}`,
      content: quickNoteDraft.trim(),
      scope: 'Office',
      folder: 'Office Projects',
      projectTag: selectedStartup.name,
      tags: ['office'],
    });
    setQuickNoteDraft('');
  };

  const renderTaskRow = (task: Task, muted = false) => {
    const isDone = task.status === 'Completed';
    const isWaiting = task.delegationStatus === 'Waiting On';
    const pr = task.priority ?? 'Medium';
    const prStyle = PRIORITY_BADGE_STYLES[pr] ?? PRIORITY_BADGE_STYLES.Medium;
    const isEditing = editingTaskId === task.id;

    return (
      <div
        key={task.id}
        className="group flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-slate-100 px-3 py-2 text-[13px] transition-colors last:border-b-0 hover:bg-slate-50/80"
      >
        <div className="flex min-w-[180px] flex-1 items-center gap-2">
          <RiDraggable className="h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
          <button
            type="button"
            role="checkbox"
            aria-checked={isDone}
            onClick={() => toggleTask(task.id)}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
              isDone
                ? 'border-[#4F46E5] bg-[#4F46E5]'
                : 'border-slate-300 bg-white hover:border-[#4F46E5]'
            }`}
          >
            {isDone && (
              <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
            )}
          </button>

          {isEditing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingTaskTitle.trim()) {
                  updateTask(task.id, { title: editingTaskTitle.trim() });
                }
                setEditingTaskId(null);
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={editingTaskTitle}
                onChange={(e) => setEditingTaskTitle(e.target.value)}
                onBlur={() => {
                  if (editingTaskTitle.trim()) {
                    updateTask(task.id, { title: editingTaskTitle.trim() });
                  }
                  setEditingTaskId(null);
                }}
                className="min-w-0 flex-1 rounded border border-[#4F46E5] bg-white px-2 py-0.5 text-[13px] text-slate-900 focus:outline-none"
              />
            </form>
          ) : (
            <span
              className={`truncate font-medium ${
                muted || isDone
                  ? 'text-slate-400 line-through'
                  : 'text-slate-900'
              }`}
            >
              {task.title}
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            title="Click to cycle priority"
            onClick={() => {
              const list = state.priorityLevels;
              const next = list[(list.indexOf(pr) + 1) % list.length] ?? 'Medium';
              updateTask(task.id, { priority: next });
            }}
            className={`rounded px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80 ${prStyle}`}
          >
            {pr}
          </button>

          <button
            type="button"
            title="Click to cycle focus level"
            onClick={() => {
              const idx = ENERGY_LEVELS.indexOf(task.energy);
              const next = ENERGY_LEVELS[(idx + 1) % ENERGY_LEVELS.length];
              updateTask(task.id, { energy: next });
            }}
            className="hidden rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70 sm:inline-block"
          >
            {formatEnergyLabel(task.energy)}
          </button>

          <button
            type="button"
            title="Click to toggle In Progress / Waiting"
            onClick={() =>
              !isDone &&
              updateTask(task.id, {
                delegationStatus: isWaiting ? 'Actionable' : 'Waiting On',
              })
            }
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isDone
                ? 'bg-[#ECFDF5] text-[#059669]'
                : isWaiting
                  ? 'bg-[#FFFBEB] text-[#B45309]'
                  : 'bg-[#EFF6FF] text-[#2563EB]'
            }`}
          >
            {isDone ? 'Completed' : isWaiting ? 'Waiting' : 'In Progress'}
          </button>

          <button
            type="button"
            title="Click to cycle duration"
            onClick={() => {
              const idx = DURATION_CYCLE.indexOf(task.durationMinutes);
              const next =
                DURATION_CYCLE[(idx + 1) % DURATION_CYCLE.length] ?? 30;
              updateTask(task.id, { durationMinutes: next });
            }}
            className="w-8 text-right text-[11.5px] text-slate-500 tabular-nums hover:text-slate-900"
          >
            {task.durationMinutes}m
          </button>

          <span className="hidden w-12 truncate text-right text-[11px] text-slate-400 md:inline-block">
            {isWaiting ? 'Waiting' : 'Me'}
          </span>

          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              aria-label={`Edit ${task.title}`}
              onClick={() => {
                setDetailTask(task);
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <RiPencilLine className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${task.title}`}
              onClick={() => deleteTask(task.id)}
              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <RiDeleteBin6Line className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderProjectRow = (proj: Project) => {
    const isSelected = selectedStartup?.id === proj.id;
    const openCount = state.tasks.filter(
      (t) => t.projectId === proj.id && t.status === 'Todo'
    ).length;
    const stStyle = getProjectStatusStyle(proj.status);
    return (
      <button
        key={proj.id}
        type="button"
        onClick={() => onSelectProject(proj.id)}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left transition-all ${
          isSelected
            ? 'border-[#4F46E5]/50 bg-[#EEF2FF]/50 shadow-2xs'
            : 'border-slate-200 bg-white hover:bg-slate-50'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <BrandLogo name={proj.name} kind="project" size="sm" />
          <span className="truncate text-[13px] font-medium text-slate-900">
            {proj.name}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: stStyle.dotColor }}
            title={proj.status}
          />
          <span className="text-slate-500">{openCount} open</span>
        </div>
      </button>
    );
  };

  return (
    <div
      className={`grid grid-cols-1 gap-3 ${
        overviewOpen
          ? 'lg:grid-cols-[210px_minmax(0,1fr)_240px]'
          : 'lg:grid-cols-[210px_minmax(0,1fr)]'
      }`}
    >
      {/* LEFT COLUMN: Compact Project Switcher */}
      <aside className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Office Projects ({startups.length})
          </h2>
        </div>

        <div className="relative">
          <RiSearchLine className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-8 text-[12px] text-slate-900 placeholder:text-slate-400 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
          />
        </div>

        {startups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center">
            <p className="text-xs text-slate-500">No office projects yet.</p>
            <button
              type="button"
              onClick={onOpenAddProject}
              className="mt-2 rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white"
            >
              + Add Office Project
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {activeListProjects.map(renderProjectRow)}

            {parkedListProjects.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setParkedExpanded((v) => !v)}
                  className="flex w-full items-center justify-between px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600"
                >
                  <span>Parked ({parkedListProjects.length})</span>
                  {parkedExpanded ? (
                    <RiArrowDownSLine className="h-3.5 w-3.5" />
                  ) : (
                    <RiArrowRightSLine className="h-3.5 w-3.5" />
                  )}
                </button>
                {parkedExpanded && (
                  <div className="mt-1 space-y-1.5">
                    {parkedListProjects.map(renderProjectRow)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      {/* CENTER COLUMN: Active Project Header, Quick-Add & Scannable Task Lists */}
      <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        {!selectedStartup ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Select or create an office project to start executing tasks.
          </div>
        ) : (
          <>
            {/* Compact Project Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo name={selectedStartup.name} kind="project" size="sm" />
                <h2 className="truncate text-[16px] font-semibold tracking-tight text-slate-900">
                  {selectedStartup.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${getProjectStatusStyle(selectedStartup.status).pillClass}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: getProjectStatusStyle(
                        selectedStartup.status
                      ).dotColor,
                    }}
                  />
                  {selectedStartup.status}
                </span>
              </div>

              <div className="relative flex items-center gap-1.5">
                {!overviewOpen && (
                  <button
                    type="button"
                    onClick={() => setOverviewOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <RiSideBarLine className="h-3.5 w-3.5" />
                    <span>Overview</span>
                  </button>
                )}
                {onOpenProjectSettings && (
                  <button
                    type="button"
                    onClick={onOpenProjectSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RiSettings3Line className="h-3.5 w-3.5 text-slate-500" />
                    <span>Project Settings</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Project actions"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                >
                  <RiMoreFill className="h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                  <div className="absolute top-full right-0 z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                    {onOpenProjectSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenProjectSettings();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <RiSettings3Line className="h-3.5 w-3.5" />
                        <span>Project Settings</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        updateProjectStatus(
                          selectedStartup.id,
                          selectedStartup.status === 'Parked'
                            ? 'Active'
                            : 'Parked'
                        );
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <span>
                        {selectedStartup.status === 'Parked'
                          ? 'Mark Active'
                          : 'Park Project'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameModalOpen(true);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <RiPencilLine className="h-3.5 w-3.5" />
                      <span>Rename / Edit Project</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteModalOpen(true);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50"
                    >
                      <RiDeleteBin6Line className="h-3.5 w-3.5" />
                      <span>Delete Project</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Milestone & Progress Strip */}
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 sm:grid-cols-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs">
                <span className="shrink-0 font-medium text-slate-500">
                  Milestone:
                </span>
                {editingMilestone ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateStartupFields(selectedStartup.id, {
                        nextMilestone:
                          milestoneDraft.trim() || 'Define initial milestone',
                      });
                      setEditingMilestone(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={milestoneDraft}
                      onChange={(e) => setMilestoneDraft(e.target.value)}
                      onBlur={() => {
                        updateStartupFields(selectedStartup.id, {
                          nextMilestone:
                            milestoneDraft.trim() || 'Define initial milestone',
                        });
                        setEditingMilestone(false);
                      }}
                      className="min-w-0 flex-1 rounded border border-[#4F46E5] bg-white px-2 py-0.5 text-xs text-slate-900 focus:outline-none"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMilestoneDraft(selectedStartup.nextMilestone || '');
                      setEditingMilestone(true);
                    }}
                    className="group flex min-w-0 items-center gap-1.5 text-left font-medium text-slate-800 hover:text-[#4F46E5]"
                  >
                    <span className="truncate">
                      {selectedStartup.nextMilestone || 'Define initial milestone'}
                    </span>
                    <RiPencilLine className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-[#4F46E5]" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 text-xs tabular-nums">
                <span className="shrink-0 text-slate-600">
                  Progress:{' '}
                  <strong className="font-semibold text-slate-900">
                    {completedTasks.length} of {totalForProgress}
                  </strong>{' '}
                  ({progressPct}%)
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#4F46E5] transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Toolbar: View Tabs + Search + Filter + Sort */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: 'list', label: 'List', icon: RiListCheck2 },
                    { id: 'board', label: 'Board', icon: RiLayoutGridLine },
                    { id: 'timeline', label: 'Timeline', icon: RiTimeLine },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = centerView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCenterView(tab.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                        active
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative">
                  <RiSearchLine className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search tasks..."
                    className="w-32 rounded-lg border border-slate-200 bg-slate-50 py-1 pr-2 pl-6.5 text-xs text-slate-900 placeholder:text-slate-400 focus:w-40 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const opts = ['All', ...state.priorityLevels];
                    setPriorityFilter(
                      opts[(opts.indexOf(priorityFilter) + 1) % opts.length]
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RiFilter3Line className="h-3.5 w-3.5" />
                  <span>
                    {priorityFilter === 'All' ? 'Filter' : priorityFilter}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSortBy((prev) =>
                      prev === 'default'
                        ? 'priority'
                        : prev === 'priority'
                          ? 'duration'
                          : 'default'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RiSortDesc className="h-3.5 w-3.5" />
                  <span>
                    {sortBy === 'default'
                      ? 'Sort'
                      : sortBy === 'priority'
                        ? 'Priority'
                        : 'Duration'}
                  </span>
                </button>
              </div>
            </div>

            {/* Frictionless Quick-Add Task Bar */}
            <form
              onSubmit={handleQuickAddTask}
              className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 focus-within:border-[#4F46E5] focus-within:bg-white"
            >
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={`+ Add a task for ${selectedStartup.name}... (Press Enter to save)`}
                className="min-w-[180px] flex-1 bg-transparent text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setQuickAssignee((p) => (p === 'Me' ? 'Waiting' : 'Me'))
                  }
                  className={`rounded px-2 py-0.5 font-medium ${
                    quickAssignee === 'Waiting'
                      ? 'bg-[#FFFBEB] text-[#B45309]'
                      : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {quickAssignee}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const list = state.priorityLevels;
                    setQuickPriority(
                      list[(list.indexOf(quickPriority) + 1) % list.length] ??
                        'Medium'
                    );
                  }}
                  className={`rounded px-2 py-0.5 font-medium ${
                    PRIORITY_BADGE_STYLES[quickPriority] ??
                    PRIORITY_BADGE_STYLES.Medium
                  }`}
                >
                  {quickPriority}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = ENERGY_LEVELS.indexOf(quickEnergy);
                    setQuickEnergy(
                      ENERGY_LEVELS[(idx + 1) % ENERGY_LEVELS.length]
                    );
                  }}
                  className="rounded bg-slate-200/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                >
                  {formatEnergyLabel(quickEnergy)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = DURATION_CYCLE.indexOf(quickDuration);
                    setQuickDuration(
                      DURATION_CYCLE[(idx + 1) % DURATION_CYCLE.length] ?? 30
                    );
                  }}
                  className="rounded bg-slate-200/70 px-2 py-0.5 font-medium text-slate-700 tabular-nums hover:bg-slate-200"
                >
                  {quickDuration}m
                </button>
                <button
                  type="submit"
                  disabled={!quickTitle.trim()}
                  className="ml-0.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  + Add Task
                </button>
              </div>
            </form>

            {/* VIEW 1: LIST (Grouped Active, Completed, Backlog) */}
            {centerView === 'list' && (
              <div className="space-y-2.5">
                {/* Active Tasks */}
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setActiveOpen((v) => !v)}
                    className="flex w-full items-center justify-between bg-slate-50/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                  >
                    <span className="flex items-center gap-1.5">
                      {activeOpen ? (
                        <RiArrowDownSLine className="h-3.5 w-3.5" />
                      ) : (
                        <RiArrowRightSLine className="h-3.5 w-3.5" />
                      )}
                      Active Tasks ({activeTasks.length})
                    </span>
                  </button>
                  {activeOpen && (
                    <div>
                      {activeTasks.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-slate-400">
                          No active tasks yet. Type above and press Enter.
                        </div>
                      ) : (
                        activeTasks.map((t) => renderTaskRow(t))
                      )}
                    </div>
                  )}
                </div>

                {/* Completed Tasks */}
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setCompletedOpen((v) => !v)}
                    className="flex w-full items-center justify-between bg-slate-50/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    <span className="flex items-center gap-1.5">
                      {completedOpen ? (
                        <RiArrowDownSLine className="h-3.5 w-3.5" />
                      ) : (
                        <RiArrowRightSLine className="h-3.5 w-3.5" />
                      )}
                      Completed Tasks ({completedTasks.length})
                    </span>
                  </button>
                  {completedOpen && completedTasks.length > 0 && (
                    <div>{completedTasks.map((t) => renderTaskRow(t, true))}</div>
                  )}
                </div>

                {/* Backlog & Ideas */}
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setBacklogOpen((v) => !v)}
                    className="flex w-full items-center justify-between bg-slate-50/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    <span className="flex items-center gap-1.5">
                      {backlogOpen ? (
                        <RiArrowDownSLine className="h-3.5 w-3.5" />
                      ) : (
                        <RiArrowRightSLine className="h-3.5 w-3.5" />
                      )}
                      Backlog &amp; Ideas ({backlogTasks.length})
                    </span>
                  </button>
                  {backlogOpen && (
                    <div>
                      {backlogTasks.map((t) => renderTaskRow(t))}
                    </div>
                  )}
                  <form
                    onSubmit={handleAddBacklog}
                    className="border-t border-slate-100 px-3 py-1.5"
                  >
                    <input
                      type="text"
                      value={backlogDraft}
                      onChange={(e) => setBacklogDraft(e.target.value)}
                      placeholder="+ Add item to backlog..."
                      className="w-full bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
                    />
                  </form>
                </div>
              </div>
            )}

            {/* VIEW 2: INLINE BOARD (Drag & Drop) */}
            {centerView === 'board' && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {boardColumns.map((col) => {
                  const colStyle = getBoardStatusStyle(col.color);
                  const colItems = projectTasks.filter(
                    (t) =>
                      t.status !== 'Parked' &&
                      getTaskBoardColumnId(t, boardColumns) === col.id
                  );
                  const isDrop = dragOverColId === col.id;
                  return (
                    <div
                      key={col.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverColId !== col.id) setDragOverColId(col.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverColId === col.id) setDragOverColId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const id =
                          e.dataTransfer.getData('text/plain') || draggingTaskId;
                        setDragOverColId(null);
                        setDraggingTaskId(null);
                        if (id && startupIds.has(selectedStartup.id)) {
                          updateTask(id, { boardStatus: col.id });
                        }
                      }}
                      className={`rounded-lg border p-2.5 ${colStyle.columnBorder} ${
                        isDrop ? 'bg-slate-50 ring-2 ring-[#4F46E5]/30' : 'bg-white'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                        <span className={colStyle.headerText}>{col.label}</span>
                        <span className="text-slate-500 tabular-nums">
                          {colItems.length}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {colItems.map((t) => (
                          <div
                            key={t.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', t.id);
                              setDraggingTaskId(t.id);
                            }}
                            onDragEnd={() => {
                              setDraggingTaskId(null);
                              setDragOverColId(null);
                            }}
                            className="cursor-grab rounded-lg border border-slate-200 bg-white p-2 text-xs hover:border-slate-300"
                          >
                            <div className="font-medium text-slate-900">
                              {t.title}
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                              <span>{t.priority ?? 'Medium'}</span>
                              <span>{t.durationMinutes}m</span>
                            </div>
                          </div>
                        ))}
                        {colItems.length === 0 && (
                          <div className="rounded border border-dashed border-slate-200 py-4 text-center text-[11px] text-slate-400">
                            Drop here
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VIEW 3: TIMELINE */}
            {centerView === 'timeline' && (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {projectTasks.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No tasks scheduled yet.
                  </div>
                ) : (
                  [...projectTasks]
                    .sort((a, b) =>
                      (a.dueDate ?? '9999-12-31').localeCompare(
                        b.dueDate ?? '9999-12-31'
                      )
                    )
                    .map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-16 shrink-0 font-medium text-slate-500 tabular-nums">
                            {t.dueDate ? formatShortDate(t.dueDate) : 'No date'}
                          </span>
                          <span
                            className={
                              t.status === 'Completed'
                                ? 'text-slate-400 line-through'
                                : 'font-medium text-slate-900'
                            }
                          >
                            {t.title}
                          </span>
                        </div>
                        <span className="text-slate-500 tabular-nums">
                          {t.durationMinutes}m
                        </span>
                      </div>
                    ))
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* RIGHT COLUMN: Collapsible Personal Project Overview */}
      {overviewOpen && (
        <aside className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-[13px] font-semibold text-slate-900">
              Project Overview
            </h3>
            <button
              type="button"
              onClick={() => setOverviewOpen(false)}
              aria-label="Collapse Project Overview"
              title="Collapse Overview"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <RiSideBarLine className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Upcoming Milestones */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Upcoming Milestones
            </h4>
            <div className="space-y-1 text-xs">
              {selectedStartup?.nextMilestone && (
                <div className="flex items-start justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5">
                  <span className="font-medium text-slate-800">
                    {selectedStartup.nextMilestone}
                  </span>
                  <span className="shrink-0 text-[11px] text-[#4F46E5]">
                    Target
                  </span>
                </div>
              )}
              {upcomingDueTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-1 py-0.5 text-slate-600"
                >
                  <span className="truncate">{t.title}</span>
                  <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                    {formatShortDate(t.dueDate)}
                  </span>
                </div>
              ))}
              {!selectedStartup?.nextMilestone && upcomingDueTasks.length === 0 && (
                <p className="text-[11.5px] text-slate-400">
                  No upcoming milestones.
                </p>
              )}
            </div>
          </div>

          {/* Quick Notes & Links */}
          <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Quick Notes / Links
            </h4>
            <ul className="space-y-1 text-xs text-slate-600">
              {projectNotes.map((n) => (
                <li key={n.id} className="truncate">
                  • {n.title}
                </li>
              ))}
              {projectNotes.length === 0 && (
                <li className="text-[11.5px] text-slate-400">
                  No notes linked to this project yet.
                </li>
              )}
            </ul>
            <form onSubmit={handleAddQuickNote} className="pt-1">
              <input
                type="text"
                value={quickNoteDraft}
                onChange={(e) => setQuickNoteDraft(e.target.value)}
                placeholder="+ Add quick note or URL..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] text-slate-800 placeholder:text-slate-400 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          {/* Recent Completions */}
          <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Recent Completions
            </h4>
            <ul className="space-y-1.5 text-xs">
              {recentCompletions.length === 0 ? (
                <li className="text-[11.5px] text-slate-400">
                  Complete a task to see your log here.
                </li>
              ) : (
                recentCompletions.map((t) => (
                  <li key={t.id} className="text-slate-600">
                    <div className="truncate font-medium text-slate-800">
                      ✓ {t.title}
                    </div>
                    <div className="text-[10.5px] text-slate-400 tabular-nums">
                      {formatCompletionTime(t.completedAt)}
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </aside>
      )}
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
