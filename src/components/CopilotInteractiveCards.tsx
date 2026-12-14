import React, { useMemo, useState } from 'react';
import {
  CheckIcon,
  ChevronRightIcon,
  NavIcon,
  UndoIcon,
} from './Icons';
import type {
  BreakdownTaskDraft,
  ClarificationOption,
  ClarificationPromptPayload,
  OverdueTriageItem,
  StrategicDecisionPayload,
} from '../types/copilot';
import type { Zone } from '../types/cadence';

const EXPENSE_CATEGORIES_BY_ZONE: Record<string, string[]> = {
  Personal: [
    'Food & Dining',
    'Fuel & Commute',
    'Home & Groceries',
    'Home & Utilities',
    'Health',
    'Shopping',
    'Other',
  ],
  Work: [
    'Commute & Meals',
    'Software & Tools',
    'Office Supplies',
    'Travel',
    'Other',
  ],
  Projects: [
    'Software & SaaS',
    'Ads & Marketing',
    'Vendors',
    'Domains & Hosting',
    'Travel',
    'Other',
  ],
};

const INCOME_CATEGORIES_BY_ZONE: Record<string, string[]> = {
  Personal: ['Salary', 'Bonus', 'Refund / Cashback', 'Rental Income', 'Other'],
  Work: ['Salary', 'Bonus', 'Reimbursement', 'Other'],
  Projects: ['Client Payment', 'Template Sales', 'Consulting', 'Ad Revenue', 'Other'],
};

function normalizeOption(opt: string | ClarificationOption): ClarificationOption {
  if (typeof opt === 'string') {
    return { value: opt, label: opt };
  }
  return opt;
}

function getZoneChipStyle(zoneLabel: string, selected: boolean): string {
  const lower = zoneLabel.toLowerCase();
  if (!selected) {
    return 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';
  }
  if (lower.includes('work')) {
    return 'border-blue-300 bg-blue-50 text-blue-700 font-semibold';
  }
  if (lower.includes('project')) {
    return 'border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold';
  }
  return 'border-amber-300 bg-amber-50 text-amber-800 font-semibold';
}

/* -------------------------------------------------------------------------- */
/* 1. Inline Smart Clarification Card                                         */
/* -------------------------------------------------------------------------- */

interface ClarificationCardProps {
  messageId: string;
  payload: ClarificationPromptPayload;
  onConfirm: (
    messageId: string,
    values: Record<string, string>,
    extra?: { date?: string; note?: string; reOpenEdit?: boolean }
  ) => void;
  onUndo: (messageId: string, kind: 'clarification') => void;
  onEditResolved?: (messageId: string) => void;
}

