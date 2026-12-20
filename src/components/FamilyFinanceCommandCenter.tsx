import React, { useEffect, useMemo, useState } from 'react';
import {
  RiAddLine,
  RiDeleteBin6Line,
  RiEditLine,
  RiCheckLine,
  RiCloseLine,
} from 'react-icons/ri';

type TxType = 'Income' | 'Expense' | 'Saving' | 'Investment';

interface BudgetRow {
  id: string;
  category: string;
  bucket: 'Expense' | 'Saving' | 'Investment';
  monthlyPlan: number;
}

interface TxRow {
  id: string;
  date: string; // YYYY-MM-DD
  person: 'Vipin' | 'Abha' | 'Joint';
  type: TxType;
  category: string;
  amount: number;
  account: string;
  notes: string;
}

interface GoalRow {
  id: string;
  name: string;
  type: 'Saving' | 'Investment';
  target2027: number;
}

interface BankAccountRow {
  id: string;
  name: string;
  owner: 'Vipin' | 'Abha';
  role: string;
  openingBalance: number;
}

interface CreditCardRow {
  id: string;
  name: string;
  network: string;
  limit: number;
}

interface AssetRow {
  id: string;
  name: string;
  category: string;
  details: string;
  value: number;
}

interface WhoPaysRow {
  id: string;
  owner: string;
  action: string;
  fromTo: string;
  amount: number;
  purpose: string;
}

interface FamilyFinanceState {
  vipinSalary: number;
  abhaSalary: number;
  ccSafeLimitPct: number;
  essentialBreakExpenses: number;
  budgets: BudgetRow[];
  transactions: TxRow[];
  goals: GoalRow[];
  accounts: BankAccountRow[];
  cards: CreditCardRow[];
  assets: AssetRow[];
  standingInstructions: WhoPaysRow[];
}

const STORAGE_KEY = 'veeos_family_finance_v1';

