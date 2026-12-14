import React, { useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  formatMoney,
  type EnergyLevel,
  type FinanceBucket,
  type NoteScope,
} from '../types/cadence';
import { Modal } from './Modal';

export type ImportLogKind = 'Transactions' | 'Tasks' | 'Notes';

export type FinanceMappingType =
  | 'Salary'
  | 'Daily Expense'
  | 'Weekly Expense'
  | 'Funding'
  | 'Investment'
  | 'Business Expense';

interface ImportLogsModalProps {
  open: boolean;
  onClose: () => void;
  defaultKind?: ImportLogKind;
}

const FINANCE_MAPPING_OPTIONS: FinanceMappingType[] = [
  'Daily Expense',
  'Weekly Expense',
  'Salary',
  'Funding',
  'Investment',
  'Business Expense',
];

function inferFinanceMapping(text: string): FinanceMappingType {
  const lower = text.toLowerCase();
  if (
    /\b(salary|payroll|stipend|bonus|paycheck|wage)\b/i.test(lower)
  ) {
    return 'Salary';
  }
  if (
    /\b(funding|seed|investor|grant|client retainer|revenue|payout|sale)\b/i.test(
      lower
    )
  ) {
    return 'Funding';
  }
  if (
    /\b(sip|nifty|etf|mutual fund|stock|equity|gold|ppf|fd|invest)\b/i.test(
      lower
    )
  ) {
    return 'Investment';
  }
  if (
    /\b(weekly|grocery|groceries|rent|utility|utilities|wifi|electricity)\b/i.test(
      lower
    )
  ) {
    return 'Weekly Expense';
  }
  if (
    /\b(server|saas|hosting|domain|ads|contractor|software|marketing)\b/i.test(
      lower
    )
  ) {
    return 'Business Expense';
  }
  return 'Daily Expense';
}

function mapFinanceRowConfig(
  mapping: FinanceMappingType,
  fallbackBucket: FinanceBucket
): {
  type: 'Income' | 'Expense';
  bucket: FinanceBucket;
  category: string;
} {
  switch (mapping) {
    case 'Salary':
      return {
        type: 'Income',
        bucket: 'Personal',
        category: 'Salary & Income',
      };
    case 'Funding':
      return {
        type: 'Income',
        bucket: 'Startup',
        category: 'Project Funding',
      };
    case 'Investment':
      return {
        type: 'Expense',
        bucket: 'Joint',
        category: 'Investments & Savings',
      };
    case 'Weekly Expense':
      return {
        type: 'Expense',
        bucket: fallbackBucket === 'Startup' ? 'Joint' : fallbackBucket,
        category: 'Weekly Expenses',
      };
    case 'Business Expense':
      return {
        type: 'Expense',
        bucket: 'Startup',
        category: 'Project & Business',
      };
    case 'Daily Expense':
    default:
      return {
        type: 'Expense',
        bucket: fallbackBucket,
        category: 'Daily Expenses',
      };
  }
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out.map((s) => s.replace(/^"|"$/g, '').trim());
}