export const ClarificationCard: React.FC<ClarificationCardProps> = ({
  messageId,
  payload,
  onConfirm,
  onUndo,
  onEditResolved,
}) => {
  const initialValues = useMemo(() => {
    const map: Record<string, string> = {};
    for (const field of payload.missing_fields) {
      if (field.default) {
        map[field.key] = field.default;
      } else if (field.control === 'chips' && field.options.length > 0) {
        const first = normalizeOption(field.options[0]);
        if (field.key === 'workspace' || field.key === 'zone') {
          map[field.key] = first.value;
        }
      }
    }
    if (!map.workspace && payload.draft_data.zone) {
      map.workspace = payload.draft_data.zone;
    }
    return map;
  }, [payload]);

  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [showMore, setShowMore] = useState(false);
  const [dateValue, setDateValue] = useState(
    () => payload.draft_data.date || new Date().toISOString().slice(0, 10)
  );
  const [noteValue, setNoteValue] = useState(
    typeof payload.draft_data.note === 'string' ? payload.draft_data.note : ''
  );

  if (payload.resolved) {
    return (
      <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <CheckIcon className="h-3 w-3" />
            </span>
            <span className="truncate text-[12px] font-medium text-emerald-900">
              {payload.resolvedSummary || `${payload.draft_summary} saved`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onEditResolved && (
              <button
                type="button"
                onClick={() => onEditResolved(messageId)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Edit
              </button>
            )}
            {payload.previousState && (
              <button
                type="button"
                onClick={() => onUndo(messageId, 'clarification')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100/60 transition-colors"
              >
                <UndoIcon className="h-3 w-3" />
                Undo
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const activeWorkspace =
    values.workspace || values.zone || payload.draft_data.zone || 'Personal';
  const normalizedZoneKey =
    activeWorkspace.toLowerCase().includes('work')
      ? 'Work'
      : activeWorkspace.toLowerCase().includes('project')
      ? 'Projects'
      : 'Personal';

  const allRequiredFilled = payload.missing_fields.every((field) => {
    if (field.required === false) return true;
    const v = values[field.key];
    return Boolean(v && v.trim().length > 0);
  });

  const handleFieldChange = (key: string, nextVal: string) => {
    setValues((prev) => {
      const next = { ...prev, [key]: nextVal };
      // Reset category if workspace changed and current category isn't in new list
      if (
        (key === 'workspace' || key === 'zone') &&
        (payload.draft_data.log_type === 'expense' ||
          payload.draft_data.log_type === 'income')
      ) {
        const z = nextVal.toLowerCase().includes('work')
          ? 'Work'
          : nextVal.toLowerCase().includes('project')
          ? 'Projects'
          : 'Personal';
        const list =
          payload.draft_data.log_type === 'income'
            ? INCOME_CATEGORIES_BY_ZONE[z]
            : EXPENSE_CATEGORIES_BY_ZONE[z];
        if (next.category && !list.includes(next.category)) {
          next.category = '';
        }
      }
      return next;
    });
  };

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      {/* Compact Draft Pill Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-slate-800 tabular-nums">
          {payload.draft_summary}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10.5px] font-medium text-amber-800">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Needs info
        </span>
      </div>

      {/* Render ONLY missing fields inline */}
      <div className="space-y-2.5">
        {payload.missing_fields.map((field, fieldIdx) => {
          const isExpenseCat =
            field.key === 'category' &&
            (payload.draft_data.log_type === 'expense' ||
              payload.draft_data.log_type === 'income' ||
              typeof payload.draft_data.amount === 'number');

          const effectiveOptions: ClarificationOption[] = isExpenseCat
            ? (payload.draft_data.log_type === 'income'
                ? INCOME_CATEGORIES_BY_ZONE[normalizedZoneKey]
                : EXPENSE_CATEGORIES_BY_ZONE[normalizedZoneKey]
              ).map((c) => ({ value: c, label: c }))
            : field.options.map(normalizeOption);

          const selectedVal = values[field.key] ?? '';
          const effectiveControl =
            field.key === 'category' || field.key === 'projectId'
              ? 'dropdown'
              : field.control;

          if (effectiveControl === 'dropdown') {
            return (
              <div key={`${field.key}-${fieldIdx}`} className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600">
                  {field.label}
                </label>
                <select
                  value={selectedVal}
                  onChange={(e) => handleFieldChange(field.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Choose {field.label.toLowerCase()}...</option>
                  {effectiveOptions.map((opt, optIdx) => (
                    <option
                      key={`${field.key}-${opt.value}-${optIdx}`}
                      value={opt.value}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (effectiveControl === 'radio') {
            return (
              <div key={`${field.key}-${fieldIdx}`} className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-600">
                  {field.label}
                </span>
                <div className="space-y-1">
                  {effectiveOptions.map((opt, optIdx) => {
                    const isChecked = selectedVal === opt.value;
                    return (
                      <button
                        key={`${field.key}-${opt.value}-${optIdx}`}
                        type="button"
                        onClick={() => handleFieldChange(field.key, opt.value)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                          isChecked
                            ? 'border-indigo-400 bg-indigo-50/70 text-indigo-950 font-medium'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-3 w-3 shrink-0 rounded-full border flex items-center justify-center ${
                              isChecked ? 'border-indigo-600' : 'border-slate-300'
                            }`}
                          >
                            {isChecked && (
                              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                            )}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {opt.meta && (
                          <span className="shrink-0 text-[10.5px] text-slate-500">
                            {opt.meta}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          // Chips control (Workspace or Time Slots)
          return (
            <div key={`${field.key}-${fieldIdx}`} className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-600">
                {field.label}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {effectiveOptions.map((opt, optIdx) => {
                  const isSelected =
                    selectedVal.toLowerCase() === opt.value.toLowerCase();
                  const isZone =
                    field.key === 'workspace' || field.key === 'zone';
                  return (
                    <button
                      key={`${field.key}-${opt.value}-${optIdx}`}
                      type="button"
                      onClick={() => handleFieldChange(field.key, opt.value)}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] transition-colors ${
                        isZone
                          ? getZoneChipStyle(opt.label, isSelected)
                          : isSelected
                          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                      {opt.meta ? ` · ${opt.meta}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Progressive Disclosure: + More options + Confirm */}
      <div className="pt-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowMore((p) => !p)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ChevronRightIcon
            className={`h-3 w-3 transition-transform ${showMore ? 'rotate-90' : ''}`}
          />
          {showMore ? 'Fewer options' : '+ More options'}
        </button>

        <button
          type="button"
          disabled={!allRequiredFilled}
          onClick={() =>
            onConfirm(messageId, values, {
              date: dateValue,
              note: noteValue.trim() || undefined,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <CheckIcon className="h-3.5 w-3.5" />
          Confirm & Save
        </button>
      </div>

      {showMore && (
        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/80">
          <div>
            <label className="block text-[10.5px] font-medium text-slate-500 mb-0.5">
              Date
            </label>
            <input
              type="date"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11.5px] text-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-medium text-slate-500 mb-0.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={noteValue}
              onChange={(e) => setNoteValue(e.target.value)}
              placeholder="Add quick context..."
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11.5px] text-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Goal-to-Tasks Breakdown Card                                            */
/* -------------------------------------------------------------------------- */

interface BreakdownCardProps {
  messageId: string;
  items: BreakdownTaskDraft[];
  applied?: boolean;
  appliedSummary?: string;
  canUndo?: boolean;
  onApply: (messageId: string, selectedItems: BreakdownTaskDraft[]) => void;
  onUndo: (messageId: string, kind: 'breakdown') => void;
}

export const BreakdownCard: React.FC<BreakdownCardProps> = ({
  messageId,
  items,
  applied,
  appliedSummary,
  canUndo,
  onApply,
  onUndo,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.selected !== false).map((i) => i.id))
  );

  if (applied) {
    return (
      <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckIcon className="h-3 w-3" />
          </span>
          <span className="truncate text-[12px] font-medium text-emerald-900">
            {appliedSummary || 'Tasks added'}
          </span>
        </div>
        {canUndo && (
          <button
            type="button"
            onClick={() => onUndo(messageId, 'breakdown')}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100/60"
          >
            <UndoIcon className="h-3 w-3" />
            Undo
          </button>
        )}
      </div>
    );
  }

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = items.filter((i) => selectedIds.has(i.id));
  const primaryZone: Zone = items[0]?.zone || 'Projects';

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Suggested Steps ({selectedItems.length}/{items.length})
        </span>
        <button
          type="button"
          onClick={() =>
            setSelectedIds(
              selectedIds.size === items.length
                ? new Set()
                : new Set(items.map((i) => i.id))
            )
          }
          className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
        >
          {selectedIds.size === items.length ? 'Deselect all' : 'Select all'}
        </button>
      </div>

      <div className="space-y-1.5">
        {items.map((item, idx) => {
          const checked = selectedIds.has(item.id);
          return (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => toggleItem(item.id)}
              className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                checked
                  ? 'border-indigo-200 bg-white text-slate-800'
                  : 'border-slate-200/70 bg-slate-100/60 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                    checked
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <CheckIcon className="h-2.5 w-2.5" />}
                </span>
                <span className="text-[12px] truncate">
                  {idx + 1}. {item.title}
                </span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0 text-[10.5px] tabular-nums">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                  {item.energyLabel}
                </span>
                <span className="text-slate-500">{item.durationMinutes}m</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="pt-1 flex justify-end">
        <button
          type="button"
          disabled={selectedItems.length === 0}
          onClick={() => onApply(messageId, selectedItems)}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 transition-colors"
        >
          <CheckIcon className="h-3.5 w-3.5" />
          Add {selectedItems.length} to {primaryZone}
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Overdue Task Triage Card                                                */
/* -------------------------------------------------------------------------- */

interface TriageCardProps {
  messageId: string;
  items: OverdueTriageItem[];
  applied?: boolean;
  appliedSummary?: string;
  canUndo?: boolean;
  onApply: (
    messageId: string,
    decisions: Record<string, 'do_today' | 'reschedule' | 'drop'>
  ) => void;
  onUndo: (messageId: string, kind: 'triage') => void;
}

export const TriageCard: React.FC<TriageCardProps> = ({
  messageId,
  items,
  applied,
  appliedSummary,
  canUndo,
  onApply,
  onUndo,
}) => {
  const [decisions, setDecisions] = useState<
    Record<string, 'do_today' | 'reschedule' | 'drop'>
  >(() => {
    const init: Record<string, 'do_today' | 'reschedule' | 'drop'> = {};
    for (const item of items) {
      init[item.id] = item.decision || 'reschedule';
    }
    return init;
  });

  if (applied) {
    return (
      <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckIcon className="h-3 w-3" />
          </span>
          <span className="truncate text-[12px] font-medium text-emerald-900">
            {appliedSummary || 'Overdue tasks updated'}
          </span>
        </div>
        {canUndo && (
          <button
            type="button"
            onClick={() => onUndo(messageId, 'triage')}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100/60"
          >
            <UndoIcon className="h-3 w-3" />
            Undo
          </button>
        )}
      </div>
    );
  }

  const actions: Array<{
    key: 'do_today' | 'reschedule' | 'drop';
    label: string;
    activeClass: string;
  }> = [
    {
      key: 'do_today',
      label: 'Do Today',
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      key: 'reschedule',
      label: 'Reschedule',
      activeClass: 'bg-indigo-600 text-white border-indigo-600',
    },
    {
      key: 'drop',
      label: 'Drop',
      activeClass: 'bg-rose-600 text-white border-rose-600',
    },
  ];

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Triage Overdue Items ({items.length})
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const chosen = decisions[item.id] || 'reschedule';
          return (
            <div
              key={item.id}
              className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-slate-800 truncate">
                  {item.title}
                </span>
                <span className="shrink-0 text-[10.5px] text-slate-500 tabular-nums">
                  {item.zone}
                  {item.dueDate ? ` · ${item.dueDate}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {actions.map((act) => (
                  <button
                    key={act.key}
                    type="button"
                    onClick={() =>
                      setDecisions((prev) => ({ ...prev, [item.id]: act.key }))
                    }
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      chosen === act.key
                        ? act.activeClass
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-1 flex justify-end">
        <button
          type="button"
          onClick={() => onApply(messageId, decisions)}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          <CheckIcon className="h-3.5 w-3.5" />
          Apply Triage
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Strategic Trade-Off Decision Card                                       */
/* -------------------------------------------------------------------------- */

interface DecisionCardProps {
  messageId: string;
  payload: StrategicDecisionPayload;
  onApplyOption: (messageId: string, optionId: string) => void;
  onUndo: (messageId: string, kind: 'decision') => void;
}

export const DecisionCard: React.FC<DecisionCardProps> = ({
  messageId,
  payload,
  onApplyOption,
  onUndo,
}) => {
  const appliedOption = payload.options.find(
    (o) => o.id === payload.appliedOptionId
  );

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-[12px]">
      {/* 1. Clear Recommendation */}
      <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-2">
        <div className="text-[10.5px] font-bold uppercase tracking-wide text-indigo-700 mb-0.5">
          Recommendation
        </div>
        <div className="text-slate-800 font-medium leading-snug">
          {payload.recommendation}
        </div>
      </div>

      {/* 2. Key Factors & Data */}
      {payload.factors.length > 0 && (
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Key Factors & Data
          </div>
          <ul className="space-y-1 text-slate-700">
            {payload.factors.map((f, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 3. Trade-Offs */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2">
          <div className="text-[10px] font-semibold uppercase text-emerald-700">
            What You Gain
          </div>
          <div className="text-[11.5px] text-slate-700 mt-0.5">
            {payload.tradeOffs.gain}
          </div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2">
          <div className="text-[10px] font-semibold uppercase text-amber-800">
            What Slips
          </div>
          <div className="text-[11.5px] text-slate-700 mt-0.5">
            {payload.tradeOffs.slip}
          </div>
        </div>
      </div>

      {/* 4. One-Click Execution */}
      {appliedOption ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-medium text-emerald-900 flex items-center gap-1.5">
            <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
            Applied: {appliedOption.label}
          </span>
          {payload.previousState && (
            <button
              type="button"
              onClick={() => onUndo(messageId, 'decision')}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100/60"
            >
              <UndoIcon className="h-3 w-3" />
              Undo
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {payload.options.map((opt, idx) => (
            <button
              key={`${opt.id}-${idx}`}
              type="button"
              onClick={() => onApplyOption(messageId, opt.id)}
              title={opt.summary}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                idx === 0
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <NavIcon view="calendar" className="h-3 w-3" />
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
