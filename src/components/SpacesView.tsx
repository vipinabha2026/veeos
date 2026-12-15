import { AnimatePresence, motion } from 'framer-motion';
import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { formatMoney, type ViewId, type WishlistItem } from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import {
  playTaskCompleteSound,
  unlockAudioContext,
} from '../utils/soundEffects';
import { CircularProgress } from './CircularProgress';
import { DateRangeFilter } from './DateRangeFilter';
import { PlusIcon, TrashIcon } from './Icons';
import { Modal } from './Modal';
import { NewSpaceModal } from './NewSpaceModal';
import { ScheduleSlotPicker } from './ScheduleSlotPicker';

const WISHLIST_CATEGORIES: WishlistItem['category'][] = [
  'Tech & Gear',
  'Travel',
  'Home & Couple',
  'Lifestyle',
];

const WISHLIST_PRIORITIES: WishlistItem['priority'][] = ['High', 'Medium', 'Low'];

const WISHLIST_CATEGORY_PILLS: Record<WishlistItem['category'], string> = {
  Travel: 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]',
  'Tech & Gear': 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
  'Home & Couple': 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  Lifestyle: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
};

const WISHLIST_PRIORITY_PILLS: Record<WishlistItem['priority'], string> = {
  High: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  Medium: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  Low: 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]',
};

function getStatusDotColor(statusValue?: string): string {
  const s = (statusValue ?? '').toLowerCase();
  if (
    s.includes('purchas') ||
    s.includes('done') ||
    s.includes('paid') ||
    s.includes('collect') ||
    s.includes('watch') ||
    s.includes('complete')
  ) {
    return '#059669';
  }
  if (s.includes('sav') || s.includes('sched') || s.includes('progress')) {
    return '#2563EB';
  }
  if (s.includes('pend') || s.includes('wait') || s.includes('due')) {
    return '#D97706';
  }
  return '#6B7280';
}

function SpaceCardGlyph({
  title,
  spaceId,
  accentColor,
}: {
  title: string;
  spaceId: string;
  accentColor: string;
}) {
  const lower = title.toLowerCase();
  if (
    lower.includes('movie') ||
    lower.includes('watch') ||
    lower.includes('film')
  ) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#18191B] text-white shadow-2xs">
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <rect
            x="2.5"
            y="4.5"
            width="15"
            height="11"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d="M2.5 8h15" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M6.5 4.5l2 3.5M11.5 4.5l2 3.5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </span>
    );
  }
  if (
    lower.includes('macbook') ||
    lower.includes('laptop') ||
    lower.includes('rig') ||
    lower.includes('desk') ||
    lower.includes('camera')
  ) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#E11D48]">
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <rect
            x="3.5"
            y="4"
            width="13"
            height="9"
            rx="1.5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M2 15.5h16"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  if (
    spaceId === 'space-home-tenants' ||
    lower.includes('rent') ||
    lower.includes('paint') ||
    lower.includes('repair') ||
    lower.includes('tenant')
  ) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <path
            d="M3 9.5L10 3.5l7 6V16.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M8 17.5v-5h4v5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </span>
    );
  }
  if (spaceId === 'space-trips-travel' || lower.includes('trip')) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0D9488]">
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <circle
            cx="10"
            cy="10"
            r="7"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M3 10h14M10 3c2 2.2 2 11.8 0 14M10 3c-2 2.2-2 11.8 0 14"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </svg>
      </span>
    );
  }
  if (
    spaceId === 'space-gardening' ||
    lower.includes('garden') ||
    lower.includes('plant')
  ) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#059669]">
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
          <path
            d="M10 16.5V9.5M10 9.5c0-3.5 2.5-5.5 6-5.5 0 3.5-2 5.5-6 5.5zM10 11.5c0-3-2.2-4.8-5.5-4.8 0 3 1.8 4.8 5.5 4.8z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[12px] font-bold text-white"
      style={{ backgroundColor: accentColor }}
    >
      {title.trim().slice(0, 1).toUpperCase() || 'S'}
    </span>
  );
}

