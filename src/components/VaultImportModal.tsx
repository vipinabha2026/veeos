import React, { useMemo, useRef, useState } from 'react';
import {
  RiCheckLine,
  RiDownloadLine,
  RiFileExcel2Line,
  RiUploadCloud2Line,
} from 'react-icons/ri';
import * as XLSX from 'xlsx';
import type { VaultCredential, VaultDocument } from '../types/cadence';
import { Modal } from './Modal';

type ImportTarget = 'credentials' | 'documents';

interface ParsedCredentialRow {
  service: string;
  category: string;
  username: string;
  password: string;
  url?: string;
  notes?: string;
  isDuplicate: boolean;
}

interface ParsedDocumentRow {
  title: string;
  category: string;
  holder: string;
  refNumber: string;
  expiryOrRenewal: string;
  tags: string[];
  notes: string;
  isDuplicate: boolean;
}

interface VaultImportModalProps {
  open: boolean;
  defaultTarget: ImportTarget;
  existingCreds: VaultCredential[];
  existingDocs: VaultDocument[];
  onClose: () => void;
  onImportCredentials: (
    rows: Omit<VaultCredential, 'id' | 'updatedAt'>[]
  ) => Promise<void>;
  onImportDocuments: (
    rows: Omit<VaultDocument, 'id' | 'uploadedAt'>[]
  ) => void;
}

function pickCol(row: Record<string, unknown>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = alias.toLowerCase();
    const found = entries.find(
      ([k]) => k.trim().toLowerCase() === target
    );
    if (found && String(found[1] ?? '').trim()) {
      return String(found[1]).trim();
    }
  }
  return '';
}

