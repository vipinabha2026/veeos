import React, { useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type {
  VaultCredential,
  VaultDocument,
  VaultDocumentCategory,
} from '../types/cadence';
import {
  decryptJsonWithPin,
  encryptJsonWithPin,
  hashVaultPin,
} from '../utils/cryptoVault';
import { getDriveFolderUrl } from '../utils/googleDriveSync';
import { BrandLogo } from './BrandLogo';
import { ShieldIcon, TrashIcon } from './Icons';
import { Modal } from './Modal';

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function VaultView() {
  const {
    state,
    googleAccessToken,
    connectGoogleCalendarOAuth,
    setVaultPin,
    setEncryptedVaultData,
    addVaultDoc,
    deleteVaultDoc,
    saveAndSyncFile,
    loadCachedOrDriveFile,
    syncLocalFilesToDrive,
    addDropdownOption,
  } = useCadence();

  const isPartner = state.partnerMode;

  const [unlocked, setUnlocked] = useState(false);
  const [sessionPin, setSessionPin] = useState('');
  const [decryptedCreds, setDecryptedCreds] = useState<VaultCredential[]>([]);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const [activeTab, setActiveTab] = useState<'credentials' | 'documents'>(
    isPartner ? 'documents' : 'credentials'
  );
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>('grid');

  // Modals
  const [changePinModal, setChangePinModal] = useState(false);
  const [currentPinCheck, setCurrentPinCheck] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinChangeMsg, setPinChangeMsg] = useState<string | null>(null);

  const [addCredModal, setAddCredModal] = useState(false);
  const [credService, setCredService] = useState('');
  const [credCategory, setCredCategory] =
    useState<VaultCredential['category']>('Business & SaaS');
  const [credUsername, setCredUsername] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credUrl, setCredUrl] = useState('');
  const [credNotes, setCredNotes] = useState('');
  const [inlineCredCatOpen, setInlineCredCatOpen] = useState(false);
  const [inlineCredCatInput, setInlineCredCatInput] = useState('');
  const [inlineDocCatOpen, setInlineDocCatOpen] = useState(false);
  const [inlineDocCatInput, setInlineDocCatInput] = useState('');

  const [addDocModal, setAddDocModal] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] =
    useState<VaultDocumentCategory>('Bank Statements');
  const [docHolder, setDocHolder] = useState('Joint');
  const [docExpiry, setDocExpiry] = useState('');
  const [docRef, setDocRef] = useState('');
  const [docTags, setDocTags] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docFileName, setDocFileName] = useState<string | undefined>();
  const [docFileType, setDocFileType] = useState<string | undefined>();
  const [docFileSize, setDocFileSize] = useState<number | undefined>();
  const [docFileDataUrl, setDocFileDataUrl] = useState<string | undefined>();
  const docFileRef = useRef<HTMLInputElement>(null);

  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | undefined>();
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewNeedsDriveAuth, setPreviewNeedsDriveAuth] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [driveSyncingAll, setDriveSyncingAll] = useState(false);

  const flashCopy = (label: string) => {
    setCopiedMsg(label);
    window.setTimeout(() => setCopiedMsg(null), 2200);
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flashCopy(`Copied ${label}`);
    } catch {
      flashCopy(`Ready: ${label}`);
    }
  };

  const attemptUnlock = async (candidatePin: string) => {
    if (unlocking) return;
    setUnlocking(true);
    setPinError(null);
    try {
      const candidateHash = await hashVaultPin(candidatePin);
      const validHash = state.vaultPinHash
        ? candidateHash === state.vaultPinHash
        : candidatePin === state.vaultPin;

      if (!validHash) {
        setPinError('Incorrect PIN. Default demo PIN is 1234.');
        setUnlocking(false);
        return;
      }

      if (state.encryptedVaultCredentials) {
        const creds = await decryptJsonWithPin<VaultCredential[]>(
          state.encryptedVaultCredentials,
          candidatePin
        );
        setDecryptedCreds(creds);
      } else {
        // Migrate legacy plaintext credentials to AES-GCM encrypted storage
        const legacy = state.vaultCredentials;
        setDecryptedCreds(legacy);
        const payload = await encryptJsonWithPin(legacy, candidatePin);
        setEncryptedVaultData(payload, candidateHash);
      }

      setSessionPin(candidatePin);
      setUnlocked(true);
      setPinInput('');
    } catch {
      setPinError('Could not decrypt vault with this PIN.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    void attemptUnlock(pinInput);
  };

  const handleDigitClick = (digit: string) => {
    if (pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setPinError(null);
    if (next.length === 4) {
      void attemptUnlock(next);
    }
  };

  const persistCredentials = async (nextList: VaultCredential[], pin: string) => {
    setDecryptedCreds(nextList);
    const payload = await encryptJsonWithPin(nextList, pin);
    const pinHash = await hashVaultPin(pin);
    setEncryptedVaultData(payload, pinHash);
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const checkHash = await hashVaultPin(currentPinCheck);
    const matches = state.vaultPinHash
      ? checkHash === state.vaultPinHash
      : currentPinCheck === state.vaultPin;
    if (!matches) {
      setPinChangeMsg('Current PIN does not match.');
      return;
    }
    if (!/^\d{4}$/.test(newPinInput)) {
      setPinChangeMsg('New PIN must be exactly 4 digits.');
      return;
    }

    const newHash = await hashVaultPin(newPinInput);
    const newPayload = await encryptJsonWithPin(decryptedCreds, newPinInput);
    setVaultPin(newPinInput, newHash);
    setEncryptedVaultData(newPayload, newHash);
    setSessionPin(newPinInput);
    setCurrentPinCheck('');
    setNewPinInput('');
    setPinChangeMsg(null);
    setChangePinModal(false);
    flashCopy('PIN & encryption key updated');
  };

  const handleAddCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credService.trim() || !credUsername.trim() || !credPassword) return;
    const newCred: VaultCredential = {
      id: `cred-${Date.now().toString(36)}`,
      service: credService.trim(),
      category: credCategory,
      username: credUsername.trim(),
      password: credPassword,
      url: credUrl.trim() || undefined,
      notes: credNotes.trim() || undefined,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await persistCredentials([newCred, ...decryptedCreds], sessionPin);
    setCredService('');
    setCredUsername('');
    setCredPassword('');
    setCredUrl('');
    setCredNotes('');
    setAddCredModal(false);
  };

  const handleDeleteCredential = async (id: string) => {
    const nextList = decryptedCreds.filter((c) => c.id !== id);
    await persistCredentials(nextList, sessionPin);
  };

  const handleDocFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setDocFileType(file.type || 'application/octet-stream');
    setDocFileSize(file.size);
    const reader = new FileReader();
    reader.onload = () => {
      setDocFileDataUrl(String(reader.result ?? ''));
    };
    reader.readAsDataURL(file);
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || savingDoc) return;
    setSavingDoc(true);

    let fileStorageId: string | undefined;
    let driveFileId: string | undefined;
    let driveWebViewLink: string | undefined;
    let driveError: string | undefined;
    let inlineDataUrl: string | undefined;
    let cloudSynced = false;
    let finalFileType = docFileType;
    let finalFileSize = docFileSize;

    try {
      if (docFileDataUrl && docFileName) {
        fileStorageId = `vf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const syncRes = await saveAndSyncFile({
          id: fileStorageId,
          fileName: docFileName,
          fileType: docFileType ?? 'application/octet-stream',
          dataUrl: docFileDataUrl,
          sizeBytes: docFileSize ?? docFileDataUrl.length,
          savedAt: new Date().toISOString(),
        });
        driveFileId = syncRes.driveFileId;
        driveWebViewLink = syncRes.driveWebViewLink;
        driveError = syncRes.driveError;
        inlineDataUrl = syncRes.inlineDataUrl;
        cloudSynced = Boolean(syncRes.cloudSynced);
        finalFileType = syncRes.fileType ?? docFileType;
        finalFileSize = syncRes.sizeBytes ?? docFileSize;
      }

      addVaultDoc({
        title: docTitle,
        category: docCategory,
        holder: docHolder.trim() || 'Self',
        expiryOrRenewal: docExpiry.trim() || 'No expiry',
        refNumber: docRef.trim() || '—',
        notes: docNotes.trim() || 'Stored in Vault',
        tags: docTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        fileName: docFileName,
        fileType: finalFileType,
        fileSizeBytes: finalFileSize,
        fileStorageId,
        driveFileId,
        driveWebViewLink,
        // Keep compact inline fallback only if Drive / external Cloud storage isn't storing it
        fileDataUrl:
          inlineDataUrl ??
          (fileStorageId || driveFileId ? undefined : docFileDataUrl),
      });

      if (driveFileId) {
        flashCopy('Saved locally & backed up to Google Drive');
      } else if (driveError) {
        flashCopy(`Saved locally (Drive: ${driveError})`);
      } else if (cloudSynced || inlineDataUrl) {
        flashCopy('Saved locally & synced across devices');
      } else if (fileStorageId) {
        flashCopy('Saved locally (connect Cloud Sync or Google Drive)');
      }

      setDocTitle('');
      setDocExpiry('');
      setDocRef('');
      setDocTags('');
      setDocNotes('');
      setDocFileName(undefined);
      setDocFileType(undefined);
      setDocFileSize(undefined);
      setDocFileDataUrl(undefined);
      setAddDocModal(false);
    } finally {
      setSavingDoc(false);
    }
  };

  const openDocPreview = async (doc: VaultDocument) => {
    setPreviewDoc(doc);
    setPreviewDataUrl(doc.fileDataUrl);
    setPreviewNeedsDriveAuth(false);
    setPreviewError(null);
    if (doc.fileStorageId || doc.driveFileId) {
      setLoadingPreview(true);
      try {
        const res = await loadCachedOrDriveFile({
          storageId: doc.fileStorageId,
          fileName: doc.fileName || doc.title,
          fileType: doc.fileType || 'application/octet-stream',
          inlineDataUrl: doc.fileDataUrl,
          driveFileId: doc.driveFileId,
        });
        if (res.dataUrl) {
          setPreviewDataUrl(res.dataUrl);
        } else {
          setPreviewNeedsDriveAuth(Boolean(res.needsGoogleAuth));
          setPreviewError(res.error ?? null);
        }
      } catch {
        setPreviewError('Failed to load document.');
      } finally {
        setLoadingPreview(false);
      }
    }
  };

  const handleConnectDriveAndReloadPreview = async () => {
    const authRes = await connectGoogleCalendarOAuth();
    if (!authRes.ok) {
      setPreviewError(authRes.error ?? 'Google sign-in failed.');
      return;
    }
    flashCopy('Google Drive connected');
    if (previewDoc) {
      // Wait a tick for googleAccessToken state to update, then reload
      window.setTimeout(() => {
        void openDocPreview(previewDoc);
      }, 150);
    }
  };

  const handleSyncAllDocsToDrive = async () => {
    if (driveSyncingAll) return;
    if (!googleAccessToken) {
      const authRes = await connectGoogleCalendarOAuth();
      if (!authRes.ok) {
        flashCopy(authRes.error ?? 'Set Google OAuth Client ID in Connected Apps first');
        return;
      }
      flashCopy('Google connected — click Sync to Drive again');
      return;
    }
    setDriveSyncingAll(true);
    try {
      const res = await syncLocalFilesToDrive();
      if (res.uploaded > 0) {
        flashCopy(`Uploaded ${res.uploaded} file(s) to Google Drive`);
      } else if (res.failed > 0) {
        flashCopy(`Drive sync had ${res.failed} error(s)`);
      } else {
        flashCopy('All local files are already synced to Google Drive');
      }
    } finally {
      setDriveSyncingAll(false);
    }
  };

  const filteredCredentials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return decryptedCreds;
    return decryptedCreds.filter(
      (c) =>
        c.service.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [decryptedCreds, searchQuery]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.vaultDocs.filter((d) => {
      if (isPartner && (d.category === 'Startup Legal' || d.category === 'Bank Statements')) {
        return false;
      }
      if (docCategoryFilter !== 'All' && d.category !== docCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.holder.toLowerCase().includes(q) ||
        d.refNumber.toLowerCase().includes(q) ||
        (d.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.vaultDocs, docCategoryFilter, searchQuery, isPartner]);

  // Partner Mode skips private credential PIN unlock and shows shared household docs read-only
  if (isPartner) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#111827]">
              Shared Household Documents (Partner View)
            </h1>
            <p className="mt-0.5 text-[13px] text-[#6B7280]">
              Read-only view of shared IDs, Insurance, and Property/Rent
              Agreements. Private credentials are masked.
            </p>
          </div>
          <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[11.5px] font-medium text-[#92400E]">
            Credentials Hidden in Partner View
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5"
            >
              <div>
                <span className="rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
                  {doc.category}
                </span>
                <h2 className="mt-2 text-[14.5px] font-semibold text-[#111827]">
                  {doc.title}
                </h2>
                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-[#FAFAFA] p-2.5 text-[11.5px] tabular-nums">
                  <div>
                    <span className="text-[#6B7280]">Holder: </span>
                    <span className="font-medium text-[#111827]">
                      {doc.holder}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Renewal: </span>
                    <span className="font-medium text-[#111827]">
                      {doc.expiryOrRenewal}
                    </span>
                  </div>
                </div>
                {doc.notes && (
                  <p className="mt-2 text-[12px] text-[#4B5563]">{doc.notes}</p>
                )}
              </div>
              <div className="mt-3 flex justify-end border-t border-[#F3F4F6] pt-2.5">
                <button
                  type="button"
                  onClick={() => void openDocPreview(doc)}
                  className="rounded-md border border-[#E5E7EB] bg-white px-3 py-1 text-[11.5px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                >
                  Preview
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // PIN LOCK GATE
  if (!unlocked) {
    return (
      <div className="mx-auto max-w-md py-8">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#6D28D9]">
            <ShieldIcon className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#111827]">
            Vault &amp; Documents Locked
          </h1>
          <p className="mt-1 text-[12.5px] text-[#6B7280]">
            Enter your 4-digit PIN to unlock saved logins and documents.
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              aria-label="4-digit Vault PIN"
              value={pinInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPinInput(digits);
                setPinError(null);
                if (digits.length === 4) {
                  void attemptUnlock(digits);
                }
              }}
              placeholder="••••"
              className="w-40 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 text-center text-xl font-semibold tracking-[0.5em] text-[#111827] tabular-nums focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />

            <div className="mx-auto grid max-w-[220px] grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigitClick(d)}
                  className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] py-2.5 text-[14px] font-semibold text-[#111827] hover:bg-white"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setPinError(null);
                }}
                className="rounded-lg border border-[#E5E7EB] bg-white py-2.5 text-[11.5px] font-medium text-[#6B7280] hover:bg-[#FAFAFA]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleDigitClick('0')}
                className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] py-2.5 text-[14px] font-semibold text-[#111827] hover:bg-white"
              >
                0
              </button>
              <button
                type="submit"
                disabled={unlocking}
                className="rounded-lg bg-[#111827] py-2.5 text-[12px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-40"
              >
                {unlocking ? '...' : 'Unlock'}
              </button>
            </div>

            {pinError && (
              <p className="text-[12px] font-medium text-red-600">{pinError}</p>
            )}
            <p className="text-[11.5px] text-[#9CA3AF] tabular-nums">
              Demo PIN: <strong className="text-[#4B5563]">1234</strong>
            </p>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#111827]">
              Vault &amp; Document Storage
            </h1>
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
              PIN Encrypted · Saved Locally
            </span>
          </div>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Private login storage and personal document archive.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {copiedMsg && (
            <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[11.5px] font-medium text-[#065F46]">
              {copiedMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => setChangePinModal(true)}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
          >
            Change PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setUnlocked(false);
              setDecryptedCreds([]);
              setSessionPin('');
            }}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
          >
            Lock Vault
          </button>
          {activeTab === 'credentials' ? (
            <button
              type="button"
              onClick={() => setAddCredModal(true)}
              className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937]"
            >
              + Add Credential
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAddDocModal(true)}
              className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937]"
            >
              + Upload Document
            </button>
          )}
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab('credentials')}
            className={`rounded-md px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
              activeTab === 'credentials'
                ? 'bg-[#111827] text-white'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Credentials ({decryptedCreds.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className={`rounded-md px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
              activeTab === 'documents'
                ? 'bg-[#111827] text-white'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Documents &amp; Statements ({state.vaultDocs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setViewLayout('grid')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                viewLayout === 'grid'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Compact Grid
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('list')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                viewLayout === 'list'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              List Rows
            </button>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search credentials, docs, or tags..."
            className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] sm:w-56 focus:border-[#059669] focus:outline-none"
          />
        </div>
      </div>

      {/* TAB 1: CREDENTIALS */}
      {activeTab === 'credentials' && viewLayout === 'list' && (
        <div className="divide-y divide-[#F3F4F6] overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
          {filteredCredentials.map((cred) => {
            const isRevealed = Boolean(revealedIds[cred.id]);
            return (
              <div
                key={cred.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#FAFAFA]"
              >
                <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                  <BrandLogo
                    name={cred.service}
                    url={cred.url}
                    category={cred.category}
                    kind="platform"
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-[#111827]">
                      {cred.service}
                    </div>
                    <div className="truncate text-[11px] text-[#6B7280]">
                      {cred.category} · {cred.username}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[11.5px] text-[#111827]">
                    {isRevealed ? cred.password : '••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(cred.username, 'Username')}
                    className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                  >
                    Copy ID
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedIds((prev) => ({
                        ...prev,
                        [cred.id]: !prev[cred.id],
                      }))
                    }
                    className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                  >
                    {isRevealed ? 'Hide' : 'Reveal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(cred.password, 'Password')}
                    className="rounded bg-[#111827] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#1F2937]"
                  >
                    Copy Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCredential(cred.id)}
                    aria-label={`Delete ${cred.service}`}
                    className="rounded p-1 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'credentials' && viewLayout === 'grid' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCredentials.map((cred) => {
            const isRevealed = Boolean(revealedIds[cred.id]);
            return (
              <div
                key={cred.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-3.5 transition-colors hover:border-[#D1D5DB]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BrandLogo
                        name={cred.service}
                        url={cred.url}
                        category={cred.category}
                        kind="platform"
                        size="sm"
                      />
                      <div className="min-w-0">
                        <h2 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#111827]">
                          {cred.service}
                        </h2>
                        <span className="text-[10.5px] font-medium text-[#6B7280]">
                          {cred.category}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCredential(cred.id)}
                      aria-label={`Delete ${cred.service}`}
                      className="rounded p-1 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-1.5 text-[11.5px]">
                    <div className="flex items-center justify-between gap-1.5 rounded-lg border border-[#F3F4F6] bg-[#FAFAFA] px-2.5 py-1.5">
                      <div className="min-w-0 flex-1 truncate font-medium text-[#111827]">
                        <span className="mr-1 text-[10px] text-[#9CA3AF]">ID:</span>
                        {cred.username}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(cred.username, 'Username')}
                        className="shrink-0 rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                      >
                        Copy
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 rounded-lg border border-[#F3F4F6] bg-[#FAFAFA] px-2.5 py-1.5">
                      <div className="min-w-0 flex-1 truncate font-mono text-[11.5px] font-medium text-[#111827]">
                        {isRevealed ? cred.password : '••••••••••'}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({
                              ...prev,
                              [cred.id]: !prev[cred.id],
                            }))
                          }
                          className="rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                        >
                          {isRevealed ? 'Hide' : 'Reveal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(cred.password, 'Password')}
                          className="rounded bg-[#111827] px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-[#1F2937]"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2 text-[10.5px] text-[#9CA3AF] tabular-nums">
                  <span className="truncate">{cred.notes || `Updated ${cred.updatedAt}`}</span>
                  {cred.url && (
                    <a
                      href={cred.url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 font-medium text-[#4F46E5] hover:underline"
                    >
                      Open ↗
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: DOCUMENTS & STATEMENTS */}
      {activeTab === 'documents' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {['All', ...state.vaultDocumentCategories].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDocCategoryFilter(cat)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    docCategoryFilter === cat
                      ? 'bg-[#111827] text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={driveSyncingAll}
                onClick={() => void handleSyncAllDocsToDrive()}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                  googleAccessToken
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                } disabled:opacity-50`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: googleAccessToken ? '#10B981' : '#9CA3AF' }}
                />
                <span>
                  {driveSyncingAll
                    ? 'Syncing to Drive...'
                    : googleAccessToken
                      ? 'Drive Active · Sync Local Files'
                      : 'Connect Google Drive'}
                </span>
              </button>
              {state.googleCalendarConfig?.driveFolderId && (
                <a
                  href={getDriveFolderUrl(state.googleCalendarConfig.driveFolderId)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1 text-[11px] font-medium text-[#4338CA] hover:bg-[#E0E7FF]"
                >
                  Open Drive Folder ↗
                </a>
              )}
            </div>
          </div>

          {viewLayout === 'list' ? (
            <div className="divide-y divide-[#F3F4F6] overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#FAFAFA]"
                >
                  <div className="flex min-w-[220px] flex-1 items-center gap-2.5">
                    <BrandLogo
                      name={doc.title}
                      category={doc.category}
                      kind={doc.category === 'Bank Statements' ? 'bank' : 'auto'}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#111827]">
                        {doc.title}
                      </div>
                      <div className="truncate text-[11px] text-[#6B7280] tabular-nums">
                        {doc.category} · Holder: {doc.holder} · Ref: {doc.refNumber} · Renewal:{' '}
                        {doc.expiryOrRenewal}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {doc.driveFileId && (
                      <span className="hidden rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8] sm:inline">
                        Drive
                      </span>
                    )}
                    <span className="hidden rounded-md bg-[#FAFAFA] px-2 py-0.5 text-[10.5px] font-medium text-[#059669] sm:inline">
                      {doc.fileName
                        ? `${doc.fileName}${doc.fileSizeBytes ? ` (${formatBytes(doc.fileSizeBytes)})` : ''}`
                        : 'Details only'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void openDocPreview(doc)}
                      className="rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteVaultDoc(doc.id)}
                      aria-label={`Delete ${doc.title}`}
                      className="rounded p-1 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BrandLogo
                          name={doc.title}
                          category={doc.category}
                          kind={doc.category === 'Bank Statements' ? 'bank' : 'auto'}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <h2 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#111827]">
                            {doc.title}
                          </h2>
                          <span className="text-[10.5px] font-medium text-[#6B7280]">
                            {doc.category}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteVaultDoc(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="rounded p-1 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-red-600"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-lg bg-[#FAFAFA] p-2 text-[11px] tabular-nums">
                      <div className="truncate">
                        <span className="text-[#6B7280]">Holder: </span>
                        <span className="font-medium text-[#111827]">{doc.holder}</span>
                      </div>
                      <div className="truncate">
                        <span className="text-[#6B7280]">Ref: </span>
                        <span className="font-medium text-[#111827]">{doc.refNumber}</span>
                      </div>
                      <div className="truncate">
                        <span className="text-[#6B7280]">Renewal: </span>
                        <span className="font-medium text-[#111827]">
                          {doc.expiryOrRenewal}
                        </span>
                      </div>
                      <div className="truncate">
                        <span className="font-medium text-[#059669]">
                          {doc.fileName
                            ? `${doc.fileName}${doc.fileSizeBytes ? ` (${formatBytes(doc.fileSizeBytes)})` : ''}`
                            : 'Details only'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-[#F3F4F6] pt-2">
                    <span className="flex items-center gap-1.5 text-[10.5px] text-[#9CA3AF] tabular-nums">
                      <span>{doc.uploadedAt ?? 'Recently'}</span>
                      {doc.driveFileId && (
                        <span className="rounded-full bg-[#EFF6FF] px-1.5 py-0.2 text-[9.5px] font-semibold text-[#1D4ED8]">
                          Drive
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => void openDocPreview(doc)}
                      className="rounded border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                    >
                      Preview
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: CHANGE PIN */}
      <Modal
        open={changePinModal}
        onClose={() => setChangePinModal(false)}
        title="Change Vault PIN"
        subtitle="Locks all saved logins with your new PIN"
        accentColor="#111827"
      >
        <form onSubmit={(e) => void handleChangePin(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Current PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={currentPinCheck}
                onChange={(e) =>
                  setCurrentPinCheck(
                    e.target.value.replace(/\D/g, '').slice(0, 4)
                  )
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[14px] tracking-widest tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                New 4-Digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={newPinInput}
                onChange={(e) =>
                  setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[14px] tracking-widest tabular-nums"
              />
            </div>
          </div>
          {pinChangeMsg && (
            <p className="text-[12px] font-medium text-red-600">
              {pinChangeMsg}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setChangePinModal(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-[12.5px] font-medium text-[#374151]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#111827] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Update PIN
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD CREDENTIAL */}
      <Modal
        open={addCredModal}
        onClose={() => setAddCredModal(false)}
        title="Add Saved Login"
        subtitle="Encrypted safely on your device before saving"
        accentColor="#111827"
      >
        <form
          onSubmit={(e) => void handleAddCredential(e)}
          className="space-y-3.5"
        >
          {/* Step 1: Identify Platform & Category First */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Service / Portal
              </label>
              <input
                type="text"
                autoFocus
                required
                value={credService}
                onChange={(e) => setCredService(e.target.value)}
                placeholder="e.g. Netflix, WordPress, Amazon Prime, HDFC..."
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-[12px] font-medium text-[#374151]">
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setInlineCredCatOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#059669] hover:underline"
                >
                  {inlineCredCatOpen ? 'Close' : '+ Category'}
                </button>
              </div>
              <select
                value={credCategory}
                onChange={(e) =>
                  setCredCategory(e.target.value as VaultCredential['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px]"
              >
                {state.vaultCredentialCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {inlineCredCatOpen && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={inlineCredCatInput}
                    onChange={(e) => setInlineCredCatInput(e.target.value)}
                    placeholder="New category..."
                    className="min-w-0 flex-1 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlineCredCatInput.trim()) return;
                      addDropdownOption(
                        'vaultCredentialCategories',
                        inlineCredCatInput
                      );
                      setCredCategory(inlineCredCatInput.trim());
                      setInlineCredCatInput('');
                      setInlineCredCatOpen(false);
                    }}
                    className="rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Compact Brand Logo Match & Quick-Pick */}
          <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrandLogo
                  name={credService || 'Platform'}
                  url={credUrl}
                  category={credCategory}
                  kind="platform"
                  size="sm"
                />
                <span className="text-[11.5px] font-medium text-[#374151]">
                  {credService.trim() || 'Logo auto-matches as you type'}
                </span>
              </div>

              <select
                aria-label="Pick brand from Settings Logos"
                value=""
                onChange={(e) => {
                  const chosen = state.customBrands.find(
                    (b) => b.id === e.target.value
                  );
                  if (!chosen) return;
                  setCredService(chosen.name);
                  if (chosen.websiteUrl) setCredUrl(chosen.websiteUrl);
                  setCredCategory(
                    chosen.group === 'Bank'
                      ? 'Banking'
                      : chosen.group === 'Subscription'
                        ? 'Shopping & Personal'
                        : chosen.group === 'Platform'
                          ? 'Domains & Hosting'
                          : 'Business & SaaS'
                  );
                }}
                className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827]"
              >
                <option value="">Pick saved logo...</option>
                {state.customBrands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.group})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-1">
              {state.customBrands.slice(0, 6).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setCredService(preset.name);
                    if (preset.websiteUrl) setCredUrl(preset.websiteUrl);
                    setCredCategory(
                      preset.group === 'Bank'
                        ? 'Banking'
                        : preset.group === 'Subscription'
                          ? 'Shopping & Personal'
                          : preset.group === 'Platform'
                            ? 'Domains & Hosting'
                            : 'Business & SaaS'
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:border-[#111827] hover:text-[#111827]"
                >
                  <BrandLogo
                    name={preset.name}
                    url={preset.websiteUrl}
                    logoDataUrl={preset.logoDataUrl}
                    accentColor={preset.accentColor}
                    shortLabel={preset.shortLabel}
                    size="xs"
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Credentials Pair */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Username / Email / ID
              </label>
              <input
                type="text"
                required
                value={credUsername}
                onChange={(e) => setCredUsername(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Password / PIN / Secret
              </label>
              <input
                type="password"
                required
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          {/* Step 4: Optional URL & Notes Paired */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Login URL (Optional)
              </label>
              <input
                type="text"
                value={credUrl}
                onChange={(e) => setCredUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={credNotes}
                onChange={(e) => setCredNotes(e.target.value)}
                placeholder="Account note or hint"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddCredModal(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-[12.5px] font-medium text-[#374151]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#111827] px-4 py-2 text-[12.5px] font-medium text-white"
            >
              Encrypt &amp; Save
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: UPLOAD DOCUMENT */}
      <Modal
        open={addDocModal}
        onClose={() => setAddDocModal(false)}
        title="Upload Document or Statement"
        subtitle="Files are saved locally on this device so large PDFs work smoothly"
        accentColor="#111827"
      >
        <form onSubmit={(e) => void handleAddDoc(e)} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[#374151]">
              Document Title
            </label>
            <input
              type="text"
              autoFocus
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. HDFC Statement Dec 2026 or PAN Card"
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-[12px] font-medium text-[#374151]">
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setInlineDocCatOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#059669] hover:underline"
                >
                  {inlineDocCatOpen ? 'Close' : '+ Category'}
                </button>
              </div>
              <select
                value={docCategory}
                onChange={(e) =>
                  setDocCategory(e.target.value as VaultDocumentCategory)
                }
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-2 text-[12.5px]"
              >
                {state.vaultDocumentCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {inlineDocCatOpen && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={inlineDocCatInput}
                    onChange={(e) => setInlineDocCatInput(e.target.value)}
                    placeholder="New doc category..."
                    className="min-w-0 flex-1 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlineDocCatInput.trim()) return;
                      addDropdownOption(
                        'vaultDocumentCategories',
                        inlineDocCatInput
                      );
                      setDocCategory(inlineDocCatInput.trim());
                      setInlineDocCatInput('');
                      setInlineDocCatOpen(false);
                    }}
                    className="rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Holder
              </label>
              <input
                type="text"
                value={docHolder}
                onChange={(e) => setDocHolder(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Reference / ID No.
              </label>
              <input
                type="text"
                value={docRef}
                onChange={(e) => setDocRef(e.target.value)}
                placeholder="Account / Policy / Deed #"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Expiry / Renewal Date
              </label>
              <input
                type="text"
                value={docExpiry}
                onChange={(e) => setDocExpiry(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={docTags}
                onChange={(e) => setDocTags(e.target.value)}
                placeholder="Tax, 2027, KYC"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151]">
                Attach File (PDF / Image)
              </label>
              <button
                type="button"
                onClick={() => docFileRef.current?.click()}
                className="mt-1 w-full truncate rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] px-3 py-2 text-left text-[12px] text-[#4B5563] hover:border-[#111827]"
              >
                {docFileName ?? 'Choose PDF / Image...'}
              </button>
              <input
                ref={docFileRef}
                type="file"
                accept="image/*,application/pdf,.txt,.csv"
                onChange={handleDocFileChange}
                className="hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151]">
              Notes
            </label>
            <input
              type="text"
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddDocModal(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-[12.5px] font-medium text-[#374151]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDoc}
              className="rounded-lg bg-[#111827] px-4 py-2 text-[12.5px] font-medium text-white disabled:opacity-50"
            >
              {savingDoc ? 'Saving...' : 'Save to Vault'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: PREVIEW DOCUMENT */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => {
          setPreviewDoc(null);
          setPreviewDataUrl(undefined);
        }}
        title={previewDoc?.title ?? 'Document Preview'}
        subtitle={
          previewDoc
            ? `${previewDoc.category} · ${previewDoc.holder} · Ref: ${previewDoc.refNumber}`
            : undefined
        }
        accentColor="#111827"
      >
        {previewDoc && (
          <div className="space-y-3">
            {loadingPreview ? (
              <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center text-[12.5px] text-[#6B7280]">
                Loading document...
              </div>
            ) : previewDataUrl ? (
              previewDoc.fileType?.startsWith('image/') ? (
                <img
                  src={previewDataUrl}
                  alt={previewDoc.title}
                  className="max-h-80 w-full rounded-lg border border-[#E5E7EB] object-contain"
                />
              ) : previewDoc.fileType === 'application/pdf' ? (
                <iframe
                  title={previewDoc.title}
                  src={previewDataUrl}
                  className="h-80 w-full rounded-lg border border-[#E5E7EB]"
                />
              ) : (
                <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4 text-[12.5px] text-[#374151]">
                  Attached file: <strong>{previewDoc.fileName}</strong>
                </div>
              )
            ) : previewNeedsDriveAuth ? (
              <div className="space-y-2.5 rounded-lg border border-dashed border-[#C7D2FE] bg-[#EEF2FF]/60 p-5 text-center text-[12.5px] text-[#374151]">
                <p className="font-medium text-[#111827]">
                  This file is stored in your Google Drive.
                </p>
                <p className="text-[11.5px] text-[#6B7280]">
                  Sign in once on this device to fetch and cache it locally for instant access.
                </p>
                <button
                  type="button"
                  onClick={() => void handleConnectDriveAndReloadPreview()}
                  className="rounded-lg bg-[#4F46E5] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#4338CA]"
                >
                  Connect Google Drive &amp; Load File
                </button>
                {previewError && (
                  <p className="text-[11px] text-red-600">{previewError}</p>
                )}
              </div>
            ) : previewError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center text-[12px] text-red-700">
                {previewError}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAFA] p-5 text-center text-[12.5px] text-[#6B7280]">
                Details only — attach a PDF or image to save the file here.
              </div>
            )}

            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 text-[12.5px] text-[#374151]">
              <div>
                <strong>Renewal / Expiry:</strong> {previewDoc.expiryOrRenewal}
              </div>
              <div className="mt-1">
                <strong>Notes:</strong> {previewDoc.notes}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {previewDoc.driveWebViewLink && (
                <a
                  href={previewDoc.driveWebViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-1.5 text-[12px] font-medium text-[#4338CA] hover:bg-[#E0E7FF]"
                >
                  Open in Drive ↗
                </a>
              )}
              {previewDataUrl && previewDoc.fileName && (
                <a
                  href={previewDataUrl}
                  download={previewDoc.fileName}
                  className="rounded-lg bg-[#111827] px-4 py-1.5 text-[12px] font-medium text-white"
                >
                  Download File
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setPreviewDoc(null);
                  setPreviewDataUrl(undefined);
                }}
                className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-1.5 text-[12px] font-medium text-[#374151]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