export function SpacesView({
  onNavigate,
}: {
  onNavigate?: (view: ViewId) => void;
}) {
  const {
    state,
    activeSpaceId,
    setActiveSpaceId,
    updateSpaceStatusOptions,
    deleteSpace,
    addSpaceEntry,
    updateSpaceEntry,
    toggleSpaceChecklistItem,
    deleteSpaceEntry,
    addWishlistItem,
    updateWishlistItem,
    deleteWishlistItem,
  } = useCadence();

  const enabledSpaces = useMemo(
    () => state.spaces.filter((s) => s.enabled),
    [state.spaces]
  );

  const currentSpace =
    enabledSpaces.find((s) => s.id === activeSpaceId) ??
    enabledSpaces[0] ??
    state.spaces[0];

  const [spaceDateFilter, setSpaceDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const entries = useMemo(
    () =>
      currentSpace
        ? state.spaceEntries.filter(
            (e) =>
              e.spaceId === currentSpace.id &&
              isDateInRange(e.dueDate, spaceDateFilter)
          )
        : [],
    [state.spaceEntries, currentSpace, spaceDateFilter]
  );

  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editStatusesOpen, setEditStatusesOpen] = useState(false);
  const [newStatusDraft, setNewStatusDraft] = useState('');

  // Wishlist Savings Goals controls & Add modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [wishCategoryFilter, setWishCategoryFilter] = useState<
    'All' | WishlistItem['category']
  >('All');
  const [wishTitle, setWishTitle] = useState('');
  const [wishCategory, setWishCategory] =
    useState<WishlistItem['category']>('Tech & Gear');
  const [wishPriority, setWishPriority] =
    useState<WishlistItem['priority']>('High');
  const [wishTarget, setWishTarget] = useState('');
  const [wishSaved, setWishSaved] = useState('');
  const [wishTargetDate, setWishTargetDate] = useState('');
  const [wishNote, setWishNote] = useState('');
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalCustomAddDrafts, setGoalCustomAddDrafts] = useState<
    Record<string, string>
  >({});
  const [goalCheckDrafts, setGoalCheckDrafts] = useState<
    Record<string, string>
  >({});

  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('Pending');
  const [cost, setCost] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [inlineCheckDrafts, setInlineCheckDrafts] = useState<
    Record<string, string>
  >({});

  const spaceCostBreakdown = useMemo(() => {
    let incomingRent = 0;
    let recurringCost = 0;
    let oneTimeCost = 0;
    for (const e of entries) {
      if (!e.cost || e.cost <= 0) continue;
      const text = `${e.title} ${e.notes ?? ''}`.toLowerCase();
      const due = (e.dueDate ?? '').toLowerCase();
      if (text.includes('rent') || (e.status ?? '').toLowerCase() === 'collected') {
        incomingRent += e.cost;
      } else if (
        due.includes('every') ||
        due.includes('month') ||
        due.includes('week') ||
        due.includes('daily') ||
        due.includes('sunday')
      ) {
        recurringCost += e.cost;
      } else {
        oneTimeCost += e.cost;
      }
    }
    return { incomingRent, recurringCost, oneTimeCost };
  }, [entries]);

  const handleCreateEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpace || !title.trim()) return;

    const checklistLines = checklistText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: `chk-${Date.now()}-${idx}`,
        text,
        done: false,
      }));

    addSpaceEntry({
      spaceId: currentSpace.id,
      title: title.trim(),
      status: currentSpace.fields.status ? status : undefined,
      cost: currentSpace.fields.cost && cost ? Number(cost) : undefined,
      contactName: currentSpace.fields.contact
        ? contactName.trim() || undefined
        : undefined,
      contactPhone: currentSpace.fields.contact
        ? contactPhone.trim() || undefined
        : undefined,
      dueDate: currentSpace.fields.dueDate
        ? dueDate.trim() || undefined
        : undefined,
      notes: currentSpace.fields.notes
        ? notes.trim() || undefined
        : undefined,
      checklist: checklistLines.length > 0 ? checklistLines : undefined,
    });

    setTitle('');
    setCost('');
    setContactName('');
    setContactPhone('');
    setDueDate('');
    setNotes('');
    setChecklistText('');
    setEntryModalOpen(false);
  };

  const handleAddChecklistItem = (entryId: string) => {
    const text = (inlineCheckDrafts[entryId] ?? '').trim();
    if (!text) return;
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;
    updateSpaceEntry(entryId, {
      checklist: [
        ...(entry.checklist ?? []),
        { id: `chk-${Date.now()}`, text, done: false },
      ],
    });
    setInlineCheckDrafts((prev) => ({ ...prev, [entryId]: '' }));
  };

  if (!currentSpace) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-[#0F172A]">
          No Spaces Enabled
        </h1>
        <p className="mt-1 text-[13px] text-[#64748B]">
          Create a custom Space or enable one in Settings.
        </p>
        <button
          type="button"
          onClick={() => setNewSpaceOpen(true)}
          className="mt-4 rounded-lg bg-[#0F172A] px-4 py-2 text-[12.5px] font-medium text-white"
        >
          + New Space
        </button>
        {/* Modal: Add Wishlist Savings Goal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Add Wishlist Savings Goal"
        subtitle="Create a new funded goal card with category, priority & progress tracking"
        accentColor="#059669"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wishTitle.trim()) return;
            addWishlistItem({
              title: wishTitle,
              category: wishCategory,
              targetAmount: Math.max(1, Number(wishTarget) || 10000),
              savedAmount: Math.max(0, Number(wishSaved) || 0),
              priority: wishPriority,
              note: wishNote.trim() || 'Savings goal',
              purchased: false,
              goalStatus:
                (Number(wishSaved) || 0) >= (Number(wishTarget) || 10000)
                  ? 'Target Funded'
                  : 'Saving',
              targetDate: wishTargetDate || undefined,
            });
            setWishTitle('');
            setWishTarget('');
            setWishSaved('');
            setWishTargetDate('');
            setWishNote('');
            setGoalModalOpen(false);
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Goal Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={wishTitle}
              onChange={(e) => setWishTitle(e.target.value)}
              placeholder="e.g. Studio Display or Kyoto Anniversary Trip"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                aria-label="Wishlist goal category"
                value={wishCategory}
                onChange={(e) =>
                  setWishCategory(e.target.value as WishlistItem['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {WISHLIST_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Priority
              </label>
              <select
                aria-label="Wishlist goal priority"
                value={wishPriority}
                onChange={(e) =>
                  setWishPriority(e.target.value as WishlistItem['priority'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {WISHLIST_PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Amount
              </label>
              <input
                type="number"
                required
                min={1}
                value={wishTarget}
                onChange={(e) => setWishTarget(e.target.value)}
                placeholder="50000"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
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
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Date
              </label>
              <input
                type="date"
                value={wishTargetDate}
                onChange={(e) => setWishTargetDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[12.5px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Notes
            </label>
            <input
              type="text"
              value={wishNote}
              onChange={(e) => setWishNote(e.target.value)}
              placeholder="Save ₹10,000/mo from side income"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Goal
            </button>
          </div>
        </form>
      </Modal>

      <NewSpaceModal
          open={newSpaceOpen}
          onClose={() => setNewSpaceOpen(false)}
        />
      </div>
    );
  }

  const statusOptions = currentSpace.statusOptions ?? [
    'Pending',
    'In Progress',
    'Scheduled',
    'Done',
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: currentSpace.accentColor }}
            />
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              {currentSpace.name}
            </h1>
          </div>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            {currentSpace.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentSpace.id === 'space-trips-travel' && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('life')}
              className="rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
            >
              Full Trip Budgets &amp; Videos →
            </button>
          )}
          <button
            type="button"
            onClick={() => setNewSpaceOpen(true)}
            className="rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#374151] hover:bg-[#FAFBF8]"
          >
            + New Space
          </button>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => {
              setStatus(statusOptions[0] ?? 'Pending');
              setEntryModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            style={{ backgroundColor: currentSpace.accentColor }}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Add Card</span>
          </motion.button>
        </div>
      </div>

      {/* Space Switcher Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#EAECE5] bg-white px-3.5 py-2.5 shadow-[0_1px_4px_-2px_rgba(17,24,39,0.04)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {enabledSpaces.map((sp) => {
            const active = sp.id === currentSpace.id;
            const count = state.spaceEntries.filter(
              (e) => e.spaceId === sp.id
            ).length;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setActiveSpaceId(sp.id)}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-all ${
                  active
                    ? 'bg-[#18191B] text-white shadow-xs'
                    : 'border border-[#EAECE5] bg-[#FAFBF8] text-[#475569] hover:bg-[#F3F4EE] hover:text-[#18191B]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: sp.accentColor,
                  }}
                />
                <span>{sp.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#64748B]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[12px] text-[#64748B] tabular-nums">
          <DateRangeFilter
            value={spaceDateFilter}
            onChange={setSpaceDateFilter}
            variant="popover"
            align="right"
            label="Date"
          />
          {currentSpace.fields.status && (
            <button
              type="button"
              onClick={() => setEditStatusesOpen((v) => !v)}
              className={`rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                editStatusesOpen
                  ? 'border-[#18191B] bg-[#18191B] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:text-[#18191B]'
              }`}
            >
              Edit Statuses
            </button>
          )}
          {currentSpace.fields.cost &&
            (spaceCostBreakdown.incomingRent > 0 ||
              spaceCostBreakdown.recurringCost > 0 ||
              spaceCostBreakdown.oneTimeCost > 0) && (
              <div className="flex flex-wrap items-center gap-2 px-1 text-[11.5px]">
                {spaceCostBreakdown.incomingRent > 0 && (
                  <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 font-medium text-[#065F46]">
                    Rent / Inflow:{' '}
                    <strong>
                      {formatMoney(spaceCostBreakdown.incomingRent, state.currency)}
                    </strong>
                  </span>
                )}
                {spaceCostBreakdown.recurringCost > 0 && (
                  <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1E40AF]">
                    Recurring:{' '}
                    <strong>
                      {formatMoney(spaceCostBreakdown.recurringCost, state.currency)}
                    </strong>
                  </span>
                )}
                {spaceCostBreakdown.oneTimeCost > 0 && (
                  <span className="rounded-full border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-0.5 font-medium text-[#374151]">
                    One-Time / Quotes:{' '}
                    <strong className="text-[#059669]">
                      {formatMoney(spaceCostBreakdown.oneTimeCost, state.currency)}
                    </strong>
                  </span>
                )}
              </div>
            )}
          {![
            'space-home-tenants',
            'space-trips-travel',
            'space-wishlist-movies',
            'space-gardening',
            'space-health-wellness',
            'space-vehicle-commute',
            'space-cooking-groceries',
          ].includes(currentSpace.id) && (
            <button
              type="button"
              onClick={() => deleteSpace(currentSpace.id)}
              className="text-[11.5px] text-[#94A3B8] hover:text-red-600"
            >
              Delete Space
            </button>
          )}
        </div>
      </div>

      {/* Inline Space Status Dropdown Customizer */}
      {editStatusesOpen && currentSpace.fields.status && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold text-[#0F172A]">
                Status Dropdown Options for {currentSpace.name}
              </h2>
              <p className="text-[11.5px] text-[#64748B]">
                Add or remove statuses shown in the card dropdown (also editable in Settings → Dropdowns &amp; Options).
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newStatusDraft.trim();
                if (!trimmed) return;
                if (!statusOptions.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
                  updateSpaceStatusOptions(currentSpace.id, [...statusOptions, trimmed]);
                }
                setNewStatusDraft('');
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newStatusDraft}
                onChange={(e) => setNewStatusDraft(e.target.value)}
                placeholder="New status (e.g. Priority)..."
                className="w-44 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[12px]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0F172A] px-3 py-1 text-[11.5px] font-medium text-white"
              >
                + Add
              </button>
            </form>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {statusOptions.map((st) => (
              <span
                key={st}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#0F172A]"
              >
                <span>{st}</span>
                {statusOptions.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove status ${st}`}
                    onClick={() =>
                      updateSpaceStatusOptions(
                        currentSpace.id,
                        statusOptions.filter((x) => x !== st)
                      )
                    }
                    className="text-[#94A3B8] hover:text-red-600"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Modular Space Cards */}
      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
          <p className="text-[13.5px] font-medium text-[#0F172A]">
            No items in {currentSpace.name} yet
          </p>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Click &ldquo;+ Add Card&rdquo; to track quotes, contacts, due
            dates, or checklists.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {entries.map((entry) => {
              const checklist = entry.checklist ?? [];
              const doneCount = checklist.filter((c) => c.done).length;
              const matchedGoal = state.wishlist.find(
                (w) =>
                  w.title.toLowerCase() === entry.title.toLowerCase() ||
                  entry.title.toLowerCase().includes(w.title.split(' ')[0].toLowerCase())
              );
              const goalPct = matchedGoal
                ? Math.min(
                    100,
                    Math.round(
                      (matchedGoal.savedAmount /
                        Math.max(1, matchedGoal.targetAmount)) *
                        100
                    )
                  )
                : null;
              const statusDotColor = getStatusDotColor(
                entry.status ?? statusOptions[0]
              );
              const isEditingEntry = editingEntryId === entry.id;

              return (
                <motion.div
                  key={entry.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-col justify-between rounded-[22px] border border-[#EAECE5] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(17,24,39,0.06)] transition-all hover:border-[#D5D8CE] hover:shadow-[0_8px_24px_-10px_rgba(17,24,39,0.1)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <SpaceCardGlyph
                          title={entry.title}
                          spaceId={currentSpace.id}
                          accentColor={currentSpace.accentColor}
                        />
                        {isEditingEntry ? (
                          <input
                            type="text"
                            aria-label={`Title for ${entry.title}`}
                            value={entry.title}
                            onChange={(e) =>
                              updateSpaceEntry(entry.id, {
                                title: e.target.value,
                              })
                            }
                            className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#FAFBF8] px-2.5 py-1 text-[14px] font-semibold text-[#18191B] focus:border-[#059669] focus:bg-white focus:outline-none"
                          />
                        ) : (
                          <h2
                            onClick={() => setEditingEntryId(entry.id)}
                            title="Click to edit card"
                            className="cursor-pointer text-[14.5px] leading-snug font-semibold tracking-[-0.015em] text-[#18191B] hover:text-[#059669]"
                          >
                            {entry.title}
                          </h2>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {currentSpace.fields.status && (
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-1">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: statusDotColor }}
                            />
                            <select
                              aria-label={`Status for ${entry.title}`}
                              value={entry.status ?? statusOptions[0]}
                              onChange={(e) =>
                                updateSpaceEntry(entry.id, {
                                  status: e.target.value,
                                })
                              }
                              className="bg-transparent pr-1 text-[11.5px] font-medium text-[#18191B] focus:outline-none"
                            >
                              {statusOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingEntryId((prev) =>
                              prev === entry.id ? null : entry.id
                            )
                          }
                          aria-label={
                            isEditingEntry
                              ? `Finish editing ${entry.title}`
                              : `Edit ${entry.title}`
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            isEditingEntry
                              ? 'border-[#18191B] bg-[#18191B] text-white'
                              : 'border-[#EAECE5] bg-white text-[#4B5563] hover:bg-[#FAFBF8]'
                          }`}
                        >
                          {isEditingEntry ? 'Done' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSpaceEntry(entry.id)}
                          aria-label={`Delete ${entry.title}`}
                          className="rounded-full p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#FFF1F2] hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Edit Fields or Modular Metadata Badges */}
                    {isEditingEntry ? (
                      <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#FAFBF8] p-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {currentSpace.fields.cost && (
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#6B7280]">
                                Amount
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={entry.cost ?? ''}
                                onChange={(e) =>
                                  updateSpaceEntry(entry.id, {
                                    cost:
                                      e.target.value === ''
                                        ? undefined
                                        : Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                placeholder="0"
                                className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px] tabular-nums"
                              />
                            </div>
                          )}
                          {currentSpace.fields.dueDate && (
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#6B7280]">
                                Due / Schedule
                              </label>
                              <input
                                type="text"
                                value={entry.dueDate ?? ''}
                                onChange={(e) =>
                                  updateSpaceEntry(entry.id, {
                                    dueDate: e.target.value || undefined,
                                  })
                                }
                                placeholder="e.g. Every Sunday or 2027-01-15"
                                className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px]"
                              />
                            </div>
                          )}
                        </div>
                        {currentSpace.fields.contact && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#6B7280]">
                                Contact / Provider
                              </label>
                              <input
                                type="text"
                                value={entry.contactName ?? ''}
                                onChange={(e) =>
                                  updateSpaceEntry(entry.id, {
                                    contactName: e.target.value || undefined,
                                  })
                                }
                                placeholder="Name"
                                className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#6B7280]">
                                Phone
                              </label>
                              <input
                                type="text"
                                value={entry.contactPhone ?? ''}
                                onChange={(e) =>
                                  updateSpaceEntry(entry.id, {
                                    contactPhone: e.target.value || undefined,
                                  })
                                }
                                placeholder="+91..."
                                className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px] tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                        {currentSpace.fields.notes && (
                          <div>
                            <label className="block text-[10.5px] font-medium text-[#6B7280]">
                              Notes
                            </label>
                            <textarea
                              rows={2}
                              value={entry.notes ?? ''}
                              onChange={(e) =>
                                updateSpaceEntry(entry.id, {
                                  notes: e.target.value || undefined,
                                })
                              }
                              placeholder="Notes..."
                              className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px]"
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {(currentSpace.fields.cost && entry.cost !== undefined) ||
                        (currentSpace.fields.dueDate && entry.dueDate) ? (
                          <div className="flex flex-wrap gap-2 text-[11.5px] tabular-nums">
                            {currentSpace.fields.cost &&
                              entry.cost !== undefined && (
                                <span
                                  onClick={() => setEditingEntryId(entry.id)}
                                  className="cursor-pointer rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold text-[#059669] hover:opacity-80"
                                >
                                  {formatMoney(entry.cost, state.currency)}
                                </span>
                              )}
                            {currentSpace.fields.dueDate && entry.dueDate && (
                              <span
                                onClick={() => setEditingEntryId(entry.id)}
                                className="cursor-pointer rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1D4ED8] hover:opacity-80"
                              >
                                Due / Schedule: {entry.dueDate}
                              </span>
                            )}
                          </div>
                        ) : null}

                        {currentSpace.fields.contact &&
                          (entry.contactName || entry.contactPhone) && (
                            <div
                              onClick={() => setEditingEntryId(entry.id)}
                              className="cursor-pointer rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-3 py-2 text-[12px] hover:border-[#D5D8CE]"
                            >
                              <span className="font-medium text-[#18191B]">
                                {entry.contactName ?? 'Contact'}
                              </span>
                              {entry.contactPhone && (
                                <span className="ml-2 text-[#6B7280] tabular-nums">
                                  · {entry.contactPhone}
                                </span>
                              )}
                            </div>
                          )}

                        {currentSpace.fields.notes &&
                          entry.notes &&
                          (goalPct !== null ? (
                            <div
                              onClick={() => setEditingEntryId(entry.id)}
                              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-3.5 py-2.5"
                            >
                              <p className="text-[12.5px] font-medium text-[#374151]">
                                {entry.notes}
                              </p>
                              <CircularProgress
                                value={goalPct}
                                size={22}
                                strokeWidth={2.75}
                                color="#059669"
                                trackColor="#E5E7EB"
                                label=""
                              />
                            </div>
                          ) : (
                            <p
                              onClick={() => setEditingEntryId(entry.id)}
                              className="cursor-pointer text-[12.5px] leading-relaxed text-[#4B5563] hover:text-[#18191B]"
                            >
                              {entry.notes}
                            </p>
                          ))}
                      </>
                    )}

                    {/* Interactive Checklist (if present or Notes enabled) */}
                    {(checklist.length > 0 || currentSpace.fields.notes) && (
                      <div className="space-y-2.5 pt-0.5">
                        {checklist.length > 0 && (
                          <div className="rounded-2xl border border-[#EAECE5] bg-[#FAFBF8]/80 p-3.5">
                            <div className="mb-2 flex items-center justify-between text-[11.5px] font-medium text-[#4B5563] tabular-nums">
                              <span className="font-semibold text-[#374151]">
                                Checklist
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{
                                    backgroundColor:
                                      doneCount === checklist.length
                                        ? '#059669'
                                        : '#9CA3AF',
                                  }}
                                />
                                {doneCount} of {checklist.length} done
                              </span>
                            </div>
                            <ul className="space-y-1.5">
                              {checklist.map((item) => (
                                <li
                                  key={item.id}
                                  className="flex items-center gap-2.5 text-[12.5px]"
                                >
                                  <motion.button
                                    whileTap={{ scale: 0.85 }}
                                    type="button"
                                    role="checkbox"
                                    aria-checked={item.done}
                                    onClick={() => {
                                      unlockAudioContext();
                                      if (!item.done) playTaskCompleteSound();
                                      toggleSpaceChecklistItem(
                                        entry.id,
                                        item.id
                                      );
                                    }}
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                      item.done
                                        ? 'border-[#059669] bg-[#059669]'
                                        : 'border-[#CBD5E1] bg-white hover:border-[#059669]'
                                    }`}
                                  >
                                    {item.done && (
                                      <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                                    )}
                                  </motion.button>
                                  <span
                                    className={
                                      item.done
                                        ? 'text-[#6B7280] line-through'
                                        : 'text-[#18191B]'
                                    }
                                  >
                                    {item.text}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={inlineCheckDrafts[entry.id] ?? ''}
                            onChange={(e) =>
                              setInlineCheckDrafts((prev) => ({
                                ...prev,
                                [entry.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddChecklistItem(entry.id);
                              }
                            }}
                            placeholder="+ Add checklist item..."
                            className="min-w-0 flex-1 rounded-full border border-[#E5E7EB] bg-[#FAFBF8] px-3.5 py-1.5 text-[12px] text-[#18191B] focus:border-[#059669] focus:bg-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddChecklistItem(entry.id)}
                            className="rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[11.5px] font-medium text-[#18191B] transition-colors hover:bg-[#FAFBF8]"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Unified Wishlist Savings Goals inside Wishlist & Movies Space */}
      {currentSpace.id === 'space-wishlist-movies' && (() => {
        const filteredWishlist = state.wishlist.filter((w) =>
          wishCategoryFilter === 'All' ? true : w.category === wishCategoryFilter
        );
        return (
          <section className="space-y-4 border-t border-[#E5E7EB] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
                  Wishlist Savings Goals ({state.wishlist.length})
                </h2>
                <p className="text-[12px] text-[#6B7280]">
                  Track progress toward gear, travel experiences, and home
                  upgrades alongside your movie queue.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter savings goals by category"
                  value={wishCategoryFilter}
                  onChange={(e) =>
                    setWishCategoryFilter(
                      e.target.value as 'All' | WishlistItem['category']
                    )
                  }
                  className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#18191B]"
                >
                  <option value="All">All Categories ({state.wishlist.length})</option>
                  {WISHLIST_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#18191B] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#2A2C30]"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Savings Goal</span>
                </button>
              </div>
            </div>

            {filteredWishlist.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                <p className="text-[13px] font-medium text-[#0F172A]">
                  {state.wishlist.length === 0
                    ? 'No wishlist savings goals yet'
                    : `No goals in ${wishCategoryFilter}`}
                </p>
                <p className="mt-1 text-[12px] text-[#64748B]">
                  Click &ldquo;+ Add Savings Goal&rdquo; to create a funded goal card with category, priority, and progress tracking.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                <AnimatePresence mode="popLayout">
                  {filteredWishlist.map((w) => {
                    const clampedSaved = Math.min(
                      w.targetAmount,
                      Math.max(0, w.savedAmount)
                    );
                    const remaining = Math.max(0, w.targetAmount - clampedSaved);
                    const addStep = Math.min(5000, remaining);
                    const pct = Math.min(
                      100,
                      Math.round(
                        (clampedSaved / Math.max(1, w.targetAmount)) * 100
                      )
                    );
                    const goalStatus: NonNullable<WishlistItem['goalStatus']> =
                      w.purchased
                        ? 'Purchased'
                        : w.goalStatus ??
                          (remaining === 0 ? 'Target Funded' : 'Saving');
                    const statusDot =
                      goalStatus === 'Purchased'
                        ? '#059669'
                        : goalStatus === 'Target Funded'
                          ? '#0D9488'
                          : '#2563EB';
                    const isEditingThis = editingGoalId === w.id;
                    const checklist = w.checklist ?? [];

                    return (
                      <motion.div
                        key={w.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97 }}
                        transition={{ duration: 0.18 }}
                        className={`rounded-[22px] border border-[#EAECE5] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(17,24,39,0.05)] transition-all hover:border-[#D5D8CE] hover:shadow-[0_8px_24px_-10px_rgba(17,24,39,0.09)] ${
                          w.purchased ? 'opacity-80' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${WISHLIST_CATEGORY_PILLS[w.category]}`}
                            >
                              {w.category}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${WISHLIST_PRIORITY_PILLS[w.priority]}`}
                            >
                              {w.priority}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-0.5 text-[11px] font-medium text-[#374151]">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: statusDot }}
                              />
                              {goalStatus}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setEditingGoalId((prev) =>
                                  prev === w.id ? null : w.id
                                )
                              }
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                isEditingThis
                                  ? 'border-[#18191B] bg-[#18191B] text-white'
                                  : 'border-[#EAECE5] bg-white text-[#4B5563] hover:bg-[#FAFBF8]'
                              }`}
                            >
                              {isEditingThis ? 'Done' : 'Edit'}
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteWishlistItem(w.id)}
                              aria-label={`Delete ${w.title}`}
                              className="rounded-full p-1 text-[#9CA3AF] transition-colors hover:bg-[#FFF1F2] hover:text-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            {isEditingThis ? (
                              <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#FAFBF8] p-3">
                                <input
                                  type="text"
                                  aria-label={`Goal title for ${w.title}`}
                                  value={w.title}
                                  onChange={(e) =>
                                    updateWishlistItem(w.id, {
                                      title: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[13.5px] font-semibold text-[#18191B]"
                                />
                                <input
                                  type="text"
                                  aria-label={`Goal note for ${w.title}`}
                                  value={w.note}
                                  onChange={(e) =>
                                    updateWishlistItem(w.id, {
                                      note: e.target.value,
                                    })
                                  }
                                  placeholder="Notes..."
                                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[12px] text-[#4B5563]"
                                />
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Category
                                    </label>
                                    <select
                                      aria-label={`Category for ${w.title}`}
                                      value={w.category}
                                      onChange={(e) =>
                                        updateWishlistItem(w.id, {
                                          category: e.target.value as WishlistItem['category'],
                                        })
                                      }
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                                    >
                                      {WISHLIST_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                          {cat}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Priority
                                    </label>
                                    <select
                                      aria-label={`Priority for ${w.title}`}
                                      value={w.priority}
                                      onChange={(e) =>
                                        updateWishlistItem(w.id, {
                                          priority: e.target.value as WishlistItem['priority'],
                                        })
                                      }
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                                    >
                                      {WISHLIST_PRIORITIES.map((pr) => (
                                        <option key={pr} value={pr}>
                                          {pr}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Status
                                    </label>
                                    <select
                                      aria-label={`Status for ${w.title}`}
                                      value={goalStatus}
                                      onChange={(e) => {
                                        const next = e.target.value as NonNullable<
                                          WishlistItem['goalStatus']
                                        >;
                                        if (next === 'Purchased') {
                                          unlockAudioContext();
                                          playTaskCompleteSound();
                                          updateWishlistItem(w.id, {
                                            purchased: true,
                                            goalStatus: 'Purchased',
                                          });
                                        } else if (next === 'Target Funded') {
                                          updateWishlistItem(w.id, {
                                            purchased: false,
                                            savedAmount: w.targetAmount,
                                            goalStatus: 'Target Funded',
                                          });
                                        } else {
                                          updateWishlistItem(w.id, {
                                            purchased: false,
                                            goalStatus: 'Saving',
                                          });
                                        }
                                      }}
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11.5px]"
                                    >
                                      <option value="Saving">Saving</option>
                                      <option value="Target Funded">Target Funded</option>
                                      <option value="Purchased">Purchased</option>
                                    </select>
                                  </div>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Saved
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={w.savedAmount}
                                      onChange={(e) =>
                                        updateWishlistItem(w.id, {
                                          savedAmount: Math.max(
                                            0,
                                            Number(e.target.value) || 0
                                          ),
                                        })
                                      }
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[12px] tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Target
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      value={w.targetAmount}
                                      onChange={(e) =>
                                        updateWishlistItem(w.id, {
                                          targetAmount: Math.max(
                                            1,
                                            Number(e.target.value) || 1
                                          ),
                                        })
                                      }
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[12px] tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-medium text-[#6B7280]">
                                      Target Date
                                    </label>
                                    <input
                                      type="date"
                                      value={w.targetDate ?? ''}
                                      onChange={(e) =>
                                        updateWishlistItem(w.id, {
                                          targetDate: e.target.value || undefined,
                                        })
                                      }
                                      className="mt-0.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-1.5 py-1 text-[11px] tabular-nums"
                                    />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <>
                                <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#18191B]">
                                  {w.title}
                                </h3>
                                <p className="mt-0.5 text-[12px] text-[#6B7280]">
                                  {w.note}
                                </p>
                                {w.targetDate && (
                                  <span className="mt-1 inline-block rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10.5px] font-medium text-[#1E40AF] tabular-nums">
                                    Target: {w.targetDate}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <CircularProgress
                            value={pct}
                            size={44}
                            strokeWidth={3.5}
                            color="#059669"
                            trackColor="#EAECE5"
                            label={`${pct}%`}
                          />
                        </div>

                        {/* Segmented 5-step progress bar */}
                        <div className="mt-3.5 grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 4].map((segIdx) => {
                            const segFill = Math.max(
                              0,
                              Math.min(100, (pct - segIdx * 20) * 5)
                            );
                            return (
                              <div
                                key={segIdx}
                                className="h-1.5 overflow-hidden rounded-full bg-[#EAECE5]"
                              >
                                <motion.div
                                  initial={false}
                                  animate={{ width: `${segFill}%` }}
                                  transition={{ duration: 0.35, ease: 'easeOut' }}
                                  className="h-full rounded-full bg-[#059669]"
                                />
                              </div>
                            );
                          })}
                        </div>

                        {/* Inline Checklist inside Wishlist Savings Goal */}
                        {(checklist.length > 0 || isEditingThis) && (
                          <div className="mt-3 rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-2.5">
                            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-medium text-[#6C6E68]">
                              <span>Goal Steps</span>
                              <span className="tabular-nums">
                                {checklist.filter((c) => c.done).length} / {checklist.length}
                              </span>
                            </div>
                            <ul className="space-y-1">
                              {checklist.map((item) => (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateWishlistItem(w.id, {
                                        checklist: checklist.map((c) =>
                                          c.id === item.id
                                            ? { ...c, done: !c.done }
                                            : c
                                        ),
                                      })
                                    }
                                    className="flex w-full items-center gap-2 text-left text-[12px]"
                                  >
                                    <span
                                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                                        item.done
                                          ? 'border-[#059669] bg-[#059669] text-white'
                                          : 'border-[#D1D5DB] bg-white'
                                      }`}
                                    >
                                      {item.done && (
                                        <span className="text-[9px] leading-none">
                                          ✓
                                        </span>
                                      )}
                                    </span>
                                    <span
                                      className={
                                        item.done
                                          ? 'text-[#8C8E87] line-through'
                                          : 'text-[#18191B]'
                                      }
                                    >
                                      {item.text}
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const txt = (goalCheckDrafts[w.id] ?? '').trim();
                                if (!txt) return;
                                updateWishlistItem(w.id, {
                                  checklist: [
                                    ...checklist,
                                    {
                                      id: `wchk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                      text: txt,
                                      done: false,
                                    },
                                  ],
                                });
                                setGoalCheckDrafts((prev) => ({
                                  ...prev,
                                  [w.id]: '',
                                }));
                              }}
                              className="mt-2 flex gap-1.5"
                            >
                              <input
                                type="text"
                                value={goalCheckDrafts[w.id] ?? ''}
                                onChange={(e) =>
                                  setGoalCheckDrafts((prev) => ({
                                    ...prev,
                                    [w.id]: e.target.value,
                                  }))
                                }
                                placeholder="+ Add milestone step..."
                                className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11.5px]"
                              />
                              <button
                                type="submit"
                                className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                              >
                                Add
                              </button>
                            </form>
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
                          <span className="font-medium text-[#374151]">
                            {formatMoney(clampedSaved, state.currency)} /{' '}
                            {formatMoney(w.targetAmount, state.currency)} ({pct}
                            %)
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!w.purchased && remaining > 0 && (
                              <>
                                <motion.button
                                  whileTap={{ scale: 0.95 }}
                                  type="button"
                                  onClick={() => {
                                    unlockAudioContext();
                                    updateWishlistItem(w.id, {
                                      savedAmount: Math.min(
                                        w.targetAmount,
                                        clampedSaved + addStep
                                      ),
                                    });
                                  }}
                                  className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#18191B] transition-colors hover:bg-[#FAFBF8]"
                                >
                                  + {formatMoney(addStep, state.currency)}
                                </motion.button>
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const amt = Number(goalCustomAddDrafts[w.id]);
                                    if (!amt || amt <= 0) return;
                                    unlockAudioContext();
                                    updateWishlistItem(w.id, {
                                      savedAmount: Math.min(
                                        w.targetAmount,
                                        clampedSaved + amt
                                      ),
                                    });
                                    setGoalCustomAddDrafts((prev) => ({
                                      ...prev,
                                      [w.id]: '',
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1"
                                >
                                  <input
                                    type="number"
                                    min={1}
                                    value={goalCustomAddDrafts[w.id] ?? ''}
                                    onChange={(e) =>
                                      setGoalCustomAddDrafts((prev) => ({
                                        ...prev,
                                        [w.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="+ Amt"
                                    aria-label={`Custom add amount for ${w.title}`}
                                    className="w-16 rounded-full border border-[#E5E7EB] bg-[#FAFBF8] px-2 py-0.5 text-[11px] tabular-nums focus:border-[#059669] focus:bg-white focus:outline-none"
                                  />
                                </form>
                              </>
                            )}
                            <motion.button
                              whileTap={{ scale: 0.95 }}
                              type="button"
                              onClick={() => {
                                unlockAudioContext();
                                if (!w.purchased) playTaskCompleteSound();
                                updateWishlistItem(w.id, {
                                  purchased: !w.purchased,
                                  goalStatus: !w.purchased
                                    ? 'Purchased'
                                    : remaining === 0
                                      ? 'Target Funded'
                                      : 'Saving',
                                });
                              }}
                              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                w.purchased
                                  ? 'bg-[#059669] text-white'
                                  : 'border border-[#E5E7EB] bg-white text-[#18191B] hover:bg-[#FAFBF8]'
                              }`}
                            >
                              {w.purchased ? 'Purchased' : 'Mark Bought'}
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>
        );
      })()}

      {/* Modal: Add Entry to Current Space */}
      <Modal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        title={`Add Card to ${currentSpace.name}`}
        subtitle="Uses only the details enabled for this Space"
        accentColor={currentSpace.accentColor}
      >
        <form onSubmit={handleCreateEntry} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AC Annual Service or Balcony Soil Refill"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentSpace.fields.status && (
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
                >
                  {statusOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {currentSpace.fields.cost && (
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Cost / Amount ({state.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
            )}
          </div>

          {currentSpace.fields.contact && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Contact / Vendor Name
                </label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Vendor or tenant name"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Phone
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
            </div>
          )}

          {currentSpace.fields.dueDate && (
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#334155]">
                Recurrence / Due Date
              </label>
              <ScheduleSlotPicker
                value={dueDate}
                defaultWork={false}
                compact
                onChange={setDueDate}
              />
            </div>
          )}

          {currentSpace.fields.notes && (
            <>
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key details, quote breakdown, or instructions..."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#334155]">
                  Checklist Items (one per line, optional)
                </label>
                <textarea
                  rows={2}
                  value={checklistText}
                  onChange={(e) => setChecklistText(e.target.value)}
                  placeholder="Step 1&#10;Step 2"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12.5px]"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEntryModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-[12.5px] font-medium text-white"
              style={{ backgroundColor: currentSpace.accentColor }}
            >
              Save Card
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Wishlist Savings Goal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Add Wishlist Savings Goal"
        subtitle="Create a new funded goal card with category, priority & progress tracking"
        accentColor="#059669"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wishTitle.trim()) return;
            addWishlistItem({
              title: wishTitle,
              category: wishCategory,
              targetAmount: Math.max(1, Number(wishTarget) || 10000),
              savedAmount: Math.max(0, Number(wishSaved) || 0),
              priority: wishPriority,
              note: wishNote.trim() || 'Savings goal',
              purchased: false,
              goalStatus:
                (Number(wishSaved) || 0) >= (Number(wishTarget) || 10000)
                  ? 'Target Funded'
                  : 'Saving',
              targetDate: wishTargetDate || undefined,
            });
            setWishTitle('');
            setWishTarget('');
            setWishSaved('');
            setWishTargetDate('');
            setWishNote('');
            setGoalModalOpen(false);
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Goal Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={wishTitle}
              onChange={(e) => setWishTitle(e.target.value)}
              placeholder="e.g. Studio Display or Kyoto Anniversary Trip"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                aria-label="Wishlist goal category"
                value={wishCategory}
                onChange={(e) =>
                  setWishCategory(e.target.value as WishlistItem['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {WISHLIST_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Priority
              </label>
              <select
                aria-label="Wishlist goal priority"
                value={wishPriority}
                onChange={(e) =>
                  setWishPriority(e.target.value as WishlistItem['priority'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                {WISHLIST_PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Amount
              </label>
              <input
                type="number"
                required
                min={1}
                value={wishTarget}
                onChange={(e) => setWishTarget(e.target.value)}
                placeholder="50000"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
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
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Date
              </label>
              <input
                type="date"
                value={wishTargetDate}
                onChange={(e) => setWishTargetDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[12.5px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Notes
            </label>
            <input
              type="text"
              value={wishNote}
              onChange={(e) => setWishNote(e.target.value)}
              placeholder="Save ₹10,000/mo from side income"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Goal
            </button>
          </div>
        </form>
      </Modal>

      <NewSpaceModal
        open={newSpaceOpen}
        onClose={() => setNewSpaceOpen(false)}
      />
    </div>
  );
}
