import React, { useMemo, useRef, useState } from 'react';
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiDownload2Line,
  RiFileExcel2Line,
  RiUploadCloud2Line,
} from 'react-icons/ri';
import * as XLSX from 'xlsx';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  type AssetClass,
  type FinanceBucket,
  type RecurringBillCategory,
} from '../types/cadence';
import { Modal } from './Modal';

type FinanceSheetTarget =
  | 'auto'
  | 'transactions'
  | 'reserves'
  | 'bills'
  | 'investments';

interface ParsedTxRow {
  title: string;
  type: 'Income' | 'Expense';
  bucket: FinanceBucket;
  category: string;
  amount: number;
  date: string;
  recurring: boolean;
}

interface ParsedReserveRow {
  keyOrTitle: string;
  currentBalance: number;
  targetAmount?: number;
}

interface ParsedBillRow {
  title: string;
  category: RecurringBillCategory;
  amount: number;
  dueDay: number;
  autopay: boolean;
  paidThisMonth: boolean;
}

interface ParsedInvestmentRow {
  name: string;
  assetClass: AssetClass;
  investedAmount: number;
  currentValue: number;
  notes?: string;
}

interface FinanceImportExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegacyPaste?: () => void;
}

function pickCell(row: Record<string, unknown>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = alias.toLowerCase();
    const found = entries.find(([k]) => k.trim().toLowerCase() === target);
    if (found && String(found[1] ?? '').trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return '';
}

function parseNumber(val: string, fallback = 0): number {
  const cleaned = val.replace(/[₹$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeBucket(raw: string): FinanceBucket {
  const lower = raw.toLowerCase();
  if (lower.includes('startup') || lower.includes('project')) return 'Startup';
  if (lower.includes('joint') || lower.includes('family') || lower.includes('invest')) {
    return 'Joint';
  }
  return 'Personal';
}

function normalizeAssetClass(raw: string): AssetClass {
  const lower = raw.toLowerCase();
  if (lower.includes('real') || lower.includes('land') || lower.includes('property')) {
    return 'Real Estate / Land';
  }
  if (lower.includes('fixed') || lower.includes('fd') || lower.includes('ppf')) {
    return 'Fixed Income';
  }
  if (lower.includes('gold') || lower.includes('silver')) return 'Gold / Commodity';
  if (lower.includes('cash') || lower.includes('liquid')) return 'Cash / Liquid';
  return 'Equity / Index';
}

export function FinanceImportExportModal({
  open,
  onClose,
  onOpenLegacyPaste,
}: FinanceImportExportModalProps) {
  const {
    state,
    addTransaction,
    updateReserveGoal,
    addBill,
    addInvestment,
    updateInvestmentValue,
  } = useCadence();

  const [mode, setMode] = useState<'import' | 'export'>('import');
  const [target, setTarget] = useState<FinanceSheetTarget>('auto');
  const [fileName, setFileName] = useState('');
  const [sheetsData, setSheetsData] = useState<
    Record<string, Record<string, unknown>[]>
  >({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [defaultDate] = useState(() => new Date().toISOString().slice(0, 10));
  const fileRef = useRef<HTMLInputElement>(null);

  const resetImport = () => {
    setFileName('');
    setSheetsData({});
    setParseError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  // --- EXPORT HANDLERS ---
  const exportFullWorkbook = () => {
    const wb = XLSX.utils.book_new();

    const txRows = state.transactions.map((t) => ({
      Title: t.title,
      Type: t.type,
      Bucket: t.bucket,
      Category: t.category,
      Amount: t.amount,
      Date: t.date,
      Recurring: t.recurring ? 'Yes' : 'No',
    }));
    const txWs = XLSX.utils.json_to_sheet(
      txRows.length > 0
        ? txRows
        : [
            {
              Title: 'Monthly Salary',
              Type: 'Income',
              Bucket: 'Personal',
              Category: 'Salary & Income',
              Amount: 132000,
              Date: new Date().toISOString().slice(0, 10),
              Recurring: 'Yes',
            },
          ]
    );
    txWs['!cols'] = [
      { wch: 28 },
      { wch: 10 },
      { wch: 12 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 10 },
    ];
    XLSX.utils.book_append_sheet(wb, txWs, 'Transactions');

    const resRows = state.reserveGoals.map((r) => ({
      Title: r.title,
      Key: r.key,
      'Current Balance': r.currentBalance,
      'Target Amount': r.targetAmount,
    }));
    const resWs = XLSX.utils.json_to_sheet(resRows);
    resWs['!cols'] = [
      { wch: 26 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, resWs, 'Savings & Reserves');

    const billRows = state.bills.map((b) => ({
      Title: b.title,
      Category: b.category,
      Amount: b.amount,
      'Due Day': b.dueDay,
      Autopay: b.autopay ? 'Yes' : 'No',
      'Paid This Month': b.paidThisMonth ? 'Yes' : 'No',
    }));
    const billWs = XLSX.utils.json_to_sheet(billRows);
    billWs['!cols'] = [
      { wch: 26 },
      { wch: 18 },
      { wch: 12 },
      { wch: 10 },
      { wch: 10 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, billWs, 'Recurring Bills');

    const invRows = state.investments.map((inv) => ({
      Name: inv.name,
      'Asset Class': inv.assetClass,
      'Invested Amount': inv.investedAmount,
      'Current Value': inv.currentValue,
      Notes: inv.notes ?? '',
    }));
    const invWs = XLSX.utils.json_to_sheet(invRows);
    invWs['!cols'] = [
      { wch: 26 },
      { wch: 20 },
      { wch: 16 },
      { wch: 16 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, invWs, 'Investments');

    const siRows = state.standingInstructions.map((si) => ({
      Step: si.step,
      Title: si.title,
      'Target Account': si.targetAccount,
      Bucket: si.bucket,
      Amount: si.amount,
      Executed: si.executedThisMonth ? 'Yes' : 'No',
    }));
    const siWs = XLSX.utils.json_to_sheet(siRows);
    siWs['!cols'] = [
      { wch: 8 },
      { wch: 26 },
      { wch: 24 },
      { wch: 12 },
      { wch: 14 },
      { wch: 10 },
    ];
    XLSX.utils.book_append_sheet(wb, siWs, 'Monthly Transfers');

    const bdayRows = (state.birthdaysEvents ?? []).map((ev) => ({
      Name: ev.name,
      Date: ev.date,
      Budget: ev.budgetAmount,
      Actual: ev.actualAmount ?? '',
      Status: ev.status,
      'Gift Idea': ev.giftIdea ?? '',
    }));
    if (bdayRows.length > 0) {
      const bdayWs = XLSX.utils.json_to_sheet(bdayRows);
      XLSX.utils.book_append_sheet(wb, bdayWs, 'Birthdays & Events');
    }

    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `veeos-finance-workbook-${stamp}.xlsx`);
    setStatusMsg('Exported complete Finance workbook (.xlsx)');
  };

  const downloadTemplate = (kind: FinanceSheetTarget) => {
    const wb = XLSX.utils.book_new();
    const today = new Date().toISOString().slice(0, 10);

    const addTxSheet = () => {
      const ws = XLSX.utils.json_to_sheet([
        {
          Title: 'Monthly Salary Credit',
          Type: 'Income',
          Bucket: 'Personal',
          Category: 'Salary & Income',
          Amount: 132000,
          Date: today,
          Recurring: 'Yes',
        },
        {
          Title: 'Groceries & Home Supplies',
          Type: 'Expense',
          Bucket: 'Joint',
          Category: 'Home & Groceries',
          Amount: 4500,
          Date: today,
          Recurring: 'No',
        },
      ]);
      ws['!cols'] = [
        { wch: 28 },
        { wch: 10 },
        { wch: 12 },
        { wch: 20 },
        { wch: 12 },
        { wch: 14 },
        { wch: 10 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Transactions');
    };

    const addReservesSheet = () => {
      const ws = XLSX.utils.json_to_sheet([
        {
          Title: 'Emergency Fund',
          Key: 'emergency',
          'Current Balance': 250000,
          'Target Amount': 600000,
        },
        {
          Title: 'Travel & Family Reserve',
          Key: 'travel',
          'Current Balance': 65000,
          'Target Amount': 150000,
        },
      ]);
      ws['!cols'] = [{ wch: 26 }, { wch: 14 }, { wch: 16 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Savings & Reserves');
    };

    const addBillsSheet = () => {
      const ws = XLSX.utils.json_to_sheet([
        {
          Title: 'Home Rent',
          Category: 'Rent / Home',
          Amount: 28000,
          'Due Day': 5,
          Autopay: 'Yes',
          'Paid This Month': 'No',
        },
        {
          Title: 'Nifty 50 Index SIP',
          Category: 'SIP / Invest',
          Amount: 20000,
          'Due Day': 10,
          Autopay: 'Yes',
          'Paid This Month': 'Yes',
        },
      ]);
      ws['!cols'] = [
        { wch: 24 },
        { wch: 16 },
        { wch: 12 },
        { wch: 10 },
        { wch: 10 },
        { wch: 16 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Recurring Bills');
    };

    const addInvSheet = () => {
      const ws = XLSX.utils.json_to_sheet([
        {
          Name: 'Nifty 50 Index Fund',
          'Asset Class': 'Equity / Index',
          'Invested Amount': 400000,
          'Current Value': 465000,
          Notes: 'Long-term core portfolio',
        },
        {
          Name: 'PPF & Sovereign Gold',
          'Asset Class': 'Fixed Income',
          'Invested Amount': 200000,
          'Current Value': 224000,
          Notes: 'Tax-free debt anchor',
        },
      ]);
      ws['!cols'] = [
        { wch: 24 },
        { wch: 18 },
        { wch: 16 },
        { wch: 16 },
        { wch: 28 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Investments');
    };

    if (kind === 'auto') {
      addTxSheet();
      addReservesSheet();
      addBillsSheet();
      addInvSheet();
      XLSX.writeFile(wb, 'veeos-finance-template-all.xlsx');
      setStatusMsg('Downloaded multi-sheet Finance template (.xlsx)');
    } else if (kind === 'transactions') {
      addTxSheet();
      XLSX.writeFile(wb, 'veeos-transactions-template.xlsx');
      setStatusMsg('Downloaded Transactions template (.xlsx)');
    } else if (kind === 'reserves') {
      addReservesSheet();
      XLSX.writeFile(wb, 'veeos-savings-reserves-template.xlsx');
      setStatusMsg('Downloaded Savings & Reserves template (.xlsx)');
    } else if (kind === 'bills') {
      addBillsSheet();
      XLSX.writeFile(wb, 'veeos-bills-template.xlsx');
      setStatusMsg('Downloaded Recurring Bills template (.xlsx)');
    } else {
      addInvSheet();
      XLSX.writeFile(wb, 'veeos-investments-template.xlsx');
      setStatusMsg('Downloaded Investments template (.xlsx)');
    }
  };

  // --- IMPORT PARSER ---
  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setStatusMsg(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buf = new Uint8Array(reader.result as ArrayBuffer);
        const wb = XLSX.read(buf, { type: 'array' });
        if (wb.SheetNames.length === 0) {
          setParseError('No sheets found in this workbook.');
          setSheetsData({});
          return;
        }
        const collected: Record<string, Record<string, unknown>[]> = {};
        for (const name of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
            wb.Sheets[name],
            { defval: '' }
          );
          if (rows.length > 0) {
            collected[name] = rows;
          }
        }
        if (Object.keys(collected).length === 0) {
          setParseError('All sheets in this file are empty.');
          setSheetsData({});
          return;
        }
        setSheetsData(collected);
      } catch {
        setParseError('Could not read file. Upload a valid .xlsx, .xls, or .csv.');
        setSheetsData({});
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const parsedBundle = useMemo(() => {
    const txs: ParsedTxRow[] = [];
    const reserves: ParsedReserveRow[] = [];
    const bills: ParsedBillRow[] = [];
    const investments: ParsedInvestmentRow[] = [];
    const today = defaultDate;

    for (const [sheetName, rows] of Object.entries(sheetsData)) {
      const sLower = sheetName.toLowerCase();
      const firstRowKeys = Object.keys(rows[0] ?? {}).map((k) => k.toLowerCase());

      let sheetKind: Exclude<FinanceSheetTarget, 'auto'> = 'transactions';
      if (target !== 'auto') {
        sheetKind = target;
      } else if (
        sLower.includes('reserve') ||
        sLower.includes('saving') ||
        firstRowKeys.some((k) => k.includes('current balance') || k.includes('target amount'))
      ) {
        sheetKind = 'reserves';
      } else if (
        sLower.includes('bill') ||
        firstRowKeys.some((k) => k.includes('due day') || k.includes('autopay'))
      ) {
        sheetKind = 'bills';
      } else if (
        sLower.includes('invest') ||
        firstRowKeys.some((k) => k.includes('asset class') || k.includes('current value'))
      ) {
        sheetKind = 'investments';
      }

      if (sheetKind === 'transactions') {
        for (const row of rows) {
          const title = pickCell(row, ['Title', 'Description', 'Name', 'Item']);
          const amt = parseNumber(pickCell(row, ['Amount', 'Value', 'Price', 'INR']));
          if (!title || amt <= 0) continue;
          const rawType = pickCell(row, ['Type', 'Flow']);
          const type: 'Income' | 'Expense' = /income|salary|credit|revenue/i.test(rawType)
            ? 'Income'
            : 'Expense';
          const bucket = normalizeBucket(pickCell(row, ['Bucket', 'Wallet', 'Zone']));
          const category =
            pickCell(row, ['Category', 'Group']) ||
            (type === 'Income' ? 'Salary & Income' : 'General');
          const date = pickCell(row, ['Date', 'Day']) || today;
          const recRaw = pickCell(row, ['Recurring', 'Monthly']);
          const recurring = /^(yes|true|1|y)$/i.test(recRaw);
          txs.push({ title, type, bucket, category, amount: amt, date, recurring });
        }
      } else if (sheetKind === 'reserves') {
        for (const row of rows) {
          const keyOrTitle =
            pickCell(row, ['Key', 'Title', 'Reserve', 'Goal', 'Name']);
          const curStr = pickCell(row, ['Current Balance', 'Balance', 'Saved', 'Amount']);
          if (!keyOrTitle || !curStr) continue;
          const currentBalance = parseNumber(curStr);
          const targetStr = pickCell(row, ['Target Amount', 'Target', 'Goal Amount']);
          reserves.push({
            keyOrTitle,
            currentBalance,
            targetAmount: targetStr ? parseNumber(targetStr) : undefined,
          });
        }
      } else if (sheetKind === 'bills') {
        for (const row of rows) {
          const title = pickCell(row, ['Title', 'Bill', 'Name']);
          const amount = parseNumber(pickCell(row, ['Amount', 'Value', 'Cost']));
          if (!title || amount <= 0) continue;
          const category = (pickCell(row, ['Category', 'Type']) ||
            'Rent / Home') as RecurringBillCategory;
          const dueDay = Math.min(
            31,
            Math.max(1, parseNumber(pickCell(row, ['Due Day', 'Day', 'Due']), 5))
          );
          const autopay = /^(yes|true|1|y)$/i.test(pickCell(row, ['Autopay', 'Auto']));
          const paidThisMonth = /^(yes|true|1|y)$/i.test(
            pickCell(row, ['Paid This Month', 'Paid'])
          );
          bills.push({ title, category, amount, dueDay, autopay, paidThisMonth });
        }
      } else if (sheetKind === 'investments') {
        for (const row of rows) {
          const name = pickCell(row, ['Name', 'Holding', 'Fund', 'Title']);
          if (!name) continue;
          const assetClass = normalizeAssetClass(
            pickCell(row, ['Asset Class', 'Class', 'Type', 'Category'])
          );
          const investedAmount = parseNumber(
            pickCell(row, ['Invested Amount', 'Invested', 'Cost'])
          );
          const currentValue = parseNumber(
            pickCell(row, ['Current Value', 'Value', 'Current']),
            investedAmount
          );
          const notes = pickCell(row, ['Notes', 'Note']) || undefined;
          investments.push({ name, assetClass, investedAmount, currentValue, notes });
        }
      }
    }

    return { txs, reserves, bills, investments };
  }, [sheetsData, target, defaultDate]);

  const totalImportCount =
    parsedBundle.txs.length +
    parsedBundle.reserves.length +
    parsedBundle.bills.length +
    parsedBundle.investments.length;

  const handleConfirmImport = () => {
    if (totalImportCount === 0) return;

    parsedBundle.txs.forEach((tx) => addTransaction(tx));

    parsedBundle.reserves.forEach((res) => {
      const needle = res.keyOrTitle.toLowerCase();
      const matched = state.reserveGoals.find(
        (g) =>
          g.key.toLowerCase() === needle ||
          g.title.toLowerCase().includes(needle) ||
          needle.includes(g.title.toLowerCase())
      );
      if (matched) {
        updateReserveGoal(matched.id, {
          currentBalance: res.currentBalance,
          ...(typeof res.targetAmount === 'number' && res.targetAmount > 0
            ? { targetAmount: res.targetAmount }
            : {}),
        });
      }
    });

    parsedBundle.bills.forEach((b) => addBill(b));

    parsedBundle.investments.forEach((inv) => {
      const existing = state.investments.find(
        (i) => i.name.toLowerCase() === inv.name.toLowerCase()
      );
      if (existing) {
        updateInvestmentValue(existing.id, inv.currentValue);
      } else {
        addInvestment(inv);
      }
    });

    const parts: string[] = [];
    if (parsedBundle.txs.length) parts.push(`${parsedBundle.txs.length} transactions`);
    if (parsedBundle.reserves.length) parts.push(`${parsedBundle.reserves.length} reserves`);
    if (parsedBundle.bills.length) parts.push(`${parsedBundle.bills.length} bills`);
    if (parsedBundle.investments.length) parts.push(`${parsedBundle.investments.length} investments`);
    setStatusMsg(`Imported ${parts.join(', ')}`);
    resetImport();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        setStatusMsg(null);
        resetImport();
        onClose();
      }}
      title="Finance Import / Export"
      subtitle="Import or export Transactions, Savings & Reserves, Bills, and Investments in Excel (.xlsx / .csv)"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Top Segmented Mode Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('import');
                setStatusMsg(null);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                mode === 'import'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#64748B] hover:text-[#18181B]'
              }`}
            >
              Import Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('export');
                setStatusMsg(null);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                mode === 'export'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#64748B] hover:text-[#18181B]'
              }`}
            >
              Export &amp; Templates
            </button>
          </div>

          {onOpenLegacyPaste && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegacyPaste();
              }}
              className="text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
            >
              Smart Text / JSON Paste →
            </button>
          )}
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#15803D]">
            <RiCheckLine className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <span>{statusMsg}</span>
          </div>
        )}

        {mode === 'export' ? (
          <div className="space-y-4">
            {/* Full Workbook Export */}
            <div className="flex flex-col gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13.5px] font-bold text-[#14532D]">
                  Export Complete Finance Workbook
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#15803D]">
                  Downloads all Transactions, Savings &amp; Reserves, Bills, Investments, Monthly Transfers &amp; Events in one .xlsx file.
                </p>
              </div>
              <button
                type="button"
                onClick={exportFullWorkbook}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#15803D]"
              >
                <RiDownload2Line className="h-4 w-4" />
                Export .xlsx
              </button>
            </div>

            {/* Blank / Sample Templates */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-bold text-[#18181B]">
                    Download Import Templates (.xlsx)
                  </div>
                  <p className="text-[11.5px] text-[#6B7280]">
                    Pre-formatted sheets with sample rows ready to fill and re-upload.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadTemplate('auto')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#27272A]"
                >
                  <RiFileExcel2Line className="h-3.5 w-3.5" />
                  All-in-One Template
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'transactions', label: 'Transactions' },
                    { id: 'reserves', label: 'Savings & Reserves' },
                    { id: 'bills', label: 'Recurring Bills' },
                    { id: 'investments', label: 'Investments' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => downloadTemplate(item.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-2 text-[11.5px] font-semibold text-[#18181B] hover:border-[#CBD5E1] hover:bg-[#F3F4F6]"
                  >
                    <RiDownload2Line className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Sheet / Target selector + Quick Template */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative">
                <select
                  aria-label="Import target section"
                  value={target}
                  onChange={(e) => setTarget(e.target.value as FinanceSheetTarget)}
                  className="appearance-none rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-3 pr-8 text-[12px] font-semibold text-[#18181B] focus:border-[#4F46E5] focus:outline-none"
                >
                  <option value="auto">Auto-Detect Multi-Sheet Workbook</option>
                  <option value="transactions">Transactions</option>
                  <option value="reserves">Savings &amp; Reserves</option>
                  <option value="bills">Recurring Bills</option>
                  <option value="investments">Investments</option>
                </select>
                <RiArrowDownSLine className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              </div>

              <button
                type="button"
                onClick={() => downloadTemplate(target)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[11.5px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
              >
                <RiDownload2Line className="h-3.5 w-3.5" />
                Download Template (.xlsx)
              </button>
            </div>

            {/* File Dropzone */}
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F9FAFB] p-5 text-center">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFilePick}
                className="hidden"
              />
              <RiFileExcel2Line className="mx-auto h-7 w-7 text-[#16A34A]" />
              <div className="mt-2 text-[13px] font-semibold text-[#18181B]">
                {fileName || 'Upload Finance Spreadsheet (.xlsx, .xls, .csv)'}
              </div>
              <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                Supports single sheets or multi-tab workbooks with Transactions, Savings &amp; Reserves, Bills, and Investments.
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#18181B] hover:bg-[#F3F4F6]"
              >
                <RiUploadCloud2Line className="h-4 w-4 text-[#4F46E5]" />
                {fileName ? 'Choose Different File' : 'Select Spreadsheet'}
              </button>
            </div>

            {parseError && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#DC2626]">
                {parseError}
              </div>
            )}

            {/* Preview Summary */}
            {Object.keys(sheetsData).length > 0 && !parseError && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-[11.5px] font-semibold tabular-nums">
                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#18181B]">
                    Transactions: {parsedBundle.txs.length}
                  </span>
                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#18181B]">
                    Savings &amp; Reserves: {parsedBundle.reserves.length}
                  </span>
                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#18181B]">
                    Bills: {parsedBundle.bills.length}
                  </span>
                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#18181B]">
                    Investments: {parsedBundle.investments.length}
                  </span>
                </div>

                {parsedBundle.txs.length > 0 && (
                  <div className="max-h-40 overflow-auto rounded-xl border border-[#E5E7EB] bg-white">
                    <table className="w-full text-left text-[11.5px]">
                      <thead className="border-b border-[#E5E7EB] bg-[#F8F9FB] text-[10.5px] font-semibold uppercase text-[#64748B]">
                        <tr>
                          <th className="px-3 py-1.5">Title</th>
                          <th className="px-3 py-1.5">Type</th>
                          <th className="px-3 py-1.5">Bucket</th>
                          <th className="px-3 py-1.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {parsedBundle.txs.slice(0, 6).map((tx, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-1.5 font-medium text-[#18181B]">
                              {tx.title}
                            </td>
                            <td className="px-3 py-1.5 text-[#64748B]">{tx.type}</td>
                            <td className="px-3 py-1.5 text-[#64748B]">{tx.bucket}</td>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                              {formatMoney(tx.amount, state.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8F9FB]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={totalImportCount === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#27272A] disabled:opacity-40"
              >
                <RiCheckLine className="h-4 w-4" />
                Import {totalImportCount} Item{totalImportCount === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