export function ImportLogsModal({
  open,
  onClose,
  defaultKind = 'Transactions',
}: ImportLogsModalProps) {
  const { state, importLogsBatch } = useCadence();
  const fileRef = useRef<HTMLInputElement>(null);

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [kind, setKind] = useState<ImportLogKind>(defaultKind);
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [defaultBucket, setDefaultBucket] = useState<FinanceBucket>('Personal');
  const [rowMappingOverrides, setRowMappingOverrides] = useState<
    Record<number, FinanceMappingType>
  >({});
  const [defaultProjectId, setDefaultProjectId] = useState(
    state.projects.find((p) => p.status === 'Active')?.id ??
      state.projects[0]?.id ??
      ''
  );
  const [defaultAssignee, setDefaultAssignee] = useState(
    state.teamMembers[0] ?? 'Me'
  );
  const [defaultPriority, setDefaultPriority] = useState(
    state.priorityLevels.includes('Medium')
      ? 'Medium'
      : (state.priorityLevels[0] ?? 'Medium')
  );
  const [defaultEnergy, setDefaultEnergy] = useState<EnergyLevel>('Medium Ops');
  const [defaultNoteScope, setDefaultNoteScope] = useState<NoteScope>('Office');
  const [importedMsg, setImportedMsg] = useState<string | null>(null);

  const effectiveProjectId = state.projects.some(
    (p) => p.id === defaultProjectId
  )
    ? defaultProjectId
    : (state.projects.find((p) => p.status === 'Active')?.id ??
      state.projects[0]?.id ??
      '');

  const parsedTransactions = useMemo(() => {
    if (kind !== 'Transactions' || !rawText.trim()) return [];
    const trimmed = rawText.trim();

    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed) as Record<string, unknown>[];
        return arr
          .map((row, idx) => {
            const amount = Math.abs(
              Number(row.amount ?? row.Amount ?? row.debit ?? row.credit ?? 0)
            );
            const title = String(
              row.title ??
                row.Title ??
                row.description ??
                row.narration ??
                'Log Entry'
            );
            const inferred = inferFinanceMapping(
              `${title} ${String(row.category ?? '')} ${String(row.type ?? '')}`
            );
            const mapping = rowMappingOverrides[idx] ?? inferred;
            const cfg = mapFinanceRowConfig(mapping, defaultBucket);
            return {
              title,
              mapping,
              type: cfg.type,
              bucket: cfg.bucket,
              category: cfg.category,
              amount: Math.round(amount),
              date: String(row.date ?? row.Date ?? today).slice(0, 10) || today,
            };
          })
          .filter((r) => r.title && r.amount > 0);
      } catch {
        // fall through to CSV/text lines
      }
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    return lines
      .filter((line, idx) => {
        if (
          idx === 0 &&
          /\b(date|title|description|amount|narration)\b/i.test(line) &&
          !/\d{3,}/.test(line)
        ) {
          return false;
        }
        return true;
      })
      .map((line, idx) => {
        const parts = line.includes('|')
          ? line.split('|').map((s) => s.trim())
          : splitCsvLine(line);

        const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
        const date = dateMatch ? dateMatch[1] : today;
        const numbers = parts
          .map((p) => Number(p.replace(/[₹$€,\s]/g, '')))
          .filter((n) => !Number.isNaN(n) && n > 0);
        const amount = Math.round(numbers[numbers.length - 1] ?? 0);

        const textCols = parts.filter((p) => {
          if (!p) return false;
          if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return false;
          const stripped = p.replace(/[₹$€,\s.-]/g, '');
          if (stripped && /^\d+$/.test(stripped)) return false;
          if (
            /^(income|expense|credit|debit|personal|joint|startup)$/i.test(p)
          ) {
            return false;
          }
          return true;
        });

        const inferred = inferFinanceMapping(line);
        const mapping = rowMappingOverrides[idx] ?? inferred;
        const cfg = mapFinanceRowConfig(mapping, defaultBucket);

        return {
          title: textCols[0] ?? 'Imported Finance Entry',
          mapping,
          type: cfg.type,
          bucket: cfg.bucket,
          category: textCols[1] || cfg.category,
          amount,
          date,
        };
      })
      .filter((r) => r.amount > 0);
  }, [kind, rawText, defaultBucket, today, rowMappingOverrides]);

  const parsedTasks = useMemo(() => {
    if (kind !== 'Tasks' || !rawText.trim()) return [];
    const trimmed = rawText.trim();

    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed) as Record<string, unknown>[];
        return arr
          .map((row) => ({
            title: String(row.title ?? row.task ?? row.name ?? '').trim(),
            projectId: effectiveProjectId,
            energy:
              row.energy === 'Low Admin' ||
              row.energy === 'Medium Ops' ||
              row.energy === 'High Build'
                ? (row.energy as EnergyLevel)
                : defaultEnergy,
            priority: String(row.priority ?? defaultPriority),
            durationMinutes: Math.max(
              5,
              Number(row.durationMinutes ?? row.minutes ?? 30) || 30
            ),
            assignee: String(row.assignee ?? defaultAssignee),
          }))
          .filter((t) => Boolean(t.title));
      } catch {
        // fall through
      }
    }

    return trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((line, idx) => !(idx === 0 && /^title[,|]/i.test(line)))
      .map((line) => {
        const parts = line.includes('|')
          ? line.split('|').map((s) => s.trim())
          : splitCsvLine(line);
        const title = parts[0]?.replace(/^[-*•]\s*/, '').trim() ?? '';
        const matchedProj = parts[1]
          ? state.projects.find(
              (p) => p.name.toLowerCase() === parts[1].toLowerCase()
            )?.id
          : undefined;
        const matchedMember = parts[2]
          ? state.teamMembers.find(
              (m) => m.toLowerCase() === parts[2].toLowerCase()
            ) ?? parts[2]
          : defaultAssignee;
        const matchedPriority = parts[3] || defaultPriority;
        const minsMatch = line.match(/\b(\d{1,3})\s*(?:m|min|mins)\b/i);
        return {
          title,
          projectId: matchedProj ?? effectiveProjectId,
          energy: defaultEnergy,
          priority: matchedPriority,
          durationMinutes: minsMatch ? Math.max(5, Number(minsMatch[1])) : 30,
          assignee: matchedMember,
        };
      })
      .filter((t) => Boolean(t.title));
  }, [
    kind,
    rawText,
    effectiveProjectId,
    defaultEnergy,
    defaultPriority,
    defaultAssignee,
    state.projects,
    state.teamMembers,
  ]);

  const parsedNotes = useMemo(() => {
    if (kind !== 'Notes' || !rawText.trim()) return [];
    const trimmed = rawText.trim();

    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed) as Record<string, unknown>[];
        return arr
          .map((row) => ({
            title: String(row.title ?? 'Imported Note').trim(),
            content: String(row.content ?? row.body ?? '').trim(),
            scope:
              row.scope === 'Office' ||
              row.scope === 'Personal' ||
              row.scope === 'Startup' ||
              row.scope === 'Finance & Wealth'
                ? (row.scope as NoteScope)
                : defaultNoteScope,
            folder: String(row.folder ?? 'Imported Logs'),
            tags: Array.isArray(row.tags)
              ? row.tags.map(String)
              : ['Imported'],
          }))
          .filter((n) => n.title || n.content);
      } catch {
        // fall through
      }
    }

    return trimmed
      .split(/\r?\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block, idx) => {
        const lines = block.split(/\r?\n/);
        const firstLine = lines[0].replace(/^#+\s*/, '').trim();
        return {
          title: firstLine.slice(0, 72) || `Imported Note ${idx + 1}`,
          content: block,
          scope: defaultNoteScope,
          folder: 'Imported Logs',
          tags: ['Imported'],
        };
      });
  }, [kind, rawText, defaultNoteScope]);

  const previewCount =
    kind === 'Transactions'
      ? parsedTransactions.length
      : kind === 'Tasks'
        ? parsedTasks.length
        : parsedNotes.length;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setRowMappingOverrides({});
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (previewCount === 0) return;

    const txRows =
      kind === 'Transactions'
        ? parsedTransactions.map((t) => ({
            title: t.title,
            type: t.type,
            bucket: t.bucket,
            category: t.category,
            amount: t.amount,
            date: t.date,
          }))
        : undefined;

    const investmentRows =
      kind === 'Transactions'
        ? parsedTransactions
            .filter((t) => t.mapping === 'Investment')
            .map((t) => ({
              name: t.title,
              assetClass: 'Equity / Index' as const,
              investedAmount: t.amount,
              currentValue: t.amount,
              notes: `Imported ${t.date}`,
            }))
        : undefined;

    const imported = importLogsBatch({
      kind,
      fileName: fileName || 'Pasted Log',
      transactions: txRows,
      investments: investmentRows,
      tasks: kind === 'Tasks' ? parsedTasks : undefined,
      notes: kind === 'Notes' ? parsedNotes : undefined,
    });
    if (imported > 0) {
      setImportedMsg(`Imported ${imported} entries cleanly.`);
      setRawText('');
      setFileName('');
      setRowMappingOverrides({});
      window.setTimeout(() => {
        setImportedMsg(null);
      }, 2800);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Finance, Expenses & Logs"
      subtitle="Map CSV, JSON, or pasted rows to Salary, Daily/Weekly Expenses, Project Funding, Investments, Tasks, or Notes"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11.5px] font-medium text-[#6C6E68]">
              Import Type
            </label>
            <select
              aria-label="Import Log Type"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as ImportLogKind);
                setRowMappingOverrides({});
              }}
              className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#18191B]"
            >
              <option value="Transactions">
                Finance (Salary, Funding, Investments &amp; Expenses)
              </option>
              <option value="Tasks">Task &amp; Work Logs</option>
              <option value="Notes">Notes &amp; Meeting Logs</option>
            </select>
          </div>

          {kind === 'Transactions' && (
            <div>
              <label className="block text-[11.5px] font-medium text-[#6C6E68]">
                Default Account / Wallet
              </label>
              <select
                aria-label="Default Wallet Bucket"
                value={defaultBucket}
                onChange={(e) =>
                  setDefaultBucket(e.target.value as FinanceBucket)
                }
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#18191B]"
              >
                <option value="Personal">Personal &amp; Salary</option>
                <option value="Joint">Joint Household &amp; Savings</option>
                <option value="Startup">Business &amp; Funding</option>
              </select>
            </div>
          )}

          {kind === 'Notes' && (
            <div>
              <label className="block text-[11.5px] font-medium text-[#6C6E68]">
                Default Notebook
              </label>
              <select
                aria-label="Default Note Notebook"
                value={defaultNoteScope}
                onChange={(e) =>
                  setDefaultNoteScope(e.target.value as NoteScope)
                }
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#18191B]"
              >
                <option value="Office">Work / Office</option>
                <option value="Personal">Personal</option>
                <option value="Startup">Projects / Startup</option>
                <option value="Finance & Wealth">Finance</option>
              </select>
            </div>
          )}
        </div>

        {kind === 'Tasks' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Project
              </label>
              <select
                aria-label="Default Import Project"
                value={effectiveProjectId}
                onChange={(e) => setDefaultProjectId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px]"
              >
                {state.projects.length === 0 ? (
                  <option value="">General</option>
                ) : (
                  state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Team Member
              </label>
              <select
                aria-label="Default Import Team Member"
                value={defaultAssignee}
                onChange={(e) => setDefaultAssignee(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px]"
              >
                {state.teamMembers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Priority Level
              </label>
              <select
                aria-label="Default Import Priority"
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px]"
              >
                {state.priorityLevels.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C6E68]">
                Energy
              </label>
              <select
                aria-label="Default Import Energy"
                value={defaultEnergy}
                onChange={(e) =>
                  setDefaultEnergy(e.target.value as EnergyLevel)
                }
                className="mt-1 w-full rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px]"
              >
                <option value="Low Admin">Quick &amp; Easy</option>
                <option value="Medium Ops">Steady Focus</option>
                <option value="High Build">Deep Focus</option>
              </select>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11.5px] font-medium text-[#6C6E68]">
              Upload `.csv` / `.json` / `.log` or paste rows
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRowMappingOverrides({});
                  setRawText(
                    kind === 'Transactions'
                      ? '2026-12-01, Monthly Salary Deposit, 94000\n2026-12-05, Weekly Grocery & Household, 3200\n2026-12-08, Nifty 50 Index Monthly Investment, 15000\n2026-12-10, Client Project Payment, 25000\n2026-12-12, Daily Coffee & Commute Lunch, 450'
                      : kind === 'Tasks'
                        ? 'Review monthly vendor targets | Office Work & Analytics | Me | High | 30m\nUpdate landing page pricing section | Readymadefiles | Riya | Urgent | 45m'
                        : '# Weekly Notes\nReviewed team tasks and upcoming priorities.\n\n# Home Maintenance\nCheck terrace waterproofing before summer.'
                  );
                }}
                className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11px] font-medium text-[#4B5563] hover:text-[#18191B]"
              >
                Load Sample Format
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
              >
                Choose File
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json,.txt,.log,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>

          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setRowMappingOverrides({});
            }}
            placeholder={
              kind === 'Transactions'
                ? 'YYYY-MM-DD, Description, Amount (e.g. 2026-12-01, Monthly Salary, 45000)'
                : kind === 'Tasks'
                  ? 'Task Title | Project Name | Team Member | Priority | 30m'
                  : 'Paste markdown/text blocks separated by blank lines or a JSON array'
            }
            className="w-full rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-3 font-mono text-[12px] text-[#18191B] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
          />
        </div>

        {importedMsg && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#DCFCE7] px-3.5 py-2 text-[12px] font-medium text-[#15803D]">
            {importedMsg}
          </div>
        )}

        {previewCount > 0 && (
          <div className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-3">
            <div className="mb-2 flex items-center justify-between text-[11.5px] font-semibold text-[#18191B]">
              <span>
                Preview &amp; Mapping ({previewCount}{' '}
                {previewCount === 1 ? 'row' : 'rows'})
              </span>
              {fileName && (
                <span className="font-normal text-[#6C6E68]">{fileName}</span>
              )}
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto text-[11.5px]">
              {kind === 'Transactions' &&
                parsedTransactions.map((t, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5 tabular-nums"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-[#18191B]">
                        {t.title}
                      </div>
                      <div className="text-[10.5px] text-[#6C6E68]">
                        {t.date} · {t.bucket}
                      </div>
                    </div>
                    <select
                      aria-label={`Map category for ${t.title}`}
                      value={t.mapping}
                      onChange={(e) =>
                        setRowMappingOverrides((prev) => ({
                          ...prev,
                          [i]: e.target.value as FinanceMappingType,
                        }))
                      }
                      className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1 text-[11px] font-medium text-[#18191B]"
                    >
                      {FINANCE_MAPPING_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <span
                      className={`min-w-[76px] text-right font-semibold ${
                        t.type === 'Income'
                          ? 'text-[#15803D]'
                          : 'text-[#18191B]'
                      }`}
                    >
                      {t.type === 'Income' ? '+' : '-'}
                      {formatMoney(t.amount, state.currency)}
                    </span>
                  </div>
                ))}
              {kind === 'Tasks' &&
                parsedTasks.slice(0, 6).map((t, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5"
                  >
                    <span className="truncate font-medium text-[#18191B]">
                      {t.title}
                    </span>
                    <span className="shrink-0 text-[#6C6E68] tabular-nums">
                      {t.assignee} · {t.priority} · {t.durationMinutes}m
                    </span>
                  </div>
                ))}
              {kind === 'Notes' &&
                parsedNotes.slice(0, 6).map((n, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5"
                  >
                    <span className="truncate font-medium text-[#18191B]">
                      {n.title}
                    </span>
                    <span className="shrink-0 text-[#6C6E68]">{n.scope}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {state.importLogs.length > 0 && (
          <div className="rounded-2xl border border-[#E5E7E0] bg-white p-3">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C8E87]">
              Recent Import Logs ({state.importLogs.length})
            </div>
            <ul className="max-h-24 divide-y divide-[#F3F4EE] overflow-y-auto text-[11.5px]">
              {state.importLogs.slice(0, 5).map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 py-1.5"
                >
                  <span className="truncate text-[#18191B]">{log.summary}</span>
                  <span className="shrink-0 text-[10.5px] text-[#6C6E68] tabular-nums">
                    {log.kind} · {log.timestamp.slice(0, 10)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[#EAECE5] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#E5E7E0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#6C6E68] hover:text-[#18191B]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={previewCount === 0}
            onClick={handleConfirmImport}
            className="rounded-full bg-[#18191B] px-5 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30] disabled:opacity-40"
          >
            Import {previewCount > 0 ? `${previewCount} Entries` : 'Data'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
