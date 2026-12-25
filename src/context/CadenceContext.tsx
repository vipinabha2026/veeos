import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createEmptyState, createSeedState, DEFAULT_CUSTOM_BRANDS } from '../data/seed';
import type {
  TaskAttachment,
  TaskComment,
  TaskLinkedExpense,
  DynamicWallet,
  BirthdayEvent,
  AppNotification,
  TimeLog,
} from '../types/cadence';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { pushTaskToGoogleTasks } from '../utils/googleTasksSync';
import { playTaskCompleteSound } from '../utils/soundEffects';
import type { EncryptedVaultPayload } from '../utils/cryptoVault';
import {
  deleteEventFromGoogleCalendar,
  exchangeGoogleAuthCodeViaProxy,
  fetchGoogleCalendarEventsIncremental,
  fetchIcsFromUrl,
  getTargetCalendarIdForZone,
  GOOGLE_OAUTH_SCOPES,
  GoogleCalendarApiError,
  parseIcsEvents,
  pushEventToGoogleCalendar,
  refreshGoogleAccessTokenViaProxy,
  registerGoogleCalendarWatch,
  requestGoogleAccessToken,
  requestGoogleAuthCode,
  sendBrowserNotification,
  type FetchedGoogleCalendarItem,
} from '../utils/googleCalendarSync';
import {
  clearAllVaultFiles,
  deleteVaultFile,
  getVaultFile,
  saveVaultFile,
  type StoredVaultFile,
} from '../utils/indexedDbFiles';
import {
  deleteFileFromDrive,
  resolveFileWithCache,
  uploadFileToDrive,
  type ResolveCachedFileResult,
} from '../utils/googleDriveSync';
import {
  checkSupabaseFileBackend,
  deleteFileFromSupabaseCloud,
  downloadFileFromSupabaseCloud,
  optimizeFileRecord,
  uploadFileToSupabaseCloud,
} from '../utils/supabaseFiles';
import {
  appModeToZone,
  energyLevelToRequired,
  getZoneAwareNotificationContent,
  noteScopeToZone,
  normalizeEnergyRequired,
  pillarToZone,
  reminderCategoryToZone,
  resolveAnchorZone,
  resolveBrainDumpZone,
  resolveNoteZone,
  resolveProjectZone,
  resolveReminderZone,
  resolveTaskDurationMins,
  resolveTaskEnergyRequired,
  resolveTaskZone,
  resolveUpcomingEventZone,
  zoneToAppMode,
  zoneToDefaultReminderCategory,
} from '../utils/zoneFirewall';
import {
  checkScheduleConflictsAndBuffers,
  planWorkOverrunShift,
  type ScheduleConflictReport,
  type WorkOverrunShiftPlan,
} from '../utils/aiIntelligence';
import {
  DEFAULT_BILL_CATEGORIES,
  DEFAULT_BOARD_STATUSES,
  DEFAULT_PRIORITY_LEVELS,
  DEFAULT_TASK_STATUSES,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_VAULT_CRED_CATEGORIES,
  DEFAULT_VAULT_DOC_CATEGORIES,
  type AppMode,
  type ArchitectDesignItem,
  type AssetBuildItem,
  type AssetCategory,
  type AssetClass,
  type BankAccountRole,
  type BlueprintColumn,
  type BoardStatusColor,
  type BoardStatusColumn,
  type CadenceNote,
  type CadenceState,
  type CalendarReminder,
  type CurrencyCode,
  type CustomBrandLogo,
  type CustomSpace,
  type DailyAnchor,
  type EnergyCheckIn,
  type EnergyLevel,
  type EnergyRequired,
  type FinanceBucket,
  type FocusSessionLog,
  type FreelancerTask,
  type GoogleCalendarConfig,
  type HouseholdIncomeConfig,
  type ImportLogEntry,
  type LandPlotRoadmap,
  type LifeCommitment,
  type NoteAttachment,
  type NoteAudioClip,
  type NoteScope,
  type Pillar,
  type ProDeliverable,
  type Project,
  type ProjectStatus,
  type RecurringBill,
  type ReserveFundGoal,
  type ScheduleBlock,
  type SpaceEntry,
  type StandingInstruction,
  type Task,
  type TravelReel,
  type TravelTrip,
  type UpcomingEvent,
  type UserRole,
  type UserSettings,
  type VaultCredential,
  type VaultDocument,
  type WalletConfig,
  type WishlistItem,
  type Zone,
} from '../types/cadence';

const STORAGE_KEY = 'cadence_os_state_v3';
const GEMINI_KEY_STORAGE = 'cadence_gemini_api_key';

interface DeletedRecord {
  label: string;
  restore: () => void;
}

