import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { formatMoney, type WishlistItem } from '../types/cadence';
import { Modal } from './Modal';

const CATEGORIES: ('All' | WishlistItem['category'])[] = [
  'All',
  'Travel',
  'Tech & Gear',
  'Home & Couple',
  'Lifestyle',
];

const CATEGORY_STYLES: Record<
  WishlistItem['category'],
  { bg: string; border: string; text: string }
> = {
  Travel: {
    bg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3]',
    text: 'text-[#9F1239]',
  },
  'Tech & Gear': {
    bg: 'bg-[#EFF6FF]',
    border: 'border-[#BFDBFE]',
    text: 'text-[#1E40AF]',
  },
  'Home & Couple': {
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    text: 'text-[#065F46]',
  },
  Lifestyle: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    text: 'text-[#92400E]',
  },
};

export function WishlistView() {
  const { state, addWishlistItem, updateWishlistItem, deleteWishlistItem } =
    useCadence();

  const [filter, setFilter] = useState<'All' | WishlistItem['category']>('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<WishlistItem['category']>('Tech & Gear');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [priority, setPriority] = useState<WishlistItem['priority']>('High');
  const [note, setNote] = useState('');

  const filtered = useMemo(
    () =>
      state.wishlist.filter((w) =>
        filter === 'All' ? true : w.category === filter
      ),
    [state.wishlist, filter]
  );

  const totalTarget = useMemo(
    () =>
      state.wishlist
        .filter((w) => !w.purchased)
        .reduce((s, w) => s + w.targetAmount, 0),
    [state.wishlist]
  );

  const totalSaved = useMemo(
    () =>
      state.wishlist
        .filter((w) => !w.purchased)
        .reduce((s, w) => s + w.savedAmount, 0),
    [state.wishlist]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addWishlistItem({
      title,
      category,
      targetAmount: Number(targetAmount) || 0,
      savedAmount: Number(savedAmount) || 0,
      priority,
      note: note.trim() || 'Wishlist goal',
      purchased: false,
    });
    setTitle('');
    setTargetAmount('');
    setSavedAmount('');
    setNote('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Wishlist & Bucket List
          </h1>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Save intentionally for gear, travel experiences, and home upgrades
            without impulse spending.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-[12px] font-medium text-[#92400E] tabular-nums">
            Saved {formatMoney(totalSaved, state.currency)} /{' '}
            {formatMoney(totalTarget, state.currency)}
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-lg bg-[#D97706] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#B45309]"
          >
            + Add Wishlist Item
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
              filter === cat
                ? 'bg-[#0F172A] text-white'
                : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Wishlist Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((item) => {
          const pct = Math.min(
            100,
            Math.round(
              (item.savedAmount / Math.max(1, item.targetAmount)) * 100
            )
          );
          const badge = CATEGORY_STYLES[item.category];

          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-xl border p-5 transition-all ${
                item.purchased
                  ? 'border-[#E2E8F0] bg-[#F8FAFC] opacity-75'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.bg} ${badge.border} ${badge.text}`}
                    >
                      {item.category}
                    </span>
                    <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-medium text-[#475569]">
                      {item.priority} Priority
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateWishlistItem(item.id, {
                        purchased: !item.purchased,
                      })
                    }
                    className={`rounded-md border px-2.5 py-0.5 text-[11px] font-medium ${
                      item.purchased
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.purchased ? 'Acquired' : 'Mark Acquired'}
                  </button>
                </div>

                <h2
                  className={`mt-3 text-[15px] font-semibold ${
                    item.purchased
                      ? 'text-[#64748B] line-through'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {item.title}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#64748B]">{item.note}</p>
              </div>

              <div className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-3">
                <div className="flex items-center justify-between text-[12px] tabular-nums">
                  <span className="text-[#475569]">
                    Saved:{' '}
                    <input
                      type="number"
                      min={0}
                      max={item.targetAmount}
                      aria-label={`Saved amount for ${item.title}`}
                      value={Math.min(item.targetAmount, item.savedAmount)}
                      onChange={(e) =>
                        updateWishlistItem(item.id, {
                          savedAmount: Math.min(
                            item.targetAmount,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="w-24 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-semibold text-[#0F172A]"
                    />{' '}
                    / {formatMoney(item.targetAmount, state.currency)}
                  </span>
                  <span className="font-semibold text-[#D97706]">{pct}%</span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#FEF3C7]">
                  <div
                    className="h-full rounded-full bg-[#F59E0B] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => deleteWishlistItem(item.id)}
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

      {/* Add Wishlist Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Wishlist Item"
        subtitle="Track target cost and savings progress"
        accentColor="#D97706"
      >
        <form onSubmit={handleAdd} className="space-y-4">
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
              placeholder="e.g. Bose QC Ultra or Europe Rail Pass"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as WishlistItem['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="Tech & Gear">Tech & Gear</option>
                <option value="Travel">Travel</option>
                <option value="Home & Couple">Home & Couple</option>
                <option value="Lifestyle">Lifestyle</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as WishlistItem['priority'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Cost
              </label>
              <input
                type="number"
                min={0}
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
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
                value={savedAmount}
                onChange={(e) => setSavedAmount(e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note or link..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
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
              className="rounded-lg bg-[#D97706] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#B45309]"
            >
              Save Wishlist Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
