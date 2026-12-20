import type { EncryptedVaultPayload } from '../utils/cryptoVault';

export type Zone = 'Work' | 'Projects' | 'Personal';

export type EnergyRequired = 'Deep Focus' | 'Quick Admin' | 'Recovery';

export type AppMode = 'all' | 'office' | 'startup' | 'personal' | 'travel';

export type UserRole = 'Founder' | 'Spouse' | 'Contractor';

export type FinanceBucket = 'Personal' | 'Joint' | 'Startup';

export type ViewId =
  | 'dashboard'
  | 'calendar'
  | 'notes'
  | 'reports'
  | 'startups'
  | 'career'
  | 'finance'
  | 'assets'
  | 'vault'
  | 'life'
  | 'spaces'
  | 'wishlist'
  | 'blueprint'
  | 'reset'
  | 'integrations'
  | 'settings';

export type CurrencyCode = 'INR' | 'USD' | 'EUR';

export type Pillar =
  | 'Personal & Family'
  | 'Core Job & Ops'
  | 'Startup Sprints'
  | 'Wealth & Assets';

export type ProjectStatus = 'Active' | 'Maintenance' | 'Parked' | 'Completed';

export type EnergyLevel = 'Low Admin' | 'Medium Ops' | 'High Build';

export type PriorityLevel = string;

export type CustomBrandGroup =
  | 'Bank'
  | 'Subscription'
  | 'Integration'
  | 'Platform'
  | 'Project';

export interface CustomBrandLogo {
  id: string;
  name: string;
  group: CustomBrandGroup;
  keywords: string;
  websiteUrl?: string;
  logoDataUrl?: string;
  accentColor: string;
  shortLabel?: string;
}

export interface ImportLogEntry {
  id: string;
  timestamp: string;
  kind: 'Transactions' | 'Tasks' | 'Notes' | 'Full Backup';
  fileName: string;
  count: number;
  summary: string;
}

export interface CustomMetric {
  id: string;
  label: string;
  value: string;
  target?: string;
}

export interface Project {
  id: string;
  name: string;
  pillar: Pillar;
  zone?: Zone;
  projectTag?: string;
  status: ProjectStatus;
  slot: string;
  nextMilestone: string;
  isStartup?: boolean;
  color?: string;
  tag?: string;
  stage?: 'Idea' | 'MVP' | 'Revenue' | 'Scaling' | 'Parked';
  monthlyRevenue?: number;
  monthlyBurn?: number;
  metrics?: CustomMetric[];
}

export interface TaskAttachment {
  id: string;
  type: 'article' | 'url' | 'note' | 'file';
  title: string;
  url?: string;
  content?: string;
  fileName?: string;
  fileSize?: number;
  createdAt: string;
}

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface TaskLinkedExpense {
  amount: number;
  walletId?: string;
  walletName?: string;
  status: 'Planned' | 'Paid';
  transactionId?: string;
  category?: string;
}

export interface Task {
  id: string;
  title: string;
  projectId: string;
  zone?: Zone;
  projectTag?: string;
  energyRequired?: EnergyRequired;
  energy: EnergyLevel;
  priority?: PriorityLevel;
  durationMinutes: number;
  durationMins?: number;
  actualMinutes?: number;
  focusStartedAt?: string;
  completedOnTime?: boolean;
  dueDate?: string;
  snoozeCount?: number;
  lastSnoozedAt?: string;
  scheduledEventId?: string;
  scheduledSlot?: {
    date: string;
    time: string;
    endTime: string;
  };
  googleEventId?: string;
  googleTaskId?: string;
  googleCalendarId?: string;
  googleEtag?: string;
  lastSyncedAt?: string;
  googleUpdatedAt?: string;
  status: 'Todo' | 'Parked' | 'Completed' | 'Deleted';
  assignee?: string;
  delegationStatus?: 'Actionable' | 'Waiting On';
  boardStatus?: string;
  deferredToSunday?: boolean;
  recurrenceRule?: 'Daily' | 'Weekdays' | 'Weekly' | 'Monthly';
  recurrenceLabel?: string;
  completedAt?: string;
  deletedAt?: string;
  starredForWeek?: boolean;
  notes?: string;
  attachments?: TaskAttachment[];
  comments?: TaskComment[];
  linkedExpense?: TaskLinkedExpense;
  createdAt: string;
}

