import { useState } from 'react';
import {
  RiAddLine as Plus,
  RiDeleteBin6Line as Trash2,
  RiCheckboxCircleLine as CheckCircle2,
  RiErrorWarningLine as AlertCircle,
  RiWallet3Line,
} from 'react-icons/ri';
import { useCadence } from '../context/CadenceContext';
import type { DynamicWallet } from '../types/cadence';

const DEFAULT_WALLETS: DynamicWallet[] = [
  { id: 'w-ops', name: 'Operations / Bills', percentage: 50, color: '#2563EB' },
  { id: 'w-inv', name: 'Investments', percentage: 30, color: '#10B981' },
  { id: 'w-per', name: 'Personal & Travel', percentage: 20, color: '#F59E0B' },
];

export function DynamicWalletBuilder() {
  const { state, updateWallets } = useCadence();
  const wallets =
    state.wallets && state.wallets.length > 0 ? state.wallets : DEFAULT_WALLETS;
  const poolIncome =
    (state.householdIncome.viewScope === 'combined'
      ? state.householdIncome.primarySalary + state.householdIncome.partnerSalary
      : state.householdIncome.primarySalary) +
    state.walletConfig.startupVariableIncome;
  const [customIncome, setCustomIncome] = useState<number | null>(null);
  const sampleIncome = customIncome ?? (poolIncome > 0 ? poolIncome : 94000);

  const totalPct = wallets.reduce((sum, w) => sum + (Number(w.percentage) || 0), 0);
  const diff = 100 - totalPct;

  const handleAddWallet = () => {
    const next: DynamicWallet = {
      id: `w-${Date.now()}`,
      name: `Bucket ${wallets.length + 1}`,
      percentage: Math.max(0, diff),
      color: '#4F46E5',
    };
    updateWallets([...wallets, next]);
  };

  const handleUpdate = (id: string, patch: Partial<DynamicWallet>) => {
    updateWallets(wallets.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const handleDelete = (id: string) => {
    if (wallets.length <= 1) return;
    updateWallets(wallets.filter((w) => w.id !== id));
  };

  // Build conic-gradient stops for the donut chart
  let acc = 0;
  const gradientStops = wallets.map((w) => {
    const pct = Math.max(0, Number(w.percentage) || 0);
    const start = acc;
    acc += pct;
    return `${w.color} ${start}% ${acc}%`;
  });
  if (acc < 100) {
    gradientStops.push(`#E2E8F0 ${acc}% 100%`);
  }
  const donutBg = `conic-gradient(${gradientStops.join(', ')})`;

  const allocatedAmount = Math.round((sampleIncome * totalPct) / 100);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Dynamic Wallet &amp; Bucket Allocation
          </h3>
          <p className="text-xs text-slate-500">
            Add, rename, or remove any number of wallets. Percentages must total 100%.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              totalPct === 100
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {totalPct === 100 ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
            Total: {totalPct}%
            {diff > 0 && ` (${diff}% left)`}
            {diff < 0 && ` (${Math.abs(diff)}% over)`}
          </span>
          <button
            type="button"
            onClick={handleAddWallet}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" /> Add Wallet
          </button>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left 2 Columns: Split Income + Wallet Rows */}
        <div className="lg:col-span-2 space-y-3">
          {/* Split Income + Segmented Bar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-slate-600">
                Split Income (₹)
              </label>
              <input
                type="number"
                value={sampleIncome}
                onChange={(e) => setCustomIncome(Math.max(0, Number(e.target.value)))}
                className="w-36 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-base font-bold tabular-nums text-slate-900"
              />
              {customIncome !== null && (
                <button
                  type="button"
                  onClick={() => setCustomIncome(null)}
                  className="text-[11px] font-medium text-indigo-600 hover:underline"
                >
                  Reset to Pool (₹{poolIncome.toLocaleString('en-IN')})
                </button>
              )}
            </div>

            {/* Segmented Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 flex">
              {wallets.map((w) => (
                <div
                  key={w.id}
                  style={{
                    width: `${Math.max(0, Number(w.percentage) || 0)}%`,
                    backgroundColor: w.color,
                  }}
                  className="h-full transition-all duration-200"
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              {wallets.map((w) => (
                <span key={w.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: w.color }}
                  />
                  {w.name} ({w.percentage}%)
                </span>
              ))}
            </div>
          </div>

          {/* Wallet Rows */}
          {wallets.map((w) => {
            const splitAmount = Math.round(
              (sampleIncome * (Number(w.percentage) || 0)) / 100
            );
            const spent = state.transactions
              .filter(
                (tx) =>
                  tx.type === 'Expense' &&
                  (tx.title?.includes(`(${w.name})`) || tx.category === w.name)
              )
              .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
            const remaining = splitAmount - spent;

            return (
              <div
                key={w.id}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white shadow-2xs"
                    style={{ backgroundColor: w.color }}
                    title="Change color"
                  >
                    <RiWallet3Line className="h-4 w-4" />
                    <input
                      type="color"
                      value={w.color}
                      onChange={(e) => handleUpdate(w.id, { color: e.target.value })}
                      className="sr-only"
                    />
                  </label>

                  <input
                    type="text"
                    value={w.name}
                    onChange={(e) => handleUpdate(w.id, { name: e.target.value })}
                    className="min-w-[130px] flex-1 rounded-lg border border-transparent px-2 py-1 text-xs font-semibold text-slate-900 hover:border-slate-200 focus:border-slate-300 focus:outline-none"
                  />

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={w.percentage}
                    onChange={(e) =>
                      handleUpdate(w.id, { percentage: Number(e.target.value) })
                    }
                    className="w-24 sm:w-32 accent-slate-800 cursor-pointer"
                  />

                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={w.percentage}
                      onChange={(e) =>
                        handleUpdate(w.id, {
                          percentage: Math.max(0, Math.min(100, Number(e.target.value))),
                        })
                      }
                      className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold tabular-nums text-right text-slate-900"
                    />
                    <span className="text-xs text-slate-500">%</span>
                  </div>

                  <span className="w-24 text-right text-sm font-bold tabular-nums text-slate-900">
                    ₹{splitAmount.toLocaleString('en-IN')}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDelete(w.id)}
                    disabled={wallets.length <= 1}
                    className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                    title="Remove wallet"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {spent > 0 && (
                  <div className="flex items-center gap-2 pl-11">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                        remaining < 0
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      Spent: ₹{spent.toLocaleString('en-IN')} ·{' '}
                      {remaining < 0
                        ? `Over by ₹${Math.abs(remaining).toLocaleString('en-IN')}`
                        : `Left: ₹${remaining.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Column: Allocation Summary Donut */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div>
            <h4 className="text-xs font-semibold text-slate-900">
              Allocation Summary
            </h4>
            <p className="text-[11px] text-slate-500">
              Current distribution of ₹{sampleIncome.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="flex justify-center py-2">
            <div
              className="relative flex h-40 w-40 items-center justify-center rounded-full"
              style={{ background: donutBg }}
            >
              <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white shadow-inner">
                <span className="text-sm font-bold tabular-nums text-slate-900">
                  ₹{sampleIncome.toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-slate-500">Total Budget</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
            {wallets.map((w) => {
              const amt = Math.round((sampleIncome * (Number(w.percentage) || 0)) / 100);
              return (
                <div key={w.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: w.color }}
                    />
                    <span className="truncate">{w.name}</span>
                  </span>
                  <span className="tabular-nums text-slate-500 shrink-0">
                    {w.percentage}% ·{' '}
                    <strong className="text-slate-900">
                      ₹{amt.toLocaleString('en-IN')}
                    </strong>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-slate-100 pt-2.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Available</span>
              <span className="font-semibold tabular-nums text-slate-900">
                ₹{sampleIncome.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Allocated</span>
              <span className="font-semibold tabular-nums text-slate-900">
                ₹{allocatedAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
