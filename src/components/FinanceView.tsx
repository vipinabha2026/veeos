import { AnimatePresence, motion } from 'framer-motion';
import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  RiPencilLine,
  RiDeleteBin6Line,
  RiWallet3Line,
  RiBankCardLine,
  RiSafe2Line,
  RiLineChartLine,
} from 'react-icons/ri';
import { DynamicWalletBuilder } from './DynamicWalletBuilder';
import {
  ASSET_CLASSES,
  formatMoney,
  type AssetClass,
  type FinanceBucket,
  type RecurringBill,
} from '../types/cadence';
import { CircularProgress } from './CircularProgress';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { BrandLogo } from './BrandLogo';
import { FinanceImportExportModal } from './FinanceImportExportModal';
import { ImportLogsModal } from './ImportLogsModal';
import { Modal } from './Modal';

export function FinanceView({
  onOpenIncomeSettings,
}: {
  onOpenIncomeSettings?: () => void;
}) {
  const {
    state,
    addTransaction,
    deleteTransaction,
    updateWalletConfig,
    updateHouseholdIncome,
    executeStandingInstruction,
    executeAllStandingInstructions,
    updateReserveGoal,
    updateBankAccountBalance,
    updateBankAccount,
    addBankAccount,
    deleteBankAccount,
    addCreditCard,
    updateCreditCardSpend,
    settleCreditCardInternal,
    deleteCreditCard,
    completeMonthlyRitual,
    addInvestment,
    updateInvestmentValue,
    deleteInvestment,
    addBill,
    toggleBillPaid,
    deleteBill,
    contributeToTripJar,
  } = useCadence();

  const isPartner = state.partnerMode;

  const [ritualOpen, setRitualOpen] = useState(false);
  const [financeTab, setFinanceTab] = useState<
    'overview' | 'accounts' | 'savings' | 'investments' | 'command'
  >('overview');
  const [ritualStep, setRitualStep] = useState(1);
  const [ritualInflowsVerified, setRitualInflowsVerified] = useState(false);
  const [ritualDoneToast, setRitualDoneToast] = useState(false);

  const [txFilter, setTxFilter] = useState<'All' | 'Income' | 'Expense'>('All');
  const [bucketFilter, setBucketFilter] = useState<'All' | FinanceBucket>('All');
  const [txDateFilter, setTxDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);
  const [showInternalTransfers, setShowInternalTransfers] = useState(false);
  const [bankMapperOpen, setBankMapperOpen] = useState(true);
  const [bankAddOpen, setBankAddOpen] = useState(false);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankDraftLabel, setBankDraftLabel] = useState('');
  const [bankDraftName, setBankDraftName] = useState('');
  const [bankDraftRole, setBankDraftRole] = useState('');
  const [newBankLabel, setNewBankLabel] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newBankRole, setNewBankRole] = useState('Salary / Primary Hub');
  const [newBankUpi, setNewBankUpi] = useState<'Active' | 'Disabled / Vaulted'>('Active');
  const [newBankIn, setNewBankIn] = useState('');
  const [newBankOut, setNewBankOut] = useState('');
  const [newBankBalance, setNewBankBalance] = useState('');
  const [importLogsOpen, setImportLogsOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [ccFormOpen, setCcFormOpen] = useState(false);
  const [ccName, setCcName] = useState('');
  const [ccSpend, setCcSpend] = useState('');
  const [ccStmtDay, setCcStmtDay] = useState('15');
  const [ccDueDay, setCcDueDay] = useState('5');
  const [salaryDoneToast, setSalaryDoneToast] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [billModalOpen, setBillModalOpen] = useState(false);

  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('15');
  const [billCategory, setBillCategory] =
    useState<RecurringBill['category']>('Credit Card');
  const [billAutopay, setBillAutopay] = useState(false);

  const [txTitle, setTxTitle] = useState('');
  const [txType, setTxType] = useState<'Income' | 'Expense'>('Expense');
  const [txCategory, setTxCategory] = useState('Living & Family');
  const [txAmount, setTxAmount] = useState('');

  const [invName, setInvName] = useState('');
  const [invClass, setInvClass] = useState<AssetClass>('Equity / Index');
  const [invInvested, setInvInvested] = useState('');
  const [invCurrent, setInvCurrent] = useState('');
  const [invNotes, setInvNotes] = useState('');

  const monthlyIncome = useMemo(
    () =>
      state.transactions
        .filter((t) => t.type === 'Income' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0),
    [state.transactions]
  );

  const monthlyExpense = useMemo(
    () =>
      state.transactions
        .filter((t) => t.type === 'Expense' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0),
    [state.transactions]
  );

  const internalTransferCount = useMemo(
    () => state.transactions.filter((t) => t.isInternalTransfer).length,
    [state.transactions]
  );

  const netSurplus = monthlyIncome - monthlyExpense;

  const filteredTx = useMemo(
    () =>
      state.transactions.filter((t) => {
        if (!showInternalTransfers && t.isInternalTransfer) return false;
        if (isPartner && t.bucket !== 'Joint') return false;
        if (txFilter !== 'All' && t.type !== txFilter) return false;
        if (bucketFilter !== 'All' && t.bucket !== bucketFilter) return false;
        if (!isDateInRange(t.date, txDateFilter)) return false;
        return true;
      }),
    [
      state.transactions,
      txFilter,
      bucketFilter,
      txDateFilter,
      isPartner,
      showInternalTransfers,
    ]
  );

  const bucketTotals = useMemo(() => {
    const calc = (b: FinanceBucket) => {
      const inc = state.transactions
        .filter((t) => t.bucket === b && t.type === 'Income' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0);
      const exp = state.transactions
        .filter((t) => t.bucket === b && t.type === 'Expense' && !t.isInternalTransfer)
        .reduce((s, t) => s + t.amount, 0);
      return { inc, exp, net: inc - exp };
    };
    return {
      Personal: calc('Personal'),
      Joint: calc('Joint'),
      Startup: calc('Startup'),
    };
  }, [state.transactions]);

  const combinedBaseSalary =
    state.householdIncome.primarySalary + state.householdIncome.partnerSalary;
  const activeScopeBase =
    state.householdIncome.viewScope === 'combined'
      ? combinedBaseSalary
      : state.householdIncome.primarySalary;
  const totalConfiguredIncome =
    activeScopeBase + state.walletConfig.startupVariableIncome;

  const executedSiCount = useMemo(
    () => state.standingInstructions.filter((s) => s.executedThisMonth).length,
    [state.standingInstructions]
  );
  const totalSiAmount = useMemo(
    () => state.standingInstructions.reduce((sum, s) => sum + s.amount, 0),
    [state.standingInstructions]
  );

  const emergencyGoal =
    state.reserveGoals.find((r) => r.key === 'emergency') ??
    state.reserveGoals[0];
  const babyGoal =
    state.reserveGoals.find((r) => r.key === 'baby') ?? state.reserveGoals[1];

  const totalBankBalance = useMemo(
    () => state.bankAccounts.reduce((sum, b) => sum + b.balance, 0),
    [state.bankAccounts]
  );

  const totalUnbilledCcSpend = useMemo(
    () => state.creditCards.reduce((sum, cc) => sum + cc.unbilledSpend, 0),
    [state.creditCards]
  );
  const householdBankBalance = useMemo(
    () =>
      state.bankAccounts.find(
        (b) => b.id === 'bank-3' || b.label.toLowerCase().includes('household')
      )?.balance ?? 0,
    [state.bankAccounts]
  );

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ccName.trim()) return;
    addCreditCard({
      cardName: ccName,
      unbilledSpend: Number(ccSpend) || 0,
      statementDay: Number(ccStmtDay) || 15,
      dueDay: Number(ccDueDay) || 5,
      autoPaySource: 'Household Account',
    });
    setCcName('');
    setCcSpend('');
    setCcFormOpen(false);
  };

  const formatTargetMonth = (remaining: number, monthlySip: number): string => {
    if (remaining <= 0) return 'Target Funded';
    if (monthlySip <= 0) return 'Set monthly savings';
    const months = Math.ceil(remaining / monthlySip);
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
    return `${label} (${months} mo${months === 1 ? '' : 's'})`;
  };

  const targetAllocations = {
    Personal: Math.round(
      (totalConfiguredIncome * state.walletConfig.personalPct) / 100
    ),
    Joint: Math.round(
      (totalConfiguredIncome * state.walletConfig.jointPct) / 100
    ),
    Startup: Math.round(
      (totalConfiguredIncome * state.walletConfig.startupPct) / 100
    ),
  };

  const handleRunMonthlyAllocations = () => {
    const today = new Date().toISOString().slice(0, 10);
    addTransaction({
      title: 'Monthly Personal & Family Allocation',
      type: 'Expense',
      bucket: 'Personal',
      category: 'Family Support',
      amount: targetAllocations.Personal,
      date: today,
      recurring: true,
    });
    addTransaction({
      title: 'Joint Savings & Plot Fund',
      type: 'Expense',
      bucket: 'Joint',
      category: 'Home Construction',
      amount: targetAllocations.Joint,
      date: today,
      recurring: true,
    });
    setSalaryDoneToast(true);
    window.setTimeout(() => setSalaryDoneToast(false), 3500);
  };

  const totalInvested = useMemo(
    () => state.investments.reduce((s, i) => s + i.investedAmount, 0),
    [state.investments]
  );

  const totalPortfolio = useMemo(
    () => state.investments.reduce((s, i) => s + i.currentValue, 0),
    [state.investments]
  );

  const totalOwnedAssetsValue = useMemo(
    () =>
      state.ownedAssets.reduce(
        (s, a) => s + (a.valuation * a.ownershipPct) / 100,
        0
      ),
    [state.ownedAssets]
  );

  const totalNetWorth = totalPortfolio + totalOwnedAssetsValue;

  const totalGain = totalPortfolio - totalInvested;
  const totalGainPct =
    totalInvested > 0 ? ((totalGain / totalInvested) * 100).toFixed(1) : '0.0';

  const handleAddTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(txAmount);
    if (!txTitle.trim() || !amountNum || amountNum <= 0) return;
    addTransaction({
      title: txTitle,
      type: txType,
      category: txCategory,
      amount: amountNum,
      date: new Date().toISOString().slice(0, 10),
      recurring: true,
    });
    setTxTitle('');
    setTxAmount('');
    setTxModalOpen(false);
  };

  const handleAddInvestment = (e: React.FormEvent) => {
    e.preventDefault();
    const invested = Number(invInvested) || 0;
    const current = Number(invCurrent) || invested;
    if (!invName.trim()) return;
    addInvestment({
      name: invName,
      assetClass: invClass,
      investedAmount: invested,
      currentValue: current,
      notes: invNotes.trim() || undefined,
    });
    setInvName('');
    setInvInvested('');
    setInvCurrent('');
    setInvNotes('');
    setInvModalOpen(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#18191B]">
              Finances &amp; Cashflow
            </h1>
            {state.lastMonthlyRitualAt && (
              <span className="rounded-full border border-[#A7F3D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-medium text-[#15803D] tabular-nums">
                Last Check-In: {new Date(state.lastMonthlyRitualAt).toLocaleDateString()}
              </span>
            )}
            {ritualDoneToast && (
              <span className="rounded-full border border-[#A7F3D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-medium text-[#15803D]">
                Monthly Check-In Completed
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-[#6C6E68]">
            Track salaries, daily/weekly expenses, project funding, bank accounts, and investments.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setRitualStep(1);
              setRitualOpen(true);
            }}
            className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
          >
            Monthly Money Check-In
          </button>
          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="rounded-full border border-[#E5E7E0] bg-white px-4 py-1.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
          >
            + Log Transaction
          </button>
          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            className="rounded-full border border-[#E5E7E0] bg-white px-4 py-1.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
          >
            Import / Export
          </button>
          {!isPartner && (
            <button
              type="button"
              onClick={() => setInvModalOpen(true)}
              className="rounded-full border border-[#E5E7E0] bg-white px-4 py-1.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
            >
              + Add Investment
            </button>
          )}
          <button
            type="button"
            onClick={() => setBillModalOpen(true)}
            className="rounded-full border border-[#E5E7E0] bg-white px-4 py-1.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
          >
            + Add Bill / Investment
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <RiWallet3Line className="h-4 w-4" />
          </div>
          <div className="text-[11.5px] font-medium text-[#6C6E68]">
            {isPartner ? 'Joint / Shared Inflow' : 'Monthly Income'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#18191B] tabular-nums">
            {isPartner ? '••••••' : formatMoney(monthlyIncome, state.currency)}
          </div>
        </div>

        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <RiBankCardLine className="h-4 w-4" />
          </div>
          <div className="text-[11.5px] font-medium text-[#6C6E68]">
            {isPartner ? 'Joint Outflow & Savings' : 'Monthly Expenses & Savings'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#18191B] tabular-nums">
            {isPartner
              ? formatMoney(bucketTotals.Joint.exp, state.currency)
              : formatMoney(monthlyExpense, state.currency)}
          </div>
          {!isPartner && monthlyIncome > 0 && (
            <div className="mt-2.5 space-y-1">
              <div className="text-[10.5px] text-[#6C6E68] tabular-nums">
                {Math.min(100, Math.round((monthlyExpense / monthlyIncome) * 100))}% of income allocated
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((monthlyExpense / monthlyIncome) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <RiSafe2Line className="h-4 w-4" />
          </div>
          <div className="text-[11.5px] font-medium text-[#6C6E68]">
            {isPartner ? 'Travel Jar Saved' : 'Net Monthly Surplus'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#15803D] tabular-nums">
            {isPartner
              ? formatMoney(
                  state.trips.reduce((s, t) => s + t.saved, 0),
                  state.currency
                )
              : formatMoney(netSurplus, state.currency)}
          </div>
        </div>

        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <RiLineChartLine className="h-4 w-4" />
          </div>
          <div className="text-[11.5px] font-medium text-[#6C6E68]">
            Investment Portfolio
          </div>
          <div className="mt-1 text-xl font-semibold text-[#18191B] tabular-nums">
            {formatMoney(totalPortfolio, state.currency)}
          </div>
          <div className="mt-2 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#15803D] tabular-nums">
            {totalGain >= 0 ? '▲ +' : ''}
            {formatMoney(totalGain, state.currency)} ({totalGainPct}%)
          </div>
        </div>
      </div>

      {/* Clean Horizontal Sub-Tabs (Keeps Finances Clutter-Free) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7E0] bg-[#F3F4EE] p-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'overview', label: `Overview & Expenses (${filteredTx.length})` },
            {
              id: 'accounts',
              label: `Bank Accounts & Cards (${state.bankAccounts.length})`,
            },
            { id: 'savings', label: 'Savings, Reserves & Bills' },
            {
              id: 'investments',
              label: `Investments (${state.investments.length})`,
            },
          ] as const
        ).map((tab) => {
          const active = financeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFinanceTab(tab.id)}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-all ${
                active
                  ? 'bg-white text-[#18191B] ring-1 ring-[#E5E7E0]'
                  : 'text-[#6C6E68] hover:text-[#18191B]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
        </div>
        <div className="flex items-center gap-1.5 pr-1">
          <input
            type="month"
            aria-label="Filter by month"
            value={txDateFilter.from ? txDateFilter.from.slice(0, 7) : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                setTxDateFilter(DEFAULT_DATE_RANGE);
              } else {
                setTxDateFilter({
                  preset: 'custom',
                  from: `${val}-01`,
                  to: `${val}-31`,
                });
              }
            }}
            className="rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#18191B]"
          />
          {txDateFilter.from && (
            <button
              type="button"
              onClick={() => setTxDateFilter(DEFAULT_DATE_RANGE)}
              className="rounded-xl bg-white px-2.5 py-1 text-[11px] font-medium text-[#6C6E68] ring-1 ring-[#E5E7E0] hover:text-[#18191B]"
            >
              All
            </button>
          )}
        </div>
      </div>

      {/* Combined Household Salary Router & Standing Instructions */}
      {financeTab === 'overview' && (
      <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAECE5] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                Monthly Income Split &amp; Transfers
              </h2>
              <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-medium text-[#374151] tabular-nums">
                {executedSiCount} / {state.standingInstructions.length} Done
              </span>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-medium text-indigo-700">
                1st of the Month
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{
                  width: `${
                    state.standingInstructions.length > 0
                      ? Math.round((executedSiCount / state.standingInstructions.length) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
            <p className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
              {isPartner
                ? `Combined Household Base (${formatMoney(combinedBaseSalary, state.currency)}) + Joint Savings Plan`
                : `${formatMoney(state.householdIncome.primarySalary, state.currency)} Primary + ${formatMoney(state.householdIncome.partnerSalary, state.currency)} Partner = ${formatMoney(combinedBaseSalary, state.currency)} Base + ${formatMoney(state.walletConfig.startupVariableIncome, state.currency)} Side Income`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Cashflow Scope"
              className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-0.5"
            >
              {(
                [
                  { id: 'combined', label: 'Combined Household' },
                  { id: 'individual', label: 'Only My Income' },
                ] as const
              ).map((opt) => {
                const active = state.householdIncome.viewScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateHouseholdIncome({ viewScope: opt.id })}
                    className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[#111827] text-white'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={executeAllStandingInstructions}
              disabled={executedSiCount === state.standingInstructions.length}
              className={`rounded-lg px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                executedSiCount === state.standingInstructions.length
                  ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'bg-[#059669] text-white hover:bg-[#047857]'
              }`}
            >
              {executedSiCount === state.standingInstructions.length
                ? `All Transfers Done (${executedSiCount}/${state.standingInstructions.length})`
                : 'Mark All 1st-of-Month Transfers Done'}
            </button>
          </div>
        </div>

        {/* Income Pool Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3">
            <label className="block text-[11px] font-medium text-[#6B7280]">
              Primary Salary
            </label>
            {isPartner ? (
              <div className="mt-1 text-[14px] font-semibold text-[#111827] tabular-nums">
                ••••••
              </div>
            ) : (
              <input
                type="number"
                min={0}
                step={1000}
                value={state.householdIncome.primarySalary}
                onChange={(e) =>
                  updateHouseholdIncome({
                    primarySalary: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                aria-label="Primary Salary"
                className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[13.5px] font-semibold text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
              />
            )}
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3">
            <label className="block text-[11px] font-medium text-[#6B7280]">
              Partner Salary
            </label>
            {state.householdIncome.viewScope === 'individual' && !isPartner ? (
              <div className="mt-1 text-[13.5px] font-medium text-[#9CA3AF] tabular-nums">
                Excluded (Individual)
              </div>
            ) : (
              <input
                type="number"
                min={0}
                step={1000}
                value={state.householdIncome.partnerSalary}
                onChange={(e) =>
                  updateHouseholdIncome({
                    partnerSalary: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                aria-label="Partner Salary"
                className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[13.5px] font-semibold text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
              />
            )}
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3">
            <label className="block text-[11px] font-medium text-[#6B7280]">
              Side Project Income
            </label>
            {isPartner ? (
              <div className="mt-1.5 text-[14.5px] font-semibold text-[#0D9488] tabular-nums">
                ••••••
              </div>
            ) : (
              <input
                type="number"
                min={0}
                step={1000}
                value={state.walletConfig.startupVariableIncome}
                onChange={(e) =>
                  updateWalletConfig({
                    startupVariableIncome: Math.max(
                      0,
                      Number(e.target.value) || 0
                    ),
                  })
                }
                aria-label="Side Project Income"
                className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[13.5px] font-semibold text-[#0D9488] tabular-nums focus:border-[#059669] focus:outline-none"
              />
            )}
          </div>

          <div className="rounded-lg border border-[#D1FAE5] bg-[#ECFDF5]/60 p-3">
            <div className="text-[11px] font-medium text-[#065F46]">
              {state.householdIncome.viewScope === 'combined'
                ? 'Total Household Pool'
                : 'Individual Cashflow Pool'}
            </div>
            <div className="mt-1.5 text-[15px] font-semibold text-[#111827] tabular-nums">
              {isPartner
                ? formatMoney(combinedBaseSalary, state.currency)
                : formatMoney(totalConfiguredIncome, state.currency)}
            </div>
          </div>
        </div>

        {/* 6 Standing Instruction Rules Checklist */}
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6B7280]">
            <span>
              1st-of-Month Transfer Checklist (saved as bank transfers so daily spending stays accurate)
            </span>
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-[#111827] tabular-nums">
                Total Moving: {formatMoney(totalSiAmount, state.currency)} / mo
              </span>
              {!isPartner && onOpenIncomeSettings && (
                <button
                  type="button"
                  onClick={onOpenIncomeSettings}
                  className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-white"
                >
                  Edit Amounts in Settings
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
            {state.standingInstructions
              .filter(
                (si) =>
                  !isPartner ||
                  si.bucket === 'Joint' ||
                  si.kind === 'reserve' ||
                  si.kind === 'family' ||
                  si.kind === 'bills' ||
                  si.kind === 'travel'
              )
              .map((si) => (
                <div
                  key={si.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    si.executedThisMonth ? 'bg-[#FAFAFA]' : 'bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => executeStandingInstruction(si.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        si.executedThisMonth
                          ? 'border-[#059669] bg-[#059669]'
                          : 'border-[#D1D5DB] bg-white'
                      }`}
                    >
                      {si.executedThisMonth && (
                        <span className="block h-1.5 w-2.5 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                      )}
                    </span>
                    <span className="text-[11px] font-medium text-[#9CA3AF] tabular-nums">
                      0{si.step}
                    </span>
                    <BrandLogo
                      name={si.targetAccount}
                      kind="bank"
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div
                        className={`truncate text-[13px] font-medium ${
                          si.executedThisMonth
                            ? 'text-[#6B7280] line-through'
                            : 'text-[#111827]'
                        }`}
                      >
                        {si.title}
                      </div>
                      <div className="truncate text-[11.5px] text-[#6B7280]">
                        To: {si.targetAccount} · Wallet: {si.bucket}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-semibold text-[#111827] tabular-nums">
                      {formatMoney(si.amount, state.currency)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                        si.executedThisMonth
                          ? 'bg-[#ECFDF5] text-[#065F46]'
                          : 'border border-[#E5E7EB] bg-white text-[#6B7280]'
                      }`}
                    >
                      {si.executedThisMonth ? 'Logged' : 'Pending'}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </section>
      )}

      {/* Three-Bucket Architecture Overview + 1st-of-Month Allocation */}
      {financeTab === 'savings' && (
      <div className="space-y-4">
        <DynamicWalletBuilder />
        {false && (
        <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
            Simple 3-Wallet Money Manager
          </h2>
          <button
            type="button"
            onClick={handleRunMonthlyAllocations}
            className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[12px] font-medium text-[#065F46] hover:bg-[#D1FAE5]"
          >
            {salaryDoneToast
              ? 'Split Completed!'
              : '1st-of-Month Salary Split (1 Tap)'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(
            [
              {
                key: 'Personal',
                title: 'Wallet 1: Personal & Family',
                desc: 'Office salary, monthly family support & personal bills',
                dotColor: '#2563EB',
              },
              {
                key: 'Joint',
                title: 'Wallet 2: Joint Savings (You & Wife)',
                desc: 'Shared savings, monthly investments, plot & travel jars',
                dotColor: '#6D28D9',
              },
              {
                key: 'Startup',
                title: 'Wallet 3: Business Money',
                desc: 'Project income, ad spend, software & tax savings',
                dotColor: '#0D9488',
              },
            ] as const
          ).map((b) => {
            const totals = bucketTotals[b.key];
            const maskedWallet = isPartner && b.key !== 'Joint';
            const pct =
              b.key === 'Personal'
                ? state.walletConfig.personalPct
                : b.key === 'Joint'
                  ? state.walletConfig.jointPct
                  : state.walletConfig.startupPct;
            const targetAmt = targetAllocations[b.key];
            return (
              <button
                key={b.key}
                type="button"
                onClick={() =>
                  setBucketFilter(bucketFilter === b.key ? 'All' : b.key)
                }
                className={`rounded-[20px] border bg-white p-5 text-left transition-all ${
                  bucketFilter === b.key
                    ? 'border-[#18191B] ring-1 ring-[#18191B]'
                    : 'border-[#E5E7E0] hover:bg-[#FAFBF8]'
                } ${maskedWallet ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#18191B]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: b.dotColor }}
                    />
                    <span>{b.title}</span>
                  </div>
                  <span className="rounded-full bg-[#F3F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#18191B] tabular-nums">
                    {pct}%
                  </span>
                </div>
                <div className="mt-1 text-[11.5px] text-[#6C6E68]">
                  {maskedWallet
                    ? 'Hidden in Shared View (Private)'
                    : b.desc}
                </div>
                <div className="mt-2.5 text-[11.5px] font-medium text-[#18191B] tabular-nums">
                  Target:{' '}
                  {maskedWallet
                    ? '••••••'
                    : `${formatMoney(targetAmt, state.currency)} / mo`}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between text-[12px] tabular-nums">
                  <span className="font-medium text-[#15803D]">
                    In:{' '}
                    {maskedWallet
                      ? '••••'
                      : formatMoney(totals.inc, state.currency)}
                  </span>
                  <span className="text-[#6C6E68]">
                    Out:{' '}
                    {maskedWallet
                      ? '••••'
                      : formatMoney(totals.exp, state.currency)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        </>
        )}
      </div>
      )}

      {/* Reserve-First Priority Guardrail & Savings Jars */}
      {financeTab === 'savings' && (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
              Safety Savings Check &amp; Goal Jars
            </h2>
            {(() => {
              const ePct = emergencyGoal
                ? Math.round(
                    (emergencyGoal.currentBalance /
                      Math.max(1, emergencyGoal.targetAmount)) *
                      100
                  )
                : 0;
              const reserveOnTrack =
                emergencyGoal &&
                babyGoal &&
                emergencyGoal.monthlyContribution >= 12000 &&
                babyGoal.monthlyContribution >= 10000;
              const fullyFunded =
                emergencyGoal &&
                emergencyGoal.currentBalance >= emergencyGoal.targetAmount;

              if (fullyFunded) {
                return (
                  <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-medium text-[#065F46] tabular-nums">
                    Safety Fund Full (100%) · Extra money ready for Growth &amp; Projects
                  </span>
                );
              }
              if (reserveOnTrack) {
                return (
                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#374151] tabular-nums">
                    Safety Savings On Track ({ePct}% Emergency) · Fill emergency savings before risky bets
                  </span>
                );
              }
              return (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900 tabular-nums">
                  Safety Savings Low ({ePct}% Emergency) · Top up Emergency &amp; Baby Savings before stocks
                </span>
              );
            })()}
          </div>

          {state.trips[0] && (
            <button
              type="button"
              onClick={() => {
                const targetTrip =
                  state.trips.find((t) => t.status === 'Planning') ??
                  state.trips.find((t) => t.status === 'Booked') ??
                  state.trips[0];
                if (targetTrip) {
                  contributeToTripJar(
                    targetTrip.id,
                    5000,
                    `Travel Jar Contribution (${targetTrip.destination})`
                  );
                }
              }}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
            >
              + Add {formatMoney(5000, state.currency)} to Travel Jar
            </button>
          )}
        </div>

        {/* Two Primary Foundation Reserves */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {emergencyGoal && (() => {
            const remaining = Math.max(
              0,
              emergencyGoal.targetAmount - emergencyGoal.currentBalance
            );
            const pct = Math.min(
              100,
              Math.round(
                (emergencyGoal.currentBalance /
                  Math.max(1, emergencyGoal.targetAmount)) *
                  100
              )
            );
            return (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[13.5px] font-semibold text-[#111827]">
                        1. {emergencyGoal.title} ({formatMoney(emergencyGoal.targetAmount, state.currency)} Target)
                      </h3>
                      <span className="rounded-full border border-[#D1FAE5] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-medium text-[#065F46]">
                        {emergencyGoal.badge ?? 'No-UPI Locked • Abha SBI'}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
                      Remaining: {formatMoney(remaining, state.currency)} · Est. Completion:{' '}
                      {formatTargetMonth(remaining, emergencyGoal.monthlyContribution)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CircularProgress
                      value={pct}
                      size={40}
                      strokeWidth={3.5}
                      color="#059669"
                    />
                  </div>
                </div>

                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#ECFDF5]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className="h-full rounded-full bg-[#059669]"
                  />
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2.5 text-[11.5px]">
                  <div>
                    <span className="block text-[#6B7280]">Current Balance</span>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={emergencyGoal.currentBalance}
                      onChange={(e) =>
                        updateReserveGoal(emergencyGoal.id, {
                          currentBalance: Number(e.target.value) || 0,
                        })
                      }
                      aria-label="Emergency Fund Current Balance"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="block text-[#6B7280]">Target Reserve</span>
                    <input
                      type="number"
                      min={10000}
                      step={10000}
                      value={emergencyGoal.targetAmount}
                      onChange={(e) =>
                        updateReserveGoal(emergencyGoal.id, {
                          targetAmount: Number(e.target.value) || 300000,
                        })
                      }
                      aria-label="Emergency Fund Target"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="block text-[#6B7280]">Monthly Deposit</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={emergencyGoal.monthlyContribution}
                      onChange={(e) =>
                        updateReserveGoal(emergencyGoal.id, {
                          monthlyContribution: Number(e.target.value) || 0,
                        })
                      }
                      aria-label="Emergency Fund Monthly Deposit"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          {babyGoal && (() => {
            const remaining = Math.max(
              0,
              babyGoal.targetAmount - babyGoal.currentBalance
            );
            const pct = Math.min(
              100,
              Math.round(
                (babyGoal.currentBalance / Math.max(1, babyGoal.targetAmount)) *
                  100
              )
            );
            return (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[13.5px] font-semibold text-[#111827]">
                        2. {babyGoal.title}
                      </h3>
                      <span className="rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-medium text-[#5B21B6]">
                        {babyGoal.badge === 'Goal Sinking Fund' ? 'Dedicated Savings Goal' : (babyGoal.badge ?? 'Dedicated Savings Goal')}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
                      Saved: {formatMoney(babyGoal.currentBalance, state.currency)} · Remaining:{' '}
                      {formatMoney(remaining, state.currency)} ·{' '}
                      {formatTargetMonth(remaining, babyGoal.monthlyContribution)}
                    </p>
                  </div>
                  <CircularProgress
                    value={pct}
                    size={40}
                    strokeWidth={3.5}
                    color="#6D28D9"
                  />
                </div>

                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#F5F3FF]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className="h-full rounded-full bg-[#6D28D9]"
                  />
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2.5 text-[11.5px]">
                  <div>
                    <span className="block text-[#6B7280]">Current Saved</span>
                    <input
                      type="number"
                      min={0}
                      step={2000}
                      value={babyGoal.currentBalance}
                      onChange={(e) =>
                        updateReserveGoal(babyGoal.id, {
                          currentBalance: Number(e.target.value) || 0,
                        })
                      }
                      aria-label="Baby Reserve Current Saved"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="block text-[#6B7280]">Target Amount</span>
                    <input
                      type="number"
                      min={10000}
                      step={10000}
                      value={babyGoal.targetAmount}
                      onChange={(e) =>
                        updateReserveGoal(babyGoal.id, {
                          targetAmount: Number(e.target.value) || 200000,
                        })
                      }
                      aria-label="Baby Reserve Target"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="block text-[#6B7280]">Monthly Auto-Debit</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={babyGoal.monthlyContribution}
                      onChange={(e) =>
                        updateReserveGoal(babyGoal.id, {
                          monthlyContribution: Number(e.target.value) || 0,
                        })
                      }
                      aria-label="Baby Reserve Monthly Auto-Debit"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-semibold text-[#111827] tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Secondary Goal Jars */}
        {(state.trips.length > 0 ||
          state.landPlots.length > 0 ||
          state.festivals.length > 0 ||
          state.transactions.length > 0) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              name: 'Travel Savings Jar',
              saved: state.trips.reduce((s, t) => s + t.saved, 0),
              target: state.trips.reduce((s, t) => s + t.budget, 0),
              color: '#0D9488',
              bg: 'bg-[#F0FDFA]',
            },
            {
              name: 'Home Construction Fund',
              saved: state.landPlots.length > 0 ? 685000 : 0,
              target: state.landPlots.reduce((s, p) => s + p.constructionBudget, 0),
              color: '#6D28D9',
              bg: 'bg-[#F5F3FF]',
            },
            {
              name: 'Festival Gifting Budget',
              saved: state.festivals.length > 0 ? 25000 : 0,
              target: state.festivals.length > 0 ? 40000 : 0,
              color: '#D97706',
              bg: 'bg-[#FFFBEB]',
            },
            {
              name: 'Startup Tax Reserve',
              saved: state.transactions.some((t) => t.bucket === 'Startup')
                ? 42000
                : 0,
              target: state.transactions.some((t) => t.bucket === 'Startup')
                ? 75000
                : 0,
              color: '#059669',
              bg: 'bg-[#ECFDF5]',
            },
          ].map((jar) => {
            const pct = Math.min(
              100,
              Math.round((jar.saved / Math.max(1, jar.target)) * 100)
            );
            return (
              <div
                key={jar.name}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4"
              >
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#0F172A]">
                    {jar.name}
                  </span>
                  <span className="font-semibold tabular-nums" style={{ color: jar.color }}>
                    {pct}%
                  </span>
                </div>
                <div className={`mt-2.5 h-2.5 w-full overflow-hidden rounded-full ${jar.bg}`}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: jar.color }}
                  />
                </div>
                <div className="mt-2 text-[11.5px] text-[#64748B] tabular-nums">
                  {formatMoney(jar.saved, state.currency)} /{' '}
                  {formatMoney(jar.target, state.currency)}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>
      )}

      {/* Collapsible Bank Account Architecture (Add & Rename Supported) */}
      {financeTab === 'accounts' && (
      <section className="rounded-xl border border-[#E5E7EB] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
              Bank Accounts ({state.bankAccounts.length})
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
              Total Cash:{' '}
              <span className="font-semibold text-[#111827]">
                {formatMoney(totalBankBalance, state.currency)}
              </span>{' '}
              across {state.bankAccounts.length} accounts
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isPartner && (
              <button
                type="button"
                onClick={() => {
                  setBankMapperOpen(true);
                  setBankAddOpen((v) => !v);
                }}
                className="rounded-lg bg-[#111827] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1F2937]"
              >
                {bankAddOpen ? 'Cancel' : '+ Add Bank Account'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBankMapperOpen((v) => !v)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
            >
              {bankMapperOpen ? 'Hide Accounts' : 'Show Bank Accounts'}
            </button>
          </div>
        </div>

        {bankMapperOpen && (
          <div className="border-t border-[#E5E7EB]">
            {bankAddOpen && !isPartner && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBankLabel.trim() && !newBankName.trim()) return;
                  addBankAccount({
                    label: newBankLabel.trim() || newBankName.trim(),
                    bankName: newBankName.trim() || 'Bank Account',
                    role: newBankRole.trim() || 'General',
                    upiStatus: newBankUpi,
                    monthlyIn: Number(newBankIn) || 0,
                    monthlyOut: Number(newBankOut) || 0,
                    balance: Number(newBankBalance) || 0,
                  });
                  setNewBankLabel('');
                  setNewBankName('');
                  setNewBankRole('Salary / Primary Hub');
                  setNewBankIn('');
                  setNewBankOut('');
                  setNewBankBalance('');
                  setBankAddOpen(false);
                }}
                className="grid grid-cols-1 gap-2.5 border-b border-[#E5E7EB] bg-[#FAFAFA] p-4 sm:grid-cols-6"
              >
                <input
                  type="text"
                  required
                  value={newBankLabel}
                  onChange={(e) => setNewBankLabel(e.target.value)}
                  placeholder="Account Label (e.g. Salary Account)"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="Bank Name (e.g. HDFC, SBI, ICICI, Kotak, Axis)"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] sm:col-span-2"
                />
                <div className="flex flex-wrap items-center gap-2 sm:col-span-6">
                  <BrandLogo
                    name={newBankName || newBankLabel || 'Bank'}
                    kind="bank"
                    size="sm"
                  />
                  <select
                    aria-label="Choose bank from Settings Logos"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setNewBankName(e.target.value);
                    }}
                    className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#111827]"
                  >
                    <option value="">Choose Bank Logo...</option>
                    {state.customBrands
                      .filter((b) => b.group === 'Bank')
                      .map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                  <div className="flex flex-wrap gap-1.5">
                    {state.customBrands
                      .filter((b) => b.group === 'Bank')
                      .slice(0, 6)
                      .map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setNewBankName(b.name)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:border-[#111827]"
                        >
                          <BrandLogo
                            name={b.name}
                            url={b.websiteUrl}
                            kind="bank"
                            size="xs"
                          />
                          <span>{b.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={newBankRole}
                  onChange={(e) => setNewBankRole(e.target.value)}
                  placeholder="Assigned Role"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px]"
                />
                <select
                  aria-label="New Bank UPI Status"
                  value={newBankUpi}
                  onChange={(e) =>
                    setNewBankUpi(
                      e.target.value as 'Active' | 'Disabled / Vaulted'
                    )
                  }
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px]"
                >
                  <option value="Active">UPI: Active</option>
                  <option value="Disabled / Vaulted">Locked (No UPI)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newBankIn}
                  onChange={(e) => setNewBankIn(e.target.value)}
                  placeholder="Monthly In"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={newBankOut}
                  onChange={(e) => setNewBankOut(e.target.value)}
                  placeholder="Monthly Out"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={newBankBalance}
                  onChange={(e) => setNewBankBalance(e.target.value)}
                  placeholder="Opening Balance"
                  className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] tabular-nums sm:col-span-2"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#059669] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#047857] sm:col-span-2"
                >
                  Save Bank Account
                </button>
              </form>
            )}

            {state.bankAccounts.length === 0 ? (
              <div className="p-6 text-center text-[12.5px] text-[#6B7280]">
                No bank accounts configured yet. Click <strong>+ Add Bank Account</strong> to map your accounts.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[12.5px]">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-4 py-2.5">Account Label &amp; Bank</th>
                      <th className="px-4 py-2.5">Assigned Role</th>
                      <th className="px-4 py-2.5">UPI Status</th>
                      <th className="px-4 py-2.5 text-right">Monthly SI Flow</th>
                      <th className="px-4 py-2.5 text-right">Current Balance</th>
                      {!isPartner && <th className="px-4 py-2.5 text-right">Manage</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {state.bankAccounts.map((acc) => {
                      const isPrivatePersonal =
                        isPartner && acc.label.toLowerCase().includes('personal');
                      const isEditing = editingBankId === acc.id;
                      return (
                        <tr key={acc.id} className="hover:bg-[#FAFAFA]">
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  aria-label={`Edit label for ${acc.label}`}
                                  value={bankDraftLabel}
                                  onChange={(e) => setBankDraftLabel(e.target.value)}
                                  className="w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[12px] font-semibold text-[#111827]"
                                />
                                <input
                                  type="text"
                                  aria-label={`Edit bank name for ${acc.label}`}
                                  value={bankDraftName}
                                  onChange={(e) => setBankDraftName(e.target.value)}
                                  className="w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] text-[#6B7280]"
                                />
                              </div>
                            ) : (
                              <div className="flex items-center gap-2.5">
                                <BrandLogo
                                  name={acc.bankName}
                                  kind="bank"
                                  size="sm"
                                />
                                <div>
                                  <div className="font-semibold text-[#111827]">
                                    {acc.label}
                                  </div>
                                  <div className="text-[11px] text-[#6B7280]">
                                    {acc.bankName}
                                  </div>
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[12px] text-[#4B5563]">
                            {isEditing ? (
                              <input
                                type="text"
                                aria-label={`Edit role for ${acc.label}`}
                                value={bankDraftRole}
                                onChange={(e) => setBankDraftRole(e.target.value)}
                                className="w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[12px]"
                              />
                            ) : (
                              acc.role
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {!isPartner ? (
                              <select
                                aria-label={`UPI status for ${acc.label}`}
                                value={acc.upiStatus}
                                onChange={(e) =>
                                  updateBankAccount(acc.id, {
                                    upiStatus: e.target.value as
                                      | 'Active'
                                      | 'Disabled / Vaulted',
                                  })
                                }
                                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                                  acc.upiStatus === 'Disabled / Vaulted'
                                    ? 'border border-[#D1FAE5] bg-[#ECFDF5] text-[#065F46]'
                                    : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#374151]'
                                }`}
                              >
                                <option value="Active">Active</option>
                                <option value="Disabled / Vaulted">
                                  Locked (No UPI)
                                </option>
                              </select>
                            ) : (
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                                  acc.upiStatus === 'Disabled / Vaulted'
                                    ? 'border border-[#D1FAE5] bg-[#ECFDF5] text-[#065F46]'
                                    : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#374151]'
                                }`}
                              >
                                {acc.upiStatus === 'Disabled / Vaulted' ? 'Locked (No UPI)' : acc.upiStatus}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className="text-[#059669]">
                              +{formatMoney(acc.monthlyIn, state.currency)}
                            </span>
                            <span className="mx-1 text-[#9CA3AF]">/</span>
                            <span className="text-[#6B7280]">
                              -{formatMoney(acc.monthlyOut, state.currency)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isPrivatePersonal ? (
                              <span className="font-semibold text-[#9CA3AF] tabular-nums">
                                ••••••
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                step={500}
                                value={acc.balance}
                                onChange={(e) =>
                                  updateBankAccountBalance(
                                    acc.id,
                                    Number(e.target.value) || 0
                                  )
                                }
                                aria-label={`${acc.label} balance`}
                                className="w-28 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-right text-[12.5px] font-semibold text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
                              />
                            )}
                          </td>
                          {!isPartner && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateBankAccount(acc.id, {
                                        label: bankDraftLabel.trim() || acc.label,
                                        bankName:
                                          bankDraftName.trim() || acc.bankName,
                                        role: bankDraftRole.trim() || acc.role,
                                      });
                                      setEditingBankId(null);
                                    }}
                                    className="rounded bg-[#059669] px-2 py-1 text-[11px] font-medium text-white"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingBankId(null)}
                                    className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] text-[#6B7280]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBankId(acc.id);
                                      setBankDraftLabel(acc.label);
                                      setBankDraftName(acc.bankName);
                                      setBankDraftRole(acc.role);
                                    }}
                                    className="rounded border border-[#E5E7EB] bg-white p-1.5 text-[#475569] hover:bg-[#FAFAFA] hover:text-[#111827]"
                                    title="Rename"
                                  >
                                    <RiPencilLine className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteBankAccount(acc.id)}
                                    className="rounded p-1.5 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                                    title="Remove"
                                  >
                                    <RiDeleteBin6Line className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Credit Card Payment Shield — Zero Double-Counting */}
      {financeTab === 'accounts' && (
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
                Credit Card Bill Cover (Avoid Counting Twice)
              </h2>
              <span className="rounded-full border border-[#D1FAE5] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-medium text-[#065F46] tabular-nums">
                Money Set Aside in Household Account:{' '}
                {formatMoney(totalUnbilledCcSpend, state.currency)}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
              Household Account Balance: {formatMoney(householdBankBalance, state.currency)} · Status:{' '}
              {householdBankBalance >= totalUnbilledCcSpend
                ? '100% Set Aside & Covered'
                : `Add ${formatMoney(totalUnbilledCcSpend - householdBankBalance, state.currency)} before due date`}{' '}
              · Paying cards counts as a bank transfer so expenses are not counted twice.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCcFormOpen((v) => !v)}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
          >
            {ccFormOpen ? 'Close' : '+ Add Card'}
          </button>
        </div>

        {ccFormOpen && (
          <form
            onSubmit={handleAddCard}
            className="mt-3 grid grid-cols-1 gap-2.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3 sm:grid-cols-5"
          >
            <input
              type="text"
              value={ccName}
              onChange={(e) => setCcName(e.target.value)}
              placeholder="Card name (e.g. SBI Cashback)"
              className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12.5px] sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              value={ccSpend}
              onChange={(e) => setCcSpend(e.target.value)}
              placeholder="Current spend"
              className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12.5px] tabular-nums"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={31}
                value={ccStmtDay}
                onChange={(e) => setCcStmtDay(e.target.value)}
                title="Statement Day"
                className="w-16 rounded border border-[#E5E7EB] bg-white px-2 py-1.5 text-[12.5px] tabular-nums"
              />
              <span className="text-[11px] text-[#6B7280]">/</span>
              <input
                type="number"
                min={1}
                max={31}
                value={ccDueDay}
                onChange={(e) => setCcDueDay(e.target.value)}
                title="Due Day"
                className="w-16 rounded border border-[#E5E7EB] bg-white px-2 py-1.5 text-[12.5px] tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#111827] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1F2937]"
            >
              Save Card
            </button>
          </form>
        )}

        <div className="mt-4 divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
          {state.creditCards.map((cc) => (
            <div
              key={cc.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#FAFAFA]"
            >
              <div className="flex items-center gap-3">
                <BrandLogo name={cc.cardName} kind="card" size="sm" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#111827]">
                      {cc.cardName}
                    </span>
                    {cc.settledThisCycle && cc.unbilledSpend === 0 && (
                      <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-medium text-[#065F46]">
                        Paid via Bank Transfer
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#6B7280] tabular-nums">
                    Statement: {cc.statementDay}th · Due: {cc.dueDay}th · Auto-Pay Source:{' '}
                    {cc.autoPaySource}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[#6B7280]">Current Spend:</span>
                  <input
                    type="number"
                    min={0}
                    step={250}
                    value={cc.unbilledSpend}
                    onChange={(e) =>
                      updateCreditCardSpend(cc.id, Number(e.target.value) || 0)
                    }
                    aria-label={`${cc.cardName} unbilled spend`}
                    className="w-24 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-[12.5px] font-semibold text-[#111827] tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  disabled={cc.unbilledSpend <= 0}
                  onClick={() => settleCreditCardInternal(cc.id)}
                  className={`rounded-lg border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    cc.unbilledSpend > 0
                      ? 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F3F4F6]'
                      : 'border-[#F3F4F6] bg-[#FAFAFA] text-[#9CA3AF]'
                  }`}
                >
                  {cc.unbilledSpend > 0
                    ? 'Mark Paid (Bank Transfer)'
                    : 'Paid'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCreditCard(cc.id)}
                  className="text-[11px] text-[#9CA3AF] hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* Investment Portfolio Table */}
      {financeTab === 'investments' && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
            Investment Portfolio Holdings
          </h2>
          <span className="text-[12px] text-[#64748B] tabular-nums">
            Total Invested: {formatMoney(totalInvested, state.currency)}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Holding</th>
                <th className="px-4 py-3">Asset Class</th>
                <th className="px-4 py-3 text-right">Invested</th>
                <th className="px-4 py-3 text-right">Current Value</th>
                <th className="px-4 py-3 text-right">Return</th>
                <th className="px-4 py-3 text-right">Weight</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {state.investments.map((inv) => {
                const gain = inv.currentValue - inv.investedAmount;
                const roi =
                  inv.investedAmount > 0
                    ? ((gain / inv.investedAmount) * 100).toFixed(1)
                    : '0.0';
                const weight =
                  totalPortfolio > 0
                    ? ((inv.currentValue / totalPortfolio) * 100).toFixed(1)
                    : '0.0';

                return (
                  <tr key={inv.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0F172A]">
                        {inv.name}
                      </div>
                      {inv.notes && (
                        <div className="text-[11px] text-[#64748B]">
                          {inv.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                        {inv.assetClass}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-[#334155] tabular-nums">
                      {formatMoney(inv.investedAmount, state.currency)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <input
                        type="number"
                        aria-label={`Current value for ${inv.name}`}
                        value={inv.currentValue}
                        onChange={(e) =>
                          updateInvestmentValue(
                            inv.id,
                            Number(e.target.value) || 0
                          )
                        }
                        className="w-28 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right font-semibold text-[#0F172A] hover:border-[#E2E8F0] focus:border-[#059669] focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        gain >= 0 ? 'text-[#059669]' : 'text-red-600'
                      }`}
                    >
                      {gain >= 0 ? '+' : ''}
                      {roi}%
                    </td>
                    <td className="px-4 py-3 text-right text-[#64748B] tabular-nums">
                      {weight}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteInvestment(inv.id)}
                        className="text-[11px] text-[#94A3B8] hover:text-red-600"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {/* Recurring Bills, EMIs & SIPs */}
      {financeTab === 'savings' && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
            Monthly Bills, Loans &amp; Investments ({state.bills.length})
          </h2>
          <span className="text-[12px] text-[#64748B] tabular-nums">
            Unpaid:{' '}
            {formatMoney(
              state.bills
                .filter((b) => !b.paidThisMonth)
                .reduce((s, b) => s + b.amount, 0),
              state.currency
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {state.bills.map((bill) => (
            <div
              key={bill.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                bill.paidThisMonth
                  ? 'border-[#A7F3D0] bg-[#ECFDF5]/40'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BrandLogo name={bill.title} size="sm" />
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-semibold text-[#0F172A]">
                      {bill.title}
                    </h3>
                    <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                      {bill.category} · Due {bill.dueDay}th{' '}
                      {bill.autopay ? '· Autopay' : ''}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right text-[13.5px] font-semibold text-[#0F172A] tabular-nums">
                  {formatMoney(bill.amount, state.currency)}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2">
                <button
                  type="button"
                  onClick={() => toggleBillPaid(bill.id)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium ${
                    bill.paidThisMonth
                      ? 'bg-[#059669] text-white'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-white'
                  }`}
                >
                  {bill.paidThisMonth ? 'Paid' : 'Mark Paid'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteBill(bill.id)}
                  className="text-[11px] text-[#94A3B8] hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* Cashflow Ledger */}
      {financeTab === 'overview' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
              Recent Transactions ({filteredTx.length})
            </h2>
            <DateRangeFilter
              value={txDateFilter}
              onChange={setTxDateFilter}
              variant="popover"
              align="left"
              label="Date"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Personal', 'Joint', 'Startup'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBucketFilter(b)}
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                  bucketFilter === b
                    ? 'bg-[#6D28D9] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                {b === 'All' ? 'All Buckets' : b}
              </button>
            ))}
            {(['All', 'Income', 'Expense'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTxFilter(f)}
                className={`rounded-full px-3 py-0.5 text-[11.5px] font-medium ${
                  txFilter === f
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                {f}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowInternalTransfers((v) => !v)}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium tabular-nums ${
                showInternalTransfers
                  ? 'bg-[#111827] text-white'
                  : 'border border-[#E5E7EB] bg-white text-[#6B7280]'
              }`}
            >
              {showInternalTransfers
                ? `Hiding: Off (${internalTransferCount} Transfers)`
                : `Show Transfers (${internalTransferCount})`}
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <ul className="divide-y divide-[#F1F5F9]">
            <AnimatePresence initial={false}>
              {filteredTx.map((tx) => (
                <motion.li
                  key={tx.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -24, scale: 0.94 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 truncate text-[13px] font-medium text-[#0F172A]">
                      <span className="truncate">{tx.title}</span>
                      {tx.isInternalTransfer && (
                        <span className="shrink-0 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                          Internal Transfer
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px] text-[#64748B] tabular-nums">
                      {tx.bucket} · {tx.category} · {tx.date}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span
                      className={`text-[13px] font-semibold tabular-nums ${
                        tx.type === 'Income'
                          ? 'text-[#059669]'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {tx.type === 'Income' ? '+' : '−'}
                      {formatMoney(tx.amount, state.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteTransaction(tx.id)}
                      className="text-[11px] text-[#94A3B8] hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </section>
      )}

      {/* MODAL: LOG TRANSACTION */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title="Log Transaction"
        subtitle="Add monthly income, household expense, or startup cost"
        accentColor="#059669"
      >
        <form onSubmit={handleAddTx} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Description
            </label>
            <input
              type="text"
              autoFocus
              required
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="e.g. Weekend Date or SaaS Subscription"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Type
              </label>
              <select
                value={txType}
                onChange={(e) =>
                  setTxType(e.target.value as 'Income' | 'Expense')
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px]"
              >
                <option value="Expense">Expense</option>
                <option value="Income">Income</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <input
                type="text"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Amount
              </label>
              <input
                type="number"
                min={1}
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#059669] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Save Entry
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD INVESTMENT */}
      <Modal
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        title="Add Investment Holding"
        subtitle="Track equities, index funds, land reserves, or gold"
        accentColor="#1D4ED8"
      >
        <form onSubmit={handleAddInvestment} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Holding Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              placeholder="e.g. Parag Parikh Flexi Cap"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Asset Class
              </label>
              <select
                value={invClass}
                onChange={(e) => setInvClass(e.target.value as AssetClass)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px]"
              >
                {ASSET_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Invested
              </label>
              <input
                type="number"
                min={0}
                value={invInvested}
                onChange={(e) => setInvInvested(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Current Value
              </label>
              <input
                type="number"
                min={0}
                value={invCurrent}
                onChange={(e) => setInvCurrent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Notes
            </label>
            <input
              type="text"
              value={invNotes}
              onChange={(e) => setInvNotes(e.target.value)}
              placeholder="Optional note..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#1E40AF]"
            >
              Save Holding
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD BILL / SIP */}
      <Modal
        open={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        title="Add Monthly Bill, Loan, or Investment"
        subtitle="Track monthly due dates and paid status"
        accentColor="#D97706"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!billTitle.trim() || !Number(billAmount)) return;
            addBill({
              title: billTitle,
              amount: Number(billAmount),
              dueDay: Math.min(31, Math.max(1, Number(billDueDay) || 15)),
              category: billCategory,
              paidThisMonth: false,
              autopay: billAutopay,
            });
            setBillTitle('');
            setBillAmount('');
            setBillModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <div className="flex items-center gap-2.5">
              <BrandLogo name={billTitle || 'Bill'} size="sm" />
              <span className="text-[12px] font-medium text-[#334155]">
                {billTitle.trim() || 'Pick a subscription or bank logo'}
              </span>
            </div>
            <select
              aria-label="Choose brand from Settings Logos"
              value=""
              onChange={(e) => {
                const chosen = state.customBrands.find(
                  (b) => b.id === e.target.value
                );
                if (!chosen) return;
                setBillTitle(chosen.name);
                if (chosen.group === 'Bank') setBillCategory('Credit Card');
                else if (chosen.group === 'Subscription' || chosen.group === 'Platform') {
                  setBillCategory('Startup SaaS');
                }
              }}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0F172A]"
            >
              <option value="">Choose Logo...</option>
              {state.customBrands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.group})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Bill / Investment Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
              placeholder="e.g. Axis Credit Card or Term Insurance"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={billCategory}
                onChange={(e) =>
                  setBillCategory(e.target.value as RecurringBill['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-2 text-[12px]"
              >
                {state.billCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Amount
              </label>
              <input
                type="number"
                min={1}
                required
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Due Day
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={billDueDay}
                onChange={(e) => setBillDueDay(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-[12.5px] text-[#334155]">
            <input
              type="checkbox"
              checked={billAutopay}
              onChange={(e) => setBillAutopay(e.target.checked)}
              className="accent-[#D97706]"
            />
            Autopay enabled
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBillModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#D97706] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Save Bill
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: 10-MINUTE MONTHLY MONEY RITUAL */}
      <Modal
        open={ritualOpen}
        onClose={() => setRitualOpen(false)}
        title="Monthly Money Check-In (10 Min)"
        subtitle={`Step ${ritualStep} of 4 · 1st-of-Month Household & Savings Check`}
        accentColor="#059669"
        maxWidthClass="max-w-2xl"
      >
        <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
          {/* 4-Step Progress Pills */}
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { n: 1, label: '1. Income' },
              { n: 2, label: '2. Transfers' },
              { n: 3, label: '3. Card Bills' },
              { n: 4, label: '4. Balances' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setRitualStep(s.n)}
                className={`rounded-md border px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                  ritualStep === s.n
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : s.n < ritualStep
                      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* STEP 1: Verify ₹94,000 Combined Inflows + Startup Profit Draw */}
          {ritualStep === 1 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                <div className="text-[13.5px] font-semibold text-[#111827]">
                  Step 1: Confirm Monthly Salaries &amp; Side Income
                </div>
                <p className="mt-1 text-[12px] text-[#6B7280]">
                  Confirm both salaries arrived and update any side-business income used for household goals this month.
                </p>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280]">
                      Primary Salary
                    </label>
                    {isPartner ? (
                      <div className="mt-1 rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#111827] tabular-nums">
                        {formatMoney(state.householdIncome.primarySalary, state.currency)}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={state.householdIncome.primarySalary}
                        onChange={(e) =>
                          updateHouseholdIncome({
                            primarySalary: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        aria-label="Ritual Primary Salary"
                        className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#111827] tabular-nums"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280]">
                      Partner Salary
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={state.householdIncome.partnerSalary}
                      onChange={(e) =>
                        updateHouseholdIncome({
                          partnerSalary: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      aria-label="Ritual Partner Salary"
                      className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#111827] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280]">
                      Side Income Used
                    </label>
                    {isPartner ? (
                      <div className="mt-1 rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#9CA3AF] tabular-nums">
                        Hidden in Shared View
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={state.walletConfig.startupVariableIncome}
                        onChange={(e) =>
                          updateWalletConfig({
                            startupVariableIncome: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        aria-label="Startup Profit Draw"
                        className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#0D9488] tabular-nums"
                      />
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[#D1FAE5] bg-[#ECFDF5]/60 px-3 py-2 text-[12.5px] tabular-nums">
                  <span className="font-medium text-[#065F46]">
                    Combined Household Base: {formatMoney(combinedBaseSalary, state.currency)}
                  </span>
                  {!isPartner && (
                    <span className="font-semibold text-[#111827]">
                      Total With Side Income:{' '}
                      {formatMoney(
                        combinedBaseSalary +
                          state.walletConfig.startupVariableIncome,
                        state.currency
                      )}
                    </span>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-[12.5px] font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={ritualInflowsVerified}
                  onChange={(e) => setRitualInflowsVerified(e.target.checked)}
                  className="accent-[#059669]"
                />
                Confirmed both salaries &amp; side income received
              </label>
            </div>
          )}

          {/* STEP 2: Confirm All 6 Standing Instructions Executed */}
          {ritualStep === 2 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-semibold text-[#111827]">
                    Step 2: Confirm Monthly Transfers
                  </div>
                  <p className="text-[12px] text-[#6B7280] tabular-nums">
                    {executedSiCount} / {state.standingInstructions.length} completed for this month
                  </p>
                </div>
                <button
                  type="button"
                  onClick={executeAllStandingInstructions}
                  disabled={executedSiCount === state.standingInstructions.length}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                    executedSiCount === state.standingInstructions.length
                      ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                      : 'bg-[#059669] text-white hover:bg-[#047857]'
                  }`}
                >
                  {executedSiCount === state.standingInstructions.length
                    ? 'All Done'
                    : 'Mark All Done'}
                </button>
              </div>

              <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
                {state.standingInstructions.map((si) => (
                  <div
                    key={si.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#FAFAFA]"
                  >
                    <button
                      type="button"
                      onClick={() => executeStandingInstruction(si.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          si.executedThisMonth
                            ? 'border-[#059669] bg-[#059669]'
                            : 'border-[#D1D5DB] bg-white'
                        }`}
                      >
                        {si.executedThisMonth && (
                          <span className="block h-1.5 w-2.5 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-medium text-[#111827]">
                          {si.step}. {si.title}
                        </div>
                        <div className="truncate text-[11px] text-[#6B7280]">
                          {si.targetAccount}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="text-[12.5px] font-semibold text-[#111827]">
                        {formatMoney(si.amount, state.currency)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          si.executedThisMonth
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : 'border border-[#E5E7EB] bg-white text-[#6B7280]'
                        }`}
                      >
                        {si.executedThisMonth ? 'Confirmed' : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: Verify Credit Card Statement Balances 100% Covered */}
          {ritualStep === 3 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-[#111827]">
                    Step 3: Check Credit Card Bills Covered
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${
                      householdBankBalance >= totalUnbilledCcSpend
                        ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                        : 'border border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {householdBankBalance >= totalUnbilledCcSpend
                      ? '100% Covered in Household Account'
                      : `Shortfall: ${formatMoney(totalUnbilledCcSpend - householdBankBalance, state.currency)}`}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-[12px] tabular-nums">
                  <div className="rounded border border-[#E5E7EB] bg-white p-2.5">
                    <div className="text-[#6B7280]">Total Card Spend Due</div>
                    <div className="mt-0.5 text-[15px] font-semibold text-[#111827]">
                      {formatMoney(totalUnbilledCcSpend, state.currency)}
                    </div>
                  </div>
                  <div className="rounded border border-[#E5E7EB] bg-white p-2.5">
                    <div className="text-[#6B7280]">Household Account Cash</div>
                    <div className="mt-0.5 text-[15px] font-semibold text-[#059669]">
                      {formatMoney(householdBankBalance, state.currency)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
                {state.creditCards.map((cc) => (
                  <div
                    key={cc.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#111827]">
                        {cc.cardName}
                      </div>
                      <div className="text-[11px] text-[#6B7280] tabular-nums">
                        Due: {cc.dueDay}th · Auto-Pay: {cc.autoPaySource}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={250}
                        value={cc.unbilledSpend}
                        onChange={(e) =>
                          updateCreditCardSpend(
                            cc.id,
                            Number(e.target.value) || 0
                          )
                        }
                        aria-label={`Ritual ${cc.cardName} spend`}
                        className="w-24 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-[12px] font-semibold tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={cc.unbilledSpend <= 0}
                        onClick={() => settleCreditCardInternal(cc.id)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                          cc.unbilledSpend > 0
                            ? 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#FAFAFA]'
                            : 'border-[#F3F4F6] bg-[#FAFAFA] text-[#9CA3AF]'
                        }`}
                      >
                        {cc.unbilledSpend > 0 ? 'Mark Paid (Transfer)' : 'Covered'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: Update Net Balances Across 6 Bank Accounts & Celebrate Milestone */}
          {ritualStep === 4 && (
            <div className="space-y-4">
              <div>
                <div className="text-[13.5px] font-semibold text-[#111827]">
                  Step 4: Update Bank Balances ({state.bankAccounts.length}) &amp; Progress Check
                </div>
                <p className="mt-0.5 text-[12px] text-[#6B7280]">
                  Update today&apos;s balances across your {state.bankAccounts.length} bank accounts.
                </p>
              </div>

              <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
                {state.bankAccounts.map((acc) => {
                  const privatePersonal =
                    isPartner && acc.label.toLowerCase().includes('personal');
                  return (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-medium text-[#111827]">
                          {acc.label}
                        </div>
                        <div className="text-[11px] text-[#6B7280]">
                          {acc.bankName} · {acc.upiStatus === 'Disabled / Vaulted' ? 'Locked (No UPI)' : acc.upiStatus}
                        </div>
                      </div>
                      {privatePersonal ? (
                        <span className="text-[12.5px] font-semibold text-[#9CA3AF] tabular-nums">
                          ••••••
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={acc.balance}
                          onChange={(e) =>
                            updateBankAccountBalance(
                              acc.id,
                              Number(e.target.value) || 0
                            )
                          }
                          aria-label={`Ritual ${acc.label} balance`}
                          className="w-28 rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 text-right text-[12.5px] font-semibold text-[#111827] tabular-nums"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Milestone Celebration Card */}
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/70 p-4">
                <div className="text-[12.5px] font-semibold text-[#065F46]">
                  Monthly Progress Snapshot
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 tabular-nums">
                  {emergencyGoal && (
                    <div className="rounded-lg border border-[#D1FAE5] bg-white p-3">
                      <div className="text-[11px] text-[#6B7280]">
                        Emergency Fund
                      </div>
                      <div className="mt-0.5 text-[14px] font-semibold text-[#059669]">
                        {formatMoney(emergencyGoal.currentBalance, state.currency)}
                      </div>
                      <div className="text-[10.5px] text-[#6B7280]">
                        {Math.min(
                          100,
                          Math.round(
                            (emergencyGoal.currentBalance /
                              Math.max(1, emergencyGoal.targetAmount)) *
                              100
                          )
                        )}
                        % of {formatMoney(emergencyGoal.targetAmount, state.currency)}
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-[#D1FAE5] bg-white p-3">
                    <div className="text-[11px] text-[#6B7280]">
                      Total Bank Cash
                    </div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[#111827]">
                      {formatMoney(totalBankBalance, state.currency)}
                    </div>
                    <div className="text-[10.5px] text-[#6B7280]">
                      Across {state.bankAccounts.length} accounts
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#D1FAE5] bg-white p-3">
                    <div className="text-[11px] text-[#6B7280]">
                      Total Net Worth
                    </div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[#6D28D9]">
                      {formatMoney(totalNetWorth, state.currency)}
                    </div>
                    <div className="text-[10.5px] text-[#059669]">
                      + {formatMoney(totalBankBalance, state.currency)} bank cash
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Step Navigation */}
          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              disabled={ritualStep === 1}
              onClick={() => setRitualStep((s) => Math.max(1, s - 1))}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#374151] hover:bg-[#FAFAFA] disabled:opacity-40"
            >
              Back
            </button>

            <div className="flex items-center gap-2">
              {ritualStep < 4 ? (
                <button
                  type="button"
                  onClick={() => setRitualStep((s) => Math.min(4, s + 1))}
                  className="rounded-lg bg-[#111827] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#1F2937]"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    completeMonthlyRitual();
                    setRitualOpen(false);
                    setRitualDoneToast(true);
                    window.setTimeout(() => setRitualDoneToast(false), 3500);
                  }}
                  className="rounded-lg bg-[#059669] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#047857]"
                >
                  Complete Monthly Check-In
                </button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <FinanceImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        onOpenLegacyPaste={() => setImportLogsOpen(true)}
      />

      <ImportLogsModal
        open={importLogsOpen}
        onClose={() => setImportLogsOpen(false)}
        defaultKind="Transactions"
      />
    </div>
  );
}