const DEFAULT_STATE: FamilyFinanceState = {
  vipinSalary: 45000,
  abhaSalary: 49000,
  ccSafeLimitPct: 30,
  essentialBreakExpenses: 31804,
  budgets: [
    { id: 'b1', category: 'Groceries', bucket: 'Expense', monthlyPlan: 6000 },
    { id: 'b2', category: 'Shopping', bucket: 'Expense', monthlyPlan: 4000 },
    { id: 'b3', category: 'Family Contribution', bucket: 'Expense', monthlyPlan: 5500 },
    { id: 'b4', category: 'Abha Personal', bucket: 'Expense', monthlyPlan: 5000 },
    { id: 'b5', category: 'Vipin Personal', bucket: 'Expense', monthlyPlan: 3500 },
    { id: 'b6', category: 'Vipin Travel', bucket: 'Expense', monthlyPlan: 6500 },
    { id: 'b7', category: 'Abha Travel', bucket: 'Expense', monthlyPlan: 5200 },
    { id: 'b8', category: 'Utilities & Bills', bucket: 'Expense', monthlyPlan: 5000 },
    { id: 'b9', category: 'Baby / Medical Routine', bucket: 'Expense', monthlyPlan: 0 },
    { id: 'b10', category: 'Other Expenses', bucket: 'Expense', monthlyPlan: 0 },
    { id: 'b11', category: 'Emergency Fund', bucket: 'Saving', monthlyPlan: 25000 },
    { id: 'b12', category: 'Baby Fund', bucket: 'Saving', monthlyPlan: 6000 },
    { id: 'b13', category: 'Mutual Fund SIP', bucket: 'Investment', monthlyPlan: 5000 },
    { id: 'b14', category: 'Travel Fund', bucket: 'Saving', monthlyPlan: 4000 },
    { id: 'b15', category: 'Startup Fund', bucket: 'Saving', monthlyPlan: 2000 },
    { id: 'b16', category: 'Medical Reserve', bucket: 'Saving', monthlyPlan: 3000 },
    { id: 'b17', category: 'Big Expense Fund', bucket: 'Saving', monthlyPlan: 8300 },
  ],
  transactions: [
    { id: 't1', date: '2027-01-01', person: 'Vipin', type: 'Income', category: 'Salary', amount: 45000, account: 'Vipin ICICI (Salary)', notes: 'Jan 2027 Take-home Salary' },
    { id: 't2', date: '2027-01-01', person: 'Abha', type: 'Income', category: 'Salary', amount: 49000, account: 'Abha ICICI (Salary)', notes: 'Jan 2027 Take-home Salary' },
    { id: 't3', date: '2027-01-02', person: 'Abha', type: 'Saving', category: 'Emergency Fund', amount: 25000, account: 'Abha SBI (Emergency)', notes: 'Auto-Transfer #1 from Abha ICICI' },
    { id: 't4', date: '2027-01-02', person: 'Vipin', type: 'Saving', category: 'Baby Fund', amount: 6000, account: 'Vipin Kotak (Startup)', notes: 'Separate 12-Month RD' },
    { id: 't5', date: '2027-01-03', person: 'Vipin', type: 'Investment', category: 'Mutual Fund SIP', amount: 5000, account: 'Vipin ICICI (Salary)', notes: 'Nifty 50 Index Direct Growth SIP' },
    { id: 't6', date: '2027-01-03', person: 'Vipin', type: 'Saving', category: 'Travel Fund', amount: 4000, account: 'Vipin Kotak (Startup)', notes: 'Holiday Sinking Fund' },
    { id: 't7', date: '2027-01-03', person: 'Vipin', type: 'Saving', category: 'Startup Fund', amount: 2000, account: 'Vipin Kotak (Startup)', notes: 'Dedicated Business Budget' },
    { id: 't8', date: '2027-01-04', person: 'Vipin', type: 'Saving', category: 'Medical Reserve', amount: 3000, account: 'Vipin Kotak (Startup)', notes: 'Health & Term Insurance Sinking Fund' },
    { id: 't9', date: '2027-01-04', person: 'Vipin', type: 'Saving', category: 'Big Expense Fund', amount: 8300, account: 'Vipin Kotak (Startup)', notes: 'Buffer for Irregular Large Costs' },
    { id: 't10', date: '2027-01-05', person: 'Vipin', type: 'Expense', category: 'Family Contribution', amount: 5500, account: 'Vipin SBI (Household)', notes: 'Monthly Home Support' },
    { id: 't11', date: '2027-01-06', person: 'Vipin', type: 'Expense', category: 'Groceries', amount: 6000, account: 'RuPay UPI CC', notes: 'Kirana & Supermarket UPI QR' },
    { id: 't12', date: '2027-01-08', person: 'Vipin', type: 'Expense', category: 'Utilities & Bills', amount: 5000, account: 'Amazon Pay CC', notes: 'Electricity, Broadband, Gas' },
    { id: 't13', date: '2027-01-10', person: 'Vipin', type: 'Expense', category: 'Shopping', amount: 4000, account: 'Amazon Pay CC', notes: 'Online & Apparel Shopping' },
    { id: 't14', date: '2027-01-15', person: 'Vipin', type: 'Expense', category: 'Vipin Travel', amount: 6500, account: 'Vipin SBI (Household)', notes: 'Daily Commute' },
    { id: 't15', date: '2027-01-15', person: 'Abha', type: 'Expense', category: 'Abha Travel', amount: 5200, account: 'Abha ICICI (Salary)', notes: 'Daily Commute' },
    { id: 't16', date: '2027-01-18', person: 'Vipin', type: 'Expense', category: 'Vipin Personal', amount: 3500, account: 'RuPay UPI CC', notes: 'Personal Outings & Coffee' },
    { id: 't17', date: '2027-01-20', person: 'Abha', type: 'Expense', category: 'Abha Personal', amount: 5000, account: 'Abha ICICI (Salary)', notes: 'Personal Spending' },
  ],
  goals: [
    { id: 'g1', name: 'Emergency Fund', type: 'Saving', target2027: 300000 },
    { id: 'g2', name: 'Baby Fund', type: 'Saving', target2027: 250000 },
    { id: 'g3', name: 'Mutual Fund SIP', type: 'Investment', target2027: 60000 },
    { id: 'g4', name: 'Travel Fund', type: 'Saving', target2027: 48000 },
    { id: 'g5', name: 'Startup Fund', type: 'Saving', target2027: 24000 },
    { id: 'g6', name: 'Medical Reserve', type: 'Saving', target2027: 36000 },
    { id: 'g7', name: 'Big Expense Fund', type: 'Saving', target2027: 99600 },
  ],
  accounts: [
    { id: 'a1', name: 'Vipin ICICI (Salary)', owner: 'Vipin', role: 'Salary Credit, SIP Auto-Debit (₹5k) & Transfers', openingBalance: 0 },
    { id: 'a2', name: 'Abha ICICI (Salary)', owner: 'Abha', role: 'Salary Credit; Keeps ₹10,200 (Abha Personal + Travel)', openingBalance: 0 },
    { id: 'a3', name: 'Vipin SBI (Household)', owner: 'Vipin', role: 'Shared Household Pool (₹30,500/mo) & CC Auto-Pay', openingBalance: 0 },
    { id: 'a4', name: 'Abha SBI (Emergency)', owner: 'Abha', role: '100% Emergency Fund Vault (₹25k/mo, No UPI)', openingBalance: 0 },
    { id: 'a5', name: 'Vipin Kotak (Startup)', owner: 'Vipin', role: 'Centralized Hub: Baby, Big Exp, Travel, Med & Startup', openingBalance: 0 },
    { id: 'a6', name: 'Abha Kotak (Goals/Travel)', owner: 'Abha', role: 'Backup / Zero-Balance Account', openingBalance: 0 },
  ],
  cards: [
    { id: 'c1', name: 'Amazon Pay CC', network: 'ICICI — Online Shopping', limit: 65000 },
    { id: 'c2', name: 'RuPay UPI CC', network: 'UPI Merchant Payments', limit: 65000 },
  ],
  assets: [
    { id: 'as1', name: 'Faridabad Plot #1', category: 'Real Estate', details: '50 Gaj — Fully Paid Off', value: 1500000 },
    { id: 'as2', name: 'Faridabad Plot #2', category: 'Real Estate', details: '50 Gaj — Fully Paid Off', value: 1500000 },
    { id: 'as3', name: 'Total Loans / Debt', category: 'Liabilities', details: 'Enter negative if any loan taken', value: 0 },
  ],
  standingInstructions: [
    { id: 'si1', owner: 'Abha (₹49,000)', action: 'Keep in Salary Account', fromTo: 'Stays in Abha ICICI', amount: 10200, purpose: 'Covers Abha Personal + Abha Travel' },
    { id: 'si2', owner: 'Abha (₹49,000)', action: 'Auto-Transfer #1 (2nd)', fromTo: 'Abha ICICI → Abha SBI', amount: 25000, purpose: '100% of Emergency Fund' },
    { id: 'si3', owner: 'Abha (₹49,000)', action: 'Auto-Transfer #2 (2nd)', fromTo: 'Abha ICICI → Vipin SBI', amount: 13800, purpose: 'Shared Household & Bills pool' },
    { id: 'si4', owner: 'Vipin (₹45,000)', action: 'Auto-Debit #1 (5th)', fromTo: 'Vipin ICICI → Nifty 50 SIP', amount: 5000, purpose: 'Index Mutual Fund SIP' },
    { id: 'si5', owner: 'Vipin (₹45,000)', action: 'Auto-Transfer #2 (2nd)', fromTo: 'Vipin ICICI → Vipin SBI', amount: 16700, purpose: 'Combines with Abha ₹13,800 = ₹30,500' },
    { id: 'si6', owner: 'Vipin (₹45,000)', action: 'Auto-Transfer #3 (2nd)', fromTo: 'Vipin ICICI → Vipin Kotak', amount: 23300, purpose: 'Centralized Goals Hub' },
  ],
};

