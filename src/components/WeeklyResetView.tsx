import { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  ENERGY_LEVELS,
  PILLAR_COLORS,
  PROJECT_STATUSES,
  formatEnergyLabel,
  formatMoney,
  formatPillarLabel,
  type EnergyLevel,
  type ProjectStatus,
  type ViewId,
} from '../types/cadence';
import {
  selectBrainDumpForZone,
  selectProjectsForZone,
  selectTasksForZone,
} from '../utils/zoneFirewall';
import { formatTimeRangeText12h } from '../utils/timeFormat';

interface WeeklyResetViewProps {
  onFinish: (targetView: ViewId) => void;
}

const STEPS = [
  {
    number: 1,
    title: 'Sort Quick Notes',
    subtitle:
      'Move any saved commute notes into an Active project or clear them out.',
  },
  {
    number: 2,
    title: 'Check Active Projects',
    subtitle:
      'Review your Active projects and pause any you are not working on next week.',
  },
  {
    number: 3,
    title: "Pick Next Week's Focus Tasks",
    subtitle:
      'Pin up to 3 Deep Focus tasks for Sunday and 4–5 quick tasks for weekday evenings.',
  },
  {
    number: 4,
    title: 'Confirm Weekly Time Blocks',
    subtitle:
      'Check which Active project goes into each focus block before returning Home.',
  },
];