export interface BrainDumpItem {
  id: string;
  text: string;
  zone?: Zone;
  projectTag?: string;
  energyRequired?: EnergyRequired;
  createdAt: string;
}

export type BlueprintColumn = 'weekday' | 'saturday' | 'sunday';

export interface ScheduleBlock {
  id: string;
  column: BlueprintColumn;
  timeRange: string;
  title: string;
  type: 'hard-lock' | 'sprint-slot';
  assignedProjectId?: string;
  isProtected?: boolean;
  daySubset?: string;
}

export interface Transaction {
  id: string;
  title: string;
  type: 'Income' | 'Expense';
  bucket: FinanceBucket;
  category: string;
  amount: number;
  date: string;
  recurring: boolean;
  isInternalTransfer?: boolean;
}

export interface HouseholdIncomeConfig {
  primarySalary: number;
  partnerSalary: number;
  viewScope: 'combined' | 'individual';
}

export type StandingInstructionKind =
  | 'reserve'
  | 'family'
  | 'bills'
  | 'travel'
  | 'invest';

export interface StandingInstruction {
  id: string;
  step: number;
  title: string;
  targetAccount: string;
  bucket: FinanceBucket;
  amount: number;
  executedThisMonth: boolean;
  kind: StandingInstructionKind;
}

export interface ReserveFundGoal {
  id: string;
  key: 'emergency' | 'baby' | 'other';
  title: string;
  badge?: string;
  currentBalance: number;
  targetAmount: number;
  monthlyContribution: number;
  lockedNoUpi?: boolean;
}

export interface BankAccountRole {
  id: string;
  label: string;
  bankName: string;
  role: string;
  upiStatus: 'Disabled / Vaulted' | 'Active';
  monthlyIn: number;
  monthlyOut: number;
  balance: number;
}

export interface CreditCardShieldItem {
  id: string;
  cardName: string;
  unbilledSpend: number;
  statementDay: number;
  dueDay: number;
  autoPaySource: string;
  settledThisCycle: boolean;
}

export type LandPlotStatus =
  | 'Acquired'
  | 'Boundary & Soil'
  | 'Architect BOQ'
  | 'Approvals'
  | 'Construction'
  | 'Rental Active';

export interface LandPlotMilestone {
  id: string;
  title: string;
  done: boolean;
  linkedToArchitectBoard?: boolean;
}

export interface LandPlotRoadmap {
  id: string;
  name: string;
  location: string;
  areaSqFt: number;
  phase: LandPlotStatus;
  landValue: number;
  constructionBudget: number;
  savingsAllocation: number;
  loanAllocation: number;
  projectedMonthlyYield: number;
  milestones: LandPlotMilestone[];
}

export type AssetClass =
  | 'Equity / Index'
  | 'Real Estate / Land'
  | 'Fixed Income'
  | 'Gold / Commodity'
  | 'Cash / Liquid';

export interface InvestmentHolding {
  id: string;
  name: string;
  assetClass: AssetClass;
  investedAmount: number;
  currentValue: number;
  notes?: string;
}

export type AssetCategory =
  | 'Real Estate'
  | 'Digital IP'
  | 'Equity'
  | 'Liquid Reserve';

export interface OwnedAsset {
  id: string;
  name: string;
  category: AssetCategory;
  valuation: number;
  monthlyYield: number;
  ownershipPct: number;
  notes: string;
}

export interface AssetBuildItem {
  id: string;
  name: string;
  category: 'Digital IP' | 'Real Estate' | 'Equity' | 'Audience';
  targetValue: number;
  progressPct: number;
  nextAction: string;
}

export interface PersonalHabit {
  id: string;
  title: string;
  cue: string;
  completedToday: boolean;
  streakDays: number;
}

export interface LifeCommitment {
  id: string;
  title: string;
  date: string;
  area: 'Couple & Date' | 'Family' | 'Travel' | 'Health' | 'Home';
  status: 'Upcoming' | 'Confirmed' | 'Done';
}

export interface ProDeliverable {
  id: string;
  title: string;
  stakeholder: string;
  dueDate: string;
  status: 'On Track' | 'At Risk' | 'Done';
  progressPct: number;
}