const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function FamilyFinanceCommandCenter() {
  const [data, setData] = useState<FamilyFinanceState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...DEFAULT_STATE, ...JSON.parse(raw) } : DEFAULT_STATE;
    } catch {
      return DEFAULT_STATE;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }, [data]);

  const [subTab, setSubTab] = useState<
    'dashboard' | 'transactions' | 'budget' | 'goals' | 'accounts' | 'whopays'
  >('dashboard');
  const [selectedMonth, setSelectedMonth] = useState('2027-01');

  // New transaction form
  const [txDate, setTxDate] = useState('2027-01-21');
  const [txPerson, setTxPerson] = useState<'Vipin' | 'Abha' | 'Joint'>('Vipin');
  const [txType, setTxType] = useState<TxType>('Expense');
  const [txCategory, setTxCategory] = useState('Groceries');
  const [txAmount, setTxAmount] = useState('');
  const [txAccount, setTxAccount] = useState('Vipin SBI (Household)');
  const [txNotes, setTxNotes] = useState('');
  const [editingTxId, setEditingTxId] = useState<string | null>(null);

  const monthTxs = useMemo(
    () => data.transactions.filter((t) => t.date.startsWith(selectedMonth)),
    [data.transactions, selectedMonth]
  );

  const monthIncome = monthTxs
    .filter((t) => t.type === 'Income')
    .reduce((s, t) => s + t.amount, 0);
  const monthExpenses = monthTxs
    .filter((t) => t.type === 'Expense')
    .reduce((s, t) => s + t.amount, 0);
  const monthSavings = monthTxs
    .filter((t) => t.type === 'Saving' || t.type === 'Investment')
    .reduce((s, t) => s + t.amount, 0);
  const cashLeft = monthIncome - monthExpenses - monthSavings;

  const totalGoalsSaved = data.goals.reduce((sum, g) => {
    const saved = data.transactions
      .filter((t) => t.type === g.type && t.category === g.name)
      .reduce((s, t) => s + t.amount, 0);
    return sum + saved;
  }, 0);

  const totalAssets = data.assets.reduce((s, a) => s + a.value, 0);
  const netWorth = totalAssets + totalGoalsSaved;

  const combinedSalary = data.vipinSalary + data.abhaSalary;
  const vipinShare = combinedSalary > 0 ? data.vipinSalary / combinedSalary : 0.5;

  const handleAddOrUpdateTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txAmount);
    if (!amt || amt <= 0) return;
    if (editingTxId) {
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === editingTxId
            ? {
                ...t,
                date: txDate,
                person: txPerson,
                type: txType,
                category: txCategory,
                amount: amt,
                account: txAccount,
                notes: txNotes,
              }
            : t
        ),
      }));
      setEditingTxId(null);
    } else {
      const next: TxRow = {
        id: `tx-${Date.now()}`,
        date: txDate,
        person: txPerson,
        type: txType,
        category: txCategory,
        amount: amt,
        account: txAccount,
        notes: txNotes,
      };
      setData((prev) => ({
        ...prev,
        transactions: [next, ...prev.transactions],
      }));
    }
    setTxAmount('');
    setTxNotes('');
  };

  const startEditTx = (t: TxRow) => {
    setEditingTxId(t.id);
    setTxDate(t.date);
    setTxPerson(t.person);
    setTxType(t.type);
    setTxCategory(t.category);
    setTxAmount(String(t.amount));
    setTxAccount(t.account);
    setTxNotes(t.notes);
  };

  const allCategories = [
    'Salary',
    'Bonus / Side Income',
    ...data.budgets.map((b) => b.category),
  ];
  const allAccounts = [
    ...data.accounts.map((a) => a.name),
    ...data.cards.map((c) => c.name),
    'Cash',
  ];

  return (
    <div className="space-y-5">
      {/* Sub-navigation matching spreadsheet tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['dashboard', 'Dashboard'],
              ['transactions', `Transactions (${data.transactions.length})`],
              ['budget', 'Monthly Budget'],
              ['goals', 'Goals & Baby Plan'],
              ['accounts', 'Accounts & Net Worth'],
              ['whopays', 'Who Pays What'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                subTab === id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-semibold uppercase text-slate-500">
            Month:
          </label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800"
          />
        </div>
      </div>

      {/* 1. DASHBOARD */}
      {subTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Monthly Income</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">{fmt(monthIncome)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Monthly Expenses</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-rose-600">{fmt(monthExpenses)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Savings + SIP</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600">{fmt(monthSavings)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Month-End Cash Left</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">{fmt(cashLeft)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Total Net Worth</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-violet-700">{fmt(netWorth)}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-semibold text-xs text-slate-900">
              Expense Breakdown — {selectedMonth}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Category</th>
                    <th className="px-4 py-2 text-right">Planned</th>
                    <th className="px-4 py-2 text-right">Actual</th>
                    <th className="px-4 py-2 text-right">Variance</th>
                    <th className="px-4 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.budgets
                    .filter((b) => b.bucket === 'Expense')
                    .map((b) => {
                      const actual = monthTxs
                        .filter((t) => t.type === 'Expense' && t.category === b.category)
                        .reduce((s, t) => s + t.amount, 0);
                      const variance = b.monthlyPlan - actual;
                      const status =
                        actual === 0 ? 'No Spend' : actual <= b.monthlyPlan ? 'Under' : 'Over!';
                      return (
                        <tr key={b.id}>
                          <td className="px-4 py-2 font-medium text-slate-800">{b.category}</td>
                          <td className="px-4 py-2 text-right tabular-nums">{fmt(b.monthlyPlan)}</td>
                          <td className="px-4 py-2 text-right tabular-nums">{fmt(actual)}</td>
                          <td className="px-4 py-2 text-right tabular-nums">{fmt(variance)}</td>
                          <td className="px-4 py-2 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                status === 'Over!'
                                  ? 'bg-rose-100 text-rose-700'
                                  : status === 'Under'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. TRANSACTIONS */}
      {subTab === 'transactions' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddOrUpdateTx}
            className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-2 sm:grid-cols-7 gap-2"
          >
            <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" required />
            <select value={txPerson} onChange={(e) => setTxPerson(e.target.value as TxRow['person'])} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
              <option value="Vipin">Vipin</option>
              <option value="Abha">Abha</option>
              <option value="Joint">Joint</option>
            </select>
            <select value={txType} onChange={(e) => setTxType(e.target.value as TxType)} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
              <option value="Expense">Expense</option>
              <option value="Income">Income</option>
              <option value="Saving">Saving</option>
              <option value="Investment">Investment</option>
            </select>
            <select value={txCategory} onChange={(e) => setTxCategory(e.target.value)} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
              {allCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="number" placeholder="Amount (₹)" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" required />
            <select value={txAccount} onChange={(e) => setTxAccount(e.target.value)} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
              {allAccounts.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
              {editingTxId ? <RiCheckLine className="w-3.5 h-3.5" /> : <RiAddLine className="w-3.5 h-3.5" />}
              {editingTxId ? 'Update' : 'Add'}
            </button>
            <input type="text" placeholder="Notes..." value={txNotes} onChange={(e) => setTxNotes(e.target.value)} className="col-span-2 sm:col-span-6 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
            {editingTxId && (
              <button
                type="button"
                onClick={() => {
                  setEditingTxId(null);
                  setTxAmount('');
                  setTxNotes('');
                }}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
              >
                <RiCloseLine className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Person</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-left">Category</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-left">Account</th>
                  <th className="px-3 py-2 text-left">Notes</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 tabular-nums">{t.date}</td>
                    <td className="px-3 py-2">{t.person}</td>
                    <td className="px-3 py-2">{t.type}</td>
                    <td className="px-3 py-2 font-medium">{t.category}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(t.amount)}</td>
                    <td className="px-3 py-2 text-slate-600">{t.account}</td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[160px]">{t.notes}</td>
                    <td className="px-3 py-2 text-right space-x-1">
                      <button type="button" onClick={() => startEditTx(t)} className="p-1 text-slate-400 hover:text-indigo-600"><RiEditLine className="w-3.5 h-3.5 inline" /></button>
                      <button type="button" onClick={() => setData((p) => ({ ...p, transactions: p.transactions.filter((x) => x.id !== t.id) }))} className="p-1 text-slate-400 hover:text-rose-600"><RiDeleteBin6Line className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. MONTHLY BUDGET */}
      {subTab === 'budget' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">Bucket</th>
                <th className="px-4 py-2 text-right">Monthly Plan (₹)</th>
                <th className="px-4 py-2 text-right">Vipin ({Math.round(vipinShare * 1000) / 10}%)</th>
                <th className="px-4 py-2 text-right">Abha ({Math.round((1 - vipinShare) * 1000) / 10}%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.budgets.map((b) => {
                const vShare = Math.round(b.monthlyPlan * vipinShare);
                const aShare = b.monthlyPlan - vShare;
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-2 font-medium text-slate-800">{b.category}</td>
                    <td className="px-4 py-2 text-slate-500">{b.bucket}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        value={b.monthlyPlan}
                        onChange={(e) =>
                          setData((p) => ({
                            ...p,
                            budgets: p.budgets.map((x) =>
                              x.id === b.id ? { ...x, monthlyPlan: Math.max(0, Number(e.target.value)) } : x
                            ),
                          }))
                        }
                        className="w-24 rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">{fmt(vShare)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">{fmt(aShare)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. GOALS & BABY PLAN */}
      {subTab === 'goals' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Goal Name</th>
                  <th className="px-4 py-2 text-left">Type</th>
                  <th className="px-4 py-2 text-right">2027 Target (₹)</th>
                  <th className="px-4 py-2 text-right">Saved So Far</th>
                  <th className="px-4 py-2 text-right">Remaining</th>
                  <th className="px-4 py-2 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.goals.map((g) => {
                  const saved = data.transactions
                    .filter((t) => t.type === g.type && t.category === g.name)
                    .reduce((s, t) => s + t.amount, 0);
                  const rem = Math.max(0, g.target2027 - saved);
                  const pct = g.target2027 > 0 ? Math.min(100, (saved / g.target2027) * 100) : 0;
                  return (
                    <tr key={g.id}>
                      <td className="px-4 py-2 font-medium text-slate-800">{g.name}</td>
                      <td className="px-4 py-2 text-slate-500">{g.type}</td>
                      <td className="px-4 py-2 text-right">
                        <input
                          type="number"
                          value={g.target2027}
                          onChange={(e) =>
                            setData((p) => ({
                              ...p,
                              goals: p.goals.map((x) =>
                                x.id === g.id ? { ...x, target2027: Math.max(0, Number(e.target.value)) } : x
                              ),
                            }))
                          }
                          className="w-28 rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-emerald-700 font-semibold">{fmt(saved)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmt(rem)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{pct.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. ACCOUNTS & NET WORTH */}
      {subTab === 'accounts' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-900">
              Bank Accounts (Auto-Updated from Transactions)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Account</th>
                  <th className="px-4 py-2 text-left">Owner</th>
                  <th className="px-4 py-2 text-right">Opening Bal (₹)</th>
                  <th className="px-4 py-2 text-right">Inflows</th>
                  <th className="px-4 py-2 text-right">Outflows</th>
                  <th className="px-4 py-2 text-right">Current Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.accounts.map((a) => {
                  const inflows = data.transactions
                    .filter((t) => t.account === a.name && (t.type === 'Income' || t.type === 'Saving'))
                    .reduce((s, t) => s + t.amount, 0);
                  const outflows = data.transactions
                    .filter((t) => t.account === a.name && (t.type === 'Expense' || t.type === 'Investment'))
                    .reduce((s, t) => s + t.amount, 0);
                  const bal = a.openingBalance + inflows - outflows;
                  return (
                    <tr key={a.id}>
                      <td className="px-4 py-2 font-medium text-slate-800">{a.name}</td>
                      <td className="px-4 py-2 text-slate-500">{a.owner}</td>
                      <td className="px-4 py-2 text-right">
                        <input
                          type="number"
                          value={a.openingBalance}
                          onChange={(e) =>
                            setData((p) => ({
                              ...p,
                              accounts: p.accounts.map((x) =>
                                x.id === a.id ? { ...x, openingBalance: Number(e.target.value) } : x
                              ),
                            }))
                          }
                          className="w-24 rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-emerald-700">{fmt(inflows)}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-rose-600">{fmt(outflows)}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmt(bal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-900">
              Real Estate &amp; Net Worth
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {data.assets.map((as) => (
                  <tr key={as.id}>
                    <td className="px-4 py-2 font-medium text-slate-800">{as.name}</td>
                    <td className="px-4 py-2 text-slate-500">{as.details}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        value={as.value}
                        onChange={(e) =>
                          setData((p) => ({
                            ...p,
                            assets: p.assets.map((x) =>
                              x.id === as.id ? { ...x, value: Number(e.target.value) } : x
                            ),
                          }))
                        }
                        className="w-32 rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. WHO PAYS WHAT */}
      {subTab === 'whopays' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-900">
            Salary-Day Auto-Transfers (Standing Instructions)
          </div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Owner</th>
                <th className="px-4 py-2 text-left">Action</th>
                <th className="px-4 py-2 text-left">From → To</th>
                <th className="px-4 py-2 text-right">Amount (₹)</th>
                <th className="px-4 py-2 text-left">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.standingInstructions.map((si) => (
                <tr key={si.id}>
                  <td className="px-4 py-2 font-medium text-slate-800">{si.owner}</td>
                  <td className="px-4 py-2 text-slate-600">{si.action}</td>
                  <td className="px-4 py-2 text-slate-600">{si.fromTo}</td>
                  <td className="px-4 py-2 text-right">
                    <input
                      type="number"
                      value={si.amount}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          standingInstructions: p.standingInstructions.map((x) =>
                            x.id === si.id ? { ...x, amount: Math.max(0, Number(e.target.value)) } : x
                          ),
                        }))
                      }
                      className="w-24 rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-2 text-slate-500">{si.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