interface OnboardingWizardInput {
  officeStart: string;
  officeEnd: string;
  lunchStart: string;
  lunchEnd: string;
  activeVentureIds: string[];
  newVentureName?: string;
  teamSize: string;
  baseMonthlyIncome: number;
  startupVariableIncome: number;
  personalPct: number;
  jointPct: number;
  startupPct: number;
  enabledSpaces: {
    tenants: boolean;
    repairs: boolean;
    travel: boolean;
    gardening: boolean;
    watchlist: boolean;
  };
  recoveryMaxMinutes: number;
  sleepCutoff: string;
}

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface CadenceContextValue {
  state: CadenceState;
  cloudSyncStatus: CloudSyncStatus;
  lastCloudSyncAt: string | null;
  cloudSyncError: string | null;
  activeSpaceId: string;
  setActiveSpaceId: (spaceId: string) => void;
  activeSprintTaskId: string | null;
  sprintPaused: boolean;
  startSprint: (taskId: string) => void;
  setSprintPaused: (paused: boolean) => void;
  toggleSprintPause: () => void;
  stopSprint: (elapsedMinutes?: number) => void;
  completeSprintAndNext: (
    nextTaskId?: string | null,
    elapsedMinutes?: number
  ) => void;
  recordFocusTime: (taskId: string, elapsedMinutes: number) => void;
  logFocusTime: (input: {
    title: string;
    minutes: number;
    zone: Zone;
    projectId?: string;
    projectName?: string;
    projectTag?: string;
    taskId?: string;
    energyRequired?: EnergyRequired;
    date?: string;
  }) => string;
  lastDeleted: DeletedRecord | null;
  undoDelete: () => void;
  dismissUndo: () => void;
  setAppMode: (mode: AppMode) => void;
  setActiveZone: (zone: Zone) => void;
  setPartnerMode: (enabled: boolean) => void;
  setUserRole: (role: UserRole) => void;
  setCurrency: (currency: CurrencyCode) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  updateWalletConfig: (patch: Partial<WalletConfig>) => void;
  applyOnboardingWizard: (input: OnboardingWizardInput) => void;
  emptyTrash: () => void;
  addDailyAnchor: (input: Omit<DailyAnchor, 'id'>) => void;
  toggleDailyAnchorDone: (id: string) => void;
  deleteDailyAnchor: (id: string) => void;
  addUpcomingEvent: (input: Omit<UpcomingEvent, 'id'>) => void;
  deleteUpcomingEvent: (id: string) => void;
  // Tasks & Brain Dump
  addTask: (input: {
    title: string;
    projectId: string;
    energy: EnergyLevel;
    priority?: string;
    durationMinutes: number;
    assignee?: string;
    delegationStatus?: 'Actionable' | 'Waiting On';
    boardStatus?: string;
    zone?: Zone;
    projectTag?: string;
    energyRequired?: EnergyRequired;
    dueDate?: string;
    status?: Task['status'];
    recurrenceRule?: Task['recurrenceRule'];
    recurrenceLabel?: string;
  }) => string;
  parkTask: (taskId: string) => void;
  unparkTask: (
    taskId: string,
    scheduleOpts?: { date: string; time: string; endTime?: string }
  ) => void;
  updateTask: (
    taskId: string,
    patch: Partial<
      Pick<
        Task,
        | 'title'
        | 'projectId'
        | 'assignee'
        | 'delegationStatus'
        | 'boardStatus'
        | 'deferredToSunday'
        | 'energy'
        | 'energyRequired'
        | 'zone'
        | 'projectTag'
        | 'dueDate'
        | 'snoozeCount'
        | 'lastSnoozedAt'
        | 'starredForWeek'
        | 'priority'
        | 'durationMinutes'
        | 'actualMinutes'
        | 'completedOnTime'
        | 'recurrenceRule'
        | 'recurrenceLabel'
        | 'notes'
        | 'status'
      >
    >
  ) => void;
  snoozeTask: (taskId: string, deferToSunday?: boolean) => void;
  copilotFocusTarget: {
    kind: 'task' | 'event' | 'project' | 'note';
    id?: string;
    title?: string;
    date?: string;
  } | null;
  setCopilotFocusTarget: (
    target: {
      kind: 'task' | 'event' | 'project' | 'note';
      id?: string;
      title?: string;
      date?: string;
    } | null
  ) => void;
  unsnoozeTask: (taskId: string) => void;
  unsnoozeAllTasks: (taskIds?: string[]) => void;
  shiftOnWorkOverrun: (overrunMinutes?: number) => WorkOverrunShiftPlan;
  scheduleTaskToSlot: (
    taskId: string,
    date: string,
    time: string,
    endTime: string
  ) => {
    eventId: string;
    conflictReport: ScheduleConflictReport;
    scheduledTime: string;
    scheduledEndTime: string;
  } | null;
  aiScheduleWithConflictCheck: (
    input: Omit<CalendarReminder, 'id'>,
    options?: { autoShiftOnConflict?: boolean; bufferMinutes?: number }
  ) => {
    id: string;
    conflictReport: ScheduleConflictReport;
    scheduledTime: string;
    scheduledEndTime: string;
  };
  addTeamMember: (name: string) => void;
  removeTeamMember: (name: string) => void;
  addPriorityLevel: (level: string) => void;
  removePriorityLevel: (level: string) => void;
  addDropdownOption: (
    field:
      | 'taskStatuses'
      | 'vaultCredentialCategories'
      | 'vaultDocumentCategories'
      | 'billCategories',
    value: string
  ) => void;
  removeDropdownOption: (
    field:
      | 'taskStatuses'
      | 'vaultCredentialCategories'
      | 'vaultDocumentCategories'
      | 'billCategories',
    value: string
  ) => void;
  addBoardStatus: (
    label: string,
    color?: BoardStatusColor,
    kind?: BoardStatusColumn['kind']
  ) => void;
  renameBoardStatus: (
    id: string,
    label: string,
    color?: BoardStatusColor
  ) => void;
  removeBoardStatus: (id: string) => void;
  reorderBoardStatuses: (fromIndex: number, toIndex: number) => void;
  toggleTask: (taskId: string) => void;
  reorderTasks: (sourceTaskId: string, targetTaskId: string) => void;
  toggleStarTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  restoreTask: (taskId: string) => void;
  permanentlyDeleteTask: (taskId: string) => void;
  addBrainDump: (text: string, zoneOverride?: Zone, projectTag?: string) => void;
  assignBrainDumpToTask: (
    itemId: string,
    projectId: string,
    energy: EnergyLevel,
    durationMinutes: number
  ) => void;
  deleteBrainDump: (itemId: string) => void;
  // Projects & Startups
  addProject: (input: {
    name: string;
    pillar: Pillar;
    status: ProjectStatus;
    slot: string;
    nextMilestone: string;
    isStartup?: boolean;
    stage?: Project['stage'];
    monthlyRevenue?: number;
    monthlyBurn?: number;
  }) => string;
  updateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  deleteProject: (projectId: string) => void;
  moveTaskToProject: (taskId: string, targetProjectId: string) => void;
  renameProject: (
    projectId: string,
    updates: { name?: string; zone?: Zone; color?: string; tag?: string }
  ) => void;
  deleteProjectWithTransfer: (
    projectId: string,
    mode: 'transfer' | 'inbox' | 'delete',
    targetProjectId?: string
  ) => void;
  addTaskAttachment: (
    taskId: string,
    attachment: Omit<TaskAttachment, 'id' | 'createdAt'>
  ) => void;
  deleteTaskAttachment: (taskId: string, attachmentId: string) => void;
  addTaskComment: (taskId: string, text: string, author?: string) => void;
  upsertTaskLinkedExpense: (
    taskId: string,
    expense: TaskLinkedExpense | null
  ) => void;
  addTimeLog: (log: Omit<TimeLog, 'id' | 'loggedAt'>) => void;
  updateWallets: (wallets: DynamicWallet[]) => void;
  addBirthdayEvent: (ev: Omit<BirthdayEvent, 'id' | 'createdAt'>) => string;
  updateBirthdayEvent: (id: string, patch: Partial<BirthdayEvent>) => void;
  deleteBirthdayEvent: (id: string) => void;
  addNotification: (
    n: Omit<AppNotification, 'id' | 'createdAt' | 'read'>
  ) => void;
  markNotificationRead: (id: string) => void;
  dismissNotification: (id: string) => void;
  clearAllNotifications: () => void;
  updateStartupFields: (
    projectId: string,
    patch: Partial<
      Pick<
        Project,
        'stage' | 'monthlyRevenue' | 'monthlyBurn' | 'nextMilestone' | 'slot'
      >
    >
  ) => void;
  addStartupMetric: (
    projectId: string,
    metric: { label: string; value: string; target?: string }
  ) => void;
  updateStartupMetric: (
    projectId: string,
    metricId: string,
    patch: { label?: string; value?: string; target?: string }
  ) => void;
  deleteStartupMetric: (projectId: string, metricId: string) => void;
  // Schedule Blueprint
  updateScheduleBlock: (
    blockId: string,
    patch: Partial<Omit<ScheduleBlock, 'id'>>
  ) => void;
  addScheduleBlock: (input: {
    column: BlueprintColumn;
    timeRange: string;
    title: string;
    type: 'hard-lock' | 'sprint-slot';
    assignedProjectId?: string;
    isProtected?: boolean;
    daySubset?: string;
  }) => void;
  deleteScheduleBlock: (blockId: string) => void;
  // Finance & Investments
  addTransaction: (input: {
    title: string;
    type: 'Income' | 'Expense';
    bucket?: FinanceBucket;
    category: string;
    amount: number;
    date: string;
    recurring: boolean;
    isInternalTransfer?: boolean;
  }) => void;
  deleteTransaction: (id: string) => void;
  // Joint Family Financial Roadmap
  updateHouseholdIncome: (patch: Partial<HouseholdIncomeConfig>) => void;
  addStandingInstruction: (
    input: Omit<StandingInstruction, 'id' | 'step' | 'executedThisMonth'>
  ) => void;
  updateStandingInstruction: (
    id: string,
    patch: Partial<Omit<StandingInstruction, 'id'>>
  ) => void;
  deleteStandingInstruction: (id: string) => void;
  executeStandingInstruction: (id: string) => void;
  executeAllStandingInstructions: () => void;
  updateReserveGoal: (
    id: string,
    patch: Partial<Pick<ReserveFundGoal, 'currentBalance' | 'targetAmount' | 'monthlyContribution'>>
  ) => void;
  updateBankAccountBalance: (id: string, balance: number) => void;
  updateBankAccount: (
    id: string,
    patch: Partial<Omit<BankAccountRole, 'id'>>
  ) => void;
  addBankAccount: (input: Omit<BankAccountRole, 'id'>) => void;
  deleteBankAccount: (id: string) => void;
  addCreditCard: (input: {
    cardName: string;
    unbilledSpend: number;
    statementDay: number;
    dueDay: number;
    autoPaySource: string;
  }) => void;
  updateCreditCardSpend: (id: string, unbilledSpend: number) => void;
  settleCreditCardInternal: (id: string) => void;
  deleteCreditCard: (id: string) => void;
  updateLandPlot: (
    id: string,
    patch: Partial<Omit<LandPlotRoadmap, 'id' | 'milestones'>>
  ) => void;
  toggleLandPlotMilestone: (plotId: string, milestoneId: string) => void;
  addLandPlotMilestone: (
    plotId: string,
    title: string,
    linkedToArchitectBoard?: boolean
  ) => void;
  deleteLandPlotMilestone: (plotId: string, milestoneId: string) => void;
  addInvestment: (input: {
    name: string;
    assetClass: AssetClass;
    investedAmount: number;
    currentValue: number;
    notes?: string;
  }) => void;
  updateInvestmentValue: (id: string, currentValue: number) => void;
  deleteInvestment: (id: string) => void;
  // Assets & Pipeline
  addOwnedAsset: (input: {
    name: string;
    category: AssetCategory;
    valuation: number;
    monthlyYield: number;
    ownershipPct: number;
    notes: string;
  }) => void;
  deleteOwnedAsset: (id: string) => void;
  addAssetBuild: (input: {
    name: string;
    category: AssetBuildItem['category'];
    targetValue: number;
    progressPct: number;
    nextAction: string;
  }) => void;
  updateAssetBuildProgress: (id: string, progressPct: number) => void;
  deleteAssetBuild: (id: string) => void;
  // Personal & Professional Life
  toggleHabit: (id: string) => void;
  addHabit: (title: string, cue: string) => void;
  deleteHabit: (id: string) => void;
  addCommitment: (input: Omit<LifeCommitment, 'id'>) => void;
  updateCommitmentStatus: (
    id: string,
    status: LifeCommitment['status']
  ) => void;
  deleteCommitment: (id: string) => void;
  addProDeliverable: (input: Omit<ProDeliverable, 'id'>) => void;
  updateProDeliverable: (
    id: string,
    patch: Partial<Omit<ProDeliverable, 'id'>>
  ) => void;
  deleteProDeliverable: (id: string) => void;
  // Travel, Wishlist & Dynamic Spaces
  addTrip: (input: Omit<TravelTrip, 'id'>) => void;
  updateTrip: (id: string, patch: Partial<Omit<TravelTrip, 'id'>>) => void;
  contributeToTripJar: (tripId: string, amount: number, note?: string) => void;
  deleteTrip: (id: string) => void;
  addWishlistItem: (input: Omit<WishlistItem, 'id'>) => void;
  updateWishlistItem: (
    id: string,
    patch: Partial<Omit<WishlistItem, 'id'>>
  ) => void;
  deleteWishlistItem: (id: string) => void;
  addSpace: (input: Omit<CustomSpace, 'id'>) => string;
  toggleSpaceEnabled: (spaceId: string, enabled?: boolean) => void;
  updateSpaceStatusOptions: (spaceId: string, statusOptions: string[]) => void;
  deleteSpace: (spaceId: string) => void;
  addSpaceEntry: (input: Omit<SpaceEntry, 'id'>) => void;
  updateSpaceEntry: (
    entryId: string,
    patch: Partial<Omit<SpaceEntry, 'id'>>
  ) => void;
  toggleSpaceChecklistItem: (entryId: string, itemId: string) => void;
  deleteSpaceEntry: (entryId: string) => void;
  // Calendar, Integrations & AI
  setGeminiApiKey: (key: string) => void;
  addCalendarReminder: (input: Omit<CalendarReminder, 'id'>) => string;
  updateCalendarReminder: (
    id: string,
    patch: Partial<Omit<CalendarReminder, 'id'>>
  ) => void;
  toggleReminderGoogleSync: (id: string) => void;
  deleteCalendarReminder: (id: string) => void;
  googleAccessToken: string | null;
  setGoogleAccessToken: (token: string | null, expiresInSec?: number) => void;
  updateGoogleCalendarConfig: (patch: Partial<GoogleCalendarConfig>) => void;
  connectGoogleCalendarOAuth: () => Promise<{ ok: boolean; error?: string }>;
  fetchGoogleCalendarNow: (opts?: {
    timeMinIso?: string;
    timeMaxIso?: string;
  }) => Promise<{ ok: boolean; imported: number; updated: number; error?: string }>;
  importIcsEventsText: (icsText: string) => { imported: number };
  pushReminderToGoogle: (
    reminderId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  syncAllPendingNotificationsToGoogle: () => Promise<{
    ok: boolean;
    pushed: number;
    error?: string;
  }>;
  calendarNeedsReconnect: boolean;
  pendingCalendarSyncCount: number;
  flushPendingCalendarSync: () => Promise<{ ok: boolean; flushed: number }>;
  registerCalendarPushWatch: (
    webhookUrl: string
  ) => Promise<{ ok: boolean; resourceId?: string; error?: string }>;
  syncIntegration: (id: string, accountLabel?: string) => void;
  disconnectIntegration: (id: string) => void;
  importGrowwHoldings: (
    rows: {
      name: string;
      assetClass: AssetClass;
      investedAmount: number;
      currentValue: number;
      notes?: string;
    }[]
  ) => void;
  // Energy, Bills & Vault
  updateEnergyCheckIn: (patch: Partial<EnergyCheckIn>) => void;
  addBill: (input: Omit<RecurringBill, 'id'>) => void;
  toggleBillPaid: (id: string) => void;
  deleteBill: (id: string) => void;
  setVaultPin: (pin: string, pinHash?: string) => void;
  setEncryptedVaultData: (
    payload: EncryptedVaultPayload,
    pinHash?: string
  ) => void;
  addVaultCredential: (
    input: Omit<VaultCredential, 'id' | 'updatedAt'>
  ) => void;
  deleteVaultCredential: (id: string) => void;
  addVaultDoc: (input: Omit<VaultDocument, 'id'>) => void;
  updateVaultDoc: (id: string, patch: Partial<Omit<VaultDocument, 'id'>>) => void;
  deleteVaultDoc: (id: string) => void;
  saveAndSyncFile: (record: StoredVaultFile) => Promise<{
    driveFileId?: string;
    driveWebViewLink?: string;
    driveError?: string;
    cloudSynced?: boolean;
    inlineDataUrl?: string;
    sizeBytes?: number;
    fileType?: string;
  }>;
  loadCachedOrDriveFile: (params: {
    storageId?: string;
    fileName: string;
    fileType: string;
    inlineDataUrl?: string;
    driveFileId?: string;
  }) => Promise<ResolveCachedFileResult>;
  syncLocalFilesToDrive: (explicitToken?: string) => Promise<{
    ok: boolean;
    uploaded: number;
    failed: number;
    error?: string;
  }>;
  syncLocalFilesToSupabase: () => Promise<{
    ok: boolean;
    uploaded: number;
    failed: number;
    needsSchema?: boolean;
    error?: string;
  }>;
  // Chief of Staff, Watchtower, Spouse/Architect, Panchang & Travel Reels
  resolveBinaryDecision: (id: string, choice: 'A' | 'B') => void;
  resolveWebhookAlert: (id: string) => void;
  approveFreelancerTask: (id: string) => void;
  moveFreelancerTask: (id: string, column: FreelancerTask['column']) => void;
  addGroceryItem: (name: string, category: 'Meal Prep' | 'Grocery' | 'Errand') => void;
  toggleGroceryItem: (id: string) => void;
  deleteGroceryItem: (id: string) => void;
  updateArchitectDesignStatus: (
    id: string,
    status: ArchitectDesignItem['status']
  ) => void;
  addArchitectDesign: (input: Omit<ArchitectDesignItem, 'id'>) => void;
  deleteArchitectDesign: (id: string) => void;
  toggleFestivalChecklist: (festivalId: string, itemId: string) => void;
  addTravelReel: (input: Omit<TravelReel, 'id'>) => void;
  updateTravelReelStatus: (id: string, status: TravelReel['status']) => void;
  deleteTravelReel: (id: string) => void;
  triggerRunningLate: (
    minutes?: number
  ) => { shiftedAnchors: number; trimmedTasks: number };
  clearRunningLate: () => void;
  toggleRecoveryMode: () => void;
  // System & Notes
  addNote: (
    input?: Partial<Omit<CadenceNote, 'id' | 'createdAt' | 'updatedAt'>>
  ) => string;
  updateNote: (
    id: string,
    patch: Partial<Omit<CadenceNote, 'id' | 'createdAt'>>
  ) => void;
  appendNoteContent: (id: string, spokenText: string) => void;
  toggleNotePin: (id: string) => void;
  toggleNoteStar: (id: string) => void;
  toggleNoteArchive: (id: string) => void;
  deleteNote: (id: string) => void;
  addNoteChecklistItem: (noteId: string, text: string) => void;
  toggleNoteChecklistItem: (noteId: string, itemId: string) => void;
  deleteNoteChecklistItem: (noteId: string, itemId: string) => void;
  addNoteAudioClip: (noteId: string, clip: NoteAudioClip) => void;
  deleteNoteAudioClip: (noteId: string, clipId: string) => void;
  addNoteAttachment: (noteId: string, attachment: NoteAttachment) => void;
  deleteNoteAttachment: (noteId: string, attachmentId: string) => void;
  completeReset: () => void;
  completeMonthlyRitual: () => void;
  addCustomBrand: (input: Omit<CustomBrandLogo, 'id'>) => string;
  updateCustomBrand: (
    id: string,
    patch: Partial<Omit<CustomBrandLogo, 'id'>>
  ) => void;
  deleteCustomBrand: (id: string) => void;
  resetDemoData: () => void;
  clearAllData: () => void;
  restoreStateSnapshot: (snapshot: CadenceState) => void;
  importLogsBatch: (input: {
    kind: 'Transactions' | 'Tasks' | 'Notes';
    fileName: string;
    transactions?: {
      title: string;
      type: 'Income' | 'Expense';
      bucket: FinanceBucket;
      category: string;
      amount: number;
      date: string;
      isInternalTransfer?: boolean;
    }[];
    investments?: {
      name: string;
      assetClass: AssetClass;
      investedAmount: number;
      currentValue: number;
      notes?: string;
    }[];
    tasks?: {
      title: string;
      projectId: string;
      energy: EnergyLevel;
      priority: string;
      durationMinutes: number;
      assignee: string;
    }[];
    notes?: {
      title: string;
      content: string;
      scope: NoteScope;
      folder: string;
      tags: string[];
    }[];
  }) => number;
  importState: (jsonString: string) => { ok: boolean; error?: string };
}

const CadenceContext = createContext<CadenceContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function migrateLegacyVentures(
  projects: Project[],
  tasks: Task[]
): { projects: Project[]; tasks: Task[] } {
  const renamedProjects = projects.map((p) => {
    if (p.id === 'proj-digital-templates' && p.name === 'Digital Templates & SEO Growth') {
      return { ...p, name: 'Readymadefiles' };
    }
    if (p.id === 'proj-arch-mvp' && p.name === 'Architectural Marketplace MVP') {
      return { ...p, name: 'ExpertCivil', monthlyRevenue: p.monthlyRevenue || 12000 };
    }
    if (p.id === 'proj-b2b-outreach' && p.name === 'B2B Outreach & Automation') {
      return { ...p, name: 'LivFloor', status: 'Active' as const };
    }
    return p;
  });

  const hasDelegated = tasks.some(
    (t) =>
      (t.assignee && t.assignee !== 'Me') ||
      t.delegationStatus === 'Waiting On'
  );
  const migratedTasks = hasDelegated
    ? tasks
    : tasks.map((t) => {
        if (t.id === 'task-3') {
          return {
            ...t,
            title: 'Approve Readymadefiles hero banners (Riya)',
            assignee: 'Riya',
            delegationStatus: 'Waiting On' as const,
            durationMinutes: 15,
          };
        }
        if (t.id === 'task-5') {
          return {
            ...t,
            title: 'ExpertCivil escrow webhook signature PR (Arjun)',
            assignee: 'Arjun',
            delegationStatus: 'Waiting On' as const,
          };
        }
        if (t.id === 'task-8') {
          return {
            ...t,
            title: 'LivFloor 3D hardwood texture compression (Karan)',
            assignee: 'Karan',
            delegationStatus: 'Waiting On' as const,
          };
        }
        return t;
      });

  return { projects: renamedProjects, tasks: migratedTasks };
}

function mergeWithSeed(parsed: Partial<CadenceState>): CadenceState {
  const seed = createSeedState();
  const rawProjects = Array.isArray(parsed.projects)
    ? parsed.projects
    : seed.projects;
  const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks;
  const migrated = migrateLegacyVentures(rawProjects, rawTasks);

  const normalizedProjects: Project[] = migrated.projects.map((p) => ({
    ...p,
    zone: resolveProjectZone(p),
    projectTag:
      p.projectTag ??
      (resolveProjectZone(p) === 'Projects' ? p.name : undefined),
  }));
  const projectMap = new Map(normalizedProjects.map((p) => [p.id, p]));

  const normalizedTasks: Task[] = migrated.tasks.map((t) => {
    const proj = projectMap.get(t.projectId);
    const zone = resolveTaskZone(t, projectMap);
    const dur = resolveTaskDurationMins(t);
    return {
      ...t,
      zone,
      projectTag:
        t.projectTag ??
        proj?.projectTag ??
        (proj && zone === 'Projects' ? proj.name : undefined),
      energyRequired: resolveTaskEnergyRequired(t),
      durationMinutes: dur,
      durationMins: dur,
      snoozeCount: t.snoozeCount ?? 0,
    };
  });

  const resolvedZone: Zone = parsed.partnerMode
    ? 'Personal'
    : parsed.activeZone === 'Work' ||
        parsed.activeZone === 'Projects' ||
        parsed.activeZone === 'Personal'
      ? parsed.activeZone
      : appModeToZone(parsed.appMode);

  const resolvedAppMode: AppMode = parsed.partnerMode
    ? 'personal'
    : parsed.appMode === 'office' ||
        parsed.appMode === 'startup' ||
        parsed.appMode === 'personal' ||
        parsed.appMode === 'travel'
      ? parsed.appMode
      : zoneToAppMode(resolvedZone);

  const rawBrainDump = Array.isArray(parsed.brainDump)
    ? parsed.brainDump
    : seed.brainDump;
  const normalizedBrainDump = rawBrainDump.map((b) => ({
    ...b,
    zone: resolveBrainDumpZone(b),
    energyRequired: normalizeEnergyRequired(b.energyRequired, 'Low Admin'),
  }));

  const rawUpcoming = Array.isArray(parsed.upcomingEvents)
    ? parsed.upcomingEvents
    : seed.upcomingEvents;
  const normalizedUpcoming = rawUpcoming.map((u) => ({
    ...u,
    zone: resolveUpcomingEventZone(u),
    energyRequired: normalizeEnergyRequired(u.energyRequired, 'Low Admin'),
    status: u.status ?? ('Upcoming' as const),
  }));

  const rawAnchors = Array.isArray(parsed.dailyAnchors)
    ? parsed.dailyAnchors
    : seed.dailyAnchors;
  const normalizedAnchors = rawAnchors.map((a) => ({
    ...a,
    zone: resolveAnchorZone(a),
    energyRequired: normalizeEnergyRequired(a.energyRequired, 'Low Admin'),
  }));

  const rawNotes = Array.isArray(parsed.notes) ? parsed.notes : seed.notes;
  const normalizedNotes = rawNotes.map((n) => ({
    ...n,
    zone: resolveNoteZone(n),
    status: n.status ?? (n.archived ? ('Archived' as const) : ('Active' as const)),
  }));

  const rawCalendarReminders: CalendarReminder[] = Array.isArray(
    parsed.calendarReminders
  )
    ? (() => {
        const seedMap = new Map(seed.calendarReminders.map((r) => [r.id, r]));
        const existingIds = new Set(parsed.calendarReminders.map((r) => r.id));
        const enriched = parsed.calendarReminders.map((r) => {
          const match = seedMap.get(r.id);
          const base = !match
            ? r
            : {
                ...r,
                endTime: r.endTime ?? match.endTime,
                location: r.location ?? match.location,
                participants: r.participants ?? match.participants,
                tags: r.tags ?? match.tags,
              };
          return {
            ...base,
            zone: resolveReminderZone(base),
          };
        });
        const hadLegacySeed =
          existingIds.has('cal-1') &&
          !parsed.calendarReminders.some((r) => r.endTime);
        if (hadLegacySeed) {
          const missingSeed = seed.calendarReminders
            .filter((r) => !existingIds.has(r.id))
            .map((r) => ({ ...r, zone: resolveReminderZone(r) }));
          return [...missingSeed, ...enriched];
        }
        return enriched;
      })()
    : seed.calendarReminders.map((r) => ({ ...r, zone: resolveReminderZone(r) }));

  const validReminderIds = new Set(rawCalendarReminders.map((r) => r.id));
  const reconciledTasks = normalizedTasks.map((t) =>
    t.scheduledEventId && !validReminderIds.has(t.scheduledEventId)
      ? { ...t, scheduledEventId: undefined, scheduledSlot: undefined }
      : t
  );

  const normalizedFocusLogs: FocusSessionLog[] = Array.isArray(parsed.focusLogs)
    ? parsed.focusLogs.map((log) => ({
        ...log,
        zone:
          log.zone ??
          (projectMap.get(log.projectId)
            ? resolveProjectZone(projectMap.get(log.projectId)!)
            : 'Work'),
      }))
    : reconciledTasks
        .filter((t) => t.status === 'Completed' && t.completedAt)
        .map((t) => {
          const proj = projectMap.get(t.projectId);
          const est = resolveTaskDurationMins(t);
          const actual = t.actualMinutes ?? est;
          const endIso = t.completedAt as string;
          const startIso = new Date(
            Date.parse(endIso) - actual * 60000
          ).toISOString();
          return {
            id: `flog-${t.id}`,
            taskId: t.id,
            taskTitle: t.title,
            projectId: t.projectId,
            projectName: proj?.name ?? t.projectTag ?? 'General',
            zone: resolveTaskZone(t, projectMap),
            projectTag: t.projectTag,
            energyRequired: resolveTaskEnergyRequired(t),
            startedAt: startIso,
            endedAt: endIso,
            estimatedMinutes: est,
            actualMinutes: actual,
            onTime:
              t.completedOnTime ??
              (actual <= est && (!t.dueDate || endIso.slice(0, 10) <= t.dueDate)),
          };
        });

  return {
    activeZone: resolvedZone,
    appMode: resolvedAppMode,
    partnerMode: Boolean(parsed.partnerMode),
    userRole:
      parsed.userRole === 'Spouse' || parsed.userRole === 'Contractor'
        ? parsed.userRole
        : 'Founder',
    currency:
      parsed.currency === 'USD' || parsed.currency === 'EUR'
        ? parsed.currency
        : 'INR',
    settings: {
      ...seed.settings,
      ...(parsed.settings ?? {}),
      onboardingCompleted: parsed.settings?.onboardingCompleted ?? true,
    },
    walletConfig: parsed.walletConfig ?? seed.walletConfig,
    householdIncome: {
      ...seed.householdIncome,
      ...(parsed.householdIncome ?? {}),
    },
    panchangToday: parsed.panchangToday ?? seed.panchangToday,
    energyCheckIn: parsed.energyCheckIn ?? seed.energyCheckIn,
    burnout: parsed.burnout ?? seed.burnout,
    projects: normalizedProjects,
    tasks: reconciledTasks,
    brainDump: normalizedBrainDump,
    scheduleBlocks: Array.isArray(parsed.scheduleBlocks)
      ? parsed.scheduleBlocks
      : seed.scheduleBlocks,
    transactions: Array.isArray(parsed.transactions)
      ? parsed.transactions
      : seed.transactions,
    standingInstructions: Array.isArray(parsed.standingInstructions)
      ? parsed.standingInstructions
      : seed.standingInstructions,
    reserveGoals: Array.isArray(parsed.reserveGoals)
      ? parsed.reserveGoals
      : seed.reserveGoals,
    bankAccounts: Array.isArray(parsed.bankAccounts)
      ? parsed.bankAccounts
      : seed.bankAccounts,
    creditCards: Array.isArray(parsed.creditCards)
      ? parsed.creditCards
      : seed.creditCards,
    landPlots: Array.isArray(parsed.landPlots)
      ? parsed.landPlots
      : seed.landPlots,
    investments: Array.isArray(parsed.investments)
      ? parsed.investments
      : seed.investments,
    ownedAssets: Array.isArray(parsed.ownedAssets)
      ? parsed.ownedAssets
      : seed.ownedAssets,
    assetPipeline: Array.isArray(parsed.assetPipeline)
      ? parsed.assetPipeline
      : seed.assetPipeline,
    habits: Array.isArray(parsed.habits) ? parsed.habits : seed.habits,
    commitments: Array.isArray(parsed.commitments)
      ? parsed.commitments
      : seed.commitments,
    proDeliverables: Array.isArray(parsed.proDeliverables)
      ? parsed.proDeliverables
      : seed.proDeliverables,
    trips: Array.isArray(parsed.trips) ? parsed.trips : seed.trips,
    wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : seed.wishlist,
    spaces: (() => {
      if (!Array.isArray(parsed.spaces)) return seed.spaces;
      const existingIds = new Set(parsed.spaces.map((s) => s.id));
      const newDefaults = seed.spaces.filter(
        (s) =>
          ['space-health-wellness', 'space-vehicle-commute', 'space-cooking-groceries'].includes(s.id) &&
          !existingIds.has(s.id)
      );
      return [...parsed.spaces, ...newDefaults];
    })(),
    spaceEntries: (() => {
      const base = Array.isArray(parsed.spaceEntries)
        ? parsed.spaceEntries
        : seed.spaceEntries;
      const existingIds = new Set(base.map((e) => e.id));
      const newEntries = seed.spaceEntries.filter(
        (e) =>
          ['se-8', 'se-9', 'se-10', 'se-11'].includes(e.id) &&
          !existingIds.has(e.id)
      );
      return [...base, ...newEntries].map((e) =>
        e.spaceId === 'space-wishlist-movies' &&
        e.title.toLowerCase().includes('macbook') &&
        Array.isArray(e.checklist)
          ? {
              ...e,
              checklist: e.checklist.filter(
                (c) => c.text.trim().toLowerCase() !== 'fbf'
              ),
            }
          : e
      );
    })(),
    geminiApiKey: parsed.geminiApiKey,
    calendarReminders: rawCalendarReminders,
    upcomingEvents: normalizedUpcoming,
    googleCalendarConfig: parsed.googleCalendarConfig
      ? {
          ...parsed.googleCalendarConfig,
          clientId: parsed.googleCalendarConfig.clientId || getEnvGoogleClientId(),
        }
      : {
          clientId: getEnvGoogleClientId(),
          calendarId: 'primary',
          autoPushWithNotification: true,
          defaultNotifyMinutes: 15,
          defaultNotifyMethod: 'popup',
          browserNotificationsEnabled: false,
        },
    integrations: Array.isArray(parsed.integrations)
      ? parsed.integrations
      : seed.integrations,
    bills: Array.isArray(parsed.bills) ? parsed.bills : seed.bills,
    vaultPin:
      typeof parsed.vaultPin === 'string' && /^\d{4}$/.test(parsed.vaultPin)
        ? parsed.vaultPin
        : seed.vaultPin,
    vaultPinHash: parsed.vaultPinHash,
    vaultCredentials: Array.isArray(parsed.vaultCredentials)
      ? parsed.vaultCredentials
      : seed.vaultCredentials,
    encryptedVaultCredentials: parsed.encryptedVaultCredentials,
    vaultDocs: Array.isArray(parsed.vaultDocs)
      ? parsed.vaultDocs
      : seed.vaultDocs,
    binaryDecisions: Array.isArray(parsed.binaryDecisions)
      ? parsed.binaryDecisions
      : seed.binaryDecisions,
    webhookAlerts: Array.isArray(parsed.webhookAlerts)
      ? parsed.webhookAlerts
      : seed.webhookAlerts,
    freelancerTasks: Array.isArray(parsed.freelancerTasks)
      ? parsed.freelancerTasks
      : seed.freelancerTasks,
    groceries: Array.isArray(parsed.groceries) ? parsed.groceries : seed.groceries,
    architectDesigns: Array.isArray(parsed.architectDesigns)
      ? parsed.architectDesigns
      : seed.architectDesigns,
    festivals: Array.isArray(parsed.festivals) ? parsed.festivals : seed.festivals,
    travelReels: Array.isArray(parsed.travelReels)
      ? parsed.travelReels
      : seed.travelReels,
    dailyAnchors: normalizedAnchors,
    notes: normalizedNotes,
    focusLogs: normalizedFocusLogs,
    teamMembers:
      Array.isArray(parsed.teamMembers) && parsed.teamMembers.length > 0
        ? parsed.teamMembers
        : [...DEFAULT_TEAM_MEMBERS],
    priorityLevels:
      Array.isArray(parsed.priorityLevels) && parsed.priorityLevels.length > 0
        ? parsed.priorityLevels
        : [...DEFAULT_PRIORITY_LEVELS],
    taskStatuses:
      Array.isArray(parsed.taskStatuses) && parsed.taskStatuses.length > 0
        ? parsed.taskStatuses
        : [...DEFAULT_TASK_STATUSES],
    boardStatuses:
      Array.isArray(parsed.boardStatuses) && parsed.boardStatuses.length > 0
        ? parsed.boardStatuses
        : DEFAULT_BOARD_STATUSES.map((b) => ({ ...b })),
    vaultCredentialCategories:
      Array.isArray(parsed.vaultCredentialCategories) &&
      parsed.vaultCredentialCategories.length > 0
        ? parsed.vaultCredentialCategories
        : [...DEFAULT_VAULT_CRED_CATEGORIES],
    vaultDocumentCategories:
      Array.isArray(parsed.vaultDocumentCategories) &&
      parsed.vaultDocumentCategories.length > 0
        ? parsed.vaultDocumentCategories
        : [...DEFAULT_VAULT_DOC_CATEGORIES],
    billCategories:
      Array.isArray(parsed.billCategories) && parsed.billCategories.length > 0
        ? parsed.billCategories
        : [...DEFAULT_BILL_CATEGORIES],
    customBrands:
      Array.isArray(parsed.customBrands) && parsed.customBrands.length > 0
        ? parsed.customBrands
        : [...DEFAULT_CUSTOM_BRANDS],
    importLogs: Array.isArray(parsed.importLogs) ? parsed.importLogs : [],
    lastResetAt: parsed.lastResetAt,
    lastMonthlyRitualAt: parsed.lastMonthlyRitualAt,
  };
}

function getEnvGeminiApiKey(): string | undefined {
  try {
    const val = (
      import.meta as { env?: Record<string, string | undefined> }
    ).env?.VITE_GEMINI_API_KEY;
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

function getEnvGoogleClientId(): string | undefined {
  try {
    const val = (
      import.meta as { env?: Record<string, string | undefined> }
    ).env?.VITE_GOOGLE_CLIENT_ID;
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

function loadInitialState(): CadenceState {
  const envKey = getEnvGeminiApiKey();
  const envGoogleClientId = getEnvGoogleClientId();
  const savedKey = (() => {
    try {
      return localStorage.getItem(GEMINI_KEY_STORAGE) || envKey;
    } catch {
      return envKey;
    }
  })();

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      return {
        ...seed,
        geminiApiKey: savedKey,
        googleCalendarConfig: {
          calendarId: 'primary',
          autoPushWithNotification: true,
          defaultNotifyMinutes: 15,
          defaultNotifyMethod: 'popup',
          browserNotificationsEnabled: false,
          ...(seed.googleCalendarConfig ?? {}),
          clientId: seed.googleCalendarConfig?.clientId || envGoogleClientId,
        },
      };
    }
    const parsed = JSON.parse(raw) as Partial<CadenceState>;
    const merged = mergeWithSeed(parsed);
    return {
      ...merged,
      geminiApiKey: merged.geminiApiKey || savedKey,
    };
  } catch {
    return { ...createSeedState(), geminiApiKey: savedKey };
  }
}

function shiftTimeByMinutes(timeStr: string, addMinutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const hrs = Number(match[1]);
  const mins = Number(match[2]);
  const total = (hrs * 60 + mins + addMinutes) % (24 * 60);
  const nextH = Math.floor(total / 60);
  const nextM = total % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function CadenceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<CadenceState>(loadInitialState);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local');
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);
  const skipNextCloudSaveRef = useRef<boolean>(false);
  const syncFilesAfterHydrateRef = useRef<(() => Promise<unknown>) | null>(null);
  const lastDeletedNoteIdsRef = useRef<Set<string>>(new Set());
  const pendingCloudSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const lastRemoteSyncAtRef = useRef<string | null>(null);
  const latestStateRef = useRef<CadenceState>(state);
  latestStateRef.current = state;
  const [copilotFocusTarget, setCopilotFocusTarget] = useState<{
    kind: 'task' | 'event' | 'project' | 'note';
    id?: string;
    title?: string;
    date?: string;
  } | null>(null);
  const [activeSpaceId, setActiveSpaceId] = useState<string>(() => {
    const spaces = loadInitialState().spaces;
    try {
      const saved = localStorage.getItem('veeos_active_space_v1');
      if (saved && spaces.some((s) => s.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return spaces[0]?.id ?? 'space-home-tenants';
  });

  useEffect(() => {
    try {
      localStorage.setItem('veeos_active_space_v1', activeSpaceId);
    } catch {
      // ignore
    }
  }, [activeSpaceId]);
  const [activeSprintTaskId, setActiveSprintTaskId] = useState<string | null>(
    null
  );
  const [sprintPaused, setSprintPaused] = useState(false);
  const [lastDeleted, setLastDeleted] = useState<DeletedRecord | null>(null);
  const [calendarNeedsReconnect, setCalendarNeedsReconnect] = useState(false);
  const lastFocusSyncMsRef = useRef<number>(0);
  const [googleAccessToken, setGoogleAccessTokenState] = useState<string | null>(() => {
    try {
      const raw =
        localStorage.getItem('veeos_google_token_v2') ??
        sessionStorage.getItem('cadence_gcal_token_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
        if (parsed.token && (!parsed.expiresAt || parsed.expiresAt > Date.now())) {
          return parsed.token;
        }
      }
      const cfg = state.googleCalendarConfig;
      if (cfg?.oauthAccessToken && (!cfg.oauthExpiresAt || cfg.oauthExpiresAt > Date.now())) {
        return cfg.oauthAccessToken;
      }
      return null;
    } catch {
      return null;
    }
  });
  const notifiedRemindersRef = useRef<Set<string>>(new Set());

  const setGoogleAccessToken = (token: string | null, expiresInSec = 3500) => {
    const expiresAt = token ? Date.now() + expiresInSec * 1000 : undefined;
    setGoogleAccessTokenState(token);
    if (token) setCalendarNeedsReconnect(false);
    try {
      if (token) {
        const serialized = JSON.stringify({
          token,
          expiresAt,
        });
        localStorage.setItem('veeos_google_token_v2', serialized);
        sessionStorage.setItem('cadence_gcal_token_v1', serialized);
      } else {
        localStorage.removeItem('veeos_google_token_v2');
        sessionStorage.removeItem('cadence_gcal_token_v1');
      }
    } catch {
      // ignore
    }
    setState((prev) => ({
      ...prev,
      googleCalendarConfig: {
        calendarId: 'primary',
        autoPushWithNotification: true,
        defaultNotifyMinutes: 15,
        defaultNotifyMethod: 'popup',
        ...(prev.googleCalendarConfig ?? {}),
        oauthAccessToken: token ?? undefined,
        oauthExpiresAt: expiresAt,
      },
    }));
  };

  const registerUndo = (label: string, restore: () => void) => {
    setLastDeleted({ label, restore });
  };

  useEffect(() => {
    if (!lastDeleted) return;
    const timer = window.setTimeout(() => setLastDeleted(null), 5000);
    return () => window.clearTimeout(timer);
  }, [lastDeleted]);

  const undoDelete = () => {
    if (!lastDeleted) return;
    lastDeleted.restore();
    setLastDeleted(null);
  };

  const dismissUndo = () => setLastDeleted(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Fallback: if inline media exceeds 5MB localStorage quota, strip inline payloads for localStorage copy
      // (full binaries stay safely cached in IndexedDB + Supabase/Google Drive).
      try {
        const compact: CadenceState = {
          ...state,
          notes: state.notes.map((n) => ({
            ...n,
            audioClips: n.audioClips?.map((c) => ({ ...c, inlineDataUrl: undefined })),
            attachments: n.attachments?.map((a) => ({ ...a, inlineDataUrl: undefined })),
          })),
          vaultDocs: state.vaultDocs.map((d) => ({ ...d, fileDataUrl: undefined })),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [state]);

  // Hydrate state from Supabase when user signs in
  useEffect(() => {
    if (!supabase || !user) {
      hydratedUserIdRef.current = null;
      setCloudSyncStatus('local');
      setCloudSyncError(null);
      return;
    }

    let cancelled = false;
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    (async () => {
      try {
        const { data, error } = await supabase
          .from('user_states')
          .select('state, updated_at')
          .eq('user_id', user.id)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          setCloudSyncStatus('error');
          setCloudSyncError(error.message);
          return;
        }

        if (data?.state && typeof data.state === 'object' && Object.keys(data.state).length > 0) {
          const localGeminiKey = latestStateRef.current.geminiApiKey;
          const localGcalCfg = latestStateRef.current.googleCalendarConfig;
          const merged = mergeWithSeed(data.state as Partial<CadenceState>);
          const resolvedGeminiKey = merged.geminiApiKey || localGeminiKey;
          if (resolvedGeminiKey) {
            try {
              localStorage.setItem(GEMINI_KEY_STORAGE, resolvedGeminiKey);
            } catch {
              // ignore
            }
          }
          const cloudGcal = merged.googleCalendarConfig;
          // Merge notes by updatedAt so newer local edits/new notes are NEVER wiped by an older cloud row
          const localNotes = latestStateRef.current.notes ?? [];
          const mergedNoteMap = new Map<string, CadenceNote>();
          for (const rn of merged.notes ?? []) {
            if (lastDeletedNoteIdsRef.current.has(rn.id)) continue;
            mergedNoteMap.set(rn.id, rn);
          }
          for (const ln of localNotes) {
            if (lastDeletedNoteIdsRef.current.has(ln.id)) continue;
            const existing = mergedNoteMap.get(ln.id);
            if (!existing) {
              mergedNoteMap.set(ln.id, ln);
            } else {
              const lTs = Date.parse(ln.updatedAt || ln.createdAt || '') || 0;
              const rTs = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
              if (lTs > rTs) {
                mergedNoteMap.set(ln.id, ln);
              }
            }
          }
          const reconciledNotes = Array.from(mergedNoteMap.values());
          const hasLocalNewerNotes =
            reconciledNotes.length !== (merged.notes ?? []).length ||
            reconciledNotes.some((n) => {
              const r = (merged.notes ?? []).find((x) => x.id === n.id);
              return !r || n.updatedAt !== r.updatedAt;
            });
          const mergedGcal = cloudGcal
            ? {
                ...cloudGcal,
                clientId: cloudGcal.clientId || localGcalCfg?.clientId,
                driveFolderId: cloudGcal.driveFolderId || localGcalCfg?.driveFolderId,
              }
            : localGcalCfg;

          // Restore valid Google OAuth token synced from database across PCs,
          // OR refresh silently via configured Worker proxy (NEVER open an unrequested browser popup).
          if (
            mergedGcal?.oauthAccessToken &&
            (!mergedGcal.oauthExpiresAt || mergedGcal.oauthExpiresAt > Date.now() + 30_000)
          ) {
            setGoogleAccessTokenState(mergedGcal.oauthAccessToken);
            try {
              localStorage.setItem(
                'veeos_google_token_v2',
                JSON.stringify({
                  token: mergedGcal.oauthAccessToken,
                  expiresAt: mergedGcal.oauthExpiresAt,
                })
              );
            } catch {
              // ignore
            }
          } else if (mergedGcal?.oauthProxyUrl && mergedGcal?.oauthRefreshToken) {
            void refreshGoogleAccessTokenViaProxy(
              mergedGcal.oauthProxyUrl,
              mergedGcal.oauthRefreshToken
            )
              .then((res) => {
                if (!cancelled && res.accessToken) {
                  setGoogleAccessToken(res.accessToken, res.expiresInSec);
                }
              })
              .catch(() => {});
          }

          skipNextCloudSaveRef.current = !hasLocalNewerNotes;
          setState({
            ...merged,
            notes: reconciledNotes,
            geminiApiKey: resolvedGeminiKey,
            googleCalendarConfig: mergedGcal,
          });
          hydratedUserIdRef.current = user.id;
          lastRemoteSyncAtRef.current = data.updated_at ?? new Date().toISOString();
          setCloudSyncStatus(hasLocalNewerNotes ? 'syncing' : 'synced');
          setLastCloudSyncAt(data.updated_at ?? new Date().toISOString());
          window.setTimeout(() => {
            if (!cancelled) void syncFilesAfterHydrateRef.current?.();
          }, 900);
        } else {
          // First time signing in: upload complete local state (including API keys & Drive config) to Supabase
          const { error: upsertErr } = await supabase
            .from('user_states')
            .upsert(
              { user_id: user.id, state: latestStateRef.current },
              { onConflict: 'user_id' }
            );
          if (cancelled) return;
          if (upsertErr) {
            setCloudSyncStatus('error');
            setCloudSyncError(upsertErr.message);
            return;
          }
          hydratedUserIdRef.current = user.id;
          setCloudSyncStatus('synced');
          setLastCloudSyncAt(new Date().toISOString());
          window.setTimeout(() => {
            if (!cancelled) void syncFilesAfterHydrateRef.current?.();
          }, 900);
        }
      } catch (err) {
        if (cancelled) return;
        setCloudSyncStatus('error');
        setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Fast realtime debounced save to Supabase + immediate flush on tab hide/close
  useEffect(() => {
    if (!supabase || !user) return;
    if (hydratedUserIdRef.current !== user.id) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    const client = supabase;
    pendingCloudSaveRef.current = true;
    setCloudSyncStatus('syncing');

    const flushSave = async () => {
      if (!pendingCloudSaveRef.current) return;
      pendingCloudSaveRef.current = false;
      try {
        const { data: savedRow, error } = await client
          .from('user_states')
          .upsert(
            { user_id: user.id, state: latestStateRef.current },
            { onConflict: 'user_id' }
          )
          .select('updated_at')
          .maybeSingle();
        if (error) {
          setCloudSyncStatus('error');
          setCloudSyncError(error.message);
        } else {
          if (savedRow?.updated_at) {
            lastRemoteSyncAtRef.current = String(savedRow.updated_at);
          }
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
          setLastCloudSyncAt(
            savedRow?.updated_at
              ? String(savedRow.updated_at)
              : new Date().toISOString()
          );
        }
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(err instanceof Error ? err.message : 'Cloud sync failed');
      }
    };

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSave();
    }, 400);

    const onVisibilityOrPageHide = (e: Event) => {
      if (e.type === 'pagehide' || document.visibilityState === 'hidden') {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        void flushSave();
      }
    };
    window.addEventListener('pagehide', onVisibilityOrPageHide);
    document.addEventListener('visibilitychange', onVisibilityOrPageHide);

    return () => {
      window.removeEventListener('pagehide', onVisibilityOrPageHide);
      document.removeEventListener('visibilitychange', onVisibilityOrPageHide);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state, user]);

  // Supabase Realtime subscription: live cross-device sync for Notes & workspace state
  useEffect(() => {
    if (!supabase || !user) return;
    const client = supabase;
    const channel = client
      .channel(`veeos-user-state-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_states',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as
            | { state?: Partial<CadenceState>; updated_at?: string }
            | undefined;
          if (!row?.state || typeof row.state !== 'object') return;
          const remoteRowTs = row.updated_at ? Date.parse(row.updated_at) || 0 : 0;
          const lastSyncTs = lastRemoteSyncAtRef.current
            ? Date.parse(lastRemoteSyncAtRef.current) || 0
            : 0;
          if (remoteRowTs && lastSyncTs && remoteRowTs <= lastSyncTs) {
            return;
          }
          if (pendingCloudSaveRef.current) return;
          const incoming = mergeWithSeed(row.state);
          const localNotes = latestStateRef.current.notes ?? [];
          const noteMap = new Map<string, CadenceNote>();
          for (const rn of incoming.notes ?? []) {
            if (lastDeletedNoteIdsRef.current.has(rn.id)) continue;
            noteMap.set(rn.id, rn);
          }
          for (const ln of localNotes) {
            if (lastDeletedNoteIdsRef.current.has(ln.id)) continue;
            const lTs = Date.parse(ln.updatedAt || ln.createdAt || '') || 0;
            const remoteMatch = noteMap.get(ln.id);
            if (!remoteMatch) {
              // Keep brand-new local notes created after the incoming remote snapshot
              if (remoteRowTs && lTs > remoteRowTs) {
                noteMap.set(ln.id, ln);
              }
              continue;
            }
            const rTs = Date.parse(remoteMatch.updatedAt || remoteMatch.createdAt || '') || 0;
            if (lTs > rTs) noteMap.set(ln.id, ln);
          }
          lastRemoteSyncAtRef.current = row.updated_at ?? new Date().toISOString();
          skipNextCloudSaveRef.current = true;
          setState((prev) => ({
            ...prev,
            notes: Array.from(noteMap.values()),
          }));
          setLastCloudSyncAt(lastRemoteSyncAtRef.current);
          setCloudSyncStatus('synced');
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [user]);

  const setActiveZone = (zone: Zone) => {
    setState((prev) => ({
      ...prev,
      activeZone: zone,
      appMode: zoneToAppMode(zone),
      partnerMode: false,
    }));
  };

  const setAppMode = (appMode: AppMode) => {
    const nextZone = appModeToZone(appMode);
    setState((prev) => ({
      ...prev,
      appMode: appMode === 'all' ? zoneToAppMode(nextZone) : appMode,
      activeZone: nextZone,
      partnerMode: false,
    }));
  };

  const setPartnerMode = (partnerMode: boolean) => {
    setState((prev) => ({
      ...prev,
      partnerMode,
      activeZone: partnerMode ? 'Personal' : prev.activeZone,
      appMode: partnerMode ? 'personal' : zoneToAppMode(prev.activeZone),
    }));
  };

  const startSprint = (taskId: string) => {
    setActiveSprintTaskId(taskId);
    setSprintPaused(false);
    const nowIso = new Date().toISOString();
    // Clear snooze status and record focus start timestamp once work begins
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              lastSnoozedAt: undefined,
              deferredToSunday: false,
              focusStartedAt: t.focusStartedAt ?? nowIso,
            }
          : t
      ),
    }));
  };

  const toggleSprintPause = () => {
    setSprintPaused((prev) => !prev);
  };

  const recordFocusTime = (taskId: string, elapsedMinutes: number) => {
    const addMins = Math.max(0, Math.round(elapsedMinutes));
    if (addMins <= 0) return;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, actualMinutes: (t.actualMinutes ?? 0) + addMins }
          : t
      ),
    }));
  };

  const logFocusTime: CadenceContextValue['logFocusTime'] = (input) => {
    const mins = Math.max(5, Math.round(input.minutes));
    const logId = makeId('flog');
    const now = new Date();
    const endedIso = input.date
      ? `${input.date}T${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}:00`
      : now.toISOString();
    const startedIso = new Date(
      Date.parse(endedIso) - mins * 60000
    ).toISOString();
    setState((prev) => {
      const matchedProj =
        (input.projectId
          ? prev.projects.find((p) => p.id === input.projectId)
          : undefined) ||
        (input.projectTag
          ? prev.projects.find(
              (p) =>
                p.name.toLowerCase() === input.projectTag!.toLowerCase() ||
                p.projectTag?.toLowerCase() === input.projectTag!.toLowerCase()
            )
          : undefined) ||
        prev.projects.find((p) => resolveProjectZone(p) === input.zone) ||
        prev.projects[0];
      const sessionLog: FocusSessionLog = {
        id: logId,
        taskId: input.taskId || logId,
        taskTitle: input.title.trim() || 'Focused work session',
        projectId: matchedProj?.id || 'proj_general',
        projectName: input.projectName || matchedProj?.name || input.zone,
        zone: input.zone,
        projectTag: input.projectTag ?? matchedProj?.projectTag,
        energyRequired:
          input.energyRequired ?? (mins >= 60 ? 'Deep Focus' : 'Quick Admin'),
        startedAt: startedIso,
        endedAt: endedIso,
        estimatedMinutes: mins,
        actualMinutes: mins,
        onTime: true,
      };
      return {
        ...prev,
        tasks: input.taskId
          ? prev.tasks.map((t) =>
              t.id === input.taskId
                ? { ...t, actualMinutes: (t.actualMinutes ?? 0) + mins }
                : t
            )
          : prev.tasks,
        focusLogs: [sessionLog, ...prev.focusLogs].slice(0, 200),
      };
    });
    return logId;
  };

  const stopSprint = (elapsedMinutes?: number) => {
    if (activeSprintTaskId && elapsedMinutes && elapsedMinutes > 0) {
      recordFocusTime(activeSprintTaskId, elapsedMinutes);
    }
    setActiveSprintTaskId(null);
    setSprintPaused(false);
  };

  const completeSprintAndNext = (
    nextTaskId?: string | null,
    elapsedMinutes?: number
  ) => {
    if (activeSprintTaskId) {
      const completedAt = new Date().toISOString();
      const todayIso = completedAt.slice(0, 10);
      setState((prev) => {
        const target = prev.tasks.find((t) => t.id === activeSprintTaskId);
        if (!target) return prev;
        const proj = prev.projects.find((p) => p.id === target.projectId);
        const estimated = resolveTaskDurationMins(target);
        const added = Math.max(
          0,
          Math.round(elapsedMinutes ?? 0)
        );
        const totalActual = Math.max(
          1,
          (target.actualMinutes ?? 0) + (added > 0 ? added : estimated)
        );
        const onTime =
          totalActual <= estimated &&
          (!target.dueDate || todayIso <= target.dueDate);
        const startAt = new Date(
          Date.parse(completedAt) - totalActual * 60000
        ).toISOString();
        const sessionLog: FocusSessionLog = {
          id: makeId('flog'),
          taskId: target.id,
          taskTitle: target.title,
          projectId: target.projectId,
          projectName: proj?.name ?? target.projectTag ?? 'General',
          zone: resolveTaskZone(target, new Map(prev.projects.map((p) => [p.id, p]))),
          projectTag: target.projectTag,
          energyRequired: resolveTaskEnergyRequired(target),
          startedAt: startAt,
          endedAt: completedAt,
          estimatedMinutes: estimated,
          actualMinutes: totalActual,
          onTime,
        };
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === activeSprintTaskId
              ? {
                  ...t,
                  status: 'Completed',
                  completedAt,
                  actualMinutes: totalActual,
                  completedOnTime: onTime,
                  focusStartedAt: undefined,
                }
              : t
          ),
          focusLogs: [sessionLog, ...prev.focusLogs],
        };
      });
    }
    setActiveSprintTaskId(nextTaskId ?? null);
    setSprintPaused(false);
  };

  const setUserRole = (userRole: UserRole) => {
    setState((prev) => ({
      ...prev,
      userRole,
      appMode:
        userRole === 'Spouse'
          ? 'personal'
          : userRole === 'Contractor'
            ? 'startup'
            : prev.appMode,
    }));
  };

  const setCurrency = (currency: CurrencyCode) => {
    setState((prev) => ({ ...prev, currency }));
  };

  const updateSettings = (patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      burnout: patch.sleepCutoff
        ? { ...prev.burnout, sleepCutoff: patch.sleepCutoff }
        : prev.burnout,
    }));
  };

  const updateWalletConfig = (patch: Partial<WalletConfig>) => {
    setState((prev) => ({
      ...prev,
      walletConfig: { ...prev.walletConfig, ...patch },
    }));
  };

  const applyOnboardingWizard: CadenceContextValue['applyOnboardingWizard'] = (
    input
  ) => {
    setState((prev) => {
      // 1. Update projects status based on selected ventures & optionally add new venture
      const activeSet = new Set(input.activeVentureIds);
      let nextProjects = prev.projects.map((p) => {
        if (p.isStartup || p.pillar === 'Startup Sprints') {
          return {
            ...p,
            status: activeSet.has(p.id)
              ? ('Active' as const)
              : ('Parked' as const),
          };
        }
        return p;
      });
      if (input.newVentureName?.trim()) {
        nextProjects = [
          ...nextProjects,
          {
            id: makeId('proj'),
            name: input.newVentureName.trim(),
            pillar: 'Startup Sprints',
            status: 'Active',
            slot: 'Evening / Sunday Focus',
            nextMilestone: 'Define initial launch milestone',
            isStartup: true,
            stage: 'Idea',
            monthlyRevenue: 0,
            monthlyBurn: 0,
            metrics: [],
          },
        ];
      }

      // 2. Update spaces enabled flags & optionally ensure Home Repairs space exists
      let nextSpaces = prev.spaces.map((s) => {
        if (s.id === 'space-home-tenants')
          return { ...s, enabled: input.enabledSpaces.tenants };
        if (s.id === 'space-trips-travel')
          return { ...s, enabled: input.enabledSpaces.travel };
        if (s.id === 'space-gardening')
          return { ...s, enabled: input.enabledSpaces.gardening };
        if (s.id === 'space-wishlist-movies')
          return { ...s, enabled: input.enabledSpaces.watchlist };
        return s;
      });
      const hasRepairsSpace = nextSpaces.some(
        (s) => s.id === 'space-home-repairs'
      );
      let nextEntries = prev.spaceEntries;
      if (input.enabledSpaces.repairs && !hasRepairsSpace && !input.enabledSpaces.tenants) {
        nextSpaces = [
          ...nextSpaces,
          {
            id: 'space-home-repairs',
            name: 'Home Repairs',
            description: 'Maintenance checklists, handyman contacts & quotes.',
            accentColor: '#D97706',
            enabled: true,
            fields: {
              status: true,
              cost: true,
              contact: true,
              dueDate: true,
              notes: true,
            },
            statusOptions: ['Pending', 'In Progress', 'Done'],
          },
        ];
        nextEntries = [
          ...nextEntries,
          {
            id: makeId('se'),
            spaceId: 'space-home-repairs',
            title: 'Home Repair & Maintenance Checklist',
            status: 'Pending',
            cost: 3500,
            contactName: 'Local Handyman',
            dueDate: 'This Weekend',
            notes: 'Plumbing, electrical & fixture checks',
          },
        ];
      }

      // 3. Update Daily Events & Anchors immediately with office/lunch schedule
      const filteredAnchors = prev.dailyAnchors.filter(
        (a) =>
          a.id !== 'anc-onb-job' &&
          a.id !== 'anc-onb-lunch' &&
          a.id !== 'anc-onb-commute'
      );
      const updatedAnchors: DailyAnchor[] = [
        {
          id: 'anc-onb-job',
          title: `Core Job Shift (${input.officeStart} – ${input.officeEnd})`,
          time: input.officeStart,
          mode: 'office',
          doneToday: false,
        },
        {
          id: 'anc-onb-lunch',
          title: `Lunch & Recharge (${input.lunchStart} – ${input.lunchEnd})`,
          time: input.lunchStart,
          mode: 'office',
          doneToday: false,
        },
        {
          id: 'anc-onb-commute',
          title: 'Wrap Office & Commute Home',
          time: input.officeEnd,
          mode: 'all',
          doneToday: false,
        },
        ...filteredAnchors,
      ];

      return {
        ...prev,
        projects: nextProjects,
        spaces: nextSpaces,
        spaceEntries: nextEntries,
        dailyAnchors: updatedAnchors,
        walletConfig: {
          baseMonthlyIncome: input.baseMonthlyIncome,
          startupVariableIncome: input.startupVariableIncome,
          personalPct: input.personalPct,
          jointPct: input.jointPct,
          startupPct: input.startupPct,
        },
        settings: {
          ...prev.settings,
          officeStart: input.officeStart,
          officeEnd: input.officeEnd,
          lunchStart: input.lunchStart,
          lunchEnd: input.lunchEnd,
          teamSize: input.teamSize,
          recoveryMaxMinutes: input.recoveryMaxMinutes,
          sleepCutoff: input.sleepCutoff,
          onboardingCompleted: true,
        },
        burnout: {
          ...prev.burnout,
          sleepCutoff: input.sleepCutoff,
        },
      };
    });
  };

  const emptyTrash = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.status !== 'Deleted'),
    }));
  };

  const addDailyAnchor: CadenceContextValue['addDailyAnchor'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => {
      const zone = input.zone ?? appModeToZone(input.mode);
      return {
        ...prev,
        dailyAnchors: [
          ...prev.dailyAnchors,
          {
            id: makeId('anc'),
            ...input,
            zone,
            energyRequired: input.energyRequired ?? 'Recovery',
            title: input.title.trim(),
          },
        ],
      };
    });
  };

  const toggleDailyAnchorDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      dailyAnchors: prev.dailyAnchors.map((a) =>
        a.id === id ? { ...a, doneToday: !a.doneToday } : a
      ),
    }));
  };

  const deleteDailyAnchor = (id: string) => {
    setState((prev) => ({
      ...prev,
      dailyAnchors: prev.dailyAnchors.filter((a) => a.id !== id),
    }));
  };

  const addUpcomingEvent: CadenceContextValue['addUpcomingEvent'] = (input) => {
    if (!input.title.trim() || !input.date) return;
    setState((prev) => ({
      ...prev,
      upcomingEvents: [
        ...prev.upcomingEvents,
        {
          id: makeId('up'),
          ...input,
          zone: input.zone ?? (prev.partnerMode ? 'Personal' : prev.activeZone),
          energyRequired: input.energyRequired ?? 'Recovery',
          title: input.title.trim(),
        },
      ],
    }));
  };

  const deleteUpcomingEvent = (id: string) => {
    setState((prev) => ({
      ...prev,
      upcomingEvents: prev.upcomingEvents.filter((u) => u.id !== id),
    }));
  };

  const addTask: CadenceContextValue['addTask'] = ({
    title,
    projectId,
    energy,
    priority,
    durationMinutes,
    assignee,
    delegationStatus,
    boardStatus,
    zone,
    projectTag,
    energyRequired,
    dueDate,
    status,
    recurrenceRule,
    recurrenceLabel,
  }) => {
    const trimmed = title.trim();
    if (!trimmed) return '';
    const newId = makeId('task');
    setState((prev) => {
      const parentProj = prev.projects.find((p) => p.id === projectId);
      const resolvedZone =
        zone ?? (parentProj ? resolveProjectZone(parentProj) : prev.activeZone);
      const resolvedTag =
        projectTag ??
        parentProj?.projectTag ??
        (parentProj && resolvedZone === 'Projects' ? parentProj.name : undefined);
      const dur = Math.max(5, durationMinutes || 30);
      const cols =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? prev.boardStatuses
          : DEFAULT_BOARD_STATUSES;
      const matchedCol = boardStatus
        ? cols.find((c) => c.id === boardStatus)
        : undefined;
      const resolvedDel =
        delegationStatus ??
        (matchedCol?.kind === 'waiting' ? 'Waiting On' : 'Actionable');
      const resolvedBoardId =
        boardStatus ??
        (resolvedDel === 'Waiting On'
          ? cols.find((c) => c.kind === 'waiting')?.id ?? 'Waiting On'
          : cols.find((c) => c.kind === 'active')?.id ?? 'Actionable');
      return {
        ...prev,
        tasks: [
          {
            id: newId,
            title: trimmed,
            projectId,
            zone: resolvedZone,
            projectTag: resolvedTag,
            energyRequired: energyRequired ?? energyLevelToRequired(energy),
            energy,
            priority: priority?.trim() || 'Medium',
            durationMinutes: dur,
            durationMins: dur,
            dueDate,
            recurrenceRule,
            recurrenceLabel,
            snoozeCount: 0,
            status:
              matchedCol?.kind === 'done' ? 'Completed' : (status ?? 'Todo'),
            assignee: assignee?.trim() || 'Me',
            delegationStatus: resolvedDel,
            boardStatus: resolvedBoardId,
            starredForWeek: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.tasks,
        ],
      };
    });
    if (googleAccessToken) {
      void pushTaskToGoogleTasks(googleAccessToken, {
        id: newId,
        title: trimmed,
        projectId,
        zone,
        projectTag,
        energy,
        durationMinutes: durationMinutes ?? 30,
        dueDate,
        status: status ?? 'Todo',
        notes: `[${zone ?? 'Personal'}${projectTag ? ` · ${projectTag}` : ''}]`,
        createdAt: new Date().toISOString(),
      }).then((gTaskId) => {
        if (!gTaskId) return;
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === newId ? { ...t, googleTaskId: gTaskId } : t
          ),
        }));
      });
    }
    return newId;
  };

  const updateTask: CadenceContextValue['updateTask'] = (taskId, patch) => {
    const prevSnapshotState = latestStateRef.current;
    const prevTask = prevSnapshotState.tasks.find((t) => t.id === taskId);
    if (prevTask && prevTask.status !== 'Completed') {
      const colsNow =
        prevSnapshotState.boardStatuses &&
        prevSnapshotState.boardStatuses.length > 0
          ? prevSnapshotState.boardStatuses
          : DEFAULT_BOARD_STATUSES;
      const markedDoneByStatus = patch.status === 'Completed';
      const markedDoneByCol =
        patch.boardStatus !== undefined &&
        colsNow.find((c) => c.id === patch.boardStatus)?.kind === 'done';
      if (markedDoneByStatus || markedDoneByCol) {
        playTaskCompleteSound();
      }
    }
    setState((prev) => {
      const cols =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? prev.boardStatuses
          : DEFAULT_BOARD_STATUSES;
      const nextTasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextEnergy = patch.energy ?? t.energy;
        const nextReq =
          patch.energyRequired ??
          (patch.energy ? energyLevelToRequired(nextEnergy) : t.energyRequired);
        let syncedPatch: Partial<Task> = { ...patch };
        if (patch.durationMinutes !== undefined) {
          const cleanDur = Math.max(5, Math.round(patch.durationMinutes));
          syncedPatch.durationMinutes = cleanDur;
          syncedPatch.durationMins = cleanDur;
          if (t.scheduledSlot?.time) {
            const [sh, sm] = t.scheduledSlot.time.split(':').map(Number);
            if (!Number.isNaN(sh) && !Number.isNaN(sm)) {
              const total = Math.min(23 * 60 + 59, sh * 60 + sm + cleanDur);
              const nextEnd = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
              syncedPatch.scheduledSlot = {
                ...t.scheduledSlot,
                endTime: nextEnd,
              };
            }
          }
        }
        if (patch.boardStatus !== undefined) {
          const targetCol = cols.find((c) => c.id === patch.boardStatus);
          if (targetCol) {
            if (targetCol.kind === 'done') {
              syncedPatch.status = 'Completed';
              syncedPatch.completedAt = t.completedAt ?? new Date().toISOString();
            } else {
              if (t.status === 'Completed') {
                syncedPatch.status = 'Todo';
                syncedPatch.completedAt = undefined;
              }
              syncedPatch.delegationStatus =
                targetCol.kind === 'waiting' ? 'Waiting On' : 'Actionable';
            }
          }
        } else if (patch.delegationStatus !== undefined) {
          const targetCol = cols.find((c) =>
            patch.delegationStatus === 'Waiting On'
              ? c.kind === 'waiting'
              : c.kind === 'active'
          );
          if (targetCol) {
            syncedPatch.boardStatus = targetCol.id;
          }
        }
        return {
          ...t,
          ...syncedPatch,
          energyRequired: nextReq,
        };
      });
      const nextFocusLogs =
        patch.actualMinutes !== undefined || patch.completedOnTime !== undefined
          ? prev.focusLogs.map((log) =>
              log.taskId === taskId
                ? {
                    ...log,
                    actualMinutes: patch.actualMinutes ?? log.actualMinutes,
                    onTime: patch.completedOnTime ?? log.onTime,
                  }
                : log
            )
          : prev.focusLogs;
      return {
        ...prev,
        tasks: nextTasks,
        focusLogs: nextFocusLogs,
      };
    });

    const linkedTask = latestStateRef.current.tasks.find((t) => t.id === taskId);
    if (
      linkedTask?.scheduledEventId &&
      (patch.title !== undefined ||
        patch.projectTag !== undefined ||
        patch.dueDate !== undefined ||
        patch.durationMinutes !== undefined)
    ) {
      const evPatch: Partial<Omit<CalendarReminder, 'id'>> = {};
      if (patch.title !== undefined) evPatch.title = patch.title;
      if (patch.projectTag !== undefined) evPatch.projectTag = patch.projectTag;
      if (patch.dueDate !== undefined) evPatch.date = patch.dueDate;
      if (patch.durationMinutes !== undefined) {
        const cleanDur = Math.max(5, Math.round(patch.durationMinutes));
        evPatch.durationMins = cleanDur;
        if (linkedTask.scheduledSlot?.time) {
          const [sh, sm] = linkedTask.scheduledSlot.time.split(':').map(Number);
          if (!Number.isNaN(sh) && !Number.isNaN(sm)) {
            const total = Math.min(23 * 60 + 59, sh * 60 + sm + cleanDur);
            evPatch.endTime = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
          }
        }
      }
      updateCalendarReminder(linkedTask.scheduledEventId, evPatch);
    }
  };

  const snoozeTask = (taskId: string, deferToSunday = false) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              snoozeCount: (t.snoozeCount ?? 0) + 1,
              lastSnoozedAt: new Date().toISOString(),
              deferredToSunday: deferToSunday ? true : t.deferredToSunday,
            }
          : t
      ),
    }));
  };

  const unsnoozeTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, lastSnoozedAt: undefined, deferredToSunday: false }
          : t
      ),
    }));
  };

  const unsnoozeAllTasks = (taskIds?: string[]) => {
    const idSet = taskIds ? new Set(taskIds) : null;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        !idSet || idSet.has(t.id)
          ? { ...t, lastSnoozedAt: undefined, deferredToSunday: false }
          : t
      ),
    }));
  };

  const addTeamMember = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => {
      if (
        prev.teamMembers.some(
          (m) => m.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return prev;
      }
      return { ...prev, teamMembers: [...prev.teamMembers, trimmed] };
    });
  };

  const removeTeamMember = (name: string) => {
    if (name === 'Me') return;
    setState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.filter((m) => m !== name),
    }));
  };

  const addPriorityLevel = (level: string) => {
    const trimmed = level.trim();
    if (!trimmed) return;
    setState((prev) => {
      if (
        prev.priorityLevels.some(
          (p) => p.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return prev;
      }
      return { ...prev, priorityLevels: [...prev.priorityLevels, trimmed] };
    });
  };

  const removePriorityLevel = (level: string) => {
    setState((prev) => ({
      ...prev,
      priorityLevels: prev.priorityLevels.filter((p) => p !== level),
    }));
  };

  const addDropdownOption: CadenceContextValue['addDropdownOption'] = (
    field,
    value
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setState((prev) => {
      const curr = prev[field] ?? [];
      if (curr.some((x) => x.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return { ...prev, [field]: [...curr, trimmed] };
    });
  };

  const removeDropdownOption: CadenceContextValue['removeDropdownOption'] = (
    field,
    value
  ) => {
    setState((prev) => ({
      ...prev,
      [field]: (prev[field] ?? []).filter((x) => x !== value),
    }));
  };

  const addBoardStatus: CadenceContextValue['addBoardStatus'] = (
    label,
    color = 'violet',
    kind = 'custom'
  ) => {
    const clean = label.trim();
    if (!clean) return;
    setState((prev) => {
      const curr =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? prev.boardStatuses
          : DEFAULT_BOARD_STATUSES.map((b) => ({ ...b }));
      if (curr.some((c) => c.label.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const id = makeId('bstat');
      const nextCols: BoardStatusColumn[] = [...curr, { id, label: clean, color, kind }];
      return {
        ...prev,
        boardStatuses: nextCols,
        taskStatuses: nextCols.map((c) => c.label),
      };
    });
  };

  const renameBoardStatus: CadenceContextValue['renameBoardStatus'] = (
    id,
    label,
    color
  ) => {
    const clean = label.trim();
    setState((prev) => {
      const curr =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? prev.boardStatuses
          : DEFAULT_BOARD_STATUSES.map((b) => ({ ...b }));
      const nextCols = curr.map((col) =>
        col.id === id
          ? {
              ...col,
              label: clean || col.label,
              color: color ?? col.color,
            }
          : col
      );
      return {
        ...prev,
        boardStatuses: nextCols,
        taskStatuses: nextCols.map((c) => c.label),
      };
    });
  };

  const removeBoardStatus: CadenceContextValue['removeBoardStatus'] = (id) => {
    setState((prev) => {
      const curr =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? prev.boardStatuses
          : DEFAULT_BOARD_STATUSES.map((b) => ({ ...b }));
      const target = curr.find((c) => c.id === id);
      if (!target || curr.length <= 2) return prev;
      if (
        (target.kind === 'done' &&
          curr.filter((c) => c.kind === 'done').length <= 1) ||
        (target.kind === 'active' &&
          curr.filter((c) => c.kind === 'active').length <= 1)
      ) {
        return prev;
      }
      const fallbackActive =
        curr.find((c) => c.id !== id && c.kind === 'active')?.id ??
        curr.find((c) => c.id !== id && c.kind !== 'done')?.id ??
        'Actionable';
      const nextCols = curr.filter((c) => c.id !== id);
      return {
        ...prev,
        boardStatuses: nextCols,
        taskStatuses: nextCols.map((c) => c.label),
        tasks: prev.tasks.map((t) =>
          t.boardStatus === id ? { ...t, boardStatus: fallbackActive } : t
        ),
      };
    });
  };

  const reorderBoardStatuses: CadenceContextValue['reorderBoardStatuses'] = (
    fromIndex,
    toIndex
  ) => {
    setState((prev) => {
      const curr =
        prev.boardStatuses && prev.boardStatuses.length > 0
          ? [...prev.boardStatuses]
          : DEFAULT_BOARD_STATUSES.map((b) => ({ ...b }));
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= curr.length ||
        toIndex >= curr.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const [moved] = curr.splice(fromIndex, 1);
      curr.splice(toIndex, 0, moved);
      return {
        ...prev,
        boardStatuses: curr,
        taskStatuses: curr.map((c) => c.label),
      };
    });
  };

  const reorderTasks = (sourceTaskId: string, targetTaskId: string) => {
    if (!sourceTaskId || !targetTaskId || sourceTaskId === targetTaskId) return;
    setState((prev) => {
      const fromIdx = prev.tasks.findIndex((t) => t.id === sourceTaskId);
      const toIdx = prev.tasks.findIndex((t) => t.id === targetTaskId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev.tasks];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, tasks: next };
    });
  };

  const toggleTask = (taskId: string) => {
    const prevTarget = latestStateRef.current.tasks.find((t) => t.id === taskId);
    if (prevTarget && prevTarget.status === 'Todo') {
      playTaskCompleteSound();
    }
    const completedAt = new Date().toISOString();
    const todayIso = completedAt.slice(0, 10);
    setState((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target) return prev;
      const markingDone = target.status === 'Todo';
      if (!markingDone) {
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'Todo',
                  completedAt: undefined,
                  completedOnTime: undefined,
                }
              : t
          ),
        };
      }
      const proj = prev.projects.find((p) => p.id === target.projectId);
      const estimated = resolveTaskDurationMins(target);
      const startedElapsed = target.focusStartedAt
        ? Math.max(
            1,
            Math.round(
              (Date.parse(completedAt) - Date.parse(target.focusStartedAt)) /
                60000
            )
          )
        : 0;
      const actual = Math.max(
        1,
        target.actualMinutes ?? (startedElapsed > 0 ? startedElapsed : estimated)
      );
      const onTime =
        actual <= estimated && (!target.dueDate || todayIso <= target.dueDate);
      const alreadyLoggedToday = prev.focusLogs.some(
        (l) => l.taskId === target.id && l.endedAt.slice(0, 10) === todayIso
      );
      const startAt = new Date(
        Date.parse(completedAt) - actual * 60000
      ).toISOString();
      const newLog: FocusSessionLog = {
        id: makeId('flog'),
        taskId: target.id,
        taskTitle: target.title,
        projectId: target.projectId,
        projectName: proj?.name ?? target.projectTag ?? 'General',
        zone: resolveTaskZone(target, new Map(prev.projects.map((p) => [p.id, p]))),
        projectTag: target.projectTag,
        energyRequired: resolveTaskEnergyRequired(target),
        startedAt: startAt,
        endedAt: completedAt,
        estimatedMinutes: estimated,
        actualMinutes: actual,
        onTime,
      };
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: 'Completed',
                completedAt,
                actualMinutes: actual,
                completedOnTime: onTime,
                focusStartedAt: undefined,
              }
            : t
        ),
        focusLogs: alreadyLoggedToday
          ? prev.focusLogs
          : [newLog, ...prev.focusLogs],
      };
    });
  };

  const toggleStarTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, starredForWeek: !t.starredForWeek } : t
      ),
    }));
  };

  const deleteTask = (taskId: string) => {
    const removed = state.tasks.find((t) => t.id === taskId);
    const linkedEventId = removed?.scheduledEventId;
    if (linkedEventId) {
      deleteCalendarReminder(linkedEventId);
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'Deleted',
              deletedAt: new Date().toISOString(),
              scheduledEventId: undefined,
              scheduledSlot: undefined,
            }
          : t
      ),
    }));
    if (removed) {
      registerUndo(`Moved "${removed.title}" to Trash`, () =>
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? { ...t, status: 'Todo', deletedAt: undefined }
              : t
          ),
        }))
      );
    }
  };

  const parkTask = (taskId: string) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;
    if (target.scheduledEventId) {
      deleteCalendarReminder(target.scheduledEventId);
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'Parked',
              dueDate: undefined,
              deferredToSunday: false,
              scheduledEventId: undefined,
              scheduledSlot: undefined,
              googleEventId: undefined,
            }
          : t
      ),
    }));
  };

  const unparkTask: CadenceContextValue['unparkTask'] = (
    taskId,
    scheduleOpts
  ) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'Todo',
              dueDate: scheduleOpts?.date ?? t.dueDate,
              deferredToSunday: false,
            }
          : t
      ),
    }));
    if (scheduleOpts?.date && scheduleOpts?.time) {
      const target = latestStateRef.current.tasks.find((t) => t.id === taskId);
      const dur = target ? resolveTaskDurationMins(target) : 30;
      const [h, m] = scheduleOpts.time.split(':').map(Number);
      const endMins = (h || 9) * 60 + (m || 0) + dur;
      const computedEnd =
        scheduleOpts.endTime ??
        `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;
      scheduleTaskToSlot(taskId, scheduleOpts.date, scheduleOpts.time, computedEnd);
    }
  };

  const restoreTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: 'Todo', deletedAt: undefined, completedAt: undefined }
          : t
      ),
    }));
  };

  const permanentlyDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const addBrainDump: CadenceContextValue['addBrainDump'] = (
    text,
    zoneOverride,
    projectTag
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      brainDump: [
        {
          id: makeId('bd'),
          text: trimmed,
          zone: zoneOverride ?? (prev.partnerMode ? 'Personal' : prev.activeZone),
          projectTag,
          energyRequired: 'Recovery',
          createdAt: new Date().toISOString(),
        },
        ...prev.brainDump,
      ],
    }));
  };

  const assignBrainDumpToTask: CadenceContextValue['assignBrainDumpToTask'] = (
    itemId,
    projectId,
    energy,
    durationMinutes
  ) => {
    setState((prev) => {
      const item = prev.brainDump.find((b) => b.id === itemId);
      if (!item) return prev;
      const proj = prev.projects.find((p) => p.id === projectId);
      const zone = proj ? resolveProjectZone(proj) : item.zone ?? prev.activeZone;
      return {
        ...prev,
        brainDump: prev.brainDump.filter((b) => b.id !== itemId),
        tasks: [
          {
            id: makeId('task'),
            title: item.text,
            projectId,
            zone,
            projectTag: proj?.projectTag ?? item.projectTag,
            energyRequired: energyLevelToRequired(energy),
            energy,
            durationMinutes,
            snoozeCount: 0,
            status: 'Todo',
            starredForWeek: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.tasks,
        ],
      };
    });
  };

  const deleteBrainDump = (itemId: string) => {
    const removed = latestStateRef.current.brainDump.find((b) => b.id === itemId);
    setState((prev) => ({
      ...prev,
      brainDump: prev.brainDump.filter((b) => b.id !== itemId),
    }));
    if (removed) {
      registerUndo(`Archived "${removed.text}"`, () =>
        setState((prev) =>
          prev.brainDump.some((b) => b.id === removed.id)
            ? prev
            : { ...prev, brainDump: [removed, ...prev.brainDump] }
        )
      );
    }
  };

  const addProject: CadenceContextValue['addProject'] = ({
    name,
    pillar,
    status,
    slot,
    nextMilestone,
    isStartup,
    stage,
    monthlyRevenue,
    monthlyBurn,
  }) => {
    const trimmed = name.trim();
    if (!trimmed) return '';
    const newId = makeId('proj');
    const startupFlag = isStartup ?? pillar === 'Startup Sprints';
    setState((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id: newId,
          name: trimmed,
          pillar,
          zone: pillarToZone(pillar),
          projectTag: pillar === 'Startup Sprints' ? trimmed : undefined,
          status,
          slot: slot.trim() || 'Unassigned',
          nextMilestone: nextMilestone.trim() || 'Define initial milestone',
          isStartup: startupFlag,
          stage: startupFlag ? (stage ?? 'Idea') : undefined,
          monthlyRevenue: startupFlag ? (monthlyRevenue ?? 0) : undefined,
          monthlyBurn: startupFlag ? (monthlyBurn ?? 0) : undefined,
          metrics: startupFlag ? [] : undefined,
        },
      ],
    }));
    return newId;
  };

  const updateProjectStatus = (projectId: string, status: ProjectStatus) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status,
            }
          : p
      ),
    }));
  };

  const deleteProject = (projectId: string) => {
    const removed = state.projects.find((p) => p.id === projectId);
    if (!removed) return;
    const prevSnapshot = {
      projects: state.projects,
      tasks: state.tasks,
      scheduleBlocks: state.scheduleBlocks,
    };
    setState((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
      tasks: prev.tasks.filter((t) => t.projectId !== projectId),
      scheduleBlocks: prev.scheduleBlocks.map((b) =>
        b.assignedProjectId === projectId
          ? { ...b, assignedProjectId: undefined }
          : b
      ),
    }));
    registerUndo(`Deleted project "${removed.name}"`, () =>
      setState((prev) => ({
        ...prev,
        ...prevSnapshot,
      }))
    );
  };

  const moveTaskToProject: CadenceContextValue['moveTaskToProject'] = (
    taskId,
    targetProjectId
  ) => {
    setState((prev) => {
      const targetProj = prev.projects.find((p) => p.id === targetProjectId);
      const nextZone: Zone = targetProj
        ? targetProj.zone ??
          (targetProj.pillar === 'Startup Sprints'
            ? 'Projects'
            : targetProj.pillar === 'Core Job & Ops'
            ? 'Work'
            : 'Personal')
        : 'Personal';
      const nextTag = targetProj?.name ?? 'Inbox';
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                projectId: targetProjectId,
                zone: nextZone,
                projectTag: nextTag,
              }
            : t
        ),
      };
    });
  };

  const renameProject: CadenceContextValue['renameProject'] = (
    projectId,
    updates
  ) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const nextZone = updates.zone ?? p.zone;
        const nextPillar =
          updates.zone === 'Work'
            ? 'Core Job & Ops'
            : updates.zone === 'Projects'
            ? 'Startup Sprints'
            : updates.zone === 'Personal'
            ? 'Personal & Family'
            : p.pillar;
        return {
          ...p,
          ...updates,
          zone: nextZone,
          pillar: nextPillar,
        };
      }),
      tasks: prev.tasks.map((t) =>
        t.projectId === projectId
          ? {
              ...t,
              projectTag: updates.name ?? t.projectTag,
              zone: updates.zone ?? t.zone,
            }
          : t
      ),
    }));
  };

  const deleteProjectWithTransfer: CadenceContextValue['deleteProjectWithTransfer'] =
    (projectId, mode, targetProjectId) => {
      const removed = state.projects.find((p) => p.id === projectId);
      if (!removed) return;
      const prevSnapshot = {
        projects: state.projects,
        tasks: state.tasks,
        scheduleBlocks: state.scheduleBlocks,
      };
      setState((prev) => {
        const targetProj =
          mode === 'transfer' && targetProjectId
            ? prev.projects.find((p) => p.id === targetProjectId)
            : undefined;
        let nextTasks = prev.tasks;
        if (mode === 'delete') {
          nextTasks = prev.tasks.filter((t) => t.projectId !== projectId);
        } else if (mode === 'transfer' && targetProj) {
          const tz =
            targetProj.zone ??
            (targetProj.pillar === 'Startup Sprints'
              ? 'Projects'
              : targetProj.pillar === 'Core Job & Ops'
              ? 'Work'
              : 'Personal');
          nextTasks = prev.tasks.map((t) =>
            t.projectId === projectId
              ? {
                  ...t,
                  projectId: targetProj.id,
                  projectTag: targetProj.name,
                  zone: tz,
                }
              : t
          );
        } else {
          // inbox / unassigned
          nextTasks = prev.tasks.map((t) =>
            t.projectId === projectId
              ? {
                  ...t,
                  projectId: 'inbox-unassigned',
                  projectTag: 'Inbox',
                }
              : t
          );
        }
        return {
          ...prev,
          projects: prev.projects.filter((p) => p.id !== projectId),
          tasks: nextTasks,
          scheduleBlocks: prev.scheduleBlocks.map((b) =>
            b.assignedProjectId === projectId
              ? {
                  ...b,
                  assignedProjectId:
                    mode === 'transfer' ? targetProjectId : undefined,
                }
              : b
          ),
        };
      });
      registerUndo(`Deleted project "${removed.name}"`, () =>
        setState((prev) => ({
          ...prev,
          ...prevSnapshot,
        }))
      );
    };

  const addTaskAttachment: CadenceContextValue['addTaskAttachment'] = (
    taskId,
    attachment
  ) => {
    const item: TaskAttachment = {
      ...attachment,
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, attachments: [...(t.attachments ?? []), item] }
          : t
      ),
    }));
  };

  const deleteTaskAttachment: CadenceContextValue['deleteTaskAttachment'] = (
    taskId,
    attachmentId
  ) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              attachments: (t.attachments ?? []).filter(
                (a) => a.id !== attachmentId
              ),
            }
          : t
      ),
    }));
  };

  const addTaskComment: CadenceContextValue['addTaskComment'] = (
    taskId,
    text,
    author = 'Vipin Kumar'
  ) => {
    if (!text.trim()) return;
    const comment: TaskComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, comments: [...(t.comments ?? []), comment] }
          : t
      ),
    }));
  };

  const upsertTaskLinkedExpense: CadenceContextValue['upsertTaskLinkedExpense'] =
    (taskId, expense) => {
      setState((prev) => {
        const task = prev.tasks.find((t) => t.id === taskId);
        if (!task) return prev;
        let nextTransactions = [...prev.transactions];
        let nextExpense = expense;

        if (expense && expense.status === 'Paid' && expense.amount > 0) {
          const txId =
            expense.transactionId ||
            `tx-task-${taskId}`;
          nextExpense = { ...expense, transactionId: txId };
          const existingIdx = nextTransactions.findIndex((tx) => tx.id === txId);
          const txRecord = {
            id: txId,
            title: `${task.title}${expense.walletName ? ` (${expense.walletName})` : ''}`,
            date: new Date().toISOString().slice(0, 10),
            description: `${task.title}${expense.walletName ? ` (${expense.walletName})` : ''}`,
            amount: expense.amount,
            type: 'Expense' as const,
            bucket: 'Personal' as const,
            recurring: false,
            category: expense.category || 'Task Expense',
            accountId: expense.walletId,
          };
          if (existingIdx >= 0) {
            nextTransactions[existingIdx] = {
              ...nextTransactions[existingIdx],
              ...txRecord,
            };
          } else {
            nextTransactions = [txRecord, ...nextTransactions];
          }
        } else if (!expense && task.linkedExpense?.transactionId) {
          nextTransactions = nextTransactions.filter(
            (tx) => tx.id !== task.linkedExpense?.transactionId
          );
        }

        return {
          ...prev,
          transactions: nextTransactions,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? { ...t, linkedExpense: nextExpense ?? undefined }
              : t
          ),
        };
      });
    };

  const addTimeLog: CadenceContextValue['addTimeLog'] = (log) => {
    const entry: TimeLog = {
      ...log,
      id: `tlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      loggedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      timeLogs: [entry, ...(prev.timeLogs ?? [])],
    }));
  };

  const updateWallets: CadenceContextValue['updateWallets'] = (wallets) => {
    setState((prev) => ({ ...prev, wallets }));
  };

  const addBirthdayEvent: CadenceContextValue['addBirthdayEvent'] = (ev) => {
    const id = `bday-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record: BirthdayEvent = {
      ...ev,
      id,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      birthdaysEvents: [record, ...(prev.birthdaysEvents ?? [])],
    }));
    return id;
  };

  const updateBirthdayEvent: CadenceContextValue['updateBirthdayEvent'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      birthdaysEvents: (prev.birthdaysEvents ?? []).map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    }));
  };

  const deleteBirthdayEvent: CadenceContextValue['deleteBirthdayEvent'] = (
    id
  ) => {
    setState((prev) => ({
      ...prev,
      birthdaysEvents: (prev.birthdaysEvents ?? []).filter((b) => b.id !== id),
    }));
  };

  const addNotification: CadenceContextValue['addNotification'] = (n) => {
    const item: AppNotification = {
      ...n,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      notifications: [item, ...(prev.notifications ?? [])].slice(0, 50),
    }));
  };

  const markNotificationRead: CadenceContextValue['markNotificationRead'] = (
    id
  ) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  };

  const dismissNotification: CadenceContextValue['dismissNotification'] = (
    id
  ) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).filter((n) => n.id !== id),
    }));
  };

  const clearAllNotifications: CadenceContextValue['clearAllNotifications'] =
    () => {
      setState((prev) => ({ ...prev, notifications: [] }));
    };

  const updateStartupFields: CadenceContextValue['updateStartupFields'] = (
    projectId,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, ...patch } : p
      ),
    }));
  };

  const addStartupMetric: CadenceContextValue['addStartupMetric'] = (
    projectId,
    metric
  ) => {
    if (!metric.label.trim()) return;
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              metrics: [
                ...(p.metrics ?? []),
                {
                  id: makeId('met'),
                  label: metric.label.trim(),
                  value: metric.value.trim() || '0',
                  target: metric.target?.trim() || undefined,
                },
              ],
            }
          : p
      ),
    }));
  };

  const updateStartupMetric: CadenceContextValue['updateStartupMetric'] = (
    projectId,
    metricId,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              metrics: (p.metrics ?? []).map((m) =>
                m.id === metricId ? { ...m, ...patch } : m
              ),
            }
          : p
      ),
    }));
  };

  const deleteStartupMetric = (projectId: string, metricId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              metrics: (p.metrics ?? []).filter((m) => m.id !== metricId),
            }
          : p
      ),
    }));
  };

  const updateScheduleBlock: CadenceContextValue['updateScheduleBlock'] = (
    blockId,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      scheduleBlocks: prev.scheduleBlocks.map((b) =>
        b.id === blockId ? { ...b, ...patch } : b
      ),
    }));
  };

  const addScheduleBlock: CadenceContextValue['addScheduleBlock'] = (input) => {
    if (!input.title.trim() || !input.timeRange.trim()) return;
    setState((prev) => ({
      ...prev,
      scheduleBlocks: [
        ...prev.scheduleBlocks,
        {
          id: makeId('blk'),
          column: input.column,
          timeRange: input.timeRange.trim(),
          title: input.title.trim(),
          type: input.type,
          assignedProjectId: input.assignedProjectId,
          ...(input.isProtected ? { isProtected: true } : {}),
          ...(input.daySubset?.trim() ? { daySubset: input.daySubset.trim() } : {}),
        },
      ],
    }));
  };

  const deleteScheduleBlock = (blockId: string) => {
    setState((prev) => ({
      ...prev,
      scheduleBlocks: prev.scheduleBlocks.filter((b) => b.id !== blockId),
    }));
  };

  const addTransaction: CadenceContextValue['addTransaction'] = (input) => {
    if (!input.title.trim() || input.amount <= 0) return;
    const txId = makeId('tx');
    const lowerCat = `${input.category} ${input.title}`.toLowerCase();
    const isTravelJarContribution =
      (input.bucket === 'Joint' || lowerCat.includes('travel') || lowerCat.includes('trip') || lowerCat.includes('escape')) &&
      (lowerCat.includes('travel') || lowerCat.includes('trip') || lowerCat.includes('jar') || lowerCat.includes('escape'));

    setState((prev) => {
      let nextTrips = prev.trips;
      if (isTravelJarContribution && prev.trips.length > 0) {
        const targetTrip =
          prev.trips.find((t) => t.status === 'Planning') ??
          prev.trips.find((t) => t.status === 'Booked') ??
          prev.trips[0];
        if (targetTrip) {
          nextTrips = prev.trips.map((tr) =>
            tr.id === targetTrip.id
              ? { ...tr, saved: tr.saved + input.amount }
              : tr
          );
        }
      }

      return {
        ...prev,
        trips: nextTrips,
        transactions: [
          {
            id: txId,
            ...input,
            bucket: input.bucket ?? 'Personal',
            title: input.title.trim(),
          },
          ...prev.transactions,
        ],
      };
    });
  };

  const deleteTransaction = (id: string) => {
    const removed = state.transactions.find((t) => t.id === id);
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    if (removed) {
      registerUndo(`Deleted "${removed.title}"`, () =>
        setState((prev) => ({
          ...prev,
          transactions: [removed, ...prev.transactions],
        }))
      );
    }
  };

  const updateHouseholdIncome: CadenceContextValue['updateHouseholdIncome'] = (
    patch
  ) => {
    setState((prev) => {
      const nextHousehold = {
        ...prev.householdIncome,
        ...patch,
      };
      return {
        ...prev,
        householdIncome: nextHousehold,
        walletConfig:
          patch.primarySalary !== undefined
            ? {
                ...prev.walletConfig,
                baseMonthlyIncome: Math.max(0, patch.primarySalary),
              }
            : prev.walletConfig,
      };
    });
  };

  const addStandingInstruction: CadenceContextValue['addStandingInstruction'] = (
    input
  ) => {
    setState((prev) => ({
      ...prev,
      standingInstructions: [
        ...prev.standingInstructions,
        {
          id: `si-${Date.now()}`,
          step: prev.standingInstructions.length + 1,
          title: input.title.trim() || 'Monthly Transfer',
          targetAccount: input.targetAccount.trim() || 'Bank Account',
          bucket: input.bucket,
          amount: Math.max(0, input.amount || 0),
          executedThisMonth: false,
          kind: input.kind,
        },
      ],
    }));
  };

  const updateStandingInstruction: CadenceContextValue['updateStandingInstruction'] =
    (id, patch) => {
      setState((prev) => {
        const nextStanding = prev.standingInstructions.map((s) =>
          s.id === id
            ? {
                ...s,
                ...patch,
                amount:
                  patch.amount !== undefined
                    ? Math.max(0, patch.amount)
                    : s.amount,
              }
            : s
        );
        const updatedItem = nextStanding.find((s) => s.id === id);
        let nextReserves = prev.reserveGoals;
        if (
          updatedItem &&
          patch.amount !== undefined &&
          updatedItem.kind === 'reserve'
        ) {
          const lower = updatedItem.title.toLowerCase();
          nextReserves = prev.reserveGoals.map((rg) => {
            if (
              (lower.includes('emergency') && rg.key === 'emergency') ||
              (lower.includes('baby') && rg.key === 'baby')
            ) {
              return {
                ...rg,
                monthlyContribution: Math.max(0, updatedItem.amount),
              };
            }
            return rg;
          });
        }
        return {
          ...prev,
          standingInstructions: nextStanding,
          reserveGoals: nextReserves,
        };
      });
    };

  const deleteStandingInstruction = (id: string) => {
    setState((prev) => ({
      ...prev,
      standingInstructions: prev.standingInstructions
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, step: idx + 1 })),
    }));
  };

  const executeStandingInstruction = (id: string) => {
    const target = state.standingInstructions.find((s) => s.id === id);
    if (!target) return;

    const prevSnapshot = {
      standingInstructions: state.standingInstructions,
      reserveGoals: state.reserveGoals,
      trips: state.trips,
      transactions: state.transactions,
    };

    const nextExecuted = !target.executedThisMonth;
    const monthStamp = new Date().toISOString().slice(0, 7);
    const txId = `si-tx-${target.id}-${monthStamp}`;
    const today = new Date().toISOString().slice(0, 10);
    const delta = nextExecuted ? target.amount : -target.amount;

    setState((prev) => {
      const nextStanding = prev.standingInstructions.map((s) =>
        s.id === id ? { ...s, executedThisMonth: nextExecuted } : s
      );

      let nextReserves = prev.reserveGoals;
      if (target.kind === 'reserve') {
        const isEmergency = target.title.toLowerCase().includes('emergency');
        const isBaby = target.title.toLowerCase().includes('baby');
        nextReserves = prev.reserveGoals.map((rg) => {
          if ((isEmergency && rg.key === 'emergency') || (isBaby && rg.key === 'baby')) {
            return {
              ...rg,
              currentBalance: Math.max(0, rg.currentBalance + delta),
            };
          }
          return rg;
        });
      }

      let nextTrips = prev.trips;
      if (target.kind === 'travel' && prev.trips.length > 0) {
        const targetTrip =
          prev.trips.find((t) => t.status === 'Planning') ??
          prev.trips.find((t) => t.status === 'Booked') ??
          prev.trips[0];
        if (targetTrip) {
          nextTrips = prev.trips.map((tr) =>
            tr.id === targetTrip.id
              ? { ...tr, saved: Math.max(0, tr.saved + delta) }
              : tr
          );
        }
      }

      const filteredTx = prev.transactions.filter((t) => t.id !== txId);
      const nextTransactions = nextExecuted
        ? [
            {
              id: txId,
              title: `Transfer #${target.step}: ${target.title} → ${target.targetAccount}`,
              type: 'Expense' as const,
              bucket: target.bucket,
              category: 'Monthly Transfer',
              amount: target.amount,
              date: today,
              recurring: true,
              isInternalTransfer: true,
            },
            ...filteredTx,
          ]
        : filteredTx;

      return {
        ...prev,
        standingInstructions: nextStanding,
        reserveGoals: nextReserves,
        trips: nextTrips,
        transactions: nextTransactions,
      };
    });

    if (nextExecuted) {
      registerUndo(`Completed transfer #${target.step}: ${target.title}`, () =>
        setState((prev) => ({
          ...prev,
          ...prevSnapshot,
        }))
      );
    }
  };

  const executeAllStandingInstructions = () => {
    const pending = state.standingInstructions.filter((s) => !s.executedThisMonth);
    if (pending.length === 0) return;

    const prevSnapshot = {
      standingInstructions: state.standingInstructions,
      reserveGoals: state.reserveGoals,
      trips: state.trips,
      transactions: state.transactions,
    };

    const monthStamp = new Date().toISOString().slice(0, 7);
    const today = new Date().toISOString().slice(0, 10);

    setState((prev) => {
      let nextReserves = prev.reserveGoals;
      let nextTrips = prev.trips;
      let nextTransactions = [...prev.transactions];

      pending.forEach((item) => {
        const txId = `si-tx-${item.id}-${monthStamp}`;
        if (item.kind === 'reserve') {
          const isEmergency = item.title.toLowerCase().includes('emergency');
          const isBaby = item.title.toLowerCase().includes('baby');
          nextReserves = nextReserves.map((rg) =>
            (isEmergency && rg.key === 'emergency') || (isBaby && rg.key === 'baby')
              ? { ...rg, currentBalance: Math.max(0, rg.currentBalance + item.amount) }
              : rg
          );
        }
        if (item.kind === 'travel' && nextTrips.length > 0) {
          const targetTrip =
            nextTrips.find((t) => t.status === 'Planning') ??
            nextTrips.find((t) => t.status === 'Booked') ??
            nextTrips[0];
          if (targetTrip) {
            nextTrips = nextTrips.map((tr) =>
              tr.id === targetTrip.id
                ? { ...tr, saved: Math.max(0, tr.saved + item.amount) }
                : tr
            );
          }
        }
        nextTransactions = [
          {
            id: txId,
            title: `Transfer #${item.step}: ${item.title} → ${item.targetAccount}`,
            type: 'Expense' as const,
            bucket: item.bucket,
            category: 'Monthly Transfer',
            amount: item.amount,
            date: today,
            recurring: true,
            isInternalTransfer: true,
          },
          ...nextTransactions.filter((t) => t.id !== txId),
        ];
      });

      return {
        ...prev,
        standingInstructions: prev.standingInstructions.map((s) => ({
          ...s,
          executedThisMonth: true,
        })),
        reserveGoals: nextReserves,
        trips: nextTrips,
        transactions: nextTransactions,
      };
    });

    registerUndo(
      `Completed ${pending.length} monthly transfer${pending.length > 1 ? 's' : ''}`,
      () =>
        setState((prev) => ({
          ...prev,
          ...prevSnapshot,
        }))
    );
  };

  const updateReserveGoal: CadenceContextValue['updateReserveGoal'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      reserveGoals: prev.reserveGoals.map((rg) =>
        rg.id === id
          ? {
              ...rg,
              currentBalance:
                patch.currentBalance !== undefined
                  ? Math.max(0, patch.currentBalance)
                  : rg.currentBalance,
              targetAmount:
                patch.targetAmount !== undefined
                  ? Math.max(1000, patch.targetAmount)
                  : rg.targetAmount,
              monthlyContribution:
                patch.monthlyContribution !== undefined
                  ? Math.max(0, patch.monthlyContribution)
                  : rg.monthlyContribution,
            }
          : rg
      ),
    }));
  };

  const updateBankAccountBalance = (id: string, balance: number) => {
    setState((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((acc) =>
        acc.id === id ? { ...acc, balance: Math.max(0, balance) } : acc
      ),
    }));
  };

  const updateBankAccount: CadenceContextValue['updateBankAccount'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((acc) =>
        acc.id === id ? { ...acc, ...patch } : acc
      ),
    }));
  };

  const addBankAccount: CadenceContextValue['addBankAccount'] = (input) => {
    if (!input.label.trim() && !input.bankName.trim()) return;
    setState((prev) => ({
      ...prev,
      bankAccounts: [
        ...prev.bankAccounts,
        {
          id: makeId('bank'),
          label: input.label.trim() || input.bankName.trim(),
          bankName: input.bankName.trim() || 'Bank Account',
          role: input.role.trim() || 'General',
          upiStatus: input.upiStatus,
          monthlyIn: Math.max(0, input.monthlyIn),
          monthlyOut: Math.max(0, input.monthlyOut),
          balance: Math.max(0, input.balance),
        },
      ],
    }));
  };

  const deleteBankAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.filter((acc) => acc.id !== id),
    }));
  };

  const addCreditCard: CadenceContextValue['addCreditCard'] = (input) => {
    if (!input.cardName.trim()) return;
    setState((prev) => ({
      ...prev,
      creditCards: [
        ...prev.creditCards,
        {
          id: makeId('cc'),
          cardName: input.cardName.trim(),
          unbilledSpend: Math.max(0, input.unbilledSpend),
          statementDay: Math.min(31, Math.max(1, input.statementDay)),
          dueDay: Math.min(31, Math.max(1, input.dueDay)),
          autoPaySource: input.autoPaySource.trim() || 'Household Account',
          settledThisCycle: false,
        },
      ],
    }));
  };

  const updateCreditCardSpend = (id: string, unbilledSpend: number) => {
    const clean = Math.max(0, unbilledSpend);
    setState((prev) => ({
      ...prev,
      creditCards: prev.creditCards.map((cc) =>
        cc.id === id
          ? {
              ...cc,
              unbilledSpend: clean,
              settledThisCycle: clean === 0 ? cc.settledThisCycle : false,
            }
          : cc
      ),
    }));
  };

  const settleCreditCardInternal = (id: string) => {
    const card = state.creditCards.find((cc) => cc.id === id);
    if (!card || card.unbilledSpend <= 0) return;

    const amount = card.unbilledSpend;
    const prevSnapshot = {
      creditCards: state.creditCards,
      bankAccounts: state.bankAccounts,
      transactions: state.transactions,
    };
    const txId = makeId('cc-settle');
    const today = new Date().toISOString().slice(0, 10);

    setState((prev) => ({
      ...prev,
      creditCards: prev.creditCards.map((cc) =>
        cc.id === id
          ? { ...cc, unbilledSpend: 0, settledThisCycle: true }
          : cc
      ),
      bankAccounts: prev.bankAccounts.map((acc) =>
        acc.id === 'bank-3' ||
        acc.label.toLowerCase().includes('household')
          ? { ...acc, balance: Math.max(0, acc.balance - amount) }
          : acc
      ),
      transactions: [
        {
          id: txId,
          title: `CC Settlement: ${card.cardName} (Internal Transfer)`,
          type: 'Expense',
          bucket: 'Joint',
          category: 'Credit Card Settlement',
          amount,
          date: today,
          recurring: false,
          isInternalTransfer: true,
        },
        ...prev.transactions,
      ],
    }));

    registerUndo(`Settled ${card.cardName} via Internal Transfer`, () =>
      setState((prev) => ({
        ...prev,
        ...prevSnapshot,
      }))
    );
  };

  const deleteCreditCard = (id: string) => {
    const removed = state.creditCards.find((cc) => cc.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      creditCards: prev.creditCards.filter((cc) => cc.id !== id),
    }));
    registerUndo(`Removed credit card "${removed.cardName}"`, () =>
      setState((prev) => ({
        ...prev,
        creditCards: [...prev.creditCards, removed],
      }))
    );
  };

  const updateLandPlot: CadenceContextValue['updateLandPlot'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      landPlots: prev.landPlots.map((plot) =>
        plot.id === id ? { ...plot, ...patch } : plot
      ),
    }));
  };

  const toggleLandPlotMilestone = (plotId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      landPlots: prev.landPlots.map((plot) =>
        plot.id === plotId
          ? {
              ...plot,
              milestones: plot.milestones.map((m) =>
                m.id === milestoneId ? { ...m, done: !m.done } : m
              ),
            }
          : plot
      ),
    }));
  };

  const addLandPlotMilestone = (
    plotId: string,
    title: string,
    linkedToArchitectBoard = false
  ) => {
    if (!title.trim()) return;
    setState((prev) => ({
      ...prev,
      landPlots: prev.landPlots.map((plot) =>
        plot.id === plotId
          ? {
              ...plot,
              milestones: [
                ...plot.milestones,
                {
                  id: makeId('pm'),
                  title: title.trim(),
                  done: false,
                  linkedToArchitectBoard,
                },
              ],
            }
          : plot
      ),
    }));
  };

  const deleteLandPlotMilestone = (plotId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      landPlots: prev.landPlots.map((plot) =>
        plot.id === plotId
          ? {
              ...plot,
              milestones: plot.milestones.filter((m) => m.id !== milestoneId),
            }
          : plot
      ),
    }));
  };

  const addInvestment: CadenceContextValue['addInvestment'] = (input) => {
    if (!input.name.trim()) return;
    setState((prev) => ({
      ...prev,
      investments: [
        ...prev.investments,
        {
          id: makeId('inv'),
          ...input,
          name: input.name.trim(),
        },
      ],
    }));
  };

  const updateInvestmentValue = (id: string, currentValue: number) => {
    setState((prev) => ({
      ...prev,
      investments: prev.investments.map((inv) =>
        inv.id === id ? { ...inv, currentValue: Math.max(0, currentValue) } : inv
      ),
    }));
  };

  const deleteInvestment = (id: string) => {
    setState((prev) => ({
      ...prev,
      investments: prev.investments.filter((inv) => inv.id !== id),
    }));
  };

  const addOwnedAsset: CadenceContextValue['addOwnedAsset'] = (input) => {
    if (!input.name.trim()) return;
    setState((prev) => ({
      ...prev,
      ownedAssets: [
        ...prev.ownedAssets,
        {
          id: makeId('asset'),
          ...input,
          name: input.name.trim(),
        },
      ],
    }));
  };

  const deleteOwnedAsset = (id: string) => {
    setState((prev) => ({
      ...prev,
      ownedAssets: prev.ownedAssets.filter((a) => a.id !== id),
    }));
  };

  const addAssetBuild: CadenceContextValue['addAssetBuild'] = (input) => {
    if (!input.name.trim()) return;
    setState((prev) => ({
      ...prev,
      assetPipeline: [
        ...prev.assetPipeline,
        {
          id: makeId('pipe'),
          ...input,
          name: input.name.trim(),
        },
      ],
    }));
  };

  const updateAssetBuildProgress = (id: string, progressPct: number) => {
    const clamped = Math.min(100, Math.max(0, progressPct));
    setState((prev) => ({
      ...prev,
      assetPipeline: prev.assetPipeline.map((p) =>
        p.id === id ? { ...p, progressPct: clamped } : p
      ),
    }));
  };

  const deleteAssetBuild = (id: string) => {
    setState((prev) => ({
      ...prev,
      assetPipeline: prev.assetPipeline.filter((p) => p.id !== id),
    }));
  };

  const toggleHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const nextCompleted = !h.completedToday;
        return {
          ...h,
          completedToday: nextCompleted,
          streakDays: nextCompleted
            ? h.streakDays + 1
            : Math.max(0, h.streakDays - 1),
        };
      }),
    }));
  };

  const addHabit = (title: string, cue: string) => {
    if (!title.trim()) return;
    setState((prev) => ({
      ...prev,
      habits: [
        ...prev.habits,
        {
          id: makeId('hab'),
          title: title.trim(),
          cue: cue.trim() || 'Daily',
          completedToday: false,
          streakDays: 0,
        },
      ],
    }));
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  };

  const addCommitment: CadenceContextValue['addCommitment'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      commitments: [
        ...prev.commitments,
        { id: makeId('com'), ...input, title: input.title.trim() },
      ],
    }));
  };

  const updateCommitmentStatus = (
    id: string,
    status: LifeCommitment['status']
  ) => {
    setState((prev) => ({
      ...prev,
      commitments: prev.commitments.map((c) =>
        c.id === id ? { ...c, status } : c
      ),
    }));
  };

  const deleteCommitment = (id: string) => {
    setState((prev) => ({
      ...prev,
      commitments: prev.commitments.filter((c) => c.id !== id),
    }));
  };

  const addProDeliverable: CadenceContextValue['addProDeliverable'] = (
    input
  ) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      proDeliverables: [
        ...prev.proDeliverables,
        { id: makeId('pro'), ...input, title: input.title.trim() },
      ],
    }));
  };

  const updateProDeliverable: CadenceContextValue['updateProDeliverable'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      proDeliverables: prev.proDeliverables.map((d) =>
        d.id === id ? { ...d, ...patch } : d
      ),
    }));
  };

  const deleteProDeliverable = (id: string) => {
    setState((prev) => ({
      ...prev,
      proDeliverables: prev.proDeliverables.filter((d) => d.id !== id),
    }));
  };

  const addTrip: CadenceContextValue['addTrip'] = (input) => {
    if (!input.destination.trim()) return;
    setState((prev) => ({
      ...prev,
      trips: [
        ...prev.trips,
        {
          id: makeId('trip'),
          ...input,
          destination: input.destination.trim(),
        },
      ],
    }));
  };

  const updateTrip: CadenceContextValue['updateTrip'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const contributeToTripJar: CadenceContextValue['contributeToTripJar'] = (
    tripId,
    amount,
    note
  ) => {
    if (amount <= 0) return;
    const trip = state.trips.find((t) => t.id === tripId);
    const today = new Date().toISOString().slice(0, 10);
    const txId = makeId('tx');
    setState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId ? { ...t, saved: t.saved + amount } : t
      ),
      transactions: [
        {
          id: txId,
          title: note?.trim() || `Travel Jar: ${trip?.destination ?? 'Trip'}`,
          type: 'Expense',
          bucket: 'Joint',
          category: 'Travel & Couple',
          amount,
          date: today,
          recurring: false,
        },
        ...prev.transactions,
      ],
    }));
    registerUndo(`Added ${amount} to ${trip?.destination ?? 'Travel'} jar`, () =>
      setState((prev) => ({
        ...prev,
        trips: prev.trips.map((t) =>
          t.id === tripId
            ? { ...t, saved: Math.max(0, t.saved - amount) }
            : t
        ),
        transactions: prev.transactions.filter((tx) => tx.id !== txId),
      }))
    );
  };

  const deleteTrip = (id: string) => {
    setState((prev) => ({
      ...prev,
      trips: prev.trips.filter((t) => t.id !== id),
    }));
  };

  const addWishlistItem: CadenceContextValue['addWishlistItem'] = (input) => {
    if (!input.title.trim()) return;
    const safeTarget = Math.max(1, input.targetAmount || 1);
    const safeSaved = Math.min(safeTarget, Math.max(0, input.savedAmount || 0));
    setState((prev) => ({
      ...prev,
      wishlist: [
        {
          id: makeId('wish'),
          ...input,
          title: input.title.trim(),
          targetAmount: safeTarget,
          savedAmount: safeSaved,
        },
        ...prev.wishlist,
      ],
    }));
  };

  const updateWishlistItem: CadenceContextValue['updateWishlistItem'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((w) => {
        if (w.id !== id) return w;
        const nextTarget =
          patch.targetAmount !== undefined
            ? Math.max(1, patch.targetAmount)
            : w.targetAmount;
        const rawSaved =
          patch.savedAmount !== undefined ? patch.savedAmount : w.savedAmount;
        return {
          ...w,
          ...patch,
          targetAmount: nextTarget,
          savedAmount: Math.min(nextTarget, Math.max(0, rawSaved)),
        };
      }),
    }));
  };

  const deleteWishlistItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((w) => w.id !== id),
    }));
  };

  const addSpace: CadenceContextValue['addSpace'] = (input) => {
    const id = makeId('space');
    setState((prev) => ({
      ...prev,
      spaces: [
        ...prev.spaces,
        {
          ...input,
          id,
          name: input.name.trim(),
        },
      ],
    }));
    return id;
  };

  const toggleSpaceEnabled = (spaceId: string, enabled?: boolean) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) =>
        s.id === spaceId
          ? { ...s, enabled: enabled !== undefined ? enabled : !s.enabled }
          : s
      ),
    }));
  };

  const updateSpaceStatusOptions = (
    spaceId: string,
    statusOptions: string[]
  ) => {
    const cleaned = statusOptions.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) return;
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) =>
        s.id === spaceId ? { ...s, statusOptions: cleaned } : s
      ),
    }));
  };

  const deleteSpace = (spaceId: string) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.filter((s) => s.id !== spaceId),
      spaceEntries: prev.spaceEntries.filter((e) => e.spaceId !== spaceId),
    }));
  };

  const addSpaceEntry: CadenceContextValue['addSpaceEntry'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      spaceEntries: [
        {
          id: makeId('se'),
          ...input,
          title: input.title.trim(),
        },
        ...prev.spaceEntries,
      ],
    }));
  };

  const updateSpaceEntry: CadenceContextValue['updateSpaceEntry'] = (
    entryId,
    patch
  ) => {
    const existing = state.spaceEntries.find((e) => e.id === entryId);
    const nextStatus = patch.status;
    const shouldAutoLog =
      existing &&
      existing.spaceId === 'space-home-tenants' &&
      (existing.cost ?? patch.cost ?? 0) > 0 &&
      (nextStatus === 'Paid' || nextStatus === 'Collected') &&
      existing.status !== nextStatus;

    const autoTxId = shouldAutoLog ? makeId('tx') : null;
    const autoAmount = existing?.cost ?? patch.cost ?? 0;
    const prevStatus = existing?.status;

    setState((prev) => {
      const updatedEntries = prev.spaceEntries.map((e) =>
        e.id === entryId ? { ...e, ...patch } : e
      );

      if (!shouldAutoLog || !existing || !autoTxId) {
        return { ...prev, spaceEntries: updatedEntries };
      }

      const isIncome = nextStatus === 'Collected';
      const today = new Date().toISOString().slice(0, 10);
      return {
        ...prev,
        spaceEntries: updatedEntries,
        transactions: [
          {
            id: autoTxId,
            title: `${existing.title} (${nextStatus})`,
            type: isIncome ? 'Income' : 'Expense',
            bucket: isIncome ? 'Joint' : 'Personal',
            category: 'Home & Tenants',
            amount: autoAmount,
            date: today,
            recurring: false,
          },
          ...prev.transactions,
        ],
      };
    });

    if (shouldAutoLog && existing && autoTxId) {
      registerUndo(
        `Auto-logged ${existing.title} (${nextStatus}) to 3-Wallet Money`,
        () =>
          setState((prev) => ({
            ...prev,
            spaceEntries: prev.spaceEntries.map((e) =>
              e.id === entryId ? { ...e, status: prevStatus } : e
            ),
            transactions: prev.transactions.filter((tx) => tx.id !== autoTxId),
          }))
      );
    }
  };

  const toggleSpaceChecklistItem = (entryId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      spaceEntries: prev.spaceEntries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              checklist: (e.checklist ?? []).map((c) =>
                c.id === itemId ? { ...c, done: !c.done } : c
              ),
            }
          : e
      ),
    }));
  };

  const deleteSpaceEntry = (entryId: string) => {
    setState((prev) => ({
      ...prev,
      spaceEntries: prev.spaceEntries.filter((e) => e.id !== entryId),
    }));
  };

  const setGeminiApiKey = (key: string) => {
    const cleaned = key.trim() || undefined;
    try {
      if (cleaned) localStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch {
      // Ignore storage errors
    }
    setState((prev) => ({ ...prev, geminiApiKey: cleaned }));
  };

  const queueCalendarSyncOp = (
    op: Omit<
      NonNullable<CadenceState['pendingCalendarSyncQueue']>[number],
      'id' | 'updatedAt' | 'attempts'
    >
  ) => {
    setState((prev) => {
      const existing = prev.pendingCalendarSyncQueue ?? [];
      const filtered = existing.filter(
        (item) =>
          !(
            (op.reminderId && item.reminderId === op.reminderId) ||
            (op.googleEventId && item.googleEventId === op.googleEventId)
          )
      );
      return {
        ...prev,
        pendingCalendarSyncQueue: [
          ...filtered,
          {
            ...op,
            id: makeId('csync'),
            updatedAt: new Date().toISOString(),
            attempts: 0,
          },
        ].slice(-100),
      };
    });
  };

  const handleGoogleSyncFailure = (
    err: unknown,
    fallbackOp?: Omit<
      NonNullable<CadenceState['pendingCalendarSyncQueue']>[number],
      'id' | 'updatedAt' | 'attempts'
    >
  ) => {
    if (err instanceof GoogleCalendarApiError && err.status === 401) {
      setCalendarNeedsReconnect(true);
    }
    if (fallbackOp) {
      queueCalendarSyncOp(fallbackOp);
    }
  };

  const syncReminderToGoogleAsync = (reminder: CalendarReminder) => {
    const cfg = latestStateRef.current.googleCalendarConfig;
    const targetCalId = getTargetCalendarIdForZone(reminder.zone, cfg);
    if (!googleAccessToken) {
      if (cfg?.oauthRefreshToken || cfg?.clientId) {
        queueCalendarSyncOp({
          kind: 'upsert',
          reminderId: reminder.id,
          googleEventId: reminder.googleEventId,
          calendarId: targetCalId,
          reminder,
        });
      }
      return;
    }
    if (cfg?.autoPushWithNotification === false || reminder.notifyMethod === 'none') {
      return;
    }
    void pushEventToGoogleCalendar({
      accessToken: googleAccessToken,
      calendarId: targetCalId,
      reminder,
    })
      .then((res) => {
        const syncedAt = new Date().toISOString();
        setCalendarNeedsReconnect(false);
        setState((prev) => ({
          ...prev,
          calendarReminders: prev.calendarReminders.map((r) =>
            r.id === reminder.id
              ? {
                  ...r,
                  syncedToGoogle: true,
                  googleEventId: res.googleEventId,
                  googleCalendarId: res.calendarId,
                  googleEtag: res.googleEtag,
                  googleUpdatedAt: res.googleUpdatedAt,
                  lastSyncedAt: syncedAt,
                }
              : r
          ),
          tasks: prev.tasks.map((t) =>
            t.scheduledEventId === reminder.id
              ? {
                  ...t,
                  googleEventId: res.googleEventId,
                  googleCalendarId: res.calendarId,
                  googleEtag: res.googleEtag,
                  googleUpdatedAt: res.googleUpdatedAt,
                  lastSyncedAt: syncedAt,
                }
              : t
          ),
        }));
      })
      .catch((err) => {
        handleGoogleSyncFailure(err, {
          kind: 'upsert',
          reminderId: reminder.id,
          googleEventId: reminder.googleEventId,
          calendarId: targetCalId,
          reminder,
        });
      });
  };

  const addCalendarReminder: CadenceContextValue['addCalendarReminder'] = (
    input
  ) => {
    if (!input.title.trim()) return '';
    const id = makeId('cal');
    const resolvedZone = input.zone ?? reminderCategoryToZone(input.category);
    const targetCalId = getTargetCalendarIdForZone(
      resolvedZone,
      latestStateRef.current.googleCalendarConfig
    );
    const newItem: CalendarReminder = {
      id,
      ...input,
      zone: resolvedZone,
      googleCalendarId: input.googleCalendarId ?? targetCalId,
      title: input.title.trim(),
    };
    setState((prev) => ({
      ...prev,
      calendarReminders: [...prev.calendarReminders, newItem],
    }));
    syncReminderToGoogleAsync(newItem);
    return id;
  };

  const updateGoogleCalendarConfig = (patch: Partial<GoogleCalendarConfig>) => {
    setState((prev) => ({
      ...prev,
      googleCalendarConfig: {
        calendarId: 'primary',
        autoPushWithNotification: true,
        defaultNotifyMinutes: 15,
        defaultNotifyMethod: 'popup',
        ...(prev.googleCalendarConfig ?? {}),
        ...patch,
      },
    }));
  };

  const mergeFetchedEvents = (
    fetched: FetchedGoogleCalendarItem[],
    sourceLabel: string,
    deletedGoogleIds: string[] = [],
    nextSyncTokenByCal?: Record<string, string>
  ): { imported: number; updated: number; deleted: number } => {
    let imported = 0;
    let updated = 0;
    let deleted = 0;
    let conflictFoundTitle: string | null = null;
    const deletedSet = new Set(deletedGoogleIds);

    setState((prev) => {
      let nextList = [...prev.calendarReminders];
      let nextTasks = [...prev.tasks];

      // 1. Handle remote Google Calendar deletions cleanly
      if (deletedSet.size > 0) {
        const removedLocalIds = new Set(
          nextList
            .filter((r) => r.googleEventId && deletedSet.has(r.googleEventId))
            .map((r) => r.id)
        );
        if (removedLocalIds.size > 0) {
          deleted = removedLocalIds.size;
          nextList = nextList.filter((r) => !removedLocalIds.has(r.id));
          nextTasks = nextTasks.map((t) =>
            t.scheduledEventId && removedLocalIds.has(t.scheduledEventId)
              ? {
                  ...t,
                  scheduledEventId: undefined,
                  scheduledSlot: undefined,
                  googleEventId: undefined,
                  googleEtag: undefined,
                }
              : t
          );
        }
      }

      // 2. Apply creates/updates with etag loop prevention & timestamp conflict resolution
      for (const item of fetched) {
        const matchIdx = nextList.findIndex(
          (existing) =>
            (item.veeosId && existing.id === item.veeosId) ||
            (item.googleEventId && existing.googleEventId === item.googleEventId) ||
            (existing.title.toLowerCase() === item.title.toLowerCase() &&
              existing.date === item.date &&
              existing.time === item.time)
        );
        if (matchIdx >= 0) {
          const existing = nextList[matchIdx];
          // Ignore echo from our own outbound API write when etag matches
          if (
            item.isLifeWorkOsEcho &&
            item.googleEtag &&
            existing.googleEtag === item.googleEtag
          ) {
            continue;
          }
          // Conflict check: if local had pending unsynced edits AND remote was edited more recently
          if (
            !existing.syncedToGoogle &&
            existing.lastSyncedAt &&
            item.googleUpdatedAt &&
            Date.parse(item.googleUpdatedAt) > Date.parse(existing.lastSyncedAt)
          ) {
            conflictFoundTitle = item.title;
          }
          const mergedReminder: CalendarReminder = {
            ...existing,
            ...item,
            id: existing.id,
            zone: existing.zone ?? item.zone,
            projectTag: existing.projectTag ?? item.projectTag,
            category: existing.category ?? item.category,
          };
          nextList[matchIdx] = mergedReminder;
          updated += 1;

          // Propagate Google Calendar drag/reschedule/rename back into linked Task
          nextTasks = nextTasks.map((t) =>
            t.scheduledEventId === existing.id ||
            (item.googleEventId && t.googleEventId === item.googleEventId)
              ? {
                  ...t,
                  title: item.isLifeWorkOsEcho ? t.title : mergedReminder.title,
                  dueDate: mergedReminder.date,
                  googleEventId: mergedReminder.googleEventId,
                  googleCalendarId: mergedReminder.googleCalendarId,
                  googleEtag: mergedReminder.googleEtag,
                  googleUpdatedAt: mergedReminder.googleUpdatedAt,
                  lastSyncedAt: mergedReminder.lastSyncedAt,
                  scheduledSlot: {
                    date: mergedReminder.date,
                    time: mergedReminder.time,
                    endTime:
                      mergedReminder.endTime ??
                      t.scheduledSlot?.endTime ??
                      mergedReminder.time,
                  },
                }
              : t
          );
        } else {
          const cleanItem: FetchedGoogleCalendarItem = { ...item };
          delete cleanItem.isLifeWorkOsEcho;
          delete cleanItem.veeosId;
          nextList.push({ id: makeId('cal'), ...cleanItem });
          imported += 1;
        }
      }

      const nowTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const prevSyncMap = prev.googleCalendarConfig?.syncTokensByCalendar ?? {};
      const mergedSyncMap = nextSyncTokenByCal
        ? { ...prevSyncMap, ...nextSyncTokenByCal }
        : prevSyncMap;
      const primaryToken =
        mergedSyncMap[prev.googleCalendarConfig?.calendarId || 'primary'] ??
        prev.googleCalendarConfig?.syncToken;

      return {
        ...prev,
        calendarReminders: nextList,
        tasks: nextTasks,
        googleCalendarConfig: {
          calendarId: 'primary',
          autoPushWithNotification: true,
          defaultNotifyMinutes: 15,
          defaultNotifyMethod: 'popup',
          ...(prev.googleCalendarConfig ?? {}),
          syncToken: primaryToken,
          syncTokensByCalendar: mergedSyncMap,
          lastFetchedAt: new Date().toISOString(),
        },
        integrations: prev.integrations.map((intg) =>
          intg.id === 'int-gcal'
            ? {
                ...intg,
                status: 'Connected',
                lastSyncedAt: `${sourceLabel} · ${nowTime}`,
              }
            : intg
        ),
      };
    });

    if (conflictFoundTitle) {
      registerUndo(
        `Calendar sync resolved conflict on "${conflictFoundTitle}" (latest edit kept)`,
        () => {}
      );
    }

    return { imported, updated, deleted };
  };

  const connectGoogleCalendarOAuth = async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const cfg = state.googleCalendarConfig;
    const clientId = cfg?.clientId?.trim() ?? '';
    const proxyUrl = cfg?.oauthProxyUrl?.trim() ?? '';
    try {
      if (proxyUrl) {
        if (cfg?.oauthRefreshToken) {
          try {
            const refreshed = await refreshGoogleAccessTokenViaProxy(
              proxyUrl,
              cfg.oauthRefreshToken
            );
            setGoogleAccessToken(refreshed.accessToken, refreshed.expiresInSec);
            syncIntegration('int-gcal', 'Google OAuth Connected (Permanent)');
            void syncLocalFilesToDrive(refreshed.accessToken);
            return { ok: true };
          } catch {
            // Fall through to one-time consent code flow if refresh token was revoked
          }
        }
        const code = await requestGoogleAuthCode(clientId, GOOGLE_OAUTH_SCOPES);
        const exchanged = await exchangeGoogleAuthCodeViaProxy(proxyUrl, code);
        if (exchanged.refreshToken) {
          updateGoogleCalendarConfig({
            oauthRefreshToken: exchanged.refreshToken,
          });
        }
        setGoogleAccessToken(exchanged.accessToken, exchanged.expiresInSec);
        syncIntegration('int-gcal', 'Google OAuth Connected (Permanent)');
        void syncLocalFilesToDrive(exchanged.accessToken);
        void flushPendingCalendarSync();
        return { ok: true };
      }

      const res = await requestGoogleAccessToken(clientId);
      setGoogleAccessToken(res.accessToken, res.expiresInSec);
      syncIntegration('int-gcal', 'Google OAuth Connected');
      void syncLocalFilesToDrive(res.accessToken);
      void flushPendingCalendarSync();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Google sign-in failed.',
      };
    }
  };

  const flushPendingCalendarSync = async (): Promise<{
    ok: boolean;
    flushed: number;
  }> => {
    if (!googleAccessToken) return { ok: false, flushed: 0 };
    const queue = latestStateRef.current.pendingCalendarSyncQueue ?? [];
    if (queue.length === 0) return { ok: true, flushed: 0 };
    let flushed = 0;
    const doneIds = new Set<string>();
    for (const op of queue) {
      try {
        if (op.kind === 'delete' && op.googleEventId) {
          await deleteEventFromGoogleCalendar({
            accessToken: googleAccessToken,
            calendarId: op.calendarId,
            googleEventId: op.googleEventId,
          });
          doneIds.add(op.id);
          flushed += 1;
        } else if (op.kind === 'upsert' && op.reminder) {
          const liveReminder =
            latestStateRef.current.calendarReminders.find(
              (r) => r.id === op.reminderId
            ) ?? op.reminder;
          const res = await pushEventToGoogleCalendar({
            accessToken: googleAccessToken,
            calendarId: op.calendarId,
            reminder: liveReminder,
          });
          const syncedAt = new Date().toISOString();
          setState((prev) => ({
            ...prev,
            calendarReminders: prev.calendarReminders.map((r) =>
              r.id === liveReminder.id
                ? {
                    ...r,
                    syncedToGoogle: true,
                    googleEventId: res.googleEventId,
                    googleCalendarId: res.calendarId,
                    googleEtag: res.googleEtag,
                    googleUpdatedAt: res.googleUpdatedAt,
                    lastSyncedAt: syncedAt,
                  }
                : r
            ),
          }));
          doneIds.add(op.id);
          flushed += 1;
        } else {
          doneIds.add(op.id);
        }
      } catch (err) {
        if (err instanceof GoogleCalendarApiError && err.status === 401) {
          setCalendarNeedsReconnect(true);
          break;
        }
      }
    }
    if (doneIds.size > 0) {
      setState((prev) => ({
        ...prev,
        pendingCalendarSyncQueue: (prev.pendingCalendarSyncQueue ?? []).filter(
          (item) => !doneIds.has(item.id)
        ),
      }));
    }
    return { ok: true, flushed };
  };

  const registerCalendarPushWatch = async (
    webhookUrl: string
  ): Promise<{ ok: boolean; resourceId?: string; error?: string }> => {
    if (!googleAccessToken) {
      return { ok: false, error: 'Connect Google Calendar first.' };
    }
    const cleanUrl = webhookUrl.trim();
    if (!cleanUrl.startsWith('https://')) {
      return {
        ok: false,
        error: 'Google Calendar push notifications require an HTTPS webhook URL.',
      };
    }
    try {
      const channelId = makeId('veeos-watch');
      const calId = state.googleCalendarConfig?.calendarId || 'primary';
      const res = await registerGoogleCalendarWatch({
        accessToken: googleAccessToken,
        calendarId: calId,
        webhookUrl: cleanUrl,
        channelId,
      });
      updateGoogleCalendarConfig({
        webhookUrl: cleanUrl,
        watchChannelId: channelId,
        watchResourceId: res.resourceId,
        watchExpiration: res.expiration,
      });
      return { ok: true, resourceId: res.resourceId };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Watch registration failed.',
      };
    }
  };

  const fetchGoogleCalendarNow: CadenceContextValue['fetchGoogleCalendarNow'] =
    async (opts) => {
      const cfg = latestStateRef.current.googleCalendarConfig;
      if (googleAccessToken) {
        try {
          await flushPendingCalendarSync();
          const primaryCal = (cfg?.calendarId || 'primary').trim() || 'primary';
          const mappedCals = Object.values(cfg?.workspaceCalendarMap ?? {}).filter(
            (v): v is string => Boolean(v && v.trim())
          );
          const uniqueCals = Array.from(new Set([primaryCal, ...mappedCals]));
          const allEvents: FetchedGoogleCalendarItem[] = [];
          const allDeleted: string[] = [];
          const nextTokens: Record<string, string> = {};

          for (const calId of uniqueCals) {
            const existingSyncToken =
              cfg?.syncTokensByCalendar?.[calId] ??
              (calId === primaryCal ? cfg?.syncToken : undefined);
            const res = await fetchGoogleCalendarEventsIncremental({
              accessToken: googleAccessToken,
              calendarId: calId,
              syncToken: opts?.timeMinIso ? undefined : existingSyncToken,
              timeMinIso: opts?.timeMinIso,
              timeMaxIso: opts?.timeMaxIso,
            });
            allEvents.push(...res.events);
            allDeleted.push(...res.deletedGoogleIds);
            if (res.nextSyncToken) {
              nextTokens[calId] = res.nextSyncToken;
            }
          }

          setCalendarNeedsReconnect(false);
          const counts = mergeFetchedEvents(
            allEvents,
            'Synced Google Calendar',
            allDeleted,
            nextTokens
          );
          return { ok: true, imported: counts.imported, updated: counts.updated };
        } catch (err) {
          if (err instanceof GoogleCalendarApiError && err.status === 401) {
            setCalendarNeedsReconnect(true);
          }
          return {
            ok: false,
            imported: 0,
            updated: 0,
            error: err instanceof Error ? err.message : 'Fetch failed.',
          };
        }
      }

      if (cfg?.icsFeedUrl?.trim()) {
        try {
          const items = await fetchIcsFromUrl(cfg.icsFeedUrl);
          const counts = mergeFetchedEvents(items, 'Fetched iCal Feed');
          return { ok: true, ...counts };
        } catch (err) {
          return {
            ok: false,
            imported: 0,
            updated: 0,
            error:
              err instanceof Error
                ? `${err.message} (If blocked by browser CORS, sign in with Google OAuth or upload the .ics file.)`
                : 'Could not fetch iCal feed.',
          };
        }
      }

      return {
        ok: false,
        imported: 0,
        updated: 0,
        error:
          'Connect with Google OAuth or paste your iCal (.ics) feed / file first.',
      };
    };

  const importIcsEventsText = (icsText: string): { imported: number } => {
    const parsed = parseIcsEvents(icsText);
    const { imported, updated } = mergeFetchedEvents(parsed, 'Imported .ics');
    return { imported: imported + updated };
  };

  const pushReminderToGoogle = async (
    reminderId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!googleAccessToken) {
      return {
        ok: false,
        error: 'Connect Google Calendar first to send live events & notifications.',
      };
    }
    const target = state.calendarReminders.find((r) => r.id === reminderId);
    if (!target) return { ok: false, error: 'Event not found.' };
    try {
      const { googleEventId } = await pushEventToGoogleCalendar({
        accessToken: googleAccessToken,
        calendarId: state.googleCalendarConfig?.calendarId || 'primary',
        reminder: target,
      });
      setState((prev) => ({
        ...prev,
        calendarReminders: prev.calendarReminders.map((r) =>
          r.id === reminderId
            ? { ...r, syncedToGoogle: true, googleEventId }
            : r
        ),
      }));
      syncIntegration('int-gcal', 'Sent Notification to Google');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Failed to push event to Google.',
      };
    }
  };

  const syncAllPendingNotificationsToGoogle = async (): Promise<{
    ok: boolean;
    pushed: number;
    error?: string;
  }> => {
    if (!googleAccessToken) {
      return {
        ok: false,
        pushed: 0,
        error: 'Connect Google Calendar with OAuth or an Access Token first.',
      };
    }
    const pending = state.calendarReminders.filter(
      (r) => !r.syncedToGoogle || !r.googleEventId
    );
    let pushed = 0;
    const calId = state.googleCalendarConfig?.calendarId || 'primary';
    const updatedMap = new Map<string, string>();
    try {
      for (const r of pending) {
        const res = await pushEventToGoogleCalendar({
          accessToken: googleAccessToken,
          calendarId: calId,
          reminder: r,
        });
        updatedMap.set(r.id, res.googleEventId);
        pushed += 1;
      }
      if (updatedMap.size > 0) {
        setState((prev) => ({
          ...prev,
          calendarReminders: prev.calendarReminders.map((r) => {
            const gId = updatedMap.get(r.id);
            return gId ? { ...r, syncedToGoogle: true, googleEventId: gId } : r;
          }),
        }));
      }
      syncIntegration('int-gcal', `Pushed ${pushed} event(s)`);
      return { ok: true, pushed };
    } catch (err) {
      return {
        ok: false,
        pushed,
        error: err instanceof Error ? err.message : 'Sync interrupted.',
      };
    }
  };

  const aiScheduleWithConflictCheck: CadenceContextValue['aiScheduleWithConflictCheck'] = (
    input,
    options
  ) => {
    const startMins = (() => {
      const [h, m] = (input.time || '09:00').split(':').map(Number);
      return (h || 9) * 60 + (m || 0);
    })();
    const endMins = (() => {
      if (!input.endTime) return startMins + 60;
      const [h, m] = input.endTime.split(':').map(Number);
      return (h || 10) * 60 + (m || 0);
    })();
    const duration = Math.max(15, endMins - startMins);
    const bufferMinutes = options?.bufferMinutes ?? 10;
    const conflictReport = checkScheduleConflictsAndBuffers(
      input.date,
      input.time,
      duration,
      state.calendarReminders,
      bufferMinutes
    );

    const useSlot =
      options?.autoShiftOnConflict && conflictReport.hasConflict && conflictReport.suggestedNextSlot
        ? conflictReport.suggestedNextSlot
        : {
            date: input.date,
            time: input.time,
            endTime:
              input.endTime ||
              `${String(Math.floor((startMins + duration) / 60)).padStart(2, '0')}:${String((startMins + duration) % 60).padStart(2, '0')}`,
          };

    const id = addCalendarReminder({
      ...input,
      date: useSlot.date,
      time: useSlot.time,
      endTime: useSlot.endTime,
      durationMins: duration,
      status: input.status ?? 'Scheduled',
      zone: input.zone ?? reminderCategoryToZone(input.category),
    });

    return {
      id,
      conflictReport,
      scheduledTime: useSlot.time,
      scheduledEndTime: useSlot.endTime,
    };
  };

  const scheduleTaskToSlot: CadenceContextValue['scheduleTaskToSlot'] = (
    taskId,
    date,
    time,
    endTime
  ) => {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    const proj = state.projects.find((p) => p.id === task.projectId);
    const trueZone = task.zone ?? (proj ? resolveProjectZone(proj) : state.activeZone);
    const trueProjectTag =
      task.projectTag ??
      proj?.projectTag ??
      (proj && trueZone === 'Projects' ? proj.name : undefined);
    const trueEnergy = resolveTaskEnergyRequired(task);

    const sched = aiScheduleWithConflictCheck(
      {
        title: task.title,
        date,
        time,
        endTime,
        category: zoneToDefaultReminderCategory(trueZone),
        zone: trueZone,
        projectTag: trueProjectTag,
        energyRequired: trueEnergy,
        durationMins: resolveTaskDurationMins(task),
        status: 'Scheduled',
        syncedToGoogle: false,
      },
      { autoShiftOnConflict: true, bufferMinutes: 10 }
    );

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              scheduledEventId: sched.id,
              scheduledSlot: {
                date,
                time: sched.scheduledTime,
                endTime: sched.scheduledEndTime,
              },
            }
          : t
      ),
    }));

    return {
      eventId: sched.id,
      conflictReport: sched.conflictReport,
      scheduledTime: sched.scheduledTime,
      scheduledEndTime: sched.scheduledEndTime,
    };
  };

  const shiftOnWorkOverrun = (overrunMinutes = 45): WorkOverrunShiftPlan => {
    const plan = planWorkOverrunShift(overrunMinutes, state);
    if (plan.impactedEvents.length === 0 && plan.impactedTasks.length === 0) {
      return plan;
    }

    const prevReminders = state.calendarReminders;
    const prevTasks = state.tasks;
    const shiftEventMap = new Map(
      plan.impactedEvents.map((e) => [e.reminder.id, e])
    );
    const deferTaskIds = new Set(plan.impactedTasks.map((t) => t.id));

    setState((prev) => ({
      ...prev,
      burnout: {
        ...prev.burnout,
        runningLateReminderBackup: prev.burnout.runningLateReminderBackup ??
          Object.fromEntries(
            plan.impactedEvents.map((e) => [
              e.reminder.id,
              { time: e.reminder.time, endTime: e.reminder.endTime },
            ])
          ),
      },
      calendarReminders: prev.calendarReminders.map((r) => {
        const hit = shiftEventMap.get(r.id);
        return hit ? { ...r, time: hit.newStart, endTime: hit.newEnd } : r;
      }),
      tasks: prev.tasks.map((t) =>
        deferTaskIds.has(t.id)
          ? {
              ...t,
              deferredToSunday: true,
              snoozeCount: (t.snoozeCount ?? 0) + 1,
              lastSnoozedAt: new Date().toISOString(),
            }
          : t
      ),
    }));

    registerUndo(
      `Shifted ${plan.impactedEvents.length} block(s) & ${plan.impactedTasks.length} task(s)`,
      () =>
        setState((prev) => ({
          ...prev,
          calendarReminders: prevReminders,
          tasks: prevTasks,
        }))
    );

    return plan;
  };

  // Background browser notification watcher for upcoming reminders (Zone Privacy Enforced)
  useEffect(() => {
    if (!state.googleCalendarConfig?.browserNotificationsEnabled) return;
    const checkDue = () => {
      const now = Date.now();
      for (const r of state.calendarReminders) {
        if (r.notifyMethod === 'none' || !r.date || !r.time) continue;
        const [y, m, d] = r.date.split('-').map(Number);
        const [hh, mm] = r.time.split(':').map(Number);
        const eventMs = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0).getTime();
        const leadMin = r.notifyMinutesBefore ?? 15;
        const notifyMs = eventMs - leadMin * 60_000;
        const key = `${r.id}-${r.date}-${r.time}-${leadMin}-${state.activeZone}`;
        if (
          now >= notifyMs &&
          now <= eventMs + 120_000 &&
          !notifiedRemindersRef.current.has(key)
        ) {
          notifiedRemindersRef.current.add(key);
          const payload = getZoneAwareNotificationContent(
            r,
            state.activeZone,
            state.partnerMode
          );
          sendBrowserNotification(payload.title, payload.body);
        }
      }
    };
    checkDue();
    const id = window.setInterval(checkDue, 30_000);
    return () => window.clearInterval(id);
  }, [
    state.calendarReminders,
    state.googleCalendarConfig?.browserNotificationsEnabled,
    state.activeZone,
    state.partnerMode,
  ]);

  const fetchGcalRef = useRef(fetchGoogleCalendarNow);
  fetchGcalRef.current = fetchGoogleCalendarNow;

  // Incremental Google Calendar two-way sync on window focus / online / 60s cadence
  useEffect(() => {
    if (!googleAccessToken) return;
    const runIncrementalSync = (force = false) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastFocusSyncMsRef.current < 20_000) return;
      lastFocusSyncMsRef.current = now;
      void fetchGcalRef.current();
    };
    const onFocus = () => runIncrementalSync(false);
    const onOnline = () => runIncrementalSync(true);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(() => runIncrementalSync(true), 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.clearInterval(timer);
    };
  }, [googleAccessToken]);

  const updateCalendarReminder: CadenceContextValue['updateCalendarReminder'] = (
    id,
    patch
  ) => {
    let updatedReminderSnapshot: CalendarReminder | undefined;
    setState((prev) => {
      let updatedReminder: CalendarReminder | undefined;
      const nextReminders = prev.calendarReminders.map((r) => {
        if (r.id !== id) return r;
        updatedReminder = { ...r, ...patch, syncedToGoogle: false };
        updatedReminderSnapshot = updatedReminder;
        return updatedReminder;
      });
      const nextTasks =
        updatedReminder &&
        (patch.date !== undefined ||
          patch.time !== undefined ||
          patch.endTime !== undefined ||
          patch.title !== undefined)
          ? prev.tasks.map((t) =>
              t.scheduledEventId === id
                ? {
                    ...t,
                    ...(patch.title !== undefined ? { title: updatedReminder!.title } : {}),
                    dueDate: updatedReminder!.date,
                    scheduledSlot: {
                      date: updatedReminder!.date,
                      time: updatedReminder!.time,
                      endTime:
                        updatedReminder!.endTime ??
                        t.scheduledSlot?.endTime ??
                        updatedReminder!.time,
                    },
                  }
                : t
            )
          : prev.tasks;
      return {
        ...prev,
        calendarReminders: nextReminders,
        tasks: nextTasks,
      };
    });

    const resolvedUpdated =
      updatedReminderSnapshot ??
      latestStateRef.current.calendarReminders.find((r) => r.id === id);
    if (resolvedUpdated) {
      syncReminderToGoogleAsync(resolvedUpdated);
    }
  };

  const toggleReminderGoogleSync = (id: string) => {
    setState((prev) => ({
      ...prev,
      calendarReminders: prev.calendarReminders.map((r) =>
        r.id === id ? { ...r, syncedToGoogle: !r.syncedToGoogle } : r
      ),
    }));
  };

  const deleteCalendarReminder = (id: string) => {
    const existing = latestStateRef.current.calendarReminders.find((r) => r.id === id);
    const gId = existing?.googleEventId;
    const cfg = latestStateRef.current.googleCalendarConfig;
    const calId =
      existing?.googleCalendarId ??
      getTargetCalendarIdForZone(existing?.zone, cfg);

    setState((prev) => ({
      ...prev,
      calendarReminders: prev.calendarReminders.filter((r) => r.id !== id),
      tasks: prev.tasks.map((t) =>
        t.scheduledEventId === id
          ? {
              ...t,
              scheduledEventId: undefined,
              scheduledSlot: undefined,
              googleEventId: undefined,
            }
          : t
      ),
    }));

    if (gId) {
      if (!googleAccessToken) {
        if (cfg?.oauthRefreshToken || cfg?.clientId) {
          queueCalendarSyncOp({
            kind: 'delete',
            reminderId: id,
            googleEventId: gId,
            calendarId: calId,
          });
        }
        return;
      }
      void deleteEventFromGoogleCalendar({
        accessToken: googleAccessToken,
        calendarId: calId,
        googleEventId: gId,
      }).catch((err) => {
        handleGoogleSyncFailure(err, {
          kind: 'delete',
          reminderId: id,
          googleEventId: gId,
          calendarId: calId,
        });
      });
    }
  };

  const syncIntegration = (id: string, accountLabel?: string) => {
    const stamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((intg) =>
        intg.id === id
          ? {
              ...intg,
              status: 'Connected',
              lastSyncedAt: `Today, ${stamp}`,
              accountLabel: accountLabel ?? intg.accountLabel ?? 'Connected',
            }
          : intg
      ),
    }));
  };

  const disconnectIntegration = (id: string) => {
    setState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((intg) =>
        intg.id === id
          ? { ...intg, status: 'Needs Setup', lastSyncedAt: undefined }
          : intg
      ),
    }));
  };

  const importGrowwHoldings: CadenceContextValue['importGrowwHoldings'] = (
    rows
  ) => {
    if (rows.length === 0) return;
    setState((prev) => {
      const existingNames = new Set(
        prev.investments.map((i) => i.name.toLowerCase())
      );
      const newItems = rows
        .filter((r) => !existingNames.has(r.name.toLowerCase()))
        .map((r) => ({
          id: makeId('inv'),
          name: r.name,
          assetClass: r.assetClass,
          investedAmount: r.investedAmount,
          currentValue: r.currentValue,
          notes: r.notes ?? 'Synced from Groww',
        }));

      const updatedExisting = prev.investments.map((inv) => {
        const match = rows.find(
          (r) => r.name.toLowerCase() === inv.name.toLowerCase()
        );
        return match
          ? {
              ...inv,
              investedAmount: match.investedAmount,
              currentValue: match.currentValue,
            }
          : inv;
      });

      return {
        ...prev,
        investments: [...updatedExisting, ...newItems],
      };
    });
  };

  const updateEnergyCheckIn = (patch: Partial<EnergyCheckIn>) => {
    setState((prev) => ({
      ...prev,
      energyCheckIn: {
        ...prev.energyCheckIn,
        ...patch,
        updatedDate: new Date().toISOString().slice(0, 10),
      },
    }));
  };

  const addBill: CadenceContextValue['addBill'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      bills: [
        ...prev.bills,
        { id: makeId('bill'), ...input, title: input.title.trim() },
      ],
    }));
  };

  const toggleBillPaid = (id: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) =>
        b.id === id ? { ...b, paidThisMonth: !b.paidThisMonth } : b
      ),
    }));
  };

  const deleteBill = (id: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.filter((b) => b.id !== id),
    }));
  };

  const setVaultPin = (pin: string, pinHash?: string) => {
    if (!/^\d{4}$/.test(pin)) return;
    setState((prev) => ({
      ...prev,
      vaultPin: pinHash ? '' : pin,
      vaultPinHash: pinHash ?? prev.vaultPinHash,
    }));
  };

  const setEncryptedVaultData = (
    payload: EncryptedVaultPayload,
    pinHash?: string
  ) => {
    setState((prev) => ({
      ...prev,
      encryptedVaultCredentials: payload,
      vaultPinHash: pinHash ?? prev.vaultPinHash,
      vaultCredentials: [],
    }));
  };

  const addVaultCredential: CadenceContextValue['addVaultCredential'] = (
    input
  ) => {
    if (!input.service.trim() || !input.username.trim()) return;
    setState((prev) => ({
      ...prev,
      vaultCredentials: [
        {
          id: makeId('cred'),
          ...input,
          service: input.service.trim(),
          updatedAt: new Date().toISOString().slice(0, 10),
        },
        ...prev.vaultCredentials,
      ],
    }));
  };

  const deleteVaultCredential = (id: string) => {
    setState((prev) => ({
      ...prev,
      vaultCredentials: prev.vaultCredentials.filter((c) => c.id !== id),
    }));
  };

  const addVaultDoc: CadenceContextValue['addVaultDoc'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      vaultDocs: [
        {
          id: makeId('doc'),
          ...input,
          title: input.title.trim(),
          uploadedAt:
            input.uploadedAt ?? new Date().toISOString().slice(0, 10),
        },
        ...prev.vaultDocs,
      ],
    }));
  };

  const updateVaultDoc: CadenceContextValue['updateVaultDoc'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      vaultDocs: prev.vaultDocs.map((d) =>
        d.id === id ? { ...d, ...patch } : d
      ),
    }));
  };

  const deleteVaultDoc = (id: string) => {
    const doc = state.vaultDocs.find((d) => d.id === id);
    if (doc?.fileStorageId) {
      void deleteVaultFile(doc.fileStorageId).catch(() => {});
      void deleteFileFromSupabaseCloud(user?.id, doc.fileStorageId).catch(() => {});
    }
    if (doc?.driveFileId && googleAccessToken) {
      void deleteFileFromDrive(googleAccessToken, doc.driveFileId).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      vaultDocs: prev.vaultDocs.filter((d) => d.id !== id),
    }));
  };

  const saveAndSyncFile: CadenceContextValue['saveAndSyncFile'] = async (
    record
  ) => {
    const DRIVE_LARGE_FILE_THRESHOLD_BYTES = 100 * 1024; // 100 KB
    const optimized = await optimizeFileRecord(record);
    await saveVaultFile(optimized).catch(() => {});

    const isLargeFile =
      (optimized.sizeBytes || 0) > DRIVE_LARGE_FILE_THRESHOLD_BYTES ||
      optimized.dataUrl.length > 136_000;
    const autoSyncEnabled = state.googleCalendarConfig?.driveAutoSync !== false;

    // Large files (> 100 KB) go straight to linked Google Drive to keep Supabase fast & lean
    if (isLargeFile && googleAccessToken && autoSyncEnabled) {
      try {
        const uploaded = await uploadFileToDrive({
          accessToken: googleAccessToken,
          fileName: optimized.fileName,
          mimeType: optimized.fileType || 'application/octet-stream',
          dataUrl: optimized.dataUrl,
          folderId: state.googleCalendarConfig?.driveFolderId,
        });
        if (
          uploaded.folderId &&
          uploaded.folderId !== state.googleCalendarConfig?.driveFolderId
        ) {
          updateGoogleCalendarConfig({ driveFolderId: uploaded.folderId });
        }
        return {
          driveFileId: uploaded.driveFileId,
          driveWebViewLink: uploaded.driveWebViewLink,
          cloudSynced: false,
          inlineDataUrl: undefined,
          sizeBytes: optimized.sizeBytes,
          fileType: optimized.fileType,
        };
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Google Drive upload failed';
        if (/(invalid credentials|401|insufficient|unauthorized|scope)/i.test(errMsg)) {
          setGoogleAccessToken(null);
        }
        const fallbackRes = await uploadFileToSupabaseCloud(user?.id, optimized);
        return {
          driveError: errMsg,
          cloudSynced: fallbackRes.cloudSynced,
          inlineDataUrl: fallbackRes.inlineDataUrl,
          sizeBytes: optimized.sizeBytes,
          fileType: optimized.fileType,
        };
      }
    }

    // Small files (<= 100 KB) sync directly to Supabase; fallback if Drive isn't linked
    const cloudRes = await uploadFileToSupabaseCloud(user?.id, optimized);

    if (!googleAccessToken || !autoSyncEnabled) {
      return {
        cloudSynced: cloudRes.cloudSynced,
        inlineDataUrl: cloudRes.inlineDataUrl,
        sizeBytes: optimized.sizeBytes,
        fileType: optimized.fileType,
        ...(isLargeFile
          ? { driveError: 'Connect Google Drive to store files over 100 KB on Drive' }
          : {}),
      };
    }

    try {
      const uploaded = await uploadFileToDrive({
        accessToken: googleAccessToken,
        fileName: optimized.fileName,
        mimeType: optimized.fileType || 'application/octet-stream',
        dataUrl: optimized.dataUrl,
        folderId: state.googleCalendarConfig?.driveFolderId,
      });
      if (
        uploaded.folderId &&
        uploaded.folderId !== state.googleCalendarConfig?.driveFolderId
      ) {
        updateGoogleCalendarConfig({ driveFolderId: uploaded.folderId });
      }
      return {
        driveFileId: uploaded.driveFileId,
        driveWebViewLink: uploaded.driveWebViewLink,
        cloudSynced: cloudRes.cloudSynced,
        inlineDataUrl: cloudRes.cloudSynced ? undefined : cloudRes.inlineDataUrl,
        sizeBytes: optimized.sizeBytes,
        fileType: optimized.fileType,
      };
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Google Drive upload failed';
      if (/(invalid credentials|401|insufficient|unauthorized|scope)/i.test(errMsg)) {
        setGoogleAccessToken(null);
      }
      return {
        driveError: errMsg,
        cloudSynced: cloudRes.cloudSynced,
        inlineDataUrl: cloudRes.inlineDataUrl,
        sizeBytes: optimized.sizeBytes,
        fileType: optimized.fileType,
      };
    }
  };

  const loadCachedOrDriveFile: CadenceContextValue['loadCachedOrDriveFile'] =
    async (params) => {
      const res = await resolveFileWithCache({
        ...params,
        googleAccessToken,
        userId: user?.id,
      });
      if (
        res.error &&
        /(invalid credentials|401|insufficient|unauthorized|scope)/i.test(res.error)
      ) {
        setGoogleAccessToken(null);
        return {
          ...res,
          needsGoogleAuth: Boolean(params.driveFileId),
          error: 'Google Drive session expired — click Connect Google Drive to reload.',
        };
      }
      return res;
    };

  const syncLocalFilesToDrive: CadenceContextValue['syncLocalFilesToDrive'] =
    async (explicitToken?: string) => {
      const activeToken = explicitToken ?? googleAccessToken;
      if (!activeToken) {
        return {
          ok: false,
          uploaded: 0,
          failed: 0,
          error: 'Sign in with Google first to sync files to Google Drive.',
        };
      }
      let uploadedCount = 0;
      let failedCount = 0;
      let folderId = state.googleCalendarConfig?.driveFolderId;

      for (const doc of state.vaultDocs) {
        if (doc.driveFileId) continue;
        let dataUrl = doc.fileDataUrl;
        if (!dataUrl && doc.fileStorageId) {
          const cached = await getVaultFile(doc.fileStorageId).catch(() => undefined);
          dataUrl = cached?.dataUrl;
          if (!dataUrl && user?.id) {
            dataUrl = await downloadFileFromSupabaseCloud(
              user.id,
              doc.fileStorageId,
              {
                fileName: doc.fileName || doc.title,
                fileType: doc.fileType || 'application/octet-stream',
              }
            );
          }
        }
        if (!dataUrl || !doc.fileName) continue;
        try {
          const res = await uploadFileToDrive({
            accessToken: activeToken,
            fileName: doc.fileName,
            mimeType: doc.fileType || 'application/octet-stream',
            dataUrl,
            folderId,
          });
          folderId = res.folderId;
          updateVaultDoc(doc.id, {
            driveFileId: res.driveFileId,
            driveWebViewLink: res.driveWebViewLink,
          });
          uploadedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      for (const note of state.notes) {
        for (const clip of note.audioClips ?? []) {
          if (clip.driveFileId) continue;
          const cached = await getVaultFile(clip.id).catch(() => undefined);
          let dataUrl = clip.inlineDataUrl ?? cached?.dataUrl;
          if (!dataUrl && user?.id) {
            dataUrl = await downloadFileFromSupabaseCloud(user.id, clip.id, {
              fileName: `${clip.label}.webm`,
              fileType: clip.mimeType || 'audio/webm',
            });
          }
          if (!dataUrl) continue;
          try {
            const res = await uploadFileToDrive({
              accessToken: activeToken,
              fileName: cached?.fileName || `${clip.label}.webm`,
              mimeType: clip.mimeType || 'audio/webm',
              dataUrl,
              folderId,
            });
            folderId = res.folderId;
            setState((prev) => ({
              ...prev,
              notes: prev.notes.map((n) =>
                n.id === note.id
                  ? {
                      ...n,
                      audioClips: (n.audioClips ?? []).map((c) =>
                        c.id === clip.id
                          ? { ...c, driveFileId: res.driveFileId }
                          : c
                      ),
                    }
                  : n
              ),
            }));
            uploadedCount += 1;
          } catch {
            failedCount += 1;
          }
        }

        for (const att of note.attachments ?? []) {
          if (att.driveFileId) continue;
          const cached = await getVaultFile(att.id).catch(() => undefined);
          let dataUrl = att.inlineDataUrl ?? cached?.dataUrl;
          if (!dataUrl && user?.id) {
            dataUrl = await downloadFileFromSupabaseCloud(user.id, att.id, {
              fileName: att.fileName,
              fileType: att.mimeType || 'application/octet-stream',
            });
          }
          if (!dataUrl) continue;
          try {
            const res = await uploadFileToDrive({
              accessToken: activeToken,
              fileName: att.fileName,
              mimeType: att.mimeType || 'application/octet-stream',
              dataUrl,
              folderId,
            });
            folderId = res.folderId;
            setState((prev) => ({
              ...prev,
              notes: prev.notes.map((n) =>
                n.id === note.id
                  ? {
                      ...n,
                      attachments: (n.attachments ?? []).map((a) =>
                        a.id === att.id
                          ? {
                              ...a,
                              driveFileId: res.driveFileId,
                              driveWebViewLink: res.driveWebViewLink,
                            }
                          : a
                      ),
                    }
                  : n
              ),
            }));
            uploadedCount += 1;
          } catch {
            failedCount += 1;
          }
        }
      }

      if (folderId && folderId !== state.googleCalendarConfig?.driveFolderId) {
        updateGoogleCalendarConfig({ driveFolderId: folderId });
      }

      return {
        ok: failedCount === 0,
        uploaded: uploadedCount,
        failed: failedCount,
      };
    };

  const syncLocalFilesToSupabase: CadenceContextValue['syncLocalFilesToSupabase'] =
    async () => {
      if (!supabase || !user?.id) {
        return {
          ok: false,
          uploaded: 0,
          failed: 0,
          error: 'Sign in to Supabase Cloud Sync first.',
        };
      }

      const backend = await checkSupabaseFileBackend();
      const snapshot = latestStateRef.current;
      let uploadedCount = 0;
      let failedCount = 0;

      for (const doc of snapshot.vaultDocs) {
        if (!doc.fileStorageId && !doc.fileDataUrl) continue;
        const cached = doc.fileStorageId
          ? await getVaultFile(doc.fileStorageId).catch(() => undefined)
          : undefined;
        const dataUrl = doc.fileDataUrl ?? cached?.dataUrl;
        if (!dataUrl || !doc.fileName) continue;
        const record: StoredVaultFile = await optimizeFileRecord({
          id: doc.fileStorageId ?? doc.id,
          fileName: doc.fileName,
          fileType: doc.fileType || 'application/octet-stream',
          dataUrl,
          sizeBytes: doc.fileSizeBytes ?? dataUrl.length,
          savedAt: new Date().toISOString(),
        });
        const res = await uploadFileToSupabaseCloud(user.id, record);
        if (res.cloudSynced || res.inlineDataUrl) {
          uploadedCount += 1;
          if (res.inlineDataUrl && !doc.fileDataUrl) {
            updateVaultDoc(doc.id, { fileDataUrl: res.inlineDataUrl });
          }
        } else {
          failedCount += 1;
        }
      }

      for (const note of snapshot.notes) {
        for (const clip of note.audioClips ?? []) {
          if (clip.cloudSynced) continue;
          const cached = await getVaultFile(clip.id).catch(() => undefined);
          const dataUrl = clip.inlineDataUrl ?? cached?.dataUrl;
          if (!dataUrl) continue;
          const res = await uploadFileToSupabaseCloud(user.id, {
            id: clip.id,
            fileName: cached?.fileName || `${clip.label}.webm`,
            fileType: clip.mimeType || 'audio/webm',
            dataUrl,
            sizeBytes: cached?.sizeBytes ?? dataUrl.length,
            savedAt: new Date().toISOString(),
          });
          if (res.cloudSynced || res.inlineDataUrl) {
            uploadedCount += 1;
            setState((prev) => ({
              ...prev,
              notes: prev.notes.map((n) =>
                n.id === note.id
                  ? {
                      ...n,
                      audioClips: (n.audioClips ?? []).map((c) =>
                        c.id === clip.id
                          ? {
                              ...c,
                              cloudSynced: true,
                              inlineDataUrl: res.inlineDataUrl ?? c.inlineDataUrl,
                            }
                          : c
                      ),
                    }
                  : n
              ),
            }));
          } else {
            failedCount += 1;
          }
        }

        for (const att of note.attachments ?? []) {
          if (att.cloudSynced) continue;
          const cached = await getVaultFile(att.id).catch(() => undefined);
          const dataUrl = att.inlineDataUrl ?? cached?.dataUrl;
          if (!dataUrl) continue;
          const optimized = await optimizeFileRecord({
            id: att.id,
            fileName: att.fileName,
            fileType: att.mimeType || 'application/octet-stream',
            dataUrl,
            sizeBytes: att.sizeBytes ?? dataUrl.length,
            savedAt: new Date().toISOString(),
          });
          const res = await uploadFileToSupabaseCloud(user.id, optimized);
          if (res.cloudSynced || res.inlineDataUrl) {
            uploadedCount += 1;
            setState((prev) => ({
              ...prev,
              notes: prev.notes.map((n) =>
                n.id === note.id
                  ? {
                      ...n,
                      attachments: (n.attachments ?? []).map((a) =>
                        a.id === att.id
                          ? {
                              ...a,
                              cloudSynced: true,
                              inlineDataUrl: res.inlineDataUrl ?? a.inlineDataUrl,
                            }
                          : a
                      ),
                    }
                  : n
              ),
            }));
          } else {
            failedCount += 1;
          }
        }
      }

      return {
        ok: failedCount === 0,
        uploaded: uploadedCount,
        failed: failedCount,
        needsSchema: !backend.storageReady && !backend.tableReady,
      };
    };

  syncFilesAfterHydrateRef.current = syncLocalFilesToSupabase;

  const resolveBinaryDecision = (id: string, choice: 'A' | 'B') => {
    setState((prev) => ({
      ...prev,
      binaryDecisions: prev.binaryDecisions.map((d) =>
        d.id === id ? { ...d, resolvedChoice: choice } : d
      ),
    }));
  };

  const resolveWebhookAlert = (id: string) => {
    setState((prev) => ({
      ...prev,
      webhookAlerts: prev.webhookAlerts.map((w) =>
        w.id === id
          ? {
              ...w,
              status: 'Healthy',
              message: 'Resolved',
              timestamp: 'Just now',
            }
          : w
      ),
    }));
  };

  const approveFreelancerTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      freelancerTasks: prev.freelancerTasks.filter((t) => t.id !== id),
    }));
  };

  const moveFreelancerTask = (
    id: string,
    column: FreelancerTask['column']
  ) => {
    setState((prev) => ({
      ...prev,
      freelancerTasks: prev.freelancerTasks.map((t) =>
        t.id === id ? { ...t, column } : t
      ),
    }));
  };

  const addGroceryItem = (
    name: string,
    category: 'Meal Prep' | 'Grocery' | 'Errand'
  ) => {
    if (!name.trim()) return;
    setState((prev) => ({
      ...prev,
      groceries: [
        {
          id: makeId('gr'),
          name: name.trim(),
          category,
          addedBy: prev.userRole === 'Spouse' ? 'Spouse' : 'Founder',
          done: false,
        },
        ...prev.groceries,
      ],
    }));
  };

  const toggleGroceryItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      groceries: prev.groceries.map((g) =>
        g.id === id ? { ...g, done: !g.done } : g
      ),
    }));
  };

  const deleteGroceryItem = (id: string) => {
    const removed = state.groceries.find((g) => g.id === id);
    setState((prev) => ({
      ...prev,
      groceries: prev.groceries.filter((g) => g.id !== id),
    }));
    if (removed) {
      registerUndo(`Removed "${removed.name}"`, () =>
        setState((prev) => ({
          ...prev,
          groceries: [removed, ...prev.groceries],
        }))
      );
    }
  };

  const updateArchitectDesignStatus = (
    id: string,
    status: ArchitectDesignItem['status']
  ) => {
    setState((prev) => ({
      ...prev,
      architectDesigns: prev.architectDesigns.map((a) =>
        a.id === id ? { ...a, status } : a
      ),
    }));
  };

  const addArchitectDesign: CadenceContextValue['addArchitectDesign'] = (
    input
  ) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      architectDesigns: [
        { id: makeId('arch'), ...input, title: input.title.trim() },
        ...prev.architectDesigns,
      ],
    }));
  };

  const deleteArchitectDesign = (id: string) => {
    const removed = state.architectDesigns.find((a) => a.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      architectDesigns: prev.architectDesigns.filter((a) => a.id !== id),
    }));
    registerUndo(`Removed concept "${removed.title}"`, () =>
      setState((prev) => ({
        ...prev,
        architectDesigns: [removed, ...prev.architectDesigns],
      }))
    );
  };

  const toggleFestivalChecklist = (festivalId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      festivals: prev.festivals.map((f) =>
        f.id === festivalId
          ? {
              ...f,
              checklists: f.checklists.map((c) =>
                c.id === itemId ? { ...c, done: !c.done } : c
              ),
            }
          : f
      ),
    }));
  };

  const addTravelReel: CadenceContextValue['addTravelReel'] = (input) => {
    if (!input.title.trim()) return;
    setState((prev) => ({
      ...prev,
      travelReels: [
        { id: makeId('reel'), ...input, title: input.title.trim() },
        ...prev.travelReels,
      ],
    }));
  };

  const updateTravelReelStatus = (
    id: string,
    status: TravelReel['status']
  ) => {
    setState((prev) => ({
      ...prev,
      travelReels: prev.travelReels.map((r) =>
        r.id === id ? { ...r, status } : r
      ),
    }));
  };

  const deleteTravelReel = (id: string) => {
    const removed = state.travelReels.find((r) => r.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      travelReels: prev.travelReels.filter((r) => r.id !== id),
    }));
    registerUndo(`Removed video project "${removed.title}"`, () =>
      setState((prev) => ({
        ...prev,
        travelReels: [removed, ...prev.travelReels],
      }))
    );
  };

  const triggerRunningLate = (
    minutes = 15
  ): {
    shiftedAnchors: number;
    trimmedTasks: number;
  } => {
    const safeMinutes = Math.min(
      240,
      Math.max(1, Math.round(Number(minutes) || 15))
    );
    const existingAnchorBackup = state.burnout.runningLateAnchorBackup;
    const anchorBackup: Record<string, string> = existingAnchorBackup
      ? { ...existingAnchorBackup }
      : Object.fromEntries(
          state.dailyAnchors
            .filter((a) => !a.doneToday)
            .map((a) => [a.id, a.time])
        );

    const existingDeferredIds = state.burnout.runningLateDeferredIds ?? [];
    const tasksToTrimIds = new Set(
      existingDeferredIds.length > 0
        ? existingDeferredIds
        : state.tasks
            .filter(
              (t) =>
                t.status === 'Todo' &&
                !t.deferredToSunday &&
                (t.assignee ?? 'Me') === 'Me' &&
                (!t.starredForWeek || t.energy === 'Low Admin')
            )
            .slice(0, 2)
            .map((t) => t.id)
    );

    const shiftedAnchors = Object.keys(anchorBackup).length;
    const trimmedTasks = tasksToTrimIds.size;

    setState((prev) => ({
      ...prev,
      dailyAnchors: prev.dailyAnchors.map((a) => {
        if (a.doneToday) return a;
        const baseTime = anchorBackup[a.id] ?? a.time;
        return { ...a, time: shiftTimeByMinutes(baseTime, safeMinutes) };
      }),
      tasks: prev.tasks.map((t) =>
        tasksToTrimIds.has(t.id)
          ? { ...t, deferredToSunday: true, starredForWeek: false }
          : t
      ),
      burnout: {
        ...prev.burnout,
        runningLateAppliedAt: new Date().toISOString(),
        runningLateMinutes: safeMinutes,
        runningLateAnchorBackup: anchorBackup,
        runningLateDeferredIds: Array.from(tasksToTrimIds),
      },
      energyCheckIn: {
        ...prev.energyCheckIn,
        score: Math.min(prev.energyCheckIn.score, 5),
      },
    }));

    return { shiftedAnchors, trimmedTasks };
  };

  const clearRunningLate = () => {
    setState((prev) => {
      const anchorBackup = prev.burnout.runningLateAnchorBackup;
      const reminderBackup = prev.burnout.runningLateReminderBackup;
      const deferredSet = new Set(prev.burnout.runningLateDeferredIds ?? []);
      const mins = prev.burnout.runningLateMinutes ?? 45;

      return {
        ...prev,
        dailyAnchors: prev.dailyAnchors.map((a) => {
          if (anchorBackup && anchorBackup[a.id]) {
            return { ...a, time: anchorBackup[a.id] };
          }
          if (!anchorBackup && !a.doneToday) {
            return { ...a, time: shiftTimeByMinutes(a.time, -mins) };
          }
          return a;
        }),
        calendarReminders: reminderBackup
          ? prev.calendarReminders.map((r) => {
              const orig = reminderBackup[r.id];
              return orig
                ? {
                    ...r,
                    time: orig.time ?? r.time,
                    endTime: orig.endTime ?? r.endTime,
                  }
                : r;
            })
          : prev.calendarReminders,
        tasks:
          deferredSet.size > 0
            ? prev.tasks.map((t) =>
                deferredSet.has(t.id) ? { ...t, deferredToSunday: false } : t
              )
            : prev.tasks,
        burnout: {
          ...prev.burnout,
          runningLateAppliedAt: undefined,
          runningLateMinutes: undefined,
          runningLateAnchorBackup: undefined,
          runningLateDeferredIds: undefined,
          runningLateReminderBackup: undefined,
        },
      };
    });
  };

  const toggleRecoveryMode = () => {
    setState((prev) => {
      const nextActive = !prev.burnout.recoveryModeActive;
      const updatedTasks = prev.tasks.map((t) => {
        if (t.status !== 'Todo') return t;
        if (nextActive) {
          if (t.energy === 'High Build' || t.durationMinutes > 20) {
            return { ...t, deferredToSunday: true, starredForWeek: false };
          }
        } else if (t.deferredToSunday) {
          return { ...t, deferredToSunday: false };
        }
        return t;
      });
      return {
        ...prev,
        tasks: updatedTasks,
        burnout: {
          ...prev.burnout,
          recoveryModeActive: nextActive,
        },
      };
    });
  };

  const completeReset = () => {
    setState((prev) => ({
      ...prev,
      lastResetAt: new Date().toISOString(),
    }));
  };

  const completeMonthlyRitual = () => {
    setState((prev) => ({
      ...prev,
      lastMonthlyRitualAt: new Date().toISOString(),
    }));
  };

  const addNote: CadenceContextValue['addNote'] = (input) => {
    const id = makeId('note');
    const now = new Date().toISOString();
    const scope =
      input?.scope ??
      (state.partnerMode || state.activeZone === 'Personal'
        ? 'Personal'
        : state.activeZone === 'Projects'
          ? 'Startup'
          : 'Office');
    const newNote: CadenceNote = {
      id,
      title: input?.title ?? '',
      content: input?.content ?? '',
      scope,
      zone: input?.zone ?? noteScopeToZone(scope),
      projectTag: input?.projectTag,
      energyRequired: input?.energyRequired,
      folder: input?.folder ?? 'General',
      tags: input?.tags ?? [],
      pinned: Boolean(input?.pinned),
      starred: Boolean(input?.starred),
      archived: false,
      sharedWithPartner:
        input?.sharedWithPartner ??
        (input?.scope === 'Personal' || input?.scope === 'Finance & Wealth'),
      checklist: input?.checklist ?? [],
      audioClips: input?.audioClips ?? [],
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
    }));
    return id;
  };

  const updateNote: CadenceContextValue['updateNote'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id
          ? { ...n, ...patch, updatedAt: new Date().toISOString() }
          : n
      ),
    }));
  };

  const appendNoteContent = (id: string, spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => {
        if (n.id !== id) return n;
        const spacer =
          n.content && !n.content.endsWith('\n') && !n.content.endsWith(' ')
            ? ' '
            : '';
        return {
          ...n,
          content: `${n.content}${spacer}${clean}`,
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
  };

  const toggleNotePin = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  };

  const toggleNoteStar = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, starred: !n.starred } : n
      ),
    }));
  };

  const toggleNoteArchive = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, archived: !n.archived, pinned: false } : n
      ),
    }));
  };

  const addNoteAudioClip = (noteId: string, clip: NoteAudioClip) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              audioClips: [...(n.audioClips ?? []), clip],
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const deleteNoteAudioClip = (noteId: string, clipId: string) => {
    const note = state.notes.find((n) => n.id === noteId);
    const clip = note?.audioClips?.find((c) => c.id === clipId);
    void deleteVaultFile(clipId).catch(() => {});
    void deleteFileFromSupabaseCloud(user?.id, clipId).catch(() => {});
    if (clip?.driveFileId && googleAccessToken) {
      void deleteFileFromDrive(googleAccessToken, clip.driveFileId).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              audioClips: (n.audioClips ?? []).filter((c) => c.id !== clipId),
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const addNoteAttachment = (noteId: string, attachment: NoteAttachment) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              attachments: [...(n.attachments ?? []), attachment],
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const deleteNoteAttachment = (noteId: string, attachmentId: string) => {
    const note = state.notes.find((n) => n.id === noteId);
    const att = note?.attachments?.find((a) => a.id === attachmentId);
    void deleteVaultFile(attachmentId).catch(() => {});
    void deleteFileFromSupabaseCloud(user?.id, attachmentId).catch(() => {});
    if (att?.driveFileId && googleAccessToken) {
      void deleteFileFromDrive(googleAccessToken, att.driveFileId).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              attachments: (n.attachments ?? []).filter(
                (a) => a.id !== attachmentId
              ),
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const deleteNote = (id: string) => {
    lastDeletedNoteIdsRef.current.add(id);
    const removed = state.notes.find((n) => n.id === id);
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
    if (removed) {
      registerUndo(`Deleted note "${removed.title || 'Untitled'}"`, () => {
        lastDeletedNoteIdsRef.current.delete(id);
        setState((prev) => ({
          ...prev,
          notes: [removed, ...prev.notes],
        }));
      });
    }
  };

  const addNoteChecklistItem = (noteId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: [
                ...(n.checklist ?? []),
                { id: makeId('nc'), text: clean, done: false },
              ],
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const toggleNoteChecklistItem = (noteId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: (n.checklist ?? []).map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item
              ),
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const deleteNoteChecklistItem = (noteId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: (n.checklist ?? []).filter((item) => item.id !== itemId),
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  const resetDemoData = () => {
    setState((prev) => ({
      ...createSeedState(),
      geminiApiKey: prev.geminiApiKey || getEnvGeminiApiKey(),
    }));
  };

  const clearAllData = () => {
    setActiveSprintTaskId(null);
    setState((prev) => ({
      ...createEmptyState(),
      geminiApiKey: prev.geminiApiKey,
      currency: prev.currency,
      vaultPin: prev.vaultPin,
      vaultPinHash: prev.vaultPinHash,
    }));
    void clearAllVaultFiles().catch(() => {
      // Ignore IndexedDB errors
    });
  };

  const restoreStateSnapshot = (snapshot: CadenceState) => {
    setState(() => snapshot);
  };

  const importLogsBatch: CadenceContextValue['importLogsBatch'] = ({
    kind,
    fileName,
    transactions,
    investments,
    tasks,
    notes,
  }) => {
    const nowIso = new Date().toISOString();
    let count = 0;

    setState((prev) => {
      let nextTransactions = prev.transactions;
      let nextInvestments = prev.investments;
      let nextTasks = prev.tasks;
      let nextNotes = prev.notes;

      if (kind === 'Transactions') {
        const txList = transactions ?? [];
        const invList = investments ?? [];
        count = txList.length + invList.length;
        if (txList.length > 0) {
          const created = txList.map((t) => ({
            id: makeId('tx'),
            title: t.title.trim() || 'Imported Transaction',
            type: t.type,
            bucket: t.bucket,
            category: t.category.trim() || 'Imported Log',
            amount: Math.max(0, Number(t.amount) || 0),
            date: t.date || nowIso.slice(0, 10),
            recurring: false,
            isInternalTransfer: Boolean(t.isInternalTransfer),
          }));
          nextTransactions = [...created, ...prev.transactions];
        }
        if (invList.length > 0) {
          const createdInvs = invList.map((inv) => ({
            id: makeId('inv'),
            name: inv.name.trim() || 'Imported Holding',
            assetClass: inv.assetClass,
            investedAmount: Math.max(0, Number(inv.investedAmount) || 0),
            currentValue: Math.max(0, Number(inv.currentValue) || 0),
            notes: inv.notes || 'Imported via Finance Logs',
          }));
          nextInvestments = [...createdInvs, ...prev.investments];
        }
      } else if (kind === 'Tasks' && tasks?.length) {
        count = tasks.length;
        const projMap = new Map(prev.projects.map((p) => [p.id, p]));
        const created = tasks.map((t) => {
          const p = projMap.get(t.projectId);
          return {
            id: makeId('task'),
            title: t.title.trim() || 'Imported Task',
            projectId: t.projectId,
            zone: p ? resolveProjectZone(p) : prev.activeZone,
            projectTag: p?.projectTag,
            energyRequired: energyLevelToRequired(t.energy),
            energy: t.energy,
            priority: t.priority || 'Medium',
            durationMinutes: Math.max(5, Number(t.durationMinutes) || 30),
            snoozeCount: 0,
            status: 'Todo' as const,
            assignee: t.assignee || 'Me',
            delegationStatus:
              t.assignee && t.assignee !== 'Me'
                ? ('Waiting On' as const)
                : ('Actionable' as const),
            starredForWeek: false,
            createdAt: nowIso,
          };
        });
        nextTasks = [...created, ...prev.tasks];
      } else if (kind === 'Notes' && notes?.length) {
        count = notes.length;
        const created = notes.map((n) => ({
          id: makeId('note'),
          title: n.title.trim() || 'Imported Note',
          content: n.content,
          scope: n.scope,
          zone: noteScopeToZone(n.scope),
          folder: n.folder.trim() || 'Imported Logs',
          tags: n.tags,
          pinned: false,
          starred: false,
          archived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        }));
        nextNotes = [...created, ...prev.notes];
      }

      if (count === 0) return prev;
      const logEntry: ImportLogEntry = {
        id: makeId('imp'),
        timestamp: nowIso,
        kind,
        fileName: fileName || 'Pasted Log',
        count,
        summary: `Imported ${count} ${kind.toLowerCase()} from ${fileName || 'pasted log'}`,
      };
      return {
        ...prev,
        transactions: nextTransactions,
        investments: nextInvestments,
        tasks: nextTasks,
        notes: nextNotes,
        importLogs: [logEntry, ...prev.importLogs].slice(0, 40),
      };
    });

    return count;
  };

  const addCustomBrand: CadenceContextValue['addCustomBrand'] = (input) => {
    const cleanName = input.name.trim();
    if (!cleanName) return '';
    const id = makeId('brand');
    setState((prev) => ({
      ...prev,
      customBrands: [
        {
          id,
          name: cleanName,
          group: input.group,
          keywords: input.keywords.trim() || cleanName.toLowerCase(),
          websiteUrl: input.websiteUrl?.trim() || undefined,
          logoDataUrl: input.logoDataUrl || undefined,
          accentColor: input.accentColor || '#111827',
          shortLabel: input.shortLabel?.trim() || undefined,
        },
        ...prev.customBrands,
      ],
    }));
    return id;
  };

  const updateCustomBrand: CadenceContextValue['updateCustomBrand'] = (
    id,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      customBrands: prev.customBrands.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    }));
  };

  const deleteCustomBrand = (id: string) => {
    const removed = state.customBrands.find((b) => b.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      customBrands: prev.customBrands.filter((b) => b.id !== id),
    }));
    registerUndo(`Removed brand logo "${removed.name}"`, () =>
      setState((prev) => ({
        ...prev,
        customBrands: [removed, ...prev.customBrands],
      }))
    );
  };

  const importState = (
    jsonString: string
  ): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonString) as Partial<CadenceState>;
      if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
        return {
          ok: false,
          error: 'Invalid VeeOS backup format.',
        };
      }
      const next = mergeWithSeed(parsed);
      const nowIso = new Date().toISOString();
      const backupLog: ImportLogEntry = {
        id: makeId('imp'),
        timestamp: nowIso,
        kind: 'Full Backup',
        fileName: 'JSON Snapshot',
        count: next.projects.length + next.tasks.length + next.transactions.length,
        summary: `Restored ${next.projects.length} projects, ${next.tasks.length} tasks & ${next.transactions.length} transactions`,
      };
      setState({
        ...next,
        importLogs: [backupLog, ...next.importLogs].slice(0, 40),
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  };

  return (
    <CadenceContext.Provider
      value={{
        state,
        cloudSyncStatus,
        lastCloudSyncAt,
        cloudSyncError,
        activeSpaceId,
        setActiveSpaceId,
        activeSprintTaskId,
        sprintPaused,
        startSprint,
        setSprintPaused,
        toggleSprintPause,
        stopSprint,
        completeSprintAndNext,
        recordFocusTime,
        logFocusTime,
        lastDeleted,
        undoDelete,
        dismissUndo,
        setAppMode,
        setActiveZone,
        setPartnerMode,
        setUserRole,
        setCurrency,
        updateSettings,
        updateWalletConfig,
        applyOnboardingWizard,
        emptyTrash,
        addDailyAnchor,
        toggleDailyAnchorDone,
        deleteDailyAnchor,
        addUpcomingEvent,
        deleteUpcomingEvent,
        addTask,
        parkTask,
        unparkTask,
        updateTask,
        snoozeTask,
        unsnoozeTask,
        unsnoozeAllTasks,
        shiftOnWorkOverrun,
        scheduleTaskToSlot,
        aiScheduleWithConflictCheck,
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
        toggleTask,
        reorderTasks,
        toggleStarTask,
        deleteTask,
        restoreTask,
        permanentlyDeleteTask,
        addBrainDump,
        assignBrainDumpToTask,
        deleteBrainDump,
        addProject,
        updateProjectStatus,
        deleteProject,
        moveTaskToProject,
        renameProject,
        deleteProjectWithTransfer,
        addTaskAttachment,
        deleteTaskAttachment,
        addTaskComment,
        upsertTaskLinkedExpense,
        addTimeLog,
        updateWallets,
        addBirthdayEvent,
        updateBirthdayEvent,
        deleteBirthdayEvent,
        addNotification,
        markNotificationRead,
        dismissNotification,
        clearAllNotifications,
        updateStartupFields,
        addStartupMetric,
        updateStartupMetric,
        deleteStartupMetric,
        updateScheduleBlock,
        addScheduleBlock,
        deleteScheduleBlock,
        addTransaction,
        deleteTransaction,
        updateHouseholdIncome,
        addStandingInstruction,
        updateStandingInstruction,
        deleteStandingInstruction,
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
        updateLandPlot,
        toggleLandPlotMilestone,
        addLandPlotMilestone,
        deleteLandPlotMilestone,
        addInvestment,
        updateInvestmentValue,
        deleteInvestment,
        addOwnedAsset,
        deleteOwnedAsset,
        addAssetBuild,
        updateAssetBuildProgress,
        deleteAssetBuild,
        toggleHabit,
        addHabit,
        deleteHabit,
        addCommitment,
        updateCommitmentStatus,
        deleteCommitment,
        addProDeliverable,
        updateProDeliverable,
        deleteProDeliverable,
        addTrip,
        updateTrip,
        contributeToTripJar,
        deleteTrip,
        addWishlistItem,
        updateWishlistItem,
        deleteWishlistItem,
        addSpace,
        toggleSpaceEnabled,
        updateSpaceStatusOptions,
        deleteSpace,
        addSpaceEntry,
        updateSpaceEntry,
        toggleSpaceChecklistItem,
        deleteSpaceEntry,
        setGeminiApiKey,
        addCalendarReminder,
        updateCalendarReminder,
        toggleReminderGoogleSync,
        deleteCalendarReminder,
        googleAccessToken,
        setGoogleAccessToken,
        updateGoogleCalendarConfig,
        connectGoogleCalendarOAuth,
        fetchGoogleCalendarNow,
        importIcsEventsText,
        pushReminderToGoogle,
        syncAllPendingNotificationsToGoogle,
        calendarNeedsReconnect,
        pendingCalendarSyncCount: (state.pendingCalendarSyncQueue ?? []).length,
        flushPendingCalendarSync,
        registerCalendarPushWatch,
        syncIntegration,
        disconnectIntegration,
        importGrowwHoldings,
        updateEnergyCheckIn,
        addBill,
        toggleBillPaid,
        deleteBill,
        setVaultPin,
        setEncryptedVaultData,
        addVaultCredential,
        deleteVaultCredential,
        addVaultDoc,
        updateVaultDoc,
        deleteVaultDoc,
        saveAndSyncFile,
        loadCachedOrDriveFile,
        syncLocalFilesToDrive,
        syncLocalFilesToSupabase,
        resolveBinaryDecision,
        resolveWebhookAlert,
        approveFreelancerTask,
        moveFreelancerTask,
        addGroceryItem,
        toggleGroceryItem,
        deleteGroceryItem,
        updateArchitectDesignStatus,
        addArchitectDesign,
        deleteArchitectDesign,
        toggleFestivalChecklist,
        addTravelReel,
        updateTravelReelStatus,
        deleteTravelReel,
        triggerRunningLate,
        clearRunningLate,
        toggleRecoveryMode,
        addNote,
        updateNote,
        appendNoteContent,
        toggleNotePin,
        toggleNoteStar,
        toggleNoteArchive,
        deleteNote,
        addNoteChecklistItem,
        toggleNoteChecklistItem,
        deleteNoteChecklistItem,
        addNoteAudioClip,
        deleteNoteAudioClip,
        addNoteAttachment,
        deleteNoteAttachment,
        completeReset,
        completeMonthlyRitual,
        addCustomBrand,
        updateCustomBrand,
        deleteCustomBrand,
        resetDemoData,
        clearAllData,
        restoreStateSnapshot,
        copilotFocusTarget,
        setCopilotFocusTarget,
        importLogsBatch,
        importState,
      }}
    >
      {children}
    </CadenceContext.Provider>
  );
}

export function useCadence(): CadenceContextValue {
  const ctx = useContext(CadenceContext);
  if (!ctx) {
    throw new Error('useCadence must be used within a CadenceProvider');
  }
  return ctx;
}