export interface TravelTrip {
  id: string;
  destination: string;
  dates: string;
  companion: 'With Spouse' | 'Family' | 'Solo';
  budget: number;
  saved: number;
  status: 'Dreaming' | 'Planning' | 'Booked' | 'Completed';
  highlights: string;
}

export interface WishlistItem {
  id: string;
  title: string;
  category: 'Travel' | 'Tech & Gear' | 'Home & Couple' | 'Lifestyle';
  targetAmount: number;
  savedAmount: number;
  priority: 'High' | 'Medium' | 'Low';
  note: string;
  purchased: boolean;
  goalStatus?: 'Saving' | 'Target Funded' | 'Purchased';
  targetDate?: string;
  checklist?: SpaceChecklistItem[];
}

export interface CalendarReminder {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime?: string;
  durationMins?: number;
  location?: string;
  participants?: string[];
  tags?: string[];
  category: 'Job' | 'Startup' | 'Couple & Personal' | 'Finance & Bills';
  zone?: Zone;
  projectTag?: string;
  energyRequired?: EnergyRequired;
  status?: 'Scheduled' | 'Done' | 'Cancelled';
  syncedToGoogle: boolean;
  googleEventId?: string;
  googleTaskId?: string;
  googleCalendarId?: string;
  googleEtag?: string;
  lastSyncedAt?: string;
  googleUpdatedAt?: string;
  notifyMinutesBefore?: number;
  notifyMethod?: 'popup' | 'email' | 'both' | 'none';
  recurrenceRule?: 'Daily' | 'Weekdays' | 'Weekly' | 'Monthly';
  recurrenceLabel?: string;
  notes?: string;
}

export interface GoogleCalendarConfig {
  clientId?: string;
  calendarId: string;
  icsFeedUrl?: string;
  autoPushWithNotification: boolean;
  defaultNotifyMinutes: number;
  defaultNotifyMethod: 'popup' | 'email' | 'both';
  lastFetchedAt?: string;
  browserNotificationsEnabled?: boolean;
  driveFolderId?: string;
  driveAutoSync?: boolean;
  oauthAccessToken?: string;
  oauthExpiresAt?: number;
  oauthRefreshToken?: string;
  oauthProxyUrl?: string;
  syncToken?: string;
  syncTokensByCalendar?: Record<string, string>;
  workspaceCalendarMap?: Partial<Record<Zone, string>>;
  webhookUrl?: string;
  watchChannelId?: string;
  watchResourceId?: string;
  watchExpiration?: string;
}

export interface PendingCalendarSyncOp {
  id: string;
  kind: 'upsert' | 'delete';
  reminderId?: string;
  googleEventId?: string;
  calendarId: string;
  reminder?: CalendarReminder;
  updatedAt: string;
  attempts: number;
}

export interface AppIntegration {
  id: string;
  name: string;
  category:
    | 'Investments'
    | 'Calendar & Tasks'
    | 'AI Engine'
    | 'Finance & UPI'
    | 'Startups & Dev'
    | 'Travel';
  description: string;
  status: 'Connected' | 'Needs Setup';
  lastSyncedAt?: string;
  accountLabel?: string;
}

export type RecurringBillCategory = string;

export interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
  category: RecurringBillCategory;
  paidThisMonth: boolean;
  autopay: boolean;
}

export type VaultDocumentCategory = string;

export type VaultCredentialCategory = string;

export interface VaultDocument {
  id: string;
  title: string;
  category: VaultDocumentCategory;
  holder: string;
  expiryOrRenewal: string;
  refNumber: string;
  notes: string;
  tags?: string[];
  fileName?: string;
  fileType?: string;
  fileSizeBytes?: number;
  fileStorageId?: string;
  fileDataUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  uploadedAt?: string;
}

export interface VaultCredential {
  id: string;
  service: string;
  category: VaultCredentialCategory;
  username: string;
  password: string;
  url?: string;
  notes?: string;
  updatedAt: string;
}

export interface CustomSpace {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  enabled: boolean;
  fields: {
    status: boolean;
    cost: boolean;
    contact: boolean;
    dueDate: boolean;
    notes: boolean;
  };
  statusOptions?: string[];
}

