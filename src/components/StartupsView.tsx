import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  ENERGY_LEVELS,
  PILLARS,
  PROJECT_STATUSES,
  formatEnergyLabel,
  formatMoney,
  formatPillarLabel,
  type EnergyLevel,
  type Pillar,
  type Project,
  type ProjectStatus,
} from '../types/cadence';
import { TrashIcon } from './Icons';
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
import { Modal } from './Modal';
import { OfficeProjectsWorkspace } from './OfficeProjectsWorkspace';
import { ScheduleSlotPicker } from './ScheduleSlotPicker';
import { selectProjectsForZone } from '../utils/zoneFirewall';

const STAGES: NonNullable<Project['stage']>[] = [
  'Idea',
  'MVP',
  'Revenue',
  'Scaling',
  'Parked',
];

export function StartupsView({
  onOpenProjectSettings,
}: {
  onOpenProjectSettings?: () => void;
} = {}) {
  const {
    state,
    addProject,
    updateProjectStatus,
    deleteProject,
    updateStartupFields,
    addStartupMetric,
    updateStartupMetric,
    deleteStartupMetric,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    resolveWebhookAlert,
  } = useCadence();

  const isWorkZone = state.activeZone === 'Work';
  const startups = useMemo(
    () => selectProjectsForZone(state.projects, isWorkZone ? 'Work' : 'Projects'),
    [state.projects, isWorkZone]
  );

  const activeFocusTracks = useMemo(
    () => startups.filter((p) => p.status === 'Active'),
    [startups]
  );

  const [selectedStartupId, setSelectedStartupId] = useState<string>(
    startups[0]?.id ?? ''
  );

  const selectedStartup =
    startups.find((s) => s.id === selectedStartupId) ?? startups[0];

  // Modals
  const [addStartupModal, setAddStartupModal] = useState(false);
  const [addMetricModal, setAddMetricModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPillar, setNewPillar] = useState<Pillar>('Startup Sprints');
  const [newSlot, setNewSlot] = useState('Sundays · 9:00 AM – 12:00 PM');
  const [newMilestone, setNewMilestone] = useState('');
  const [newStage, setNewStage] = useState<NonNullable<Project['stage']>>('Idea');

  const openAddProjectModal = () => {
    setNewPillar(isWorkZone ? 'Core Job & Ops' : 'Startup Sprints');
    setNewSlot(
      isWorkZone
        ? 'Mon–Sat · 9:00 AM – 6:00 PM'
        : 'Sundays · 9:00 AM – 12:00 PM'
    );
    setAddStartupModal(true);
  };

  const boardColumns = useMemo(() => resolveBoardStatuses(state), [state]);
  const defaultActiveBoardId =
    boardColumns.find((c) => c.kind === 'active')?.id ??
    boardColumns[0]?.id ??
    'Actionable';

  const [metricLabel, setMetricLabel] = useState('');
  const [metricValue, setMetricValue] = useState('');
  const [metricTarget, setMetricTarget] = useState('');

  const [vTaskTitle, setVTaskTitle] = useState('');
  const [vTaskAssignee, setVTaskAssignee] = useState('Me');
  const [vTaskPriority, setVTaskPriority] = useState('Medium');
  const [vTaskBoardStatus, setVTaskBoardStatus] = useState<string>(
    defaultActiveBoardId
  );
  const effectiveVTaskBoardStatus = boardColumns.some(
    (c) => c.id === vTaskBoardStatus
  )
    ? vTaskBoardStatus
    : defaultActiveBoardId;
  const [vTaskEnergy, setVTaskEnergy] = useState<EnergyLevel>('Medium Ops');
  const [vTaskMinutes, setVTaskMinutes] = useState(30);
  const [projectsTab, setProjectsTab] = useState<'overview' | 'board' | 'alerts'>('overview');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [taskDateFilter, setTaskDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const startupIds = useMemo(
    () => new Set(startups.map((s) => s.id)),
    [startups]
  );

  const delegatedBoardColumns = useMemo(() => {
    const startupTasks = state.tasks.filter(
      (t) => t.status !== 'Deleted' && startupIds.has(t.projectId)
    );
    return boardColumns.map((col) => ({
      ...col,
      items: startupTasks.filter(
        (t) => getTaskBoardColumnId(t, boardColumns) === col.id
      ),
    }));
  }, [state.tasks, startupIds, boardColumns]);

  const selectedStartupTasks = useMemo(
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

  const handleAddVentureTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !vTaskTitle.trim()) return;
    const pickedCol = boardColumns.find(
      (c) => c.id === effectiveVTaskBoardStatus
    );
    addTask({
      title: vTaskTitle,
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

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const effectivePillar: Pillar = isWorkZone ? 'Core Job & Ops' : newPillar;
    const isStartupProj = !isWorkZone && effectivePillar === 'Startup Sprints';
    const createdId = addProject({
      name: newName,
      pillar: effectivePillar,
      status: 'Active',
      slot: newSlot,
      nextMilestone: newMilestone,
      isStartup: isStartupProj,
      stage: isStartupProj ? newStage : undefined,
      monthlyRevenue: 0,
      monthlyBurn: 0,
    });
    if (createdId) setSelectedStartupId(createdId);
    setNewName('');
    setNewMilestone('');
    setAddStartupModal(false);
  };

  const handleAddMetric = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartup || !metricLabel.trim()) return;
    addStartupMetric(selectedStartup.id, {
      label: metricLabel,
      value: metricValue,
      target: metricTarget,
    });
    setMetricLabel('');
    setMetricValue('');
    setMetricTarget('');
    setAddMetricModal(false);
  };

  const totalMrr = startups.reduce((s, st) => s + (st.monthlyRevenue ?? 0), 0);
  const totalBurn = startups.reduce((s, st) => s + (st.monthlyBurn ?? 0), 0);

  const effectiveTab =
    isWorkZone && projectsTab === 'alerts' ? 'overview' : projectsTab;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#18191B]">
            {isWorkZone ? 'Office Projects' : 'Projects & Side Business'}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6C6E68]">
            {isWorkZone
              ? 'Organize work projects, milestones, tasks, and shared team board.'
              : "Manage each project's stage, monthly income, expenses, and goals."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isWorkZone && (
            <div className="rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[12px] text-[#18191B] tabular-nums">
              Monthly Income:{' '}
              <strong className="font-semibold text-[#15803D]">
                {formatMoney(totalMrr, state.currency)}
              </strong>{' '}
              · Expenses: {formatMoney(totalBurn, state.currency)}
            </div>
          )}

          <div
            className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium tabular-nums ${
              !isWorkZone && activeFocusTracks.length > 3
                ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                : 'border-[#E5E7E0] bg-white text-[#18191B]'
            }`}
          >
            {isWorkZone
              ? `Active Work Projects: ${activeFocusTracks.length}`
              : `Active Projects: ${activeFocusTracks.length} / 3`}
          </div>

          <button
            type="button"
            onClick={openAddProjectModal}
            className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
          >
            {isWorkZone ? '+ Add Office Project' : '+ Add Project'}
          </button>
        </div>
      </div>

      {!isWorkZone && activeFocusTracks.length > 3 && (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/70 px-4 py-2.5 text-[12.5px] text-[#92400E]">
          Focus Limit: {activeFocusTracks.length} personal or side projects are active. Pause one so you don&apos;t spread yourself too thin.
        </div>
      )}

      {/* Clean Sub-Tabs to Keep Projects Calm & Uncluttered */}
      {(() => {
        const alertCount = state.webhookAlerts.filter((w) => w.status === 'Alert').length;
        const waitingCount = state.tasks.filter(
          (t) => t.status === 'Todo' && startupIds.has(t.projectId) && t.delegationStatus === 'Waiting On'
        ).length;
        return (
          <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#E5E7E0] bg-white p-1 text-[12px] font-medium">
            <button
              type="button"
              onClick={() => setProjectsTab('overview')}
              className={`rounded-full px-4 py-1.5 transition-colors ${
                effectiveTab === 'overview'
                  ? 'bg-[#18191B] text-white'
                  : 'text-[#6C6E68] hover:text-[#18191B]'
              }`}
            >
              Projects &amp; Tasks ({startups.length})
            </button>
            <button
              type="button"
              onClick={() => setProjectsTab('board')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 transition-colors ${
                effectiveTab === 'board'
                  ? 'bg-[#18191B] text-white'
                  : 'text-[#6C6E68] hover:text-[#18191B]'
              }`}
            >
              <span>{isWorkZone ? 'Task Board' : 'Team Board'}</span>
              {waitingCount > 0 && (
                <span className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                  effectiveTab === 'board' ? 'bg-white/20 text-white' : 'bg-[#F3F4EE] text-[#18191B]'
                }`}>
                  {waitingCount}
                </span>
              )}
            </button>
            {!isWorkZone && (
              <button
                type="button"
                onClick={() => setProjectsTab('alerts')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 transition-colors ${
                  effectiveTab === 'alerts'
                    ? 'bg-[#18191B] text-white'
                    : 'text-[#6C6E68] hover:text-[#18191B]'
                }`}
              >
                <span>Alerts</span>
                {alertCount > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
                )}
              </button>
            )}
          </div>
        );
      })()}

      {effectiveTab === 'overview' && isWorkZone && (
        <OfficeProjectsWorkspace
          startups={startups}
          selectedStartup={selectedStartup}
          onSelectProject={setSelectedStartupId}
          onOpenAddProject={openAddProjectModal}
          onOpenProjectSettings={onOpenProjectSettings}
        />
      )}

      {effectiveTab === 'overview' && !isWorkZone && (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Project Selector */}
        <div className="space-y-2.5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#8C8E87]">
              {isWorkZone ? 'Office Projects' : 'Side Projects'} ({startups.length})
            </h2>
            {startups.length > 0 && (
              <select
                aria-label="Quick select project"
                value={selectedStartup?.id ?? ''}
                onChange={(e) => setSelectedStartupId(e.target.value)}
                className="max-w-[160px] rounded-full border border-[#E5E7E0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#18191B]"
              >
                {startups.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {startups.length === 0 ? (
            <div className="rounded-[20px] border border-dashed border-[#E5E7E0] bg-white p-6 text-center">
              <p className="text-[12.5px] text-[#6C6E68]">
                {isWorkZone ? 'No office projects yet.' : 'No ventures or projects yet.'}
              </p>
              <button
                type="button"
                onClick={openAddProjectModal}
                className="mt-3 rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
              >
                {isWorkZone ? '+ Add Office Project' : '+ Add Startup / Project'}
              </button>
            </div>
          ) : (
            startups.map((st) => {
            const isSelected = selectedStartup?.id === st.id;
            const openTaskCount = state.tasks.filter(
              (t) => t.projectId === st.id && t.status === 'Todo'
            ).length;
            const stStyle = getProjectStatusStyle(st.status);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStartupId(st.id)}
                className={`w-full rounded-[20px] border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-[#18191B] bg-white shadow-[0_1px_2px_rgba(24,25,27,0.06)]'
                    : 'border-[#E5E7E0] bg-white/80 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BrandLogo name={st.name} kind="project" size="sm" />
                    <span className="truncate text-[13.5px] font-semibold text-[#18191B]">
                      {st.name}
                    </span>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${stStyle.pillClass}`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: stStyle.dotColor }}
                    />
                    {st.status}
                  </span>
                </div>
                {isWorkZone ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] text-[#6C6E68] tabular-nums">
                    <span className="truncate">
                      {formatTimeRangeText12h(st.slot)}
                    </span>
                    <span className="shrink-0 font-medium text-[#18191B]">
                      {openTaskCount} open
                    </span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center justify-between text-[12px] text-[#6C6E68] tabular-nums">
                    <span>Stage: {st.stage ?? 'MVP'}</span>
                    <span className="font-medium text-[#18191B]">
                      Income {formatMoney(st.monthlyRevenue ?? 0, state.currency)}
                    </span>
                  </div>
                )}
              </button>
            );
          })
          )}
        </div>

        {/* Selected Startup / Office Project Details */}
        {selectedStartup && (
          <div className="space-y-5 rounded-[20px] border border-[#E5E7E0] bg-white p-6 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EAECE5] pb-4">
              <div className="flex items-center gap-3">
                <BrandLogo name={selectedStartup.name} kind="project" size="md" />
                <div>
                  <h2 className="text-lg font-semibold text-[#18191B]">
                    {selectedStartup.name}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#6C6E68]">
                    {isWorkZone ? 'Schedule:' : 'Focus Time:'}{' '}
                    {formatTimeRangeText12h(selectedStartup.slot)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isWorkZone && (
                  <select
                    aria-label="Startup stage"
                    value={selectedStartup.stage ?? 'MVP'}
                    onChange={(e) =>
                      updateStartupFields(selectedStartup.id, {
                        stage: e.target.value as Project['stage'],
                      })
                    }
                    className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        Stage: {s}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Project status"
                  value={selectedStartup.status}
                  onChange={(e) =>
                    updateProjectStatus(
                      selectedStartup.id,
                      e.target.value as ProjectStatus
                    )
                  }
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${getProjectStatusStyle(selectedStartup.status).selectClass}`}
                >
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const remaining = startups.filter(
                      (s) => s.id !== selectedStartup.id
                    );
                    deleteProject(selectedStartup.id);
                    setSelectedStartupId(remaining[0]?.id ?? '');
                  }}
                  aria-label={`Delete project ${selectedStartup.name}`}
                  title="Delete project"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#6C6E68] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {!isWorkZone && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-3.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#6C6E68]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
                    Monthly Income
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={selectedStartup.monthlyRevenue ?? 0}
                    onChange={(e) =>
                      updateStartupFields(selectedStartup.id, {
                        monthlyRevenue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full bg-transparent text-[16px] font-semibold text-[#18191B] tabular-nums focus:outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-3.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#6C6E68]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
                    Monthly Expenses
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={selectedStartup.monthlyBurn ?? 0}
                    onChange={(e) =>
                      updateStartupFields(selectedStartup.id, {
                        monthlyBurn: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full bg-transparent text-[16px] font-semibold text-[#18191B] tabular-nums focus:outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-3.5">
                  <label className="block text-[11px] font-medium text-[#6C6E68]">
                    Net Profit
                  </label>
                  <div className="mt-1 text-[16px] font-semibold text-[#15803D] tabular-nums">
                    {formatMoney(
                      (selectedStartup.monthlyRevenue ?? 0) -
                        (selectedStartup.monthlyBurn ?? 0),
                      state.currency
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11.5px] font-medium text-[#64748B]">
                  {isWorkZone ? 'Work Schedule / Slot' : 'Schedule / Focus Time'}
                </label>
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
              <div>
                <label className="block text-[11.5px] font-medium text-[#64748B]">
                  Next Milestone
                </label>
                <input
                  type="text"
                  value={selectedStartup.nextMilestone}
                  onChange={(e) =>
                    updateStartupFields(selectedStartup.id, {
                      nextMilestone: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Custom Metrics Section (Side Projects only — hidden for Office Work Projects) */}
            {!isWorkZone && (
            <div className="space-y-3 border-t border-[#F1F5F9] pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-[#0F172A]">
                    Goals &amp; Numbers for {selectedStartup.name}
                  </h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    Track any goal (signups, visitors, sales, or active clients)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddMetricModal(true)}
                  className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3 py-1.5 text-[12px] font-medium text-[#115E59] hover:bg-[#CCFBF1]"
                >
                  + Add Goal
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(selectedStartup.metrics ?? []).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-medium text-[#475569]">
                        {m.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          deleteStartupMetric(selectedStartup.id, m.id)
                        }
                        className="text-[10.5px] text-[#94A3B8] hover:text-red-600"
                      >
                        Del
                      </button>
                    </div>
                    <input
                      type="text"
                      value={m.value}
                      onChange={(e) =>
                        updateStartupMetric(selectedStartup.id, m.id, {
                          value: e.target.value,
                        })
                      }
                      className="mt-1 w-full bg-transparent text-lg font-semibold text-[#0F172A] tabular-nums focus:outline-none"
                    />
                    {m.target && (
                      <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                        Target: {m.target}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            )}

            {/* Team Delegation & Tasks for Selected Project */}
            <div className="space-y-3 border-t border-[#F1F5F9] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-[#0F172A]">
                    Project Tasks &amp; Team Assignments
                  </h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    Assign tasks to yourself or a teammate as Next Steps or Waiting.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <DateRangeFilter
                    value={taskDateFilter}
                    onChange={setTaskDateFilter}
                    variant="popover"
                    align="right"
                    label="Date"
                  />
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                    {selectedStartupTasks.filter((t) => t.status === 'Todo').length}{' '}
                    open
                  </span>
                </div>
              </div>

              <form
                onSubmit={handleAddVentureTask}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] p-2.5"
              >
                <input
                  type="text"
                  value={vTaskTitle}
                  onChange={(e) => setVTaskTitle(e.target.value)}
                  placeholder={`Add task for ${selectedStartup.name}...`}
                  className="min-w-[180px] flex-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px]"
                />
                <select
                  aria-label="Team Member Assignee"
                  value={vTaskAssignee}
                  onChange={(e) => setVTaskAssignee(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[12px]"
                >
                  {state.teamMembers.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Priority level"
                  value={vTaskPriority}
                  onChange={(e) => setVTaskPriority(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[12px]"
                >
                  {state.priorityLevels.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Task status"
                  value={effectiveVTaskBoardStatus}
                  onChange={(e) => setVTaskBoardStatus(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[12px]"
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
                  aria-label="Effort level"
                  value={vTaskEnergy}
                  onChange={(e) =>
                    setVTaskEnergy(e.target.value as EnergyLevel)
                  }
                  className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[12px]"
                >
                  {ENERGY_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {formatEnergyLabel(lvl)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  step={5}
                  aria-label="Duration minutes"
                  value={vTaskMinutes}
                  onChange={(e) =>
                    setVTaskMinutes(Math.max(5, Number(e.target.value) || 15))
                  }
                  className="w-16 rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[12px] tabular-nums"
                />
                <button
                  type="submit"
                  disabled={!vTaskTitle.trim()}
                  className="rounded-md bg-[#0D9488] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F766E] disabled:opacity-40"
                >
                  + Add
                </button>
              </form>

              {selectedStartupTasks.length > 0 && (
                <ul className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                  {selectedStartupTasks.map((task) => {
                    const isDone = task.status === 'Completed';
                    const assignee = task.assignee ?? 'Me';
                    const colId = getTaskBoardColumnId(task, boardColumns);
                    const activeCol =
                      boardColumns.find((c) => c.id === colId) ??
                      boardColumns[0];
                    const colStyle = getBoardStatusStyle(
                      activeCol?.color ?? 'slate'
                    );
                    return (
                      <li
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[12.5px]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            onClick={() => toggleTask(task.id)}
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              isDone
                                ? 'border-[#059669] bg-[#059669]'
                                : 'border-[#CBD5E1] bg-white'
                            }`}
                          >
                            {isDone && (
                              <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                            )}
                          </button>
                          <span
                            className={`truncate font-medium ${
                              isDone
                                ? 'text-[#94A3B8] line-through'
                                : 'text-[#0F172A]'
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Priority for ${task.title}`}
                            value={task.priority ?? 'Medium'}
                            onChange={(e) =>
                              updateTask(task.id, {
                                priority: e.target.value,
                              })
                            }
                            className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11.5px] font-medium text-[#334155]"
                          >
                            {state.priorityLevels.map((pr) => (
                              <option key={pr} value={pr}>
                                {pr}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Assignee for ${task.title}`}
                            value={assignee}
                            onChange={(e) =>
                              updateTask(task.id, {
                                assignee: e.target.value,
                              })
                            }
                            className="rounded border border-[#E2E8F0] bg-[#FAFAF9] px-2 py-0.5 text-[11.5px] font-medium text-[#334155]"
                          >
                            {!state.teamMembers.includes(assignee) && (
                              <option value={assignee}>{assignee}</option>
                            )}
                            {state.teamMembers.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Board status for ${task.title}`}
                            value={colId}
                            onChange={(e) =>
                              updateTask(task.id, {
                                boardStatus: e.target.value,
                              })
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${colStyle.pillClass}`}
                          >
                            {boardColumns.map((col) => (
                              <option key={col.id} value={col.id}>
                                {col.label}
                              </option>
                            ))}
                          </select>
                          <span className="text-[11px] text-[#64748B] tabular-nums">
                            {task.durationMinutes}m
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteTask(task.id)}
                            aria-label={`Delete task ${task.title}`}
                            className="rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Connected Alerts Tab (Side Projects only) */}
      {effectiveTab === 'alerts' && !isWorkZone && (
      <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#18191B]">
              Connected Alerts (Automations &amp; Payments)
            </h2>
            <p className="text-[12px] text-[#6C6E68]">
              Shows only payment delays or tool alerts that need your attention.
            </p>
          </div>
          <span className="rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#9F1239] tabular-nums">
            {state.webhookAlerts.filter((w) => w.status === 'Alert').length}{' '}
            Active Alerts
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {state.webhookAlerts.map((wh) => (
            <div
              key={wh.id}
              className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#18191B] ring-1 ring-[#E5E7E0]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: wh.status === 'Alert' ? '#E11D48' : '#15803D' }}
                  />
                  {wh.source}
                </span>
                <span className="text-[11px] text-[#6C6E68]">{wh.timestamp}</span>
              </div>
              <div className="mt-2.5 text-[13px] font-semibold text-[#18191B]">
                {wh.workflowName}
              </div>
              <p className="mt-1 text-[12px] text-[#6C6E68]">{wh.message}</p>
              {wh.status === 'Alert' && (
                <button
                  type="button"
                  onClick={() => resolveWebhookAlert(wh.id)}
                  className="mt-3 rounded-full bg-[#18191B] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#2A2C30]"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
      )}

      {/* Team Delegation Board Tab */}
      {effectiveTab === 'board' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#18191B]">
                Shared Team Task Board
              </h2>
              <p className="text-[12px] text-[#6C6E68]">
                {isWorkZone
                  ? 'Synced directly with Waiting tasks on Home across all office projects.'
                  : 'Synced directly with Waiting tasks on Home across all projects.'}
              </p>
            </div>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${
            delegatedBoardColumns.length <= 3
              ? 'md:grid-cols-3'
              : delegatedBoardColumns.length === 4
                ? 'md:grid-cols-2 xl:grid-cols-4'
                : 'md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {delegatedBoardColumns.map((col) => {
            const colStyle = getBoardStatusStyle(col.color);
            const doneColId =
              boardColumns.find((c) => c.kind === 'done')?.id ?? 'Completed';
            const isDropTarget = dragOverColId === col.id;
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
                if (droppedId) {
                  updateTask(droppedId, { boardStatus: col.id });
                }
              }}
              className={`rounded-[20px] border bg-white p-4 transition-all ${colStyle.columnBorder} ${
                isDropTarget ? 'ring-2 ring-[#4F46E5]/40 bg-[#F8FAFC]' : ''
              }`}
            >
              <div
                className={`-mx-1 -mt-1 mb-3 flex items-center justify-between rounded-xl px-2.5 py-2 ${colStyle.columnTint}`}
              >
                <span className={`inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider ${colStyle.headerText}`}>
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: colStyle.dotColor }}
                  />
                  {col.label}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${colStyle.countBadge}`}>
                  {col.items.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {col.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D1D5DB] py-6 text-center text-[12px] text-[#9CA3AF]">
                    No items in {col.label}
                  </div>
                ) : (
                  col.items.map((task) => {
                    const venture = startups.find(
                      (s) => s.id === task.projectId
                    );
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
                        className={`cursor-grab rounded-xl border border-[#E5E7EB] bg-white p-3 transition-all hover:border-[#CBD5E1] hover:shadow-xs active:cursor-grabbing ${
                          draggingTaskId === task.id ? 'opacity-50' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] font-medium text-[#0D9488]">
                            {venture?.name ?? (isWorkZone ? 'Office Project' : 'Project')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {task.priority && (
                              <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                                {task.priority}
                              </span>
                            )}
                            <span className="text-[11px] text-[#6B7280] tabular-nums">
                              {task.durationMinutes}m
                            </span>
                          </div>
                        </div>
                        <div className="mt-1 text-[13px] font-semibold text-[#111827]">
                          {task.title}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11.5px] text-[#6B7280]">
                            <strong className="font-medium text-[#111827]">
                              {task.assignee ?? 'Me'}
                            </strong>{' '}
                            · {formatEnergyLabel(task.energy)}
                          </span>
                          {col.kind !== 'done' ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateTask(task.id, {
                                  boardStatus: doneColId,
                                })
                              }
                              className="shrink-0 rounded-md bg-[#059669] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#047857]"
                            >
                              Done
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleTask(task.id)}
                              className="shrink-0 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B7280] hover:text-[#111827]"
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
      </section>
      )}

      {/* MODAL: ADD PROJECT */}
      <Modal
        open={addStartupModal}
        onClose={() => setAddStartupModal(false)}
        title={isWorkZone ? 'Add Office Project' : 'Add Project'}
        subtitle={
          isWorkZone
            ? 'Create an office project, milestone, and shared team board track'
            : 'Create a side business, work goal, or personal project'
        }
        accentColor={isWorkZone ? '#4F46E5' : '#0D9488'}
      >
        <form onSubmit={handleAddProject} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                isWorkZone
                  ? 'e.g. Q1 Vendor Migration or Warehouse Automation'
                  : 'e.g. Website Launch or Home Renovation'
              }
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          {isWorkZone ? (
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#334155]">
                Work Schedule / Slot
              </label>
              <ScheduleSlotPicker
                value={newSlot}
                defaultWork
                onChange={setNewSlot}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#334155]">
                    Category
                  </label>
                  <select
                    value={newPillar}
                    onChange={(e) => setNewPillar(e.target.value as Pillar)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
                  >
                    {PILLARS.map((p) => (
                      <option key={p} value={p}>
                        {formatPillarLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
                {newPillar === 'Startup Sprints' && (
                  <div>
                    <label className="block text-[12px] font-medium text-[#334155]">
                      Stage
                    </label>
                    <select
                      value={newStage}
                      onChange={(e) =>
                        setNewStage(e.target.value as NonNullable<Project['stage']>)
                      }
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#334155]">
                  Focus Time
                </label>
                <ScheduleSlotPicker
                  value={newSlot}
                  defaultWork={false}
                  onChange={setNewSlot}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Next Milestone
            </label>
            <input
              type="text"
              value={newMilestone}
              onChange={(e) => setNewMilestone(e.target.value)}
              placeholder="Finish first website version"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddStartupModal(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#0F766E]"
            >
              Create Project
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD GOAL */}
      <Modal
        open={addMetricModal}
        onClose={() => setAddMetricModal(false)}
        title={`Add Goal for ${selectedStartup?.name ?? 'Project'}`}
        subtitle="Track any goal or number for this project"
        accentColor="#0D9488"
      >
        <form onSubmit={handleAddMetric} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Goal Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={metricLabel}
              onChange={(e) => setMetricLabel(e.target.value)}
              placeholder="e.g. Monthly Customers, Website Visitors, or Bookings"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Current Value
              </label>
              <input
                type="text"
                value={metricValue}
                onChange={(e) => setMetricValue(e.target.value)}
                placeholder="e.g. 24"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target (Optional)
              </label>
              <input
                type="text"
                value={metricTarget}
                onChange={(e) => setMetricTarget(e.target.value)}
                placeholder="e.g. 100"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddMetricModal(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#0F766E]"
            >
              Save Metric
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