export function WeeklyResetView({ onFinish }: WeeklyResetViewProps) {
  const {
    state,
    assignBrainDumpToTask,
    deleteBrainDump,
    updateProjectStatus,
    toggleStarTask,
    updateScheduleBlock,
    completeReset,
  } = useCadence();

  const isPartner = state.partnerMode;
  const [step, setStep] = useState(1);

  // Per-brain-dump-item draft selections
  const [drafts, setDrafts] = useState<
    Record<string, { projectId: string; energy: EnergyLevel; minutes: number }>
  >({});

  const visibleProjects = useMemo(
    () =>
      selectProjectsForZone(state.projects, state.activeZone, isPartner),
    [state.projects, state.activeZone, isPartner]
  );

  const zoneBrainDump = useMemo(
    () => selectBrainDumpForZone(state.brainDump, state.activeZone, isPartner),
    [state.brainDump, state.activeZone, isPartner]
  );

  const activeProjects = useMemo(
    () => visibleProjects.filter((p) => p.status === 'Active'),
    [visibleProjects]
  );

  const activeProjectMap = useMemo(
    () => new Map(activeProjects.map((p) => [p.id, p])),
    [activeProjects]
  );

  const activeFocusCount = useMemo(
    () =>
      activeProjects.filter((p) => p.pillar !== 'Core Job & Ops').length,
    [activeProjects]
  );

  const activeTodoTasks = useMemo(
    () =>
      selectTasksForZone(
        state.tasks,
        state.projects,
        state.activeZone,
        isPartner
      ).filter((t) => t.status === 'Todo' && activeProjectMap.has(t.projectId)),
    [state.tasks, state.projects, state.activeZone, isPartner, activeProjectMap]
  );

  const starredHighBuildCount = useMemo(
    () =>
      activeTodoTasks.filter(
        (t) => t.starredForWeek && t.energy === 'High Build'
      ).length,
    [activeTodoTasks]
  );

  const starredWeekdayCount = useMemo(
    () =>
      activeTodoTasks.filter(
        (t) =>
          t.starredForWeek &&
          (t.energy === 'Low Admin' || t.energy === 'Medium Ops')
      ).length,
    [activeTodoTasks]
  );

  const sprintSlots = useMemo(
    () =>
      state.scheduleBlocks.filter((b) => {
        if (b.type !== 'sprint-slot') return false;
        if (!isPartner) return true;
        return !b.title.toLowerCase().includes('startup') && !b.title.toLowerCase().includes('deep build');
      }),
    [state.scheduleBlocks, isPartner]
  );

  const emergencyReserve = state.reserveGoals.find((r) => r.key === 'emergency');
  const executedSiCount = state.standingInstructions.filter(
    (s) => s.executedThisMonth
  ).length;

  const getDraft = (id: string) => {
    return (
      drafts[id] ?? {
        projectId: activeProjects[0]?.id ?? state.projects[0]?.id ?? '',
        energy: 'Low Admin' as EnergyLevel,
        minutes: 30,
      }
    );
  };

  const setDraft = (
    id: string,
    patch: Partial<{ projectId: string; energy: EnergyLevel; minutes: number }>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...getDraft(id), ...patch },
    }));
  };

  const currentMeta = STEPS[step - 1];

  const handleFinish = () => {
    completeReset();
    onFinish('dashboard');
  };

  return (
    <div className="mx-auto max-w-2xl py-2">
      {/* Step Progress Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7280]">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[#111827] tabular-nums">
            Weekly Review · Step {step} of 4
          </span>
          {isPartner && (
            <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#92400E]">
              Partner View · Shared Projects Only
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {STEPS.map((s) => (
            <button
              key={s.number}
              type="button"
              onClick={() => setStep(s.number)}
              aria-label={`Go to step ${s.number}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all ${
                s.number === step
                  ? 'w-6 bg-[#059669]'
                  : s.number < step
                    ? 'w-3 bg-[#059669]/40'
                    : 'w-3 bg-[#E5E7EB]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Centered Single-Card Stepper */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white">
        <div className="border-b border-[#E5E7EB] px-6 py-5">
          <h1 className="text-lg font-semibold tracking-tight text-[#111827]">
            {currentMeta.title}
          </h1>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            {currentMeta.subtitle}
          </p>
        </div>

        <div className="px-6 py-5">
          {/* STEP 1: CLEAR BRAIN DUMP */}
          {step === 1 && (
            <div className="space-y-3">
              {zoneBrainDump.length === 0 ? (
                <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-8 text-center">
                  <p className="text-[13px] font-medium text-[#111827]">
                    Quick Notes are clear
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B7280]">
                    All commute notes for {isPartner ? 'Personal' : state.activeZone} have been sorted. Move to Step 2.
                  </p>
                </div>
              ) : (
                zoneBrainDump.map((item) => {
                  const draft = getDraft(item.id);
                  return (
                    <div
                      key={item.id}
                      className="space-y-2.5 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[13.5px] font-medium text-[#111827]">
                          {item.text}
                        </p>
                        <button
                          type="button"
                          onClick={() => deleteBrainDump(item.id)}
                          className="shrink-0 text-[11.5px] text-[#9CA3AF] hover:text-red-600"
                        >
                          Delete
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Assign project"
                          value={draft.projectId}
                          onChange={(e) =>
                            setDraft(item.id, { projectId: e.target.value })
                          }
                          className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
                        >
                          {visibleProjects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.status})
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Assign energy level"
                          value={draft.energy}
                          onChange={(e) => {
                            const energy = e.target.value as EnergyLevel;
                            const minutes =
                              energy === 'Low Admin'
                                ? 30
                                : energy === 'Medium Ops'
                                  ? 45
                                  : 120;
                            setDraft(item.id, { energy, minutes });
                          }}
                          className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
                        >
                          {ENERGY_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {formatEnergyLabel(lvl)}
                            </option>
                          ))}
                        </select>

                        <span className="text-[12px] text-[#6B7280] tabular-nums">
                          {draft.minutes}m
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            assignBrainDumpToTask(
                              item.id,
                              draft.projectId,
                              draft.energy,
                              draft.minutes
                            )
                          }
                          className="ml-auto rounded bg-[#059669] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#047857]"
                        >
                          Assign to Tasks
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* STEP 2: AUDIT ACTIVE PROJECTS */}
          {step === 2 && (
            <div className="space-y-4">
              <div
                className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-[12.5px] ${
                  activeFocusCount > 3
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                    : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111827]'
                }`}
              >
                <span>
                  Active Side &amp; Personal Projects (excluding Work):{' '}
                  <strong className="tabular-nums">
                    {activeFocusCount} / 3
                  </strong>
                </span>
                {activeFocusCount > 3 && (
                  <span className="text-[12px]">
                    Consider pausing one project
                  </span>
                )}
              </div>

              <ul className="divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]">
                {visibleProjects.map((project) => (
                  <li
                    key={project.id}
                    style={{
                      borderLeft: `5px solid ${PILLAR_COLORS[project.pillar]}`,
                    }}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[#111827]">
                        {project.name}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        {formatPillarLabel(project.pillar)} · {project.slot}
                      </div>
                    </div>

                    <select
                      aria-label={`Status for ${project.name}`}
                      value={project.status}
                      onChange={(e) =>
                        updateProjectStatus(
                          project.id,
                          e.target.value as ProjectStatus
                        )
                      }
                      className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827]"
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* STEP 3: PICK NEXT WEEK'S SPRINT TASKS */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 text-[12px] tabular-nums">
                <div
                  className={`rounded-md border px-3 py-1.5 ${
                    starredHighBuildCount > 3
                      ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                      : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111827]'
                  }`}
                >
                  Sunday Deep Focus: {starredHighBuildCount} / 3
                </div>
                <div
                  className={`rounded-md border px-3 py-1.5 ${
                    starredWeekdayCount > 5
                      ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                      : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111827]'
                  }`}
                >
                  Weekday Short Focus: {starredWeekdayCount} / 5
                </div>
              </div>

              {activeTodoTasks.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[#6B7280]">
                  No open tasks in Active projects.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]">
                  {activeTodoTasks.map((task) => {
                    const project = activeProjectMap.get(task.projectId);
                    const starred = Boolean(task.starredForWeek);
                    return (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#FAFAFA]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-[#111827]">
                            {task.title}
                          </div>
                          <div className="text-[11.5px] text-[#6B7280] tabular-nums">
                            {project?.name} · {formatEnergyLabel(task.energy)} ·{' '}
                            {task.durationMinutes}m
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleStarTask(task.id)}
                          className={`shrink-0 rounded border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                            starred
                              ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                              : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                          }`}
                        >
                          {starred ? 'Pinned' : 'Pin'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* STEP 4: CONFIRM WEEKLY CONTAINERS */}
          {step === 4 && (
            <div className="space-y-3">
              {sprintSlots.map((slot) => {
                const assigned = slot.assignedProjectId
                  ? activeProjectMap.get(slot.assignedProjectId)
                  : undefined;
                const borderColor = assigned
                  ? PILLAR_COLORS[assigned.pillar]
                  : '#D1D5DB';

                return (
                  <div
                    key={slot.id}
                    style={{ borderLeft: `5px solid ${borderColor}` }}
                    className="flex flex-col gap-2 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="text-[11.5px] font-medium text-[#6B7280] tabular-nums">
                        {formatTimeRangeText12h(slot.timeRange)}
                      </div>
                      <div className="text-[13.5px] font-medium text-[#111827]">
                        {slot.title}
                      </div>
                    </div>

                    <select
                      aria-label={`Project for ${slot.title}`}
                      value={slot.assignedProjectId ?? ''}
                      onChange={(e) =>
                        updateScheduleBlock(slot.id, {
                          assignedProjectId: e.target.value,
                        })
                      }
                      className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#111827]"
                    >
                      <option value="">Unassigned</option>
                      {activeProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}

              <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-[12px] tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#111827]">
                    Monthly Finance Check-In Status
                  </span>
                  <span className="text-[#059669] font-medium">
                    Monthly Transfers: {executedSiCount} /{' '}
                    {state.standingInstructions.length}
                  </span>
                </div>
                {emergencyReserve && (
                  <div className="mt-1 text-[#6B7280]">
                    Emergency Fund: {formatMoney(emergencyReserve.currentBalance, state.currency)} /{' '}
                    {formatMoney(emergencyReserve.targetAmount, state.currency)}
                    {state.lastMonthlyRitualAt &&
                      ` · Last Check-In: ${new Date(state.lastMonthlyRitualAt).toLocaleDateString()}`}
                  </div>
                )}
              </div>

              {state.lastResetAt && (
                <p className="pt-1 text-[11.5px] text-[#9CA3AF] tabular-nums">
                  Last completed review:{' '}
                  {new Date(state.lastResetAt).toLocaleString()}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer Stepper Navigation */}
        <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#FAFAFA] px-6 py-3.5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="rounded-md border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#374151] transition-colors hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="rounded-md bg-[#111827] px-4 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1F2937]"
            >
              Next Step
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="rounded-md bg-[#059669] px-4 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#047857]"
            >
              Finish Review
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