export interface SpaceChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SpaceEntry {
  id: string;
  spaceId: string;
  title: string;
  status?: string;
  cost?: number;
  contactName?: string;
  contactPhone?: string;
  dueDate?: string;
  notes?: string;
  checklist?: SpaceChecklistItem[];
}

export interface UpcomingEvent {
  id: string;
  title: string;
  date: string;
  kind:
    | 'Birthday'
    | 'Anniversary'
    | 'Bill Due'
    | 'Rent Collection'
    | 'Renewal';
  zone?: Zone;
  projectTag?: string;
  energyRequired?: EnergyRequired;
  status?: 'Upcoming' | 'Done';
  note?: string;
}

export interface WalletConfig {
  baseMonthlyIncome: number;
  startupVariableIncome: number;
  personalPct: number;
  jointPct: number;
  startupPct: number;
}

export interface EnergyCheckIn {
  score: number;
  sleepHours: number;
  workoutDone: boolean;
  updatedDate: string;
}

export interface BinaryDecision {
  id: string;
  title: string;
  context: string;
  category: 'Startup' | 'Festival' | 'Architect' | 'Finance';
  optionA: string;
  optionB: string;
  impactNote: string;
  resolvedChoice?: 'A' | 'B';
}

export interface WebhookAlert {
  id: string;
  workflowName: string;
  source: 'n8n' | 'Razorpay' | 'AI Voice' | 'Shopify';
  status: 'Healthy' | 'Alert';
  message: string;
  timestamp: string;
}

export interface FreelancerTask {
  id: string;
  title: string;
  startupName: string;
  assignee: string;
  column: 'Blocked' | 'In Progress' | 'Needs Approval';
  sopNote: string;
  dueDate: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  category: 'Meal Prep' | 'Grocery' | 'Errand';
  addedBy: 'Founder' | 'Spouse';
  done: boolean;
}

export interface ArchitectDesignItem {
  id: string;
  title: string;
  phase: string;
  boqEstimate: string;
  swatches: string;
  spouseNote: string;
  status: 'Pending Review' | 'Approved' | 'Revision Requested';
}

export interface FestivalChecklistItem {
  id: string;
  group: 'Puja Samagri' | 'Deep Cleaning' | 'Sweets & Catering' | 'Gifting Budget';
  text: string;
  done: boolean;
}

export interface HinduFestival {
  id: string;
  name: string;
  date: string;
  tithi: string;
  leavePrompt: string;
  checklists: FestivalChecklistItem[];
}

export interface TravelReel {
  id: string;
  tripName: string;
  title: string;
  footageLink: string;
  lutPreset: string;
  audioTrack: string;
  status: 'Raw Footage' | 'Editing' | 'Posted';
}

export interface BurnoutTracker {
  consecutiveLateNights: number;
  sleepCutoff: string;
  recoveryModeActive: boolean;
  runningLateAppliedAt?: string;
  runningLateMinutes?: number;
  runningLateAnchorBackup?: Record<string, string>;
  runningLateDeferredIds?: string[];
  runningLateReminderBackup?: Record<string, { time?: string; endTime?: string }>;
}

export interface DailyAnchor {
  id: string;
  title: string;
  time: string;
  mode: AppMode;
  zone?: Zone;
  energyRequired?: EnergyRequired;
  doneToday: boolean;
}

export interface UserSettings {
  userName: string;
  officeStart: string;
  officeEnd: string;
  lunchStart?: string;
  lunchEnd?: string;
  sleepCutoff: string;
  recoveryMaxMinutes?: number;
  runningLatePresets?: number[];
  runningLateAllowCustom?: boolean;
  teamSize?: string;
  onboardingCompleted?: boolean;
  showHolidayInHeader: boolean;
  ruleOfThreeEnabled: boolean;
  aiClarifyBeforeSchedule: boolean;
  ambientGlass: boolean;
}

export type NoteScope = 'Office' | 'Personal' | 'Startup' | 'Finance & Wealth';

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteAudioClip {
  id: string;
  label: string;
  durationSec: number;
  createdAt: string;
  mimeType: string;
  transcript?: string;
  driveFileId?: string;
  cloudSynced?: boolean;
  inlineDataUrl?: string;
}

export interface NoteAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  driveFileId?: string;
  driveWebViewLink?: string;
  cloudSynced?: boolean;
  inlineDataUrl?: string;
  createdAt: string;
}

