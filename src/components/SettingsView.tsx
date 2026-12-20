import { motion } from 'framer-motion';
import React, { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';
import { DynamicWalletBuilder } from './DynamicWalletBuilder';
import {
  formatMoney,
  formatPillarLabel,
  PILLARS,
  PROJECT_STATUSES,
  type AppMode,
  type BoardStatusColor,
  type BoardStatusColumn,
  type CustomBrandGroup,
  type FinanceBucket,
  type Pillar,
  type ProjectStatus,
  type StandingInstructionKind,
} from '../types/cadence';
import { TrashIcon } from './Icons';
import {
  DEFAULT_DATE_RANGE,
  isDateInRange,
  type DateRangeFilterValue,
} from '../utils/dateFilter';
import { DateRangeFilter } from './DateRangeFilter';
import { BrandLogo } from './BrandLogo';
import { GoogleCalendarModal } from './GoogleCalendarModal';
import { ImportLogsModal, type ImportLogKind } from './ImportLogsModal';
import {
  isSoundEnabled,
  playExtendTimeSound,
  playFocusTimeoutSound,
  setSoundEnabled,
  unlockAudioContext,
} from '../utils/soundEffects';
import { formatTime12h } from '../utils/timeFormat';
import {
  BOARD_STATUS_COLOR_OPTIONS,
  getBoardStatusStyle,
  getProjectStatusStyle,
  resolveBoardStatuses,
} from '../utils/statusStyles';
import { SingleTimeDropdown } from './ScheduleSlotPicker';

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-[13px] font-medium text-[#18191B]">{label}</div>
        <div className="text-[11.5px] text-[#6C6E68]">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#18191B]' : 'bg-[#D1D5DB]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export type SettingsSection =
  | 'options'
  | 'brands'
  | 'accounts'
  | 'income'
  | 'imports'
  | 'profile'
  | 'anchors'
  | 'ai'
  | 'backups';

export function SettingsView({
  onOpenOnboarding,
  onOpenCloudSync,
  initialSection,
}: {
  onOpenOnboarding?: () => void;
  onOpenCloudSync?: () => void;
  initialSection?: SettingsSection;
}) {
  const { user, signOut } = useAuth();
  const {
    state,
    cloudSyncStatus,
    googleAccessToken,
    syncLocalFilesToSupabase,
    setAppMode,
    setPartnerMode,
    setCurrency,
    setGeminiApiKey,
    updateSettings,
    clearRunningLate,
    emptyTrash,
    addDailyAnchor,
    deleteDailyAnchor,
    addProject,
    updateProjectStatus,
    deleteProject,
    addTeamMember,
    removeTeamMember,
    addPriorityLevel,
    removePriorityLevel,
    addDropdownOption,
    removeDropdownOption,
    addBoardStatus,
    renameBoardStatus,
    removeBoardStatus,
    reorderBoardStatuses,
    updateSpaceStatusOptions,
    addBankAccount,
    updateBankAccount,
    updateBankAccountBalance,
    deleteBankAccount,
    updateHouseholdIncome,
    updateWalletConfig,
    addStandingInstruction,
    updateStandingInstruction,
    deleteStandingInstruction,
    updateReserveGoal,
    addCustomBrand,
    updateCustomBrand,
    deleteCustomBrand,
    importState,
    resetDemoData,
    clearAllData,
  } = useCadence();

  const [activeSection, setActiveSection] = useState<SettingsSection>(
    initialSection ?? 'options'
  );

  const [newSiTitle, setNewSiTitle] = useState('');
  const [newSiAccount, setNewSiAccount] = useState('');
  const [newSiBucket, setNewSiBucket] = useState<FinanceBucket>('Joint');
  const [newSiKind, setNewSiKind] =
    useState<StandingInstructionKind>('reserve');
  const [newSiAmount, setNewSiAmount] = useState('');
  const [anchorTitle, setAnchorTitle] = useState('');
  const [anchorTime, setAnchorTime] = useState('18:30');
  const [anchorMode, setAnchorMode] = useState<AppMode>('office');

  const [newLatePresetInput, setNewLatePresetInput] = useState('');
  const [apiKeyDraft, setApiKeyDraft] = useState<string | null>(null);
  const effectiveApiKeyInput = apiKeyDraft ?? state.geminiApiKey ?? '';
  const [showKey, setShowKey] = useState(false);
  const [soundEnabledState, setSoundEnabledState] = useState<boolean>(() =>
    isSoundEnabled()
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [gcalSettingsOpen, setGcalSettingsOpen] = useState(false);
  const [syncingFilesNow, setSyncingFilesNow] = useState(false);
  const [importKind, setImportKind] = useState<ImportLogKind>('Transactions');
  const [importLogDateFilter, setImportLogDateFilter] =
    useState<DateRangeFilterValue>(DEFAULT_DATE_RANGE);

  const [newProjName, setNewProjName] = useState('');
  const [newProjPillar, setNewProjPillar] =
    useState<Pillar>('Startup Sprints');
  const [newMemberInput, setNewMemberInput] = useState('');
  const [newPriorityInput, setNewPriorityInput] = useState('');
  const [newCredCatInput, setNewCredCatInput] = useState('');
  const [newDocCatInput, setNewDocCatInput] = useState('');
  const [newBillCatInput, setNewBillCatInput] = useState('');
  const [selectedSpaceForStatus, setSelectedSpaceForStatus] = useState<string>(
    state.spaces[0]?.id ?? 'space-wishlist-movies'
  );
  const [newSpaceStatusInput, setNewSpaceStatusInput] = useState('');
  const [newBoardStatusLabel, setNewBoardStatusLabel] = useState('');
  const [newBoardStatusColor, setNewBoardStatusColor] =
    useState<BoardStatusColor>('violet');
  const [newBoardStatusKind, setNewBoardStatusKind] =
    useState<BoardStatusColumn['kind']>('custom');

  const [newBankLabel, setNewBankLabel] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newBankRole, setNewBankRole] = useState('Salary / Primary Hub');
  const [newBankUpi, setNewBankUpi] = useState<'Active' | 'Disabled / Vaulted'>(
    'Active'
  );
  const [newBankBalance, setNewBankBalance] = useState('');
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [draftBankLabel, setDraftBankLabel] = useState('');
  const [draftBankName, setDraftBankName] = useState('');
  const [draftBankRole, setDraftBankRole] = useState('');

  // Centralized Logos & Brands Manager State
  const [brandFilter, setBrandFilter] = useState<'All' | CustomBrandGroup>('All');
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandGroup, setBrandGroup] = useState<CustomBrandGroup>('Bank');
  const [brandKeywords, setBrandKeywords] = useState('');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [brandColor, setBrandColor] = useState('#111827');
  const [brandShort, setBrandShort] = useState('');
  const [brandLogoDataUrl, setBrandLogoDataUrl] = useState<string | undefined>();
  const brandImageRef = useRef<HTMLInputElement>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const trashCount = state.tasks.filter((t) => t.status === 'Deleted').length;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Exported full JSON backup.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importState(String(reader.result ?? ''));
      flash(res.ok ? 'Backup imported cleanly.' : (res.error ?? 'Import failed'));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const SECTIONS: { id: SettingsSection; label: string; meta: string }[] = [
    {
      id: 'options',
      label: 'All Dropdowns',
      meta: `${state.projects.length} proj · lists`,
    },
    {
      id: 'brands',
      label: 'Logos & Brands',
      meta: `${state.customBrands.length} logos`,
    },
    {
      id: 'accounts',
      label: 'Bank Accounts',
      meta: `${state.bankAccounts.length} accounts`,
    },
    {
      id: 'income',
      label: 'Income & Transfers',
      meta: formatMoney(
        state.householdIncome.primarySalary +
          state.householdIncome.partnerSalary +
          state.walletConfig.startupVariableIncome,
        state.currency
      ),
    },
    {
      id: 'imports',
      label: 'Import Finance & Logs',
      meta: `${state.importLogs.length} imports`,
    },
    {
      id: 'profile',
      label: 'Profile & Schedule',
      meta: state.settings.userName,
    },
    {
      id: 'anchors',
      label: 'Daily Events',
      meta: `${state.dailyAnchors.length} events`,
    },
    {
      id: 'ai',
      label: 'AI & Workspace',
      meta: state.currency,
    },
    {
      id: 'backups',
      label: 'Backups & Start Fresh',
      meta: 'Export / Wipe',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECE5] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#18191B]">
            Settings
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6C6E68]">
            Customize projects, team members, priority options, bank accounts, finance imports, and backups.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <div className="rounded-full border border-[#A7F3D0] bg-[#DCFCE7] px-3.5 py-1 text-[12px] font-medium text-[#15803D]">
              {notice}
            </div>
          )}
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
            >
              Setup Wizard
            </button>
          )}
        </div>
      </div>

      {/* Stripe / Linear Clean 2-Column Settings Shell */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Settings Rail */}
        <nav aria-label="Settings sections" className="space-y-1 self-start lg:sticky lg:top-20">
          {SECTIONS.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? 'bg-white font-semibold text-[#18191B] ring-1 ring-[#E5E7E0]'
                    : 'text-[#555752] hover:bg-white/70 hover:text-[#18191B]'
                }`}
              >
                <span className="truncate text-[13px]">{sec.label}</span>
                <span className="shrink-0 text-[10.5px] text-[#8C8E87] tabular-nums">
                  {sec.meta}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right Focused Content Canvas */}
        <div className="space-y-5">
          {/* 1. PROJECTS, TEAM MEMBERS & PRIORITY LEVELS */}
          {activeSection === 'options' && (
            <div className="space-y-5">
              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <h2 className="text-[15px] font-semibold text-[#18191B]">
                  Projects ({state.projects.length})
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                  Add projects and control which ones show in your active dropdowns.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newProjName.trim()) return;
                    addProject({
                      name: newProjName,
                      pillar: newProjPillar,
                      status: 'Active',
                      slot: 'Custom',
                      nextMilestone: 'Define milestone',
                      isStartup: newProjPillar === 'Startup Sprints',
                    });
                    setNewProjName('');
                    flash('Project added to dropdowns.');
                  }}
                  className="mt-4 flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="New project name..."
                    className="min-w-[200px] flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-2 text-[12.5px]"
                  />
                  <select
                    aria-label="New project category"
                    value={newProjPillar}
                    onChange={(e) =>
                      setNewProjPillar(e.target.value as Pillar)
                    }
                    className="rounded-full border border-[#E5E7E0] bg-white px-3.5 py-2 text-[12.5px]"
                  >
                    {PILLARS.map((pl) => (
                      <option key={pl} value={pl}>
                        {formatPillarLabel(pl)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
                  >
                    + Add Project
                  </button>
                </form>

                {state.projects.length === 0 ? (
                  <p className="mt-4 text-[12.5px] text-[#8C8E87]">
                    No projects yet. Add your first project above.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-[#F3F4EE] rounded-2xl border border-[#EAECE5]">
                    {state.projects.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#18191B]">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#6C6E68]">
                            {formatPillarLabel(p.pillar)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Project status ${p.name}`}
                            value={p.status}
                            onChange={(e) =>
                              updateProjectStatus(
                                p.id,
                                e.target.value as ProjectStatus
                              )
                            }
                            className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold ${getProjectStatusStyle(p.status).selectClass}`}
                          >
                            {PROJECT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              deleteProject(p.id);
                              flash(`Deleted project "${p.name}".`);
                            }}
                            aria-label={`Delete project ${p.name}`}
                            className="rounded-full border border-[#E5E7E0] bg-white p-1.5 text-[#8C8E87] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                    Team Members ({state.teamMembers.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Populates the Team Member dropdown across tasks.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newMemberInput.trim()) return;
                      addTeamMember(newMemberInput);
                      setNewMemberInput('');
                      flash('Added team member.');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={newMemberInput}
                      onChange={(e) => setNewMemberInput(e.target.value)}
                      placeholder="Member name (e.g. Neha)..."
                      className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {state.teamMembers.map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                      >
                        {m}
                        {m !== 'Me' && (
                          <button
                            type="button"
                            onClick={() => removeTeamMember(m)}
                            aria-label={`Remove ${m}`}
                            className="text-[#8C8E87] hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </section>

                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                    Priority Levels ({state.priorityLevels.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Populates the Priority Level dropdown across tasks &amp; imports.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newPriorityInput.trim()) return;
                      addPriorityLevel(newPriorityInput);
                      setNewPriorityInput('');
                      flash('Added priority level.');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={newPriorityInput}
                      onChange={(e) => setNewPriorityInput(e.target.value)}
                      placeholder="Priority (e.g. Critical)..."
                      className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {state.priorityLevels.map((pr) => (
                      <span
                        key={pr}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                      >
                        {pr}
                        {state.priorityLevels.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePriorityLevel(pr)}
                            aria-label={`Remove ${pr}`}
                            className="text-[#8C8E87] hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </section>
              </div>

              {/* TASK & TEAM BOARD STATUSES (Rename & Add) */}
              {(() => {
                const boardCols = resolveBoardStatuses(state);
                return (
                  <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                          Team Board &amp; Task Statuses ({boardCols.length})
                        </h2>
                        <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                          Rename or add columns for your Shared Team Task Board (&quot;Next Steps&quot;, &quot;Waiting&quot;, etc.).
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newBoardStatusLabel.trim()) return;
                        addBoardStatus(
                          newBoardStatusLabel,
                          newBoardStatusColor,
                          newBoardStatusKind
                        );
                        setNewBoardStatusLabel('');
                        flash('Added board status column.');
                      }}
                      className="mt-3 flex flex-wrap gap-2"
                    >
                      <input
                        type="text"
                        value={newBoardStatusLabel}
                        onChange={(e) => setNewBoardStatusLabel(e.target.value)}
                        placeholder="New status name (e.g. In Review, QA)..."
                        className="min-w-[180px] flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                      />
                      <select
                        aria-label="New status color"
                        value={newBoardStatusColor}
                        onChange={(e) =>
                          setNewBoardStatusColor(e.target.value as BoardStatusColor)
                        }
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[12px]"
                      >
                        {BOARD_STATUS_COLOR_OPTIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            Color: {c.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="New status behavior"
                        value={newBoardStatusKind}
                        onChange={(e) =>
                          setNewBoardStatusKind(
                            e.target.value as BoardStatusColumn['kind']
                          )
                        }
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[12px]"
                      >
                        <option value="custom">Board Column</option>
                        <option value="waiting">Waiting on Team</option>
                        <option value="active">Active Queue</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                      >
                        + Add Status
                      </button>
                    </form>

                    <div className="mt-4 divide-y divide-[#F3F4EE] rounded-2xl border border-[#EAECE5]">
                      {boardCols.map((col, idx) => {
                        const style = getBoardStatusStyle(col.color);
                        const canDelete =
                          boardCols.length > 2 &&
                          !(
                            col.kind === 'done' &&
                            boardCols.filter((c) => c.kind === 'done').length <= 1
                          ) &&
                          !(
                            col.kind === 'active' &&
                            boardCols.filter((c) => c.kind === 'active').length <= 1
                          );
                        return (
                          <div
                            key={col.id}
                            className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => reorderBoardStatuses(idx, idx - 1)}
                                  aria-label={`Move ${col.label} up`}
                                  title="Move up"
                                  className="rounded border border-[#E5E7E0] bg-[#FAFBF8] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B5563] hover:bg-white disabled:opacity-30"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === boardCols.length - 1}
                                  onClick={() => reorderBoardStatuses(idx, idx + 1)}
                                  aria-label={`Move ${col.label} down`}
                                  title="Move down"
                                  className="rounded border border-[#E5E7E0] bg-[#FAFBF8] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B5563] hover:bg-white disabled:opacity-30"
                                >
                                  ↓
                                </button>
                              </div>
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: style.dotColor }}
                              />
                              <input
                                type="text"
                                aria-label={`Rename status ${col.label}`}
                                value={col.label}
                                onChange={(e) =>
                                  renameBoardStatus(col.id, e.target.value)
                                }
                                className="min-w-[160px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[12.5px] font-medium text-[#18191B] hover:border-[#E5E7E0] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${style.pillClass}`}>
                                {col.kind === 'waiting'
                                  ? 'Waiting'
                                  : col.kind === 'done'
                                    ? 'Done'
                                    : col.kind === 'active'
                                      ? 'In Queue'
                                      : 'Custom'}
                              </span>
                              <select
                                aria-label={`Color for ${col.label}`}
                                value={col.color}
                                onChange={(e) =>
                                  renameBoardStatus(
                                    col.id,
                                    col.label,
                                    e.target.value as BoardStatusColor
                                  )
                                }
                                className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-1 text-[11.5px]"
                              >
                                {BOARD_STATUS_COLOR_OPTIONS.map((c) => (
                                  <option key={c.value} value={c.value}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeBoardStatus(col.id);
                                    flash(`Removed status "${col.label}".`);
                                  }}
                                  aria-label={`Remove status ${col.label}`}
                                  className="rounded-full border border-[#E5E7E0] bg-white p-1 text-[#8C8E87] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                >
                                  <TrashIcon className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* ALL APP DROPDOWNS: VAULT, BILLS & SPACES */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Vault Login Categories */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                    Vault Login Categories ({state.vaultCredentialCategories.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Controls the Category dropdown in Vault → Add Saved Login.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCredCatInput.trim()) return;
                      addDropdownOption('vaultCredentialCategories', newCredCatInput);
                      setNewCredCatInput('');
                      flash('Added Vault login category.');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={newCredCatInput}
                      onChange={(e) => setNewCredCatInput(e.target.value)}
                      placeholder="e.g. Streaming or Cloud..."
                      className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {state.vaultCredentialCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                      >
                        {cat}
                        {state.vaultCredentialCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              removeDropdownOption('vaultCredentialCategories', cat)
                            }
                            aria-label={`Remove ${cat}`}
                            className="text-[#8C8E87] hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </section>

                {/* Vault Document Categories */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                    Vault Document Categories ({state.vaultDocumentCategories.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Controls Document filter pills &amp; Upload Document dropdown.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newDocCatInput.trim()) return;
                      addDropdownOption('vaultDocumentCategories', newDocCatInput);
                      setNewDocCatInput('');
                      flash('Added document category.');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={newDocCatInput}
                      onChange={(e) => setNewDocCatInput(e.target.value)}
                      placeholder="e.g. Medical or Receipts..."
                      className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {state.vaultDocumentCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                      >
                        {cat}
                        {state.vaultDocumentCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              removeDropdownOption('vaultDocumentCategories', cat)
                            }
                            aria-label={`Remove ${cat}`}
                            className="text-[#8C8E87] hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </section>

                {/* Space Card Status Dropdowns */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                        Space Status Dropdowns
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                        Customize status dropdowns inside Wishlist, Home &amp; Tenants, etc.
                      </p>
                    </div>
                    <select
                      aria-label="Choose Space to edit statuses"
                      value={selectedSpaceForStatus}
                      onChange={(e) => setSelectedSpaceForStatus(e.target.value)}
                      className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[11.5px] font-medium text-[#18191B]"
                    >
                      {state.spaces.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(() => {
                    const targetSpace =
                      state.spaces.find((s) => s.id === selectedSpaceForStatus) ??
                      state.spaces[0];
                    if (!targetSpace) return null;
                    const opts = targetSpace.statusOptions ?? [
                      'Pending',
                      'In Progress',
                      'Scheduled',
                      'Done',
                    ];
                    return (
                      <>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const clean = newSpaceStatusInput.trim();
                            if (!clean) return;
                            if (
                              !opts.some(
                                (o) => o.toLowerCase() === clean.toLowerCase()
                              )
                            ) {
                              updateSpaceStatusOptions(targetSpace.id, [
                                ...opts,
                                clean,
                              ]);
                              flash(
                                `Added "${clean}" to ${targetSpace.name} dropdown.`
                              );
                            }
                            setNewSpaceStatusInput('');
                          }}
                          className="mt-3 flex gap-2"
                        >
                          <input
                            type="text"
                            value={newSpaceStatusInput}
                            onChange={(e) =>
                              setNewSpaceStatusInput(e.target.value)
                            }
                            placeholder={`New status for ${targetSpace.name}...`}
                            className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                          />
                          <button
                            type="submit"
                            className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                          >
                            + Add
                          </button>
                        </form>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {opts.map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                            >
                              {opt}
                              {opts.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSpaceStatusOptions(
                                      targetSpace.id,
                                      opts.filter((o) => o !== opt)
                                    )
                                  }
                                  aria-label={`Remove ${opt}`}
                                  className="text-[#8C8E87] hover:text-red-600"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </section>

                {/* Bill & Subscription Categories */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                    Bill &amp; Subscription Categories ({state.billCategories.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Controls Category options in Finances → Add Monthly Bill.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newBillCatInput.trim()) return;
                      addDropdownOption('billCategories', newBillCatInput);
                      setNewBillCatInput('');
                      flash('Added bill category.');
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={newBillCatInput}
                      onChange={(e) => setNewBillCatInput(e.target.value)}
                      placeholder="e.g. Subscriptions or Utilities..."
                      className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white"
                    >
                      + Add
                    </button>
                  </form>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {state.billCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 text-[12px] font-medium text-[#18191B]"
                      >
                        {cat}
                        {state.billCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              removeDropdownOption('billCategories', cat)
                            }
                            aria-label={`Remove ${cat}`}
                            className="text-[#8C8E87] hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* 1B. CENTRALIZED LOGOS & BRANDS MANAGER */}
          {activeSection === 'brands' && (
            <section className="space-y-5 rounded-[20px] border border-[#E5E7E0] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#18191B]">
                    Logos &amp; Brands Manager ({state.customBrands.length})
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Add banks, subscriptions, integrations, platforms &amp; project logos in one place. They automatically power dropdowns and cards across the app.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!brandName.trim()) return;
                  if (editingBrandId) {
                    updateCustomBrand(editingBrandId, {
                      name: brandName.trim(),
                      group: brandGroup,
                      keywords:
                        brandKeywords.trim() || brandName.trim().toLowerCase(),
                      websiteUrl: brandWebsite.trim() || undefined,
                      logoDataUrl: brandLogoDataUrl,
                      accentColor: brandColor,
                      shortLabel: brandShort.trim() || undefined,
                    });
                    flash(`Updated logo "${brandName.trim()}".`);
                  } else {
                    addCustomBrand({
                      name: brandName.trim(),
                      group: brandGroup,
                      keywords:
                        brandKeywords.trim() || brandName.trim().toLowerCase(),
                      websiteUrl: brandWebsite.trim() || undefined,
                      logoDataUrl: brandLogoDataUrl,
                      accentColor: brandColor,
                      shortLabel: brandShort.trim() || undefined,
                    });
                    flash(`Added logo "${brandName.trim()}".`);
                  }
                  setEditingBrandId(null);
                  setBrandName('');
                  setBrandKeywords('');
                  setBrandWebsite('');
                  setBrandShort('');
                  setBrandLogoDataUrl(undefined);
                }}
                className="space-y-3 rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BrandLogo
                      name={brandName || 'Brand'}
                      url={brandWebsite}
                      kind={brandGroup === 'Bank' ? 'bank' : 'platform'}
                      logoDataUrl={brandLogoDataUrl}
                      accentColor={brandColor}
                      shortLabel={brandShort}
                      size="md"
                    />
                    <div>
                      <div className="text-[12.5px] font-semibold text-[#18191B]">
                        {brandName.trim() || 'Live Logo Preview'}
                      </div>
                      <div className="text-[11px] text-[#6C6E68]">
                        Group: {brandGroup} · Auto-matches SVG, site icon, uploaded PNG/SVG, or monogram
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={brandImageRef}
                      type="file"
                      accept="image/*,.svg"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setBrandLogoDataUrl(String(reader.result ?? ''));
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => brandImageRef.current?.click()}
                      className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                    >
                      {brandLogoDataUrl ? 'Change Image' : 'Upload Logo (PNG/SVG)'}
                    </button>
                    {brandLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setBrandLogoDataUrl(undefined)}
                        className="text-[11px] text-[#6C6E68] hover:text-red-600"
                      >
                        Clear Image
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Brand Name (e.g. Amazon Prime, Yes Bank, Canva)"
                    className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                  />
                  <select
                    aria-label="Logo dropdown group"
                    value={brandGroup}
                    onChange={(e) =>
                      setBrandGroup(e.target.value as CustomBrandGroup)
                    }
                    className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
                  >
                    <option value="Bank">Bank</option>
                    <option value="Subscription">Subscription</option>
                    <option value="Integration">Integration</option>
                    <option value="Platform">Platform</option>
                    <option value="Project">Project</option>
                  </select>
                  <input
                    type="text"
                    value={brandKeywords}
                    onChange={(e) => setBrandKeywords(e.target.value)}
                    placeholder="Match keywords (comma separated)"
                    className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={brandShort}
                    onChange={(e) => setBrandShort(e.target.value)}
                    maxLength={4}
                    placeholder="Tag (e.g. AP)"
                    className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
                  />
                  <input
                    type="text"
                    value={brandWebsite}
                    onChange={(e) => setBrandWebsite(e.target.value)}
                    placeholder="Website URL for auto-icon (e.g. https://canva.com)"
                    className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-3"
                  />
                  <div className="flex items-center gap-2 rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5 sm:col-span-1">
                    <span className="text-[11px] text-[#6C6E68]">Color</span>
                    <input
                      type="color"
                      aria-label="Brand badge accent color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 sm:col-span-2">
                    {editingBrandId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBrandId(null);
                          setBrandName('');
                          setBrandKeywords('');
                          setBrandWebsite('');
                          setBrandShort('');
                          setBrandLogoDataUrl(undefined);
                        }}
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-2 text-[12px] text-[#6C6E68]"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="flex-1 rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30]"
                    >
                      {editingBrandId ? 'Update Logo' : '+ Add Logo'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'Bank', 'Subscription', 'Integration', 'Platform', 'Project'] as const).map(
                  (grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setBrandFilter(grp)}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                        brandFilter === grp
                          ? 'bg-[#18191B] text-white'
                          : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                      }`}
                    >
                      {grp}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {state.customBrands
                  .filter((b) => brandFilter === 'All' || b.group === brandFilter)
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[#EAECE5] bg-white px-3 py-2.5 hover:border-[#D6D8CE]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BrandLogo
                          name={b.name}
                          url={b.websiteUrl}
                          kind={b.group === 'Bank' ? 'bank' : 'platform'}
                          logoDataUrl={b.logoDataUrl}
                          accentColor={b.accentColor}
                          shortLabel={b.shortLabel}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-[#18191B]">
                            {b.name}
                          </div>
                          <div className="truncate text-[10.5px] text-[#6C6E68]">
                            {b.group} · {b.keywords}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBrandId(b.id);
                            setBrandName(b.name);
                            setBrandGroup(b.group);
                            setBrandKeywords(b.keywords);
                            setBrandWebsite(b.websiteUrl ?? '');
                            setBrandColor(b.accentColor || '#111827');
                            setBrandShort(b.shortLabel ?? '');
                            setBrandLogoDataUrl(b.logoDataUrl);
                          }}
                          className="rounded-md border border-[#E5E7E0] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCustomBrand(b.id)}
                          aria-label={`Delete logo ${b.name}`}
                          className="rounded p-1 text-[#8C8E87] hover:bg-red-50 hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* 2. BANK ACCOUNTS — ADD & RENAME */}
          {activeSection === 'accounts' && (
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
              <h2 className="text-[15px] font-semibold text-[#18191B]">
                Bank Accounts — Add &amp; Rename ({state.bankAccounts.length})
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                Add your bank accounts, rename labels or bank names anytime, and track current balances.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBankLabel.trim() && !newBankName.trim()) return;
                  addBankAccount({
                    label: newBankLabel.trim() || newBankName.trim(),
                    bankName: newBankName.trim() || 'Bank Account',
                    role: newBankRole.trim() || 'General',
                    upiStatus: newBankUpi,
                    monthlyIn: 0,
                    monthlyOut: 0,
                    balance: Number(newBankBalance) || 0,
                  });
                  setNewBankLabel('');
                  setNewBankName('');
                  setNewBankBalance('');
                  flash('Added bank account.');
                }}
                className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-4 sm:grid-cols-6"
              >
                <input
                  type="text"
                  required
                  value={newBankLabel}
                  onChange={(e) => setNewBankLabel(e.target.value)}
                  placeholder="Account Label (e.g. Primary Hub)"
                  className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="Bank Name (e.g. HDFC / SBI / ICICI)"
                  className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                />
                <div className="flex items-center gap-2 sm:col-span-6">
                  <BrandLogo
                    name={newBankName || newBankLabel || 'Bank'}
                    kind="bank"
                    size="sm"
                  />
                  <select
                    aria-label="Pick bank from saved logos"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setNewBankName(e.target.value);
                    }}
                    className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11.5px] font-medium text-[#18191B]"
                  >
                    <option value="">Choose bank from Logos...</option>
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
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E7E0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#18191B] hover:border-[#18191B]"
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
                  placeholder="Role"
                  className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                />
                <select
                  aria-label="New Account UPI Status"
                  value={newBankUpi}
                  onChange={(e) =>
                    setNewBankUpi(
                      e.target.value as 'Active' | 'Disabled / Vaulted'
                    )
                  }
                  className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                >
                  <option value="Active">UPI: Active</option>
                  <option value="Disabled / Vaulted">Disabled / Vaulted</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newBankBalance}
                  onChange={(e) => setNewBankBalance(e.target.value)}
                  placeholder="Current Balance"
                  className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px] tabular-nums sm:col-span-2"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2A2C30] sm:col-span-2"
                >
                  + Add Bank Account
                </button>
              </form>

              {state.bankAccounts.length === 0 ? (
                <p className="mt-4 text-[12.5px] text-[#8C8E87]">
                  No bank accounts yet. Add an account above.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#F3F4EE] rounded-2xl border border-[#EAECE5]">
                  {state.bankAccounts.map((acc) => {
                    const isEditing = editingBankId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[12.5px]"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={draftBankLabel}
                              onChange={(e) => setDraftBankLabel(e.target.value)}
                              className="min-w-[140px] flex-1 rounded-lg border border-[#E5E7E0] px-2.5 py-1.5 text-[12px] font-medium"
                            />
                            <input
                              type="text"
                              value={draftBankName}
                              onChange={(e) => setDraftBankName(e.target.value)}
                              className="min-w-[140px] flex-1 rounded-lg border border-[#E5E7E0] px-2.5 py-1.5 text-[12px]"
                            />
                            <input
                              type="text"
                              value={draftBankRole}
                              onChange={(e) => setDraftBankRole(e.target.value)}
                              className="min-w-[120px] flex-1 rounded-lg border border-[#E5E7E0] px-2.5 py-1.5 text-[12px]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateBankAccount(acc.id, {
                                  label: draftBankLabel.trim() || acc.label,
                                  bankName: draftBankName.trim() || acc.bankName,
                                  role: draftBankRole.trim() || acc.role,
                                });
                                setEditingBankId(null);
                                flash('Bank account updated.');
                              }}
                              className="rounded-full bg-[#059669] px-3 py-1 text-[11.5px] font-medium text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBankId(null)}
                              className="rounded-full border border-[#E5E7E0] px-3 py-1 text-[11.5px] text-[#6C6E68]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex min-w-0 items-center gap-2.5">
                              <BrandLogo
                                name={acc.bankName}
                                kind="bank"
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-[#18191B]">
                                  {acc.label}
                                </div>
                                <div className="truncate text-[11.5px] text-[#6C6E68]">
                                  {acc.bankName} · {acc.role} · {acc.upiStatus}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                step={500}
                                aria-label={`${acc.label} balance`}
                                value={acc.balance}
                                onChange={(e) =>
                                  updateBankAccountBalance(
                                    acc.id,
                                    Number(e.target.value) || 0
                                  )
                                }
                                className="w-28 rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1 text-right text-[12px] font-semibold tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBankId(acc.id);
                                  setDraftBankLabel(acc.label);
                                  setDraftBankName(acc.bankName);
                                  setDraftBankRole(acc.role);
                                }}
                                className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
                              >
                                Rename
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteBankAccount(acc.id)}
                                className="rounded-full px-2.5 py-1 text-[11.5px] text-[#8C8E87] hover:bg-red-50 hover:text-red-600"
                              >
                                Remove
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 2B. INCOME SPLIT, WALLET RATIOS & MONTHLY TRANSFERS */}
          {activeSection === 'income' && (() => {
            const combinedBase =
              state.householdIncome.primarySalary +
              state.householdIncome.partnerSalary;
            const totalPool =
              (state.householdIncome.viewScope === 'combined'
                ? combinedBase
                : state.householdIncome.primarySalary) +
              state.walletConfig.startupVariableIncome;
            const totalTransfers = state.standingInstructions.reduce(
              (s, item) => s + item.amount,
              0
            );
            const pctSum =
              state.walletConfig.personalPct +
              state.walletConfig.jointPct +
              state.walletConfig.startupPct;
            const transferDiff = combinedBase - totalTransfers;

            return (
              <div className="space-y-5">
                <DynamicWalletBuilder />
                {/* Income & Wallet Percentages */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#18191B]">
                        Monthly Income &amp; Wallet Split
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                        Fix your Primary Salary, Partner Salary, Side Project Income, and 3-wallet allocation ratios.
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label="Default Cashflow Scope"
                      className="inline-flex rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] p-0.5"
                    >
                      {(
                        [
                          { id: 'combined', label: 'Combined Household' },
                          { id: 'individual', label: 'Only My Income' },
                        ] as const
                      ).map((opt) => {
                        const active =
                          state.householdIncome.viewScope === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateHouseholdIncome({ viewScope: opt.id })
                            }
                            className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                              active
                                ? 'bg-[#18191B] text-white'
                                : 'text-[#6C6E68] hover:text-[#18191B]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-3">
                      <label
                        htmlFor="settings-primary-salary"
                        className="block text-[11px] font-medium text-[#6C6E68]"
                      >
                        Primary Salary
                      </label>
                      <input
                        id="settings-primary-salary"
                        type="number"
                        min={0}
                        step={1000}
                        value={state.householdIncome.primarySalary}
                        onChange={(e) =>
                          updateHouseholdIncome({
                            primarySalary: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#18191B] tabular-nums focus:border-[#059669] focus:outline-none"
                      />
                    </div>

                    <div className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-3">
                      <label
                        htmlFor="settings-partner-salary"
                        className="block text-[11px] font-medium text-[#6C6E68]"
                      >
                        Partner Salary
                      </label>
                      <input
                        id="settings-partner-salary"
                        type="number"
                        min={0}
                        step={1000}
                        value={state.householdIncome.partnerSalary}
                        onChange={(e) =>
                          updateHouseholdIncome({
                            partnerSalary: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#18191B] tabular-nums focus:border-[#059669] focus:outline-none"
                      />
                    </div>

                    <div className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-3">
                      <label
                        htmlFor="settings-side-income"
                        className="block text-[11px] font-medium text-[#6C6E68]"
                      >
                        Side Project Income
                      </label>
                      <input
                        id="settings-side-income"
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
                        className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#0D9488] tabular-nums focus:border-[#059669] focus:outline-none"
                      />
                    </div>

                    <div className="rounded-xl border border-[#D1FAE5] bg-[#ECFDF5]/70 p-3">
                      <div className="text-[11px] font-medium text-[#065F46]">
                        {state.householdIncome.viewScope === 'combined'
                          ? 'Total Household Pool'
                          : 'Individual Pool'}
                      </div>
                      <div className="mt-2 text-[15px] font-semibold text-[#111827] tabular-nums">
                        {formatMoney(totalPool, state.currency)}
                      </div>
                    </div>
                  </div>

                  {/* 3-Wallet Percentages (replaced by DynamicWalletBuilder) */}
                  {false && (
                  <div className="mt-4 rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[12.5px] font-semibold text-[#18191B]">
                        3-Wallet Split Percentages
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${
                            pctSum === 100
                              ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                              : 'border border-amber-200 bg-amber-50 text-amber-900'
                          }`}
                        >
                          Total: {pctSum}%{' '}
                          {pctSum === 100 ? '(Balanced)' : '(Should equal 100%)'}
                        </span>
                        {pctSum !== 100 && (
                          <button
                            type="button"
                            onClick={() => {
                              const rem = Math.max(
                                0,
                                100 -
                                  state.walletConfig.personalPct -
                                  state.walletConfig.jointPct
                              );
                              updateWalletConfig({ startupPct: rem });
                              flash('Balanced wallet split to 100%.');
                            }}
                            className="rounded-full border border-[#E5E7E0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                          >
                            Balance to 100%
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#6C6E68]">
                          Personal &amp; Family (%) ·{' '}
                          <span className="tabular-nums text-[#18191B]">
                            {formatMoney(
                              Math.round(
                                (totalPool * state.walletConfig.personalPct) /
                                  100
                              ),
                              state.currency
                            )}
                          </span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={state.walletConfig.personalPct}
                          onChange={(e) =>
                            updateWalletConfig({
                              personalPct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#6C6E68]">
                          Joint Savings (%) ·{' '}
                          <span className="tabular-nums text-[#18191B]">
                            {formatMoney(
                              Math.round(
                                (totalPool * state.walletConfig.jointPct) / 100
                              ),
                              state.currency
                            )}
                          </span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={state.walletConfig.jointPct}
                          onChange={(e) =>
                            updateWalletConfig({
                              jointPct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#6C6E68]">
                          Business Money (%) ·{' '}
                          <span className="tabular-nums text-[#18191B]">
                            {formatMoney(
                              Math.round(
                                (totalPool * state.walletConfig.startupPct) /
                                  100
                              ),
                              state.currency
                            )}
                          </span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={state.walletConfig.startupPct}
                          onChange={(e) =>
                            updateWalletConfig({
                              startupPct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                  )}
                </section>

                {/* 1st-of-Month Standing Transfer Rules */}
                <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#18191B]">
                        1st-of-Month Transfer Amounts ({state.standingInstructions.length})
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                        Edit transfer amounts, destination accounts, wallets, or add/remove monthly standing instructions.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] tabular-nums">
                      <span className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3 py-1 font-medium text-[#18191B]">
                        Total Moving: {formatMoney(totalTransfers, state.currency)} / mo
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 font-medium ${
                          transferDiff === 0
                            ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                            : transferDiff > 0
                              ? 'border border-[#E5E7E0] bg-white text-[#6C6E68]'
                              : 'border border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {transferDiff === 0
                          ? 'Matches Combined Base'
                          : transferDiff > 0
                            ? `Unallocated Base: ${formatMoney(transferDiff, state.currency)}`
                            : `Exceeds Base by ${formatMoney(Math.abs(transferDiff), state.currency)}`}
                      </span>
                    </div>
                  </div>

                  {/* Add Transfer Rule */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newSiTitle.trim()) return;
                      addStandingInstruction({
                        title: newSiTitle.trim(),
                        targetAccount:
                          newSiAccount.trim() || 'Household Account',
                        bucket: newSiBucket,
                        kind: newSiKind,
                        amount: Math.max(0, Number(newSiAmount) || 0),
                      });
                      setNewSiTitle('');
                      setNewSiAccount('');
                      setNewSiAmount('');
                      flash('Added monthly transfer rule.');
                    }}
                    className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#EAECE5] bg-[#FAFBF8] p-3.5"
                  >
                    <input
                      type="text"
                      required
                      value={newSiTitle}
                      onChange={(e) => setNewSiTitle(e.target.value)}
                      placeholder="Transfer title (e.g. Emergency Fund)"
                      className="min-w-[180px] flex-[2] rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
                    />
                    <input
                      type="text"
                      value={newSiAccount}
                      onChange={(e) => setNewSiAccount(e.target.value)}
                      list="settings-transfer-accounts"
                      placeholder="To account / jar"
                      className="min-w-[160px] flex-[2] rounded-xl border border-[#E5E7E0] bg-white px-3 py-2 text-[12.5px]"
                    />
                    <select
                      aria-label="New transfer wallet"
                      value={newSiBucket}
                      onChange={(e) =>
                        setNewSiBucket(e.target.value as FinanceBucket)
                      }
                      className="w-28 rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-2 text-[12px]"
                    >
                      <option value="Joint">Joint</option>
                      <option value="Personal">Personal</option>
                      <option value="Startup">Startup</option>
                    </select>
                    <select
                      aria-label="New transfer category"
                      value={newSiKind}
                      onChange={(e) =>
                        setNewSiKind(e.target.value as StandingInstructionKind)
                      }
                      className="w-36 rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-2 text-[12px]"
                    >
                      <option value="reserve">Safety Reserve</option>
                      <option value="family">Family Support</option>
                      <option value="bills">Household &amp; Bills</option>
                      <option value="travel">Travel Fund</option>
                      <option value="invest">Investments</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      required
                      value={newSiAmount}
                      onChange={(e) => setNewSiAmount(e.target.value)}
                      placeholder="Amount"
                      className="w-28 rounded-xl border border-[#E5E7E0] bg-white px-2.5 py-2 text-[12.5px] tabular-nums"
                    />
                    <button
                      type="submit"
                      className="shrink-0 whitespace-nowrap rounded-full bg-[#18191B] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#2A2C30]"
                    >
                      + Add Rule
                    </button>
                    <datalist id="settings-transfer-accounts">
                      {state.bankAccounts.map((b) => (
                        <option key={b.id} value={`${b.label} (${b.bankName})`} />
                      ))}
                      <option value="Abha SBI Reserve (No UPI)" />
                      <option value="Goal Sinking Fund" />
                      <option value="Monthly Family Transfer" />
                      <option value="Household Checking / CC Auto-Pay" />
                      <option value="Trips & Travel Jar" />
                      <option value="Investments Account" />
                    </datalist>
                  </form>

                  {state.standingInstructions.length === 0 ? (
                    <p className="mt-4 text-[12.5px] text-[#8C8E87]">
                      No monthly transfers configured yet. Add one above.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-[#F3F4EE] rounded-2xl border border-[#EAECE5]">
                      {state.standingInstructions.map((si) => (
                        <div
                          key={si.id}
                          className="grid grid-cols-1 items-center gap-2.5 px-3.5 py-3 text-[12px] sm:grid-cols-12"
                        >
                          <div className="flex items-center gap-2 sm:col-span-4">
                            <span className="text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                              {String(si.step).padStart(2, '0')}
                            </span>
                            <BrandLogo
                              name={si.targetAccount}
                              kind="bank"
                              size="xs"
                            />
                            <input
                              type="text"
                              aria-label={`Transfer ${si.step} title`}
                              value={si.title}
                              onChange={(e) =>
                                updateStandingInstruction(si.id, {
                                  title: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1.5 text-[12.5px] font-medium text-[#18191B] focus:border-[#059669] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              aria-label={`Transfer ${si.step} target account`}
                              value={si.targetAccount}
                              list="settings-transfer-accounts"
                              onChange={(e) =>
                                updateStandingInstruction(si.id, {
                                  targetAccount: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[12px] text-[#374151] focus:border-[#059669] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <select
                              aria-label={`Transfer ${si.step} wallet`}
                              value={si.bucket}
                              onChange={(e) =>
                                updateStandingInstruction(si.id, {
                                  bucket: e.target.value as FinanceBucket,
                                })
                              }
                              className="w-full rounded-lg border border-[#E5E7E0] bg-white px-2 py-1.5 text-[11.5px] font-medium text-[#18191B]"
                            >
                              <option value="Joint">Joint</option>
                              <option value="Personal">Personal</option>
                              <option value="Startup">Startup</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-2 sm:col-span-3">
                            <div className="relative flex-1">
                              <input
                                type="number"
                                min={0}
                                step={500}
                                aria-label={`Transfer ${si.step} amount`}
                                value={si.amount}
                                onChange={(e) =>
                                  updateStandingInstruction(si.id, {
                                    amount: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="w-full rounded-lg border border-[#E5E7E0] bg-[#FAFBF8] px-2.5 py-1.5 text-right text-[12.5px] font-semibold text-[#18191B] tabular-nums focus:border-[#059669] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                deleteStandingInstruction(si.id);
                                flash(`Removed transfer "${si.title}".`);
                              }}
                              aria-label={`Remove ${si.title}`}
                              className="rounded-lg border border-[#E5E7E0] bg-white p-1.5 text-[#8C8E87] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Safety Savings Goals */}
                {state.reserveGoals.length > 0 && (
                  <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                    <h2 className="text-[15px] font-semibold text-[#18191B]">
                      Safety Savings &amp; Goal Targets
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                      Adjust current balances, target amounts, and monthly auto-save goals.
                    </p>
                    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {state.reserveGoals.map((rg) => (
                        <div
                          key={rg.id}
                          className="rounded-xl border border-[#EAECE5] bg-[#FAFBF8] p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[13px] font-semibold text-[#18191B]">
                              {rg.title}
                            </div>
                            {rg.badge && (
                              <span className="rounded-full border border-[#D1FAE5] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-medium text-[#065F46]">
                                {rg.badge}
                              </span>
                            )}
                          </div>
                          <div className="mt-3 grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10.5px] text-[#6C6E68]">
                                Current
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={5000}
                                value={rg.currentBalance}
                                onChange={(e) =>
                                  updateReserveGoal(rg.id, {
                                    currentBalance:
                                      Number(e.target.value) || 0,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2 py-1 text-[12px] font-semibold tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-[#6C6E68]">
                                Target
                              </label>
                              <input
                                type="number"
                                min={1000}
                                step={10000}
                                value={rg.targetAmount}
                                onChange={(e) =>
                                  updateReserveGoal(rg.id, {
                                    targetAmount:
                                      Number(e.target.value) || 1000,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2 py-1 text-[12px] font-semibold tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-[#6C6E68]">
                                Monthly
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                value={rg.monthlyContribution}
                                onChange={(e) =>
                                  updateReserveGoal(rg.id, {
                                    monthlyContribution:
                                      Number(e.target.value) || 0,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2 py-1 text-[12px] font-semibold tabular-nums"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            );
          })()}

          {/* 3. IMPORT FINANCE, EXPENSES, SALARY, FUNDING & LOGS */}
          {activeSection === 'imports' && (
            <div className="space-y-5">
              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <h2 className="text-[15px] font-semibold text-[#18191B]">
                  Import Finance, Expenses &amp; Activity Logs
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                  Upload CSV/JSON or paste rows and map each entry to Salary, Project Funding, Investments, Daily/Weekly Expenses, Tasks, or Notes.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setImportKind('Transactions');
                      setImportModalOpen(true);
                    }}
                    className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-4 text-left transition-colors hover:border-[#18191B] hover:bg-white"
                  >
                    <div className="text-[13px] font-semibold text-[#18191B]">
                      Import Finance &amp; Expenses
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#6C6E68]">
                      Map Salary, Funding, Investments &amp; Daily/Weekly Expenses.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setImportKind('Tasks');
                      setImportModalOpen(true);
                    }}
                    className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-4 text-left transition-colors hover:border-[#18191B] hover:bg-white"
                  >
                    <div className="text-[13px] font-semibold text-[#18191B]">
                      Import Task &amp; Work Logs
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#6C6E68]">
                      Batch import tasks assigned to Projects, Members &amp; Priorities.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setImportKind('Notes');
                      setImportModalOpen(true);
                    }}
                    className="rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] p-4 text-left transition-colors hover:border-[#18191B] hover:bg-white"
                  >
                    <div className="text-[13px] font-semibold text-[#18191B]">
                      Import Notes &amp; Logs
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#6C6E68]">
                      Import meeting notes, SOPs, or journals into notebooks.
                    </p>
                  </button>
                </div>
              </section>

              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[#18191B]">
                    Import History ({state.importLogs.length})
                  </h3>
                  <DateRangeFilter
                    value={importLogDateFilter}
                    onChange={setImportLogDateFilter}
                    variant="popover"
                    align="right"
                    label="Date"
                  />
                </div>
                {(() => {
                  const filteredLogs = state.importLogs.filter((log) =>
                    isDateInRange(log.timestamp, importLogDateFilter)
                  );
                  return filteredLogs.length === 0 ? (
                    <p className="mt-2 text-[12px] text-[#8C8E87]">
                      No matching import logs.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#F3F4EE] text-[12px]">
                      {filteredLogs.map((log) => (
                        <li
                          key={log.id}
                          className="flex items-center justify-between gap-3 py-2"
                        >
                          <span className="truncate font-medium text-[#18191B]">
                            {log.summary}
                          </span>
                          <span className="shrink-0 text-[11px] text-[#6C6E68] tabular-nums">
                            {log.kind} · {log.timestamp.slice(0, 10)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </section>
            </div>
          )}

          {/* 4. PROFILE & DAILY SCHEDULE */}
          {activeSection === 'profile' && (() => {
            const latePresets =
              Array.isArray(state.settings.runningLatePresets) &&
              state.settings.runningLatePresets.length > 0
                ? state.settings.runningLatePresets
                : [5, 10, 15, 30];
            const allowCustomLate =
              state.settings.runningLateAllowCustom !== false;
            const isLateActive = Boolean(state.burnout.runningLateAppliedAt);

            return (
            <div className="space-y-5">
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#18191B]">
                    Profile &amp; Daily Boundaries
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Set your name, work hours, and rest cutoff target.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Sign Out {user?.email ? `(${user.email})` : ''}
                </button>
              </div>

              <div className="mt-4 space-y-3.5">
                <div className="rounded-xl bg-[#F5F6F0] p-3">
                  <label className="block text-[11px] font-medium text-[#6C6E68]">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={state.settings.userName}
                    onChange={(e) =>
                      updateSettings({ userName: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#18191B]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-[#F5F6F0] p-3">
                    <label className="block text-[11px] font-medium text-[#6C6E68]">
                      Work Start
                    </label>
                    <input
                      type="time"
                      value={state.settings.officeStart}
                      onChange={(e) =>
                        updateSettings({ officeStart: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <div className="rounded-xl bg-[#F5F6F0] p-3">
                    <label className="block text-[11px] font-medium text-[#6C6E68]">
                      Work End
                    </label>
                    <input
                      type="time"
                      value={state.settings.officeEnd}
                      onChange={(e) =>
                        updateSettings({ officeEnd: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <div className="rounded-xl bg-[#F5F6F0] p-3">
                    <label className="block text-[11px] font-medium text-[#6C6E68]">
                      Sleep Cutoff
                    </label>
                    <input
                      type="time"
                      value={state.settings.sleepCutoff}
                      onChange={(e) =>
                        updateSettings({ sleepCutoff: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Running Late Quick Options Manager */}
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#18191B]">
                    Running Late Quick Options
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                    Manage the quick minute buttons shown when you click &ldquo;Running Late&rdquo; on Home.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({
                      runningLatePresets: [5, 10, 15, 30],
                      runningLateAllowCustom: true,
                    });
                    flash('Reset Running Late presets to 5, 10, 15, 30 min.');
                  }}
                  className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11.5px] font-medium text-[#6C6E68] hover:text-[#18191B]"
                >
                  Reset Defaults
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {latePresets.map((mins) => (
                  <span
                    key={mins}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-3.5 py-1.5 text-[12px] font-semibold text-[#18191B] tabular-nums"
                  >
                    <span>{mins} min</span>
                    {latePresets.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${mins} min preset`}
                        onClick={() =>
                          updateSettings({
                            runningLatePresets: latePresets.filter(
                              (x) => x !== mins
                            ),
                          })
                        }
                        className="text-[#9CA3AF] hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Math.min(
                    240,
                    Math.max(1, Math.round(Number(newLatePresetInput) || 0))
                  );
                  if (!val) return;
                  if (!latePresets.includes(val)) {
                    updateSettings({
                      runningLatePresets: [...latePresets, val].sort(
                        (a, b) => a - b
                      ),
                    });
                    flash(`Added ${val} min preset.`);
                  }
                  setNewLatePresetInput('');
                }}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={newLatePresetInput}
                  onChange={(e) => setNewLatePresetInput(e.target.value)}
                  placeholder="Minutes (e.g. 20)"
                  className="w-40 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-1.5 text-[12.5px] tabular-nums"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#18191B] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#2A2C30]"
                >
                  + Add Preset
                </button>
              </form>

              <div className="mt-4 divide-y divide-[#EAECE5] border-t border-[#EAECE5] pt-2">
                <ToggleSwitch
                  checked={allowCustomLate}
                  onChange={(val) =>
                    updateSettings({ runningLateAllowCustom: val })
                  }
                  label="Show Custom Minutes Box"
                  description="Allow entering any custom delay directly inside the Running Late popup."
                />
                {isLateActive && (
                  <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="text-[13px] font-medium text-[#9F1239]">
                        Running Late Currently Active (+{state.burnout.runningLateMinutes ?? 15}m)
                      </div>
                      <div className="text-[11.5px] text-[#6C6E68]">
                        Deselect to restore today&apos;s shifted daily events and deferred tasks.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearRunningLate();
                        flash('Cleared Running Late and restored schedule.');
                      }}
                      className="rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-4 py-1.5 text-[12px] font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
                    >
                      Turn Off &amp; Restore
                    </button>
                  </div>
                )}
              </div>
            </section>
            </div>
            );
          })()}

          {/* 5. DAILY ANCHORS */}
          {activeSection === 'anchors' && (
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
              <h2 className="text-[15px] font-semibold text-[#18191B]">
                Daily Recurring Events ({state.dailyAnchors.length})
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                Recurring daily schedule items filtered automatically by active mode.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!anchorTitle.trim()) return;
                  addDailyAnchor({
                    title: anchorTitle,
                    time: anchorTime,
                    mode: anchorMode,
                    doneToday: false,
                  });
                  setAnchorTitle('');
                  flash('Added daily event.');
                }}
                className="mt-4 flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={anchorTitle}
                  onChange={(e) => setAnchorTitle(e.target.value)}
                  placeholder="Event title (e.g. Evening Walk, Standup)..."
                  className="min-w-[200px] flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-2 text-[13px]"
                />
                <SingleTimeDropdown
                  value={anchorTime}
                  onChange={setAnchorTime}
                  ariaLabel="Daily event time"
                  className="rounded-full border border-[#E5E7E0] bg-white px-3.5 py-2 text-[13px] tabular-nums"
                />
                <select
                  value={anchorMode}
                  onChange={(e) => setAnchorMode(e.target.value as AppMode)}
                  className="rounded-full border border-[#E5E7E0] bg-white px-3.5 py-2 text-[12.5px]"
                >
                  <option value="office">Work</option>
                  <option value="startup">Projects</option>
                  <option value="personal">Personal</option>
                  <option value="all">All</option>
                </select>
                <button
                  type="submit"
                  disabled={!anchorTitle.trim()}
                  className="rounded-full bg-[#18191B] px-4 py-2 text-[12.5px] font-medium text-white disabled:opacity-40"
                >
                  + Add Event
                </button>
              </form>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {state.dailyAnchors.map((anc) => (
                  <div
                    key={anc.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[#18191B]">
                        {anc.title}
                      </div>
                      <div className="text-[11px] text-[#6C6E68] tabular-nums">
                        {formatTime12h(anc.time)} · {anc.mode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteDailyAnchor(anc.id)}
                      aria-label={`Delete ${anc.title}`}
                      className="rounded-full p-1.5 text-[#8C8E87] hover:bg-red-50 hover:text-red-600"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. AI & WORKSPACE DEFAULTS */}
          {activeSection === 'ai' && (
            <div className="space-y-5">
              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <h2 className="text-[15px] font-semibold text-[#18191B]">
                  Workspace &amp; Currency
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F5F6F0] p-3">
                    <label className="block text-[11px] font-medium text-[#6C6E68]">
                      Currency
                    </label>
                    <select
                      value={state.currency}
                      onChange={(e) =>
                        setCurrency(e.target.value as 'INR' | 'USD' | 'EUR')
                      }
                      className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] font-medium"
                    >
                      <option value="INR">₹ INR (Indian Rupee)</option>
                      <option value="USD">$ USD (US Dollar)</option>
                      <option value="EUR">€ EUR (Euro)</option>
                    </select>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F0] p-3">
                    <label className="block text-[11px] font-medium text-[#6C6E68]">
                      Active Mode
                    </label>
                    <select
                      value={state.appMode}
                      onChange={(e) => setAppMode(e.target.value as AppMode)}
                      className="mt-1 w-full rounded-lg border border-[#E5E7E0] bg-white px-2.5 py-1.5 text-[13px] font-medium"
                    >
                      <option value="all">All</option>
                      <option value="office">Work</option>
                      <option value="startup">Projects</option>
                      <option value="personal">Personal</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4 divide-y divide-[#EAECE5] border-t border-[#EAECE5] pt-2">
                  <ToggleSwitch
                    checked={state.partnerMode}
                    onChange={(val) => {
                      setPartnerMode(val);
                      flash(
                        val
                          ? 'Shared View turned ON.'
                          : 'Shared View turned OFF.'
                      );
                    }}
                    label="Shared View (Partner Mode)"
                    description="Filter the workspace to shared household finances, family plans, and reminders."
                  />
                  <ToggleSwitch
                    checked={state.settings.showHolidayInHeader}
                    onChange={(val) =>
                      updateSettings({ showHolidayInHeader: val })
                    }
                    label="Show Holiday in Header"
                    description="Displays public holiday name in top header on matching dates."
                  />
                  <ToggleSwitch
                    checked={state.settings.ruleOfThreeEnabled}
                    onChange={(val) =>
                      updateSettings({ ruleOfThreeEnabled: val })
                    }
                    label="Active Project Limit (Max 3)"
                    description="Remind you when more than 3 side projects are Active at once."
                  />
                  <ToggleSwitch
                    checked={state.settings.aiClarifyBeforeSchedule}
                    onChange={(val) =>
                      updateSettings({ aiClarifyBeforeSchedule: val })
                    }
                    label="AI Clarifying Prompts"
                    description="Ask for time & scope before auto-scheduling vague requests."
                  />
                  <div className="flex flex-wrap items-center justify-between gap-4 py-3">
                    <div>
                      <div className="text-[13px] font-medium text-[#18191B]">
                        Focus Session Completion Sound
                      </div>
                      <div className="text-[11.5px] text-[#6C6E68]">
                        Play a calm chime when a focus timer finishes or a task is marked done.
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudioContext();
                          playExtendTimeSound();
                          flash('Played +5m extend sound.');
                        }}
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
                      >
                        Test +5m
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudioContext();
                          playFocusTimeoutSound(true);
                          flash('Played timeout bell chime.');
                        }}
                        className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11.5px] font-medium text-[#18191B] hover:bg-[#FAFBF8]"
                      >
                        Test Timeout
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Toggle Focus Session Completion Sound"
                        aria-checked={soundEnabledState}
                        onClick={() => {
                          const next = !soundEnabledState;
                          setSoundEnabledState(next);
                          setSoundEnabled(next);
                          if (next) {
                            unlockAudioContext();
                            playFocusTimeoutSound(true);
                          }
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          soundEnabledState ? 'bg-[#18191B]' : 'bg-[#D1D5DB]'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            soundEnabledState ? 'translate-x-5.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                      AI Assistant API Key
                    </h2>
                    <p className="mt-0.5 text-[11.5px] text-[#6C6E68]">
                      Automatically saved to your Supabase database when Cloud Sync is signed in so you never have to re-enter it on other PCs.
                    </p>
                  </div>
                  {state.geminiApiKey && (
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-medium text-[#047857]">
                      Saved &amp; Synced
                    </span>
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmedKey = effectiveApiKeyInput.trim();
                    setGeminiApiKey(trimmedKey);
                    setApiKeyDraft(null);
                    flash(
                      trimmedKey
                        ? 'API key saved locally & queued for cloud sync.'
                        : 'Cleared API key.'
                    );
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={effectiveApiKeyInput}
                    onChange={(e) => setApiKeyDraft(e.target.value)}
                    placeholder="AIzaSy..."
                    className="min-w-0 flex-1 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-2 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="rounded-full border border-[#E5E7E0] bg-white px-3.5 py-2 text-[12px] font-medium"
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-full bg-[#18191B] px-4 py-2 text-[12px] font-medium text-white"
                  >
                    Save
                  </button>
                </form>
              </section>

              <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[#18191B]">
                      Cloud Sync &amp; Google Drive
                    </h2>
                    <p className="mt-0.5 text-[11.5px] text-[#6C6E68]">
                      Manage Supabase cross-PC sync and Google Calendar / Drive settings from one place.
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] p-3.5">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#18191B]">
                        Supabase Cloud Sync
                      </div>
                      <div className="truncate text-[11px] text-[#6C6E68]">
                        {user
                          ? `${user.email} · ${cloudSyncStatus === 'synced' ? 'Synced' : cloudSyncStatus}`
                          : 'Not signed in — sign in once per browser'}
                      </div>
                    </div>
                    {onOpenCloudSync && (
                      <button
                        type="button"
                        onClick={onOpenCloudSync}
                        className="shrink-0 rounded-full border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                      >
                        {user ? 'Manage' : 'Sign In'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] p-3.5">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#18191B]">
                        Google Calendar &amp; Drive
                      </div>
                      <div className="truncate text-[11px] text-[#6C6E68]">
                        {googleAccessToken
                          ? 'Connected'
                          : state.googleCalendarConfig?.oauthRefreshToken
                            ? 'Permanent refresh active'
                            : 'Configure OAuth & Drive'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGcalSettingsOpen(true)}
                      className="shrink-0 rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-[11.5px] font-medium text-[#4338CA] hover:bg-[#E0E7FF]"
                    >
                      Configure
                    </button>
                  </div>
                </div>

                {/* Cross-Device Files Sync Row */}
                {(() => {
                  const noteFiles = state.notes.reduce(
                    (sum, n) => sum + (n.attachments?.length ?? 0),
                    0
                  );
                  const voiceFiles = state.notes.reduce(
                    (sum, n) => sum + (n.audioClips?.length ?? 0),
                    0
                  );
                  const vaultFiles = state.vaultDocs.filter(
                    (d) => Boolean(d.fileName)
                  ).length;
                  const totalFiles = noteFiles + voiceFiles + vaultFiles;
                  return (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7E0] bg-[#FAFBF8] p-3.5">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-[#18191B]">
                          All Cross-Device Files ({totalFiles})
                        </div>
                        <div className="text-[11px] text-[#6C6E68]">
                          {noteFiles} Note files · {voiceFiles} Voice memos · {vaultFiles} Vault docs (images, PDFs, audio &amp; documents)
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={syncingFilesNow}
                        onClick={async () => {
                          if (!user) {
                            onOpenCloudSync?.();
                            return;
                          }
                          setSyncingFilesNow(true);
                          try {
                            const res = await syncLocalFilesToSupabase();
                            if (res.error) {
                              flash(res.error);
                            } else if (res.needsSchema && res.failed > 0) {
                              flash(
                                'Run supabase/schema.sql in Supabase SQL Editor to sync large files across all PCs.'
                              );
                            } else if (res.uploaded > 0) {
                              flash(`Synced ${res.uploaded} file(s) across all devices.`);
                            } else {
                              flash('All local files are already synced to cloud.');
                            }
                          } finally {
                            setSyncingFilesNow(false);
                          }
                        }}
                        className="shrink-0 rounded-full border border-[#E5E7E0] bg-white px-3.5 py-1.5 text-[11.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE] disabled:opacity-50"
                      >
                        {syncingFilesNow
                          ? 'Syncing...'
                          : user
                            ? 'Sync All Files'
                            : 'Sign In to Sync'}
                      </button>
                    </div>
                  );
                })()}
              </section>

              <GoogleCalendarModal
                open={gcalSettingsOpen}
                onClose={() => setGcalSettingsOpen(false)}
              />
            </div>
          )}

          {/* 7. BACKUPS & START FRESH */}
          {activeSection === 'backups' && (
            <section className="rounded-[20px] border border-[#E5E7E0] bg-white p-6 space-y-5">
              {/* Storage & Data Quota */}
              {(() => {
                const jsonBytes = new Blob([JSON.stringify(state)]).size;
                const usedMb = jsonBytes / (1024 * 1024);
                const limitMb = 10; // Local + Worker sync payload budget
                const pct = Math.min(100, Math.round((usedMb / limitMb) * 100));
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-[13px] font-semibold text-slate-900">
                          Storage &amp; Data Quota
                        </h3>
                        <p className="text-[11.5px] text-slate-500">
                          Max file attachment: 5 MB · Sync payload limit: {limitMb} MB
                        </p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-slate-700">
                        {usedMb.toFixed(2)} MB / {limitMb} MB ({pct}%)
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct > 85
                            ? 'bg-rose-500'
                            : pct > 60
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                    {pct > 85 && (
                      <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                        Approaching sync storage limit. Consider archiving old notes or exporting a backup.
                      </p>
                    )}
                  </div>
                );
              })()}

              <h2 className="text-[15px] font-semibold text-[#18191B]">
                Backups &amp; Reset
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6C6E68]">
                Export or restore a full JSON snapshot, or wipe all data to configure everything from scratch.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-2.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  Export Full JSON Backup
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="rounded-full border border-[#E5E7E0] bg-[#FAFBF8] px-4 py-2.5 text-[12.5px] font-medium text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  Import JSON Backup
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImport}
                  className="hidden"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAECE5] pt-4">
                <button
                  type="button"
                  disabled={trashCount === 0}
                  onClick={() => {
                    emptyTrash();
                    flash('Emptied task trash.');
                  }}
                  className="rounded-full border border-[#E5E7E0] bg-white px-4 py-2 text-[12px] font-medium text-[#6C6E68] hover:bg-[#F3F4EE] disabled:opacity-40"
                >
                  Empty Task Trash ({trashCount})
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                        window.setTimeout(() => setConfirmReset(false), 3500);
                        return;
                      }
                      resetDemoData();
                      setConfirmReset(false);
                      flash('Restored default demo data.');
                    }}
                    className={`rounded-full border px-4 py-2 text-[12px] font-medium transition-colors ${
                      confirmReset
                        ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                        : 'border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
                    }`}
                  >
                    {confirmReset
                      ? 'Click Again to Load Demo'
                      : 'Reset Demo Data'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmClearAll) {
                        setConfirmClearAll(true);
                        window.setTimeout(() => setConfirmClearAll(false), 4000);
                        return;
                      }
                      clearAllData();
                      setConfirmClearAll(false);
                      flash(
                        'All data removed. You can now add everything from scratch.'
                      );
                    }}
                    className={`rounded-full border px-4 py-2 text-[12px] font-semibold transition-colors ${
                      confirmClearAll
                        ? 'border-[#DC2626] bg-[#DC2626] text-white'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                    }`}
                  >
                    {confirmClearAll
                      ? 'Confirm: Wipe All Data'
                      : 'Remove All Data (Start Fresh)'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      <ImportLogsModal
        key={importKind}
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        defaultKind={importKind}
      />
    </motion.div>
  );
}
