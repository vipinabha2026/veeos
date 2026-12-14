import { AnimatePresence, motion } from 'framer-motion';
import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { formatMoney, type ViewId } from '../types/cadence';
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

  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('Pending');
  const [cost, setCost] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const [inlineCheckDrafts, setInlineCheckDrafts] = useState<
    Record<string, string>
  >({});

  const totalSpaceCost = useMemo(
    () => entries.reduce((sum, e) => sum + (e.cost ?? 0), 0),
    [entries]
  );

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
          {currentSpace.fields.cost && (
            <span className="px-1">
              Total Tracked:{' '}
              <strong className="font-semibold text-[#059669]">
                {formatMoney(totalSpaceCost, state.currency)}
              </strong>
            </span>
          )}
          {![
            'space-home-tenants',
            'space-trips-travel',
            'space-wishlist-movies',
            'space-gardening',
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
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SpaceCardGlyph
                          title={entry.title}
                          spaceId={currentSpace.id}
                          accentColor={currentSpace.accentColor}
                        />
                        <h2 className="text-[14.5px] leading-snug font-semibold tracking-[-0.015em] text-[#18191B]">
                          {entry.title}
                        </h2>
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
                          onClick={() => deleteSpaceEntry(entry.id)}
                          aria-label={`Delete ${entry.title}`}
                          className="rounded-full p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#FFF1F2] hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Modular Metadata Badges */}
                    {(currentSpace.fields.cost && entry.cost !== undefined) ||
                    (currentSpace.fields.dueDate && entry.dueDate) ? (
                      <div className="flex flex-wrap gap-2 text-[11.5px] tabular-nums">
                        {currentSpace.fields.cost &&
                          entry.cost !== undefined && (
                            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold text-[#059669]">
                              {formatMoney(entry.cost, state.currency)}
                            </span>
                          )}
                        {currentSpace.fields.dueDate && entry.dueDate && (
                          <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1D4ED8]">
                            Due / Schedule: {entry.dueDate}
                          </span>
                        )}
                      </div>
                    ) : null}

                    {currentSpace.fields.contact &&
                      (entry.contactName || entry.contactPhone) && (
                        <div className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-3 py-2 text-[12px]">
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
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-3.5 py-2.5">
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
                        <p className="text-[12.5px] leading-relaxed text-[#4B5563]">
                          {entry.notes}
                        </p>
                      ))}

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
      {currentSpace.id === 'space-wishlist-movies' &&
        state.wishlist.length > 0 && (
          <section className="space-y-3 border-t border-[#E5E7EB] pt-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
                  Wishlist Savings Goals ({state.wishlist.length})
                </h2>
                <p className="text-[12px] text-[#6B7280]">
                  Track progress toward gear, travel experiences, and home
                  upgrades alongside your movie queue.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {state.wishlist.map((w) => {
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
                  return (
                    <motion.div
                      key={w.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.18 }}
                      className={`rounded-[22px] border border-[#EAECE5] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(17,24,39,0.05)] transition-all hover:border-[#D5D8CE] hover:shadow-[0_8px_24px_-10px_rgba(17,24,39,0.09)] ${
                        w.purchased ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full border border-[#EAECE5] bg-[#FAFBF8] px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                          {w.category} · {w.priority}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteWishlistItem(w.id)}
                          aria-label={`Delete ${w.title}`}
                          className="rounded-full p-1 text-[#9CA3AF] transition-colors hover:bg-[#FFF1F2] hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#18191B]">
                            {w.title}
                          </h3>
                          <p className="mt-0.5 text-[12px] text-[#6B7280]">
                            {w.note}
                          </p>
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

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
                        <span className="font-medium text-[#374151]">
                          {formatMoney(clampedSaved, state.currency)} /{' '}
                          {formatMoney(w.targetAmount, state.currency)} ({pct}
                          %)
                        </span>
                        <div className="flex items-center gap-1.5">
                          {!w.purchased && remaining > 0 ? (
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
                              className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[11px] font-semibold text-[#18191B] transition-colors hover:bg-[#FAFBF8]"
                            >
                              + {formatMoney(addStep, state.currency)}
                            </motion.button>
                          ) : !w.purchased ? (
                            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                              Target Funded
                            </span>
                          ) : null}
                          <motion.button
                            whileTap={{ scale: 0.95 }}
                            type="button"
                            onClick={() => {
                              unlockAudioContext();
                              if (!w.purchased) playTaskCompleteSound();
                              updateWishlistItem(w.id, {
                                purchased: !w.purchased,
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
          </section>
        )}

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
              <label className="block text-[12px] font-medium text-[#334155]">
                Recurrence / Due Date
              </label>
              <input
                type="text"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                placeholder="e.g. 2026-12-28 or Every 5th of month"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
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

      <NewSpaceModal
        open={newSpaceOpen}
        onClose={() => setNewSpaceOpen(false)}
      />
    </div>
  );
}
