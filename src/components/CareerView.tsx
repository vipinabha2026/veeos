import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { ProDeliverable } from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { Modal } from './Modal';

export function CareerView() {
  const { state, addProDeliverable, updateProDeliverable, deleteProDeliverable } =
    useCadence();

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [stakeholder, setStakeholder] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-28');
  const [progressPct, setProgressPct] = useState(25);
  const [dateFilter, setDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const visibleDeliverables = useMemo(
    () =>
      state.proDeliverables.filter((d) => isDateInRange(d.dueDate, dateFilter)),
    [state.proDeliverables, dateFilter]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addProDeliverable({
      title,
      stakeholder: stakeholder.trim() || 'Manager / Ops',
      dueDate,
      status: 'On Track',
      progressPct,
    });
    setTitle('');
    setStakeholder('');
    setModalOpen(false);
  };

  const openCount = state.proDeliverables.filter((d) => d.status !== 'Done').length;
  const atRiskCount = state.proDeliverables.filter((d) => d.status === 'At Risk').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#111827]">
            Work &amp; Career
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Stay on top of your main job deadlines and key meetings without weekday stress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangeFilter
            value={dateFilter}
            onChange={setDateFilter}
            variant="popover"
            align="right"
            label="Due Date"
          />
          <div className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] tabular-nums">
            {openCount} Open · {atRiskCount} Needs Attention
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937]"
          >
            + Add Work Task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visibleDeliverables.map((d) => (
          <div
            key={d.id}
            className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1E40AF]">
                  {d.stakeholder}
                </span>
                <select
                  aria-label={`Status for ${d.title}`}
                  value={d.status}
                  onChange={(e) =>
                    updateProDeliverable(d.id, {
                      status: e.target.value as ProDeliverable['status'],
                      progressPct:
                        e.target.value === 'Done' ? 100 : d.progressPct,
                    })
                  }
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                    d.status === 'At Risk'
                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
                      : d.status === 'Done'
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
                  }`}
                >
                  <option value="On Track">On Track</option>
                  <option value="At Risk">At Risk</option>
                  <option value="Done">Done</option>
                </select>
              </div>

              <h2 className="mt-3 text-[14.5px] font-semibold text-[#0F172A]">
                {d.title}
              </h2>
              <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                Target Due Date: {d.dueDate}
              </p>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-3">
              <div className="flex items-center justify-between text-[12px] tabular-nums">
                <span className="text-[#64748B]">Completion</span>
                <span className="font-semibold text-[#1D4ED8]">
                  {d.progressPct}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFF6FF]">
                  <div
                    className="h-full rounded-full bg-[#3B82F6] transition-all"
                    style={{ width: `${d.progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label={`Progress for ${d.title}`}
                  value={d.progressPct}
                  onChange={(e) =>
                    updateProDeliverable(d.id, {
                      progressPct: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-[#1D4ED8]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => deleteProDeliverable(d.id)}
                  className="text-[11px] text-[#94A3B8] hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Work Task"
        subtitle="Track key day-job projects and people you report to"
        accentColor="#1D4ED8"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Task or Deadline Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q1 Vendor Contract Renewal"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Owner / Manager
              </label>
              <input
                type="text"
                value={stakeholder}
                onChange={(e) => setStakeholder(e.target.value)}
                placeholder="Manager / Operations"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Initial Progress ({progressPct}%)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={progressPct}
              onChange={(e) => setProgressPct(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#1D4ED8]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#1E40AF]"
            >
              Save Work Task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