export function VaultImportModal({
  open,
  defaultTarget,
  existingCreds,
  existingDocs,
  onClose,
  onImportCredentials,
  onImportDocuments,
}: VaultImportModalProps) {
  const [target, setTarget] = useState<ImportTarget>(defaultTarget);
  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFileName('');
    setRawRows([]);
    setParseError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const downloadTemplate = (kind: ImportTarget) => {
    const wb = XLSX.utils.book_new();
    if (kind === 'credentials') {
      const sample = [
        {
          Service: 'Google Workspace',
          Category: 'Business & SaaS',
          'Username / ID': 'founder@example.com',
          Password: 'ReplaceWithStrongPassword!',
          URL: 'https://admin.google.com',
          Notes: 'Primary workspace admin account',
        },
        {
          Service: 'HDFC NetBanking',
          Category: 'Banking',
          'Username / ID': 'CUSTID-123456',
          Password: 'ReplaceWithBankPassword!',
          URL: 'https://netbanking.hdfcbank.com',
          Notes: 'Joint savings & SIP account',
        },
      ];
      const ws = XLSX.utils.json_to_sheet(sample);
      ws['!cols'] = [
        { wch: 24 },
        { wch: 20 },
        { wch: 26 },
        { wch: 24 },
        { wch: 30 },
        { wch: 34 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Credentials');
      XLSX.writeFile(wb, 'veeos-vault-credentials-template.xlsx');
    } else {
      const sample = [
        {
          Title: 'Passport — Vipin',
          Category: 'IDs (Passport/PAN)',
          Holder: 'Self',
          'Ref Number': 'Z1234567',
          'Expiry or Renewal': '2032-08-15',
          Tags: 'ID, Travel, Primary',
          Notes: 'Original kept in home locker',
        },
        {
          Title: 'Health Insurance Policy',
          Category: 'Insurance',
          Holder: 'Joint',
          'Ref Number': 'POL-998811',
          'Expiry or Renewal': '2027-03-31',
          Tags: 'Health, Family, Renewal',
          Notes: 'Annual renewal in March',
        },
      ];
      const ws = XLSX.utils.json_to_sheet(sample);
      ws['!cols'] = [
        { wch: 28 },
        { wch: 22 },
        { wch: 14 },
        { wch: 18 },
        { wch: 18 },
        { wch: 24 },
        { wch: 32 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Documents');
      XLSX.writeFile(wb, 'veeos-vault-documents-template.xlsx');
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = new Uint8Array(reader.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) {
          setParseError('No worksheet found in this file.');
          setRawRows([]);
          return;
        }
        const sheet = wb.Sheets[firstSheet];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });
        if (rows.length === 0) {
          setParseError('The selected sheet is empty.');
          setRawRows([]);
          return;
        }
        setRawRows(rows);
      } catch {
        setParseError('Unable to read this file. Please upload a valid .xlsx, .xls, or .csv file.');
        setRawRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const parsedCreds = useMemo<ParsedCredentialRow[]>(() => {
    if (target !== 'credentials') return [];
    const existingSet = new Set(
      existingCreds.map(
        (c) => `${c.service.toLowerCase()}::${c.username.toLowerCase()}`
      )
    );
    return rawRows
      .map((row): ParsedCredentialRow | null => {
        const service = pickCol(row, ['Service', 'Platform', 'Name', 'Title', 'App']);
        const username = pickCol(row, [
          'Username / ID',
          'Username',
          'ID',
          'Email',
          'Login',
          'User',
        ]);
        const password = pickCol(row, ['Password', 'Pass', 'Secret', 'PIN']);
        const category =
          pickCol(row, ['Category', 'Group', 'Type']) || 'Business & SaaS';
        const url = pickCol(row, ['URL', 'Link', 'Website']) || undefined;
        const notes = pickCol(row, ['Notes', 'Note', 'Remarks']) || undefined;
        if (!service || !username || !password) return null;
        return {
          service,
          category,
          username,
          password,
          url,
          notes,
          isDuplicate: existingSet.has(
            `${service.toLowerCase()}::${username.toLowerCase()}`
          ),
        };
      })
      .filter((r): r is ParsedCredentialRow => r !== null);
  }, [target, rawRows, existingCreds]);

  const parsedDocs = useMemo<ParsedDocumentRow[]>(() => {
    if (target !== 'documents') return [];
    const existingSet = new Set(
      existingDocs.map(
        (d) => `${d.title.toLowerCase()}::${d.refNumber.toLowerCase()}`
      )
    );
    return rawRows
      .map((row): ParsedDocumentRow | null => {
        const title = pickCol(row, ['Title', 'Document', 'Document Name', 'Name']);
        if (!title) return null;
        const category =
          pickCol(row, ['Category', 'Type']) || 'Tax & Finance';
        const holder = pickCol(row, ['Holder', 'Owner']) || 'Self';
        const refNumber =
          pickCol(row, ['Ref Number', 'Ref', 'Reference', 'Number']) || '—';
        const expiryOrRenewal =
          pickCol(row, ['Expiry or Renewal', 'Expiry', 'Renewal', 'Date']) ||
          'No expiry';
        const tagsRaw = pickCol(row, ['Tags', 'Tag']);
        const tags = tagsRaw
          ? tagsRaw
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [];
        const notes = pickCol(row, ['Notes', 'Note']) || 'Imported from Excel';
        return {
          title,
          category,
          holder,
          refNumber,
          expiryOrRenewal,
          tags,
          notes,
          isDuplicate: existingSet.has(
            `${title.toLowerCase()}::${refNumber.toLowerCase()}`
          ),
        };
      })
      .filter((r): r is ParsedDocumentRow => r !== null);
  }, [target, rawRows, existingDocs]);

  const readyCreds = useMemo(
    () =>
      skipDuplicates
        ? parsedCreds.filter((r) => !r.isDuplicate)
        : parsedCreds,
    [parsedCreds, skipDuplicates]
  );

  const readyDocs = useMemo(
    () =>
      skipDuplicates
        ? parsedDocs.filter((r) => !r.isDuplicate)
        : parsedDocs,
    [parsedDocs, skipDuplicates]
  );

  const readyCount = target === 'credentials' ? readyCreds.length : readyDocs.length;
  const totalParsed = target === 'credentials' ? parsedCreds.length : parsedDocs.length;

  const handleConfirmImport = async () => {
    if (readyCount === 0 || importing) return;
    setImporting(true);
    try {
      if (target === 'credentials') {
        await onImportCredentials(
          readyCreds.map(({ isDuplicate: _dup, ...rest }) => rest)
        );
      } else {
        onImportDocuments(
          readyDocs.map(({ isDuplicate: _dup, ...rest }) => rest)
        );
      }
      handleClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import Vault Data from Excel"
      subtitle="Download a ready-to-fill .xlsx template or upload your spreadsheet (.xlsx, .xls, .csv)"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Target Selector & Template Download */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-1">
            <button
              type="button"
              onClick={() => {
                setTarget('credentials');
                resetState();
              }}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                target === 'credentials'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#64748B] hover:text-[#18181B]'
              }`}
            >
              Credentials
            </button>
            <button
              type="button"
              onClick={() => {
                setTarget('documents');
                resetState();
              }}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                target === 'documents'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#64748B] hover:text-[#18181B]'
              }`}
            >
              Documents &amp; Statements
            </button>
          </div>

          <button
            type="button"
            onClick={() => downloadTemplate(target)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[12px] font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7]"
          >
            <RiDownloadLine className="h-3.5 w-3.5" />
            Download {target === 'credentials' ? 'Credentials' : 'Documents'} Template (.xlsx)
          </button>
        </div>

        {/* Upload Dropzone */}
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
            {fileName ? fileName : 'Choose an Excel (.xlsx / .xls) or CSV file'}
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
            {target === 'credentials'
              ? 'Required columns: Service, Username / ID, Password · Optional: Category, URL, Notes'
              : 'Required column: Title · Optional: Category, Holder, Ref Number, Expiry or Renewal, Tags, Notes'}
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

        {/* Preview Table */}
        {rawRows.length > 0 && !parseError && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#18181B] tabular-nums">
                {readyCount} ready to import
                {totalParsed > readyCount
                  ? ` (${totalParsed - readyCount} duplicates skipped)`
                  : ''}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#475569]">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="rounded border-[#D1D5DB]"
                />
                Skip duplicates
              </label>
            </div>

            {totalParsed === 0 ? (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12px] text-[#92400E]">
                No valid rows matched the expected column names. Download the template above and match its headers.
              </div>
            ) : (
              <div className="max-h-52 overflow-auto rounded-xl border border-[#E5E7EB] bg-white">
                <table className="w-full text-left text-[11.5px]">
                  <thead className="border-b border-[#E5E7EB] bg-[#F8F9FB] text-[10.5px] font-semibold uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">
                        {target === 'credentials' ? 'Service' : 'Title'}
                      </th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">
                        {target === 'credentials' ? 'Username / ID' : 'Holder'}
                      </th>
                      <th className="px-3 py-2">
                        {target === 'credentials' ? 'Password' : 'Ref'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {(target === 'credentials' ? readyCreds : readyDocs)
                      .slice(0, 8)
                      .map((item, idx) => (
                        <tr key={idx} className="text-[#18181B]">
                          <td className="px-3 py-2 font-semibold">
                            {'service' in item ? item.service : item.title}
                          </td>
                          <td className="px-3 py-2 text-[#64748B]">
                            {item.category}
                          </td>
                          <td className="px-3 py-2 font-mono">
                            {'username' in item ? item.username : item.holder}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#64748B]">
                            {'password' in item ? '••••••••' : item.refNumber}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8F9FB]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={readyCount === 0 || importing}
            onClick={() => void handleConfirmImport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-40"
          >
            <RiCheckLine className="h-4 w-4" />
            {importing
              ? 'Encrypting & Importing…'
              : `Import ${readyCount} ${target === 'credentials' ? 'Credentials' : 'Documents'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
