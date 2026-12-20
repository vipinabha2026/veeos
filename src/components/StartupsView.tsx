import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  PILLARS,
  formatMoney,
  formatPillarLabel,
  type Pillar,
  type Project,
} from '../types/cadence';
import { Modal } from './Modal';
import { ProjectsWorkspace } from './ProjectsWorkspace';
import { ScheduleSlotPicker } from './ScheduleSlotPicker';
import { selectProjectsForZone } from '../utils/zoneFirewall';

const STAGES: NonNullable<Project['stage']>[] = [
  'Idea',
  'MVP',
  'Revenue',
  'Scaling',
  'Parked',
];

export function StartupsView(
  _props: { onOpenProjectSettings?: () => void } = {}
) {
  const {
    state,
    addProject,
    addStartupMetric,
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

  const [metricLabel, setMetricLabel] = useState('');
  const [metricValue, setMetricValue] = useState('');
  const [metricTarget, setMetricTarget] = useState('');

  const [projectsTab, setProjectsTab] = useState<'overview' | 'board' | 'alerts'>('overview');

  const startupIds = useMemo(
    () => new Set(startups.map((s) => s.id)),
    [startups]
  );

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

      {/* Clean Underline Sub-Tabs (Matches Projects Design System) */}
      {(() => {
        const alertCount = state.webhookAlerts.filter((w) => w.status === 'Alert').length;
        const totalProjectTasks = state.tasks.filter(
          (t) => t.status !== 'Deleted' && startupIds.has(t.projectId)
        ).length;
        return (
          <div className="flex flex-wrap items-center gap-6 border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setProjectsTab('overview')}
              className={`relative inline-flex items-center gap-2 pb-2.5 text-[13px] font-semibold transition-colors ${
                effectiveTab === 'overview'
                  ? 'text-[#0F172A]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span>Projects &amp; Tasks</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold tabular-nums ${
                  effectiveTab === 'overview'
                    ? 'bg-[#334155] text-white'
                    : 'bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                {startups.length}
              </span>
              {effectiveTab === 'overview' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#4F46E5]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setProjectsTab('board')}
              className={`relative inline-flex items-center gap-2 pb-2.5 text-[13px] font-semibold transition-colors ${
                effectiveTab === 'board'
                  ? 'text-[#0F172A]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span>{isWorkZone ? 'Task Board' : 'Team Board'}</span>
              {totalProjectTasks > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold tabular-nums ${
                    effectiveTab === 'board'
                      ? 'bg-[#EEF2FF] text-[#4338CA]'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {totalProjectTasks}
                </span>
              )}
              {effectiveTab === 'board' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#4F46E5]" />
              )}
            </button>

            {!isWorkZone && (
              <button
                type="button"
                onClick={() => setProjectsTab('alerts')}
                className={`relative inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-semibold transition-colors ${
                  effectiveTab === 'alerts'
                    ? 'text-[#0F172A]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <span>Alerts</span>
                {alertCount > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#94A3B8]" />
                )}
                {effectiveTab === 'alerts' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#4F46E5]" />
                )}
              </button>
            )}
          </div>
        );
      })()}

      {(effectiveTab === 'overview' || effectiveTab === 'board') && (
        <ProjectsWorkspace
          mode={effectiveTab === 'board' ? 'board' : 'overview'}
          isWorkZone={isWorkZone}
          startups={startups}
          selectedStartup={selectedStartup}
          onSelectProject={setSelectedStartupId}
          onOpenAddProject={openAddProjectModal}
          onOpenAddGoal={() => setAddMetricModal(true)}
        />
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
