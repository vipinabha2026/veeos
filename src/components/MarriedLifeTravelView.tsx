import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { BirthdaysEventsView } from './BirthdaysEventsView';
import {
  formatMoney,
  type LifeCommitment,
  type TravelReel,
  type TravelTrip,
  type ViewId,
} from '../types/cadence';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { TrashIcon } from './Icons';
import { Modal } from './Modal';

export function MarriedLifeTravelView({
  onNavigate,
}: {
  onNavigate?: (view: ViewId) => void;
}) {
  const {
    state,
    toggleHabit,
    addHabit,
    deleteHabit,
    addCommitment,
    updateCommitmentStatus,
    deleteCommitment,
    addTrip,
    updateTrip,
    deleteTrip,
    addGroceryItem,
    toggleGroceryItem,
    deleteGroceryItem,
    toggleFestivalChecklist,
    addTravelReel,
    updateTravelReelStatus,
    deleteTravelReel,
  } = useCadence();

  const [groceryInput, setGroceryInput] = useState('');
  const [groceryCat, setGroceryCat] = useState<'Meal Prep' | 'Grocery' | 'Errand'>('Grocery');

  const [reelModalOpen, setReelModalOpen] = useState(false);
  const [reelTitle, setReelTitle] = useState('');
  const [reelTrip, setReelTrip] = useState(state.trips[0]?.destination ?? 'Coorg');
  const [reelLink, setReelLink] = useState('');
  const [reelLut, setReelLut] = useState('Kodak Portra Warm');

  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [comModalOpen, setComModalOpen] = useState(false);
  const [comDateFilter, setComDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const filteredCommitments = useMemo(
    () => state.commitments.filter((c) => isDateInRange(c.date, comDateFilter)),
    [state.commitments, comDateFilter]
  );
  const [habitModalOpen, setHabitModalOpen] = useState(false);

  // Trip form
  const [dest, setDest] = useState('');
  const [dates, setDates] = useState('');
  const [companion, setCompanion] =
    useState<TravelTrip['companion']>('With Spouse');
  const [budget, setBudget] = useState('');
  const [saved, setSaved] = useState('');
  const [highlights, setHighlights] = useState('');

  // Commitment form
  const [comTitle, setComTitle] = useState('');
  const [comDate, setComDate] = useState('2026-12-20');
  const [comArea, setComArea] =
    useState<LifeCommitment['area']>('Couple & Date');

  // Habit form
  const [habitTitle, setHabitTitle] = useState('');
  const [habitCue, setHabitCue] = useState('');

  const handleAddTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dest.trim()) return;
    addTrip({
      destination: dest,
      dates: dates.trim() || 'TBD 2027',
      companion,
      budget: Number(budget) || 0,
      saved: Number(saved) || 0,
      status: 'Planning',
      highlights: highlights.trim() || 'Explore & recharge',
    });
    setDest('');
    setDates('');
    setBudget('');
    setSaved('');
    setHighlights('');
    setTripModalOpen(false);
  };

  const handleAddCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comTitle.trim()) return;
    addCommitment({
      title: comTitle,
      date: comDate,
      area: comArea,
      status: 'Upcoming',
    });
    setComTitle('');
    setComModalOpen(false);
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    addHabit(habitTitle, habitCue);
    setHabitTitle('');
    setHabitCue('');
    setHabitModalOpen(false);
  };

  return (
    <div className="space-y-8">
      <BirthdaysEventsView />
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Married Life, Family & Travel
          </h1>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Protect your relationship, daily rituals, and travel adventures
            alongside career and startup ambition.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTripModalOpen(true)}
            className="rounded-lg bg-[#E11D48] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#BE123C]"
          >
            + Plan New Trip
          </button>
          <button
            type="button"
            onClick={() => setComModalOpen(true)}
            className="rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 py-1.5 text-[12.5px] font-medium text-[#9F1239] hover:bg-[#FFE4E6]"
          >
            + Add Couple / Family Event
          </button>
        </div>
      </div>

      {/* Section 1: Travel Enthusiast Planner */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
            Travel & Adventure Board ({state.trips.length})
          </h2>
          <span className="text-[12px] text-[#64748B]">
            Dream, fund, and book your upcoming escapes
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {state.trips.map((trip) => {
            const pct = Math.min(
              100,
              Math.round((trip.saved / Math.max(1, trip.budget)) * 100)
            );
            return (
              <div
                key={trip.id}
                className="flex flex-col justify-between rounded-xl border border-[#FECDD3]/80 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-[11px] font-medium text-[#9F1239]">
                      {trip.companion}
                    </span>
                    <select
                      aria-label={`Status for ${trip.destination}`}
                      value={trip.status}
                      onChange={(e) =>
                        updateTrip(trip.id, {
                          status: e.target.value as TravelTrip['status'],
                        })
                      }
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                    >
                      <option value="Dreaming">Dreaming</option>
                      <option value="Planning">Planning</option>
                      <option value="Booked">Booked</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

                  <h3 className="mt-3 text-[15px] font-semibold text-[#0F172A]">
                    {trip.destination}
                  </h3>
                  <div className="mt-0.5 text-[12px] font-medium text-[#E11D48] tabular-nums">
                    {trip.dates}
                  </div>
                  <p className="mt-2 text-[12px] text-[#64748B]">
                    {trip.highlights}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-3">
                  <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                    <span className="text-[#475569]">
                      Saved {formatMoney(trip.saved, state.currency)} /{' '}
                      {formatMoney(trip.budget, state.currency)}
                    </span>
                    <span className="font-semibold text-[#E11D48]">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFF1F2]">
                    <div
                      className="h-full rounded-full bg-[#F43F5E]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => deleteTrip(trip.id)}
                      className="text-[11px] text-[#94A3B8] hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Married Life Habits & Commitments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">
              Daily Couple & Personal Habits
            </h2>
            <button
              type="button"
              onClick={() => setHabitModalOpen(true)}
              className="rounded-md bg-[#ECFDF5] px-2.5 py-1 text-[11.5px] font-medium text-[#065F46]"
            >
              + Add Habit
            </button>
          </div>

          <ul className="mt-3 divide-y divide-[#F1F5F9]">
            {state.habits.map((h) => (
              <li
                key={h.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={h.completedToday}
                    onClick={() => toggleHabit(h.id)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      h.completedToday
                        ? 'border-[#059669] bg-[#059669]'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {h.completedToday && (
                      <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13px] font-medium ${
                        h.completedToday
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {h.title}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Cue: {h.cue}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46] tabular-nums">
                    {h.streakDays}d streak
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteHabit(h.id)}
                    className="text-[11px] text-[#94A3B8] hover:text-red-600"
                  >
                    Del
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">
              Couple, Date Nights & Family Calendar
            </h2>
            <div className="flex items-center gap-2">
              <DateRangeFilter
                value={comDateFilter}
                onChange={setComDateFilter}
                variant="popover"
                align="right"
                label="Date"
              />
              <button
                type="button"
                onClick={() => setComModalOpen(true)}
                className="rounded-md bg-[#FFF1F2] px-2.5 py-1 text-[11.5px] font-medium text-[#9F1239]"
              >
                + Add Event
              </button>
            </div>
          </div>

          <ul className="mt-3 divide-y divide-[#F1F5F9]">
            {filteredCommitments.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <div className="text-[13px] font-medium text-[#0F172A]">
                    {c.title}
                  </div>
                  <div className="text-[11.5px] text-[#64748B] tabular-nums">
                    {c.area} · {c.date}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Status for ${c.title}`}
                    value={c.status}
                    onChange={(e) =>
                      updateCommitmentStatus(
                        c.id,
                        e.target.value as LifeCommitment['status']
                      )
                    }
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11.5px]"
                  >
                    <option value="Upcoming">Upcoming</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Done">Done</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => deleteCommitment(c.id)}
                    className="text-[11px] text-[#94A3B8] hover:text-red-600"
                  >
                    Del
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Section 3: Shared Meal Prep & Grocery List */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
            Shared Meal Prep & Grocery List
          </h2>
          <p className="text-[12px] text-[#64748B]">
            Shared household list showing who added each item.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!groceryInput.trim()) return;
              addGroceryItem(groceryInput, groceryCat);
              setGroceryInput('');
            }}
            className="mt-3 flex gap-1.5"
          >
            <input
              type="text"
              value={groceryInput}
              onChange={(e) => setGroceryInput(e.target.value)}
              placeholder="Add grocery or meal-prep item..."
              className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-2.5 py-1.5 text-[12.5px]"
            />
            <select
              value={groceryCat}
              onChange={(e) =>
                setGroceryCat(
                  e.target.value as 'Meal Prep' | 'Grocery' | 'Errand'
                )
              }
              className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-[11.5px]"
            >
              <option value="Grocery">Grocery</option>
              <option value="Meal Prep">Meal Prep</option>
              <option value="Errand">Errand</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-3 py-1.5 text-[12px] font-medium text-white"
            >
              Add
            </button>
          </form>

          <ul className="mt-3 divide-y divide-[#F1F5F9]">
            {state.groceries.map((g) => (
              <li
                key={g.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={g.done}
                    onClick={() => toggleGroceryItem(g.id)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      g.done
                        ? 'border-[#059669] bg-[#059669]'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {g.done && (
                      <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[12.5px] font-medium ${
                        g.done
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {g.name}
                    </div>
                    <div className="text-[10.5px] text-[#64748B]">
                      {g.category} · Added by {g.addedBy}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteGroceryItem(g.id)}
                  aria-label={`Delete ${g.name}`}
                  className="rounded p-1 text-[#94A3B8] hover:text-red-600"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>

      {/* Section 4: Indian Festival Prep Engine */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
              Indian Festival Prep &amp; Checklists
            </h2>
            <p className="text-[12px] text-[#64748B]">
              Ready-made Puja, Cleaning, Sweets &amp; Gifting checklists for
              upcoming Indian festivals.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.festivals.map((fest) => (
            <div
              key={fest.id}
              className="rounded-xl border border-[#FDE68A] bg-white p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#92400E] tabular-nums">
                    {fest.date}
                  </span>
                  <h3 className="mt-2 text-[15px] font-semibold text-[#0F172A]">
                    {fest.name}
                  </h3>
                </div>
              </div>
              <p className="mt-1.5 rounded-lg bg-[#FFFBEB]/70 px-3 py-2 text-[12px] text-[#92400E]">
                {fest.leavePrompt}
              </p>

              <ul className="mt-3 space-y-2">
                {fest.checklists.map((item) => (
                  <li key={item.id} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.done}
                      onClick={() =>
                        toggleFestivalChecklist(fest.id, item.id)
                      }
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        item.done
                          ? 'border-[#D97706] bg-[#D97706]'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {item.done && (
                        <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                      )}
                    </button>
                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                      {item.group}
                    </span>
                    <span
                      className={`text-[12.5px] ${
                        item.done
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {item.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: Travel Content & Instagram Reel Production Vault */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
              Travel Videos &amp; Reels
            </h2>
            <p className="text-[12px] text-[#64748B]">
              Keep track of trip clips, color presets, and music for your videos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReelModalOpen(true)}
            className="rounded-lg bg-[#0D9488] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F766E]"
          >
            + Add Video Project
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.travelReels.map((reel) => (
            <div
              key={reel.id}
              className="rounded-xl border border-[#99F6E4] bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#115E59]">
                  {reel.tripName}
                </span>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Status for ${reel.title}`}
                    value={reel.status}
                    onChange={(e) =>
                      updateTravelReelStatus(
                        reel.id,
                        e.target.value as TravelReel['status']
                      )
                    }
                    className="rounded border border-[#E2E8F0] bg-[#FAFAF9] px-2 py-0.5 text-[11px] font-medium"
                  >
                    <option value="Raw Footage">Raw Footage</option>
                    <option value="Editing">Editing</option>
                    <option value="Posted">Posted</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => deleteTravelReel(reel.id)}
                    aria-label={`Delete ${reel.title}`}
                    className="rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="mt-2 text-[14px] font-semibold text-[#0F172A]">
                {reel.title}
              </h3>
              <div className="mt-1.5 space-y-0.5 text-[12px] text-[#64748B]">
                <div>Color Filter: {reel.lutPreset}</div>
                <div>Audio: {reel.audioTrack}</div>
                <div className="truncate text-[#0D9488]">
                  Clips: {reel.footageLink}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 6: PIN-Protected Vault & Docs Link */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
        <div>
          <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
            Family &amp; Property Vault ({state.vaultDocs.length} documents)
          </h2>
          <p className="mt-0.5 text-[12px] text-[#6B7280]">
            Passports, insurance policies, rent agreements, and saved logins
            are protected in your PIN-locked Vault &amp; Docs.
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
          >
            Open Vault &amp; Docs →
          </button>
        )}
      </section>

      {/* MODAL: PLAN NEW TRIP */}
      <Modal
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        title="Plan New Trip"
        subtitle="Add an upcoming getaway or bucket-list destination"
        accentColor="#E11D48"
      >
        <form onSubmit={handleAddTrip} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Destination
            </label>
            <input
              type="text"
              autoFocus
              required
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              placeholder="e.g. Bali & Nusa Penida"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Dates / Month
              </label>
              <input
                type="text"
                value={dates}
                onChange={(e) => setDates(e.target.value)}
                placeholder="e.g. May 2027"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Companion
              </label>
              <select
                value={companion}
                onChange={(e) =>
                  setCompanion(e.target.value as TravelTrip['companion'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="With Spouse">With Spouse</option>
                <option value="Family">Family</option>
                <option value="Solo">Solo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Budget
              </label>
              <input
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="150000"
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
                value={saved}
                onChange={(e) => setSaved(e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Highlights / Must-Dos
            </label>
            <input
              type="text"
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Ubud villas, cliffside sunset, local cafes"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTripModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#E11D48] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#BE123C]"
            >
              Save Trip
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD COMMITMENT */}
      <Modal
        open={comModalOpen}
        onClose={() => setComModalOpen(false)}
        title="Add Couple or Family Event"
        subtitle="Protect date nights, anniversaries, and family plans"
        accentColor="#E11D48"
      >
        <form onSubmit={handleAddCommitment} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Event / Commitment
            </label>
            <input
              type="text"
              autoFocus
              required
              value={comTitle}
              onChange={(e) => setComTitle(e.target.value)}
              placeholder="e.g. Friday Date Night or Parents Dinner"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Area
              </label>
              <select
                value={comArea}
                onChange={(e) =>
                  setComArea(e.target.value as LifeCommitment['area'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="Couple & Date">Couple & Date</option>
                <option value="Family">Family</option>
                <option value="Travel">Travel</option>
                <option value="Health">Health</option>
                <option value="Home">Home</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Date
              </label>
              <input
                type="date"
                value={comDate}
                onChange={(e) => setComDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setComModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#E11D48] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#BE123C]"
            >
              Save Event
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD HABIT */}
      <Modal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title="Add Daily Habit"
        subtitle="Build a consistent personal or couple ritual"
        accentColor="#059669"
      >
        <form onSubmit={handleAddHabit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Habit Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder="e.g. 20m Evening Walk with Spouse"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Trigger / Cue
            </label>
            <input
              type="text"
              value={habitCue}
              onChange={(e) => setHabitCue(e.target.value)}
              placeholder="e.g. Right after 8 PM dinner"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHabitModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Habit
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD TRAVEL REEL */}
      <Modal
        open={reelModalOpen}
        onClose={() => setReelModalOpen(false)}
        title="Add Travel Video"
        subtitle="Track video clips, color filters & editing progress"
        accentColor="#0D9488"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reelTitle.trim()) return;
            addTravelReel({
              tripName: reelTrip,
              title: reelTitle,
              footageLink: reelLink.trim() || 'drive.google.com/...',
              lutPreset: reelLut,
              audioTrack: 'Trending Travel Audio',
              status: 'Raw Footage',
            });
            setReelTitle('');
            setReelLink('');
            setReelModalOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            autoFocus
            required
            value={reelTitle}
            onChange={(e) => setReelTitle(e.target.value)}
            placeholder="Reel title (e.g. Kyoto Dawn Walk)"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            value={reelTrip}
            onChange={(e) => setReelTrip(e.target.value)}
            placeholder="Trip name"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={reelLink}
              onChange={(e) => setReelLink(e.target.value)}
              placeholder="Raw footage link"
              className="rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
            />
            <input
              type="text"
              value={reelLut}
              onChange={(e) => setReelLut(e.target.value)}
              placeholder="Color filter / style"
              className="rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReelModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0D9488] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Save Reel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
