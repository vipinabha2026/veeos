import React, { useState } from 'react';
import {
  RiGiftLine as Gift,
  RiAddLine as Plus,
  RiDeleteBin6Line as Trash2,
  RiCheckboxLine as CheckSquare,
  RiMoneyRupeeCircleLine as IndianRupee,
  RiCalendarLine as Calendar,
  RiSparklingLine as Sparkles,
} from 'react-icons/ri';
import { useCadence } from '../context/CadenceContext';
import type { BirthdayEvent } from '../types/cadence';

function playCelebrationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + idx * 0.08 + 0.28
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + 0.3);
    });
  } catch {
    // Ignore audio errors if blocked by browser
  }
}

export function BirthdaysEventsView() {
  const {
    state,
    addBirthdayEvent,
    updateBirthdayEvent,
    deleteBirthdayEvent,
    addTask,
    addTransaction,
  } = useCadence();

  const items = state.birthdaysEvents ?? [];
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [giftIdea, setGiftIdea] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [actualAmount, setActualAmount] = useState('');
  const [recurring, setRecurring] = useState(true);
  const [confettiId, setConfettiId] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return;
    addBirthdayEvent({
      name: name.trim(),
      date,
      recurring,
      giftIdea: giftIdea.trim() || undefined,
      budgetAmount: Math.max(0, Number(budgetAmount) || 0),
      actualAmount: actualAmount ? Math.max(0, Number(actualAmount)) : undefined,
      status: 'Idea',
    });
    setName('');
    setDate('');
    setGiftIdea('');
    setBudgetAmount('');
    setActualAmount('');
  };

  const handleStatusChange = (
    ev: BirthdayEvent,
    nextStatus: BirthdayEvent['status']
  ) => {
    let linkedTransactionId = ev.linkedTransactionId;
    const spendAmount = ev.actualAmount ?? ev.budgetAmount;
    if (nextStatus === 'Purchased') {
      playCelebrationChime();
      setConfettiId(ev.id);
      setTimeout(() => setConfettiId(null), 1600);
      if (spendAmount > 0 && !linkedTransactionId) {
        linkedTransactionId = `tx-bday-${ev.id}`;
        addTransaction({
          title: `Gift: ${ev.name}${ev.giftIdea ? ` (${ev.giftIdea})` : ''}`,
          date: new Date().toISOString().slice(0, 10),
          amount: spendAmount,
          type: 'Expense',
          bucket: 'Personal',
          recurring: false,
          category: 'Gifts & Events',
        });
      }
    }
    updateBirthdayEvent(ev.id, { status: nextStatus, linkedTransactionId });
  };

  const handleConvertToTask = (ev: BirthdayEvent) => {
    if (ev.linkedTaskId) return;
    const taskId = addTask({
      title: `Buy gift for ${ev.name}${ev.giftIdea ? `: ${ev.giftIdea}` : ''}`,
      projectId: 'inbox-unassigned',
      zone: 'Personal',
      projectTag: 'Birthdays & Events',
      energy: 'Quick & Easy' as any,
      priority: 'Medium',
      durationMinutes: 30,
      dueDate: ev.date,
      status: 'Todo',
    });
    updateBirthdayEvent(ev.id, { linkedTaskId: taskId });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Birthdays &amp; Events (Gift Planning)
              </h2>
              <p className="text-xs text-slate-500">
                Plan gifts, compare Budget vs Actual Price, and auto-sync purchases to Finance.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-7 gap-2.5">
          <input
            type="text"
            placeholder="Person / Event..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            required
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            required
          />
          <input
            type="text"
            placeholder="Gift idea..."
            value={giftIdea}
            onChange={(e) => setGiftIdea(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
          <input
            type="number"
            placeholder="Budget (₹)"
            value={budgetAmount}
            onChange={(e) => setBudgetAmount(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
          <input
            type="number"
            placeholder="Actual (₹)"
            value={actualAmount}
            onChange={(e) => setActualAmount(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
        <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={recurring}
            onChange={(e) => setRecurring(e.target.checked)}
          />
          Recurring yearly
        </label>
      </div>

      {/* Events List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
            No birthdays or events added yet. Add one above to start planning gifts.
          </div>
        ) : (
          items.map((ev) => (
            <div
              key={ev.id}
              className={`relative overflow-hidden rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                ev.status === 'Purchased'
                  ? 'border-emerald-200 bg-emerald-50/30'
                  : 'border-slate-200 bg-white'
              }`}
            >
              {confettiId === ev.id && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-emerald-500/10 animate-pulse">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-lg">
                    <Sparkles className="w-3.5 h-3.5" /> Gift Purchased! Synced to Finance
                  </span>
                </div>
              )}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {ev.name}
                    </h3>
                    {ev.recurring && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        Yearly
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {ev.date}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-slate-600">
                      Budget: <IndianRupee className="w-3 h-3" />
                      {ev.budgetAmount.toLocaleString('en-IN')}
                    </span>
                    <label className="inline-flex items-center gap-1 text-slate-700 font-medium">
                      Actual: ₹
                      <input
                        type="number"
                        value={ev.actualAmount ?? ''}
                        placeholder={String(ev.budgetAmount)}
                        onChange={(e) =>
                          updateBirthdayEvent(ev.id, {
                            actualAmount: e.target.value
                              ? Math.max(0, Number(e.target.value))
                              : undefined,
                          })
                        }
                        className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs tabular-nums"
                      />
                    </label>
                  </div>
                  {ev.giftIdea && (
                    <p className="text-xs text-slate-600 mt-1.5">
                      Gift: <span className="font-medium">{ev.giftIdea}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteBirthdayEvent(ev.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {(['Idea', 'Planned', 'Purchased'] as const).map((st) => {
                    const active = ev.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(ev, st)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all ${
                          active
                            ? st === 'Purchased'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : st === 'Planned'
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'bg-slate-900 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handleConvertToTask(ev)}
                  disabled={Boolean(ev.linkedTaskId)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:text-slate-400"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  {ev.linkedTaskId ? 'Task Created' : 'Convert to Task'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