export interface CadenceNote {
  id: string;
  title: string;
  content: string;
  scope: NoteScope;
  zone?: Zone;
  projectTag?: string;
  energyRequired?: EnergyRequired;
  status?: 'Active' | 'Archived';
  folder: string;
  tags: string[];
  pinned: boolean;
  starred: boolean;
  archived: boolean;
  sharedWithPartner?: boolean;
  checklist?: NoteChecklistItem[];
  audioClips?: NoteAudioClip[];
  attachments?: NoteAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface FocusSessionLog {
  id: string;
  taskId: string;
  taskTitle: string;
  projectId: string;
  projectName: string;
  zone: Zone;
  projectTag?: string;
  energyRequired: EnergyRequired;
  startedAt: string;
  endedAt: string;
  estimatedMinutes: number;
  actualMinutes: number;
  onTime: boolean;
}

export interface CadenceState {
  activeZone: Zone;
  appMode: AppMode;
  partnerMode: boolean;
  userRole: UserRole;
  currency: CurrencyCode;
  settings: UserSettings;
  walletConfig: WalletConfig;
  householdIncome: HouseholdIncomeConfig;
  geminiApiKey?: string;
  panchangToday: string;
  energyCheckIn: EnergyCheckIn;
  burnout: BurnoutTracker;
  projects: Project[];
  tasks: Task[];
  brainDump: BrainDumpItem[];
  scheduleBlocks: ScheduleBlock[];
  transactions: Transaction[];
  standingInstructions: StandingInstruction[];
  reserveGoals: ReserveFundGoal[];
  bankAccounts: BankAccountRole[];
  creditCards: CreditCardShieldItem[];
  landPlots: LandPlotRoadmap[];
  investments: InvestmentHolding[];
  ownedAssets: OwnedAsset[];
  assetPipeline: AssetBuildItem[];
  habits: PersonalHabit[];
  commitments: LifeCommitment[];
  proDeliverables: ProDeliverable[];
  trips: TravelTrip[];
  wishlist: WishlistItem[];
  spaces: CustomSpace[];
  spaceEntries: SpaceEntry[];
  calendarReminders: CalendarReminder[];
  googleCalendarConfig?: GoogleCalendarConfig;
  upcomingEvents: UpcomingEvent[];
  integrations: AppIntegration[];
  bills: RecurringBill[];
  vaultPin: string;
  vaultPinHash?: string;
  vaultCredentials: VaultCredential[];
  encryptedVaultCredentials?: EncryptedVaultPayload;
  vaultDocs: VaultDocument[];
  binaryDecisions: BinaryDecision[];
  webhookAlerts: WebhookAlert[];
  freelancerTasks: FreelancerTask[];
  groceries: GroceryItem[];
  architectDesigns: ArchitectDesignItem[];
  festivals: HinduFestival[];
  travelReels: TravelReel[];
  dailyAnchors: DailyAnchor[];
  notes: CadenceNote[];
  focusLogs: FocusSessionLog[];
  teamMembers: string[];
  priorityLevels: string[];
  taskStatuses: string[];
  boardStatuses?: BoardStatusColumn[];
  vaultCredentialCategories: string[];
  vaultDocumentCategories: string[];
  billCategories: string[];
  customBrands: CustomBrandLogo[];
  importLogs: ImportLogEntry[];
  pendingCalendarSyncQueue?: PendingCalendarSyncOp[];
  wallets?: DynamicWallet[];
  birthdaysEvents?: BirthdayEvent[];
  notifications?: AppNotification[];
  timeLogs?: TimeLog[];
  lastResetAt?: string;
  lastMonthlyRitualAt?: string;
}

export interface DynamicWallet {
  id: string;
  name: string;
  percentage: number;
  color: string;
}

export interface BirthdayEvent {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  recurring: boolean;
  relation?: string;
  giftIdea?: string;
  budgetAmount: number;
  actualAmount?: number;
  status: 'Idea' | 'Planned' | 'Purchased';
  linkedTaskId?: string;
  linkedTransactionId?: string;
  notes?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'schedule' | 'conflict' | 'birthday' | 'ai' | 'system';
  zone?: Zone;
  read: boolean;
  createdAt: string;
  actionView?: string;
}

export interface TimeLog {
  id: string;
  taskId: string;
  taskTitle: string;
  zone: Zone;
  projectId?: string;
  durationMinutes: number;
  note?: string;
  loggedAt: string;
}

export const DEFAULT_PRIORITY_LEVELS: string[] = [
  'Urgent',
  'High',
  'Medium',
  'Low',
];

export type BoardStatusColor =
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'rose'
  | 'slate';

export interface BoardStatusColumn {
  id: string;
  label: string;
  color: BoardStatusColor;
  kind: 'waiting' | 'active' | 'done' | 'custom';
}

export const DEFAULT_BOARD_STATUSES: BoardStatusColumn[] = [
  {
    id: 'Waiting On',
    label: 'Waiting (Team / Review)',
    color: 'amber',
    kind: 'waiting',
  },
  {
    id: 'Actionable',
    label: 'Next Steps (In Progress)',
    color: 'blue',
    kind: 'active',
  },
  {
    id: 'Completed',
    label: 'Completed',
    color: 'emerald',
    kind: 'done',
  },
];

export const DEFAULT_TASK_STATUSES: string[] = ['Next Steps', 'Waiting'];

export const DEFAULT_VAULT_CRED_CATEGORIES: string[] = [
  'Banking',
  'Domains & Hosting',
  'Shopping & Personal',
  'Business & SaaS',
];

export const DEFAULT_VAULT_DOC_CATEGORIES: string[] = [
  'Bank Statements',
  'IDs (Passport/PAN)',
  'Property & Rent Agreements',
  'Insurance',
  'Tax & Finance',
  'Startup Legal',
];

export const DEFAULT_BILL_CATEGORIES: string[] = [
  'Credit Card',
  'Rent / Home',
  'SIP / Invest',
  'Insurance',
  'Startup SaaS',
];

export const DEFAULT_TEAM_MEMBERS: string[] = [
  'Me',
  'Abha',
  'Riya',
  'Arjun',
  'Karan',
];

export const PILLAR_COLORS: Record<Pillar, string> = {
  'Personal & Family': '#059669',
  'Core Job & Ops': '#1D4ED8',
  'Startup Sprints': '#0D9488',
  'Wealth & Assets': '#6D28D9',
};

export const PILLARS: Pillar[] = [
  'Personal & Family',
  'Core Job & Ops',
  'Startup Sprints',
  'Wealth & Assets',
];

export const PROJECT_STATUSES: ProjectStatus[] = [
  'Active',
  'Maintenance',
  'Parked',
  'Completed',
];

export const ENERGY_LEVELS: EnergyLevel[] = [
  'Low Admin',
  'Medium Ops',
  'High Build',
];

export const ASSET_CLASSES: AssetClass[] = [
  'Equity / Index',
  'Real Estate / Land',
  'Fixed Income',
  'Gold / Commodity',
  'Cash / Liquid',
];

export const ASSET_CATEGORIES: AssetCategory[] = [
  'Real Estate',
  'Digital IP',
  'Equity',
  'Liquid Reserve',
];

export function formatPillarLabel(pillar: Pillar): string {
  switch (pillar) {
    case 'Core Job & Ops':
      return 'Work & Career';
    case 'Startup Sprints':
      return 'Side Projects';
    case 'Wealth & Assets':
      return 'Finances & Assets';
    case 'Personal & Family':
    default:
      return 'Personal & Family';
  }
}

export function formatEnergyLabel(
  energy: EnergyLevel,
  style: 'short' | 'full' = 'short'
): string {
  switch (energy) {
    case 'Low Admin':
      return style === 'full' ? 'Quick & Easy (15–30m)' : 'Quick & Easy';
    case 'Medium Ops':
      return style === 'full' ? 'Steady Focus (45–60m)' : 'Steady Focus';
    case 'High Build':
      return style === 'full' ? 'Deep Focus (2h+)' : 'Deep Focus';
  }
}

export function formatDelegationLabel(
  status?: 'Actionable' | 'Waiting On'
): string {
  return status === 'Waiting On' ? 'Waiting' : 'Next Steps';
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const locale =
    currency === 'INR' ? 'en-IN' : currency === 'EUR' ? 'en-IE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
