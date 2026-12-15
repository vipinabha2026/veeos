import type {
  AssetClass,
  CadenceState,
  EnergyLevel,
  EnergyRequired,
  FinanceBucket,
  PriorityLevel,
  ProjectStatus,
  Task,
  ViewId,
  Zone,
} from './cadence';

export type CopilotBadgeZone = 'Work' | 'Projects' | 'Personal' | 'Finances';
export type CopilotZoneFilter = 'All' | Zone;
export type CopilotModelId = 'gemini-3.5-flash-lite' | 'gemini-3.5-pro';

export interface CopilotAction {
  type?:
    | 'add_task'
    | 'createTask'
    | 'CREATE_TASK'
    | 'add_reminder'
    | 'CREATE_EVENT'
    | 'reschedule_event'
    | 'updateScheduleBlocks'
    | 'UPDATE_EVENT'
    | 'DELETE_EVENT'
    | 'defer_task'
    | 'deferTasksToDate'
    | 'drop_task'
    | 'prioritize_task'
    | 'shift_on_overrun'
    | 'add_note'
    | 'createNote'
    | 'add_transaction'
    | 'LOG_EXPENSE'
    | 'update_investment'
    | 'updateAssetAllocation'
    | 'update_land_plot'
    | 'update_reserve_goal'
    | 'add_grocery'
    | 'add_wishlist'
    | 'add_trip'
    | 'ADD_SPACE_ITEMS'
    | 'LOG_TIME'
    | 'LOG_HABIT'
    | 'COMPLETE_TASK'
    | 'BULK_UPDATE_TASKS'
    | 'SAFE_DELETE_TASKS'
    | 'PARK_TASK'
    | 'UNPARK_SCHEDULE_TASK'
    | 'PARK_PROJECT'
    | 'CREATE_PROJECT'
    | 'UPDATE_TASK'
    | 'CREATE_PROJECT_AND_TASK';
  id?: string;
  actionType?: string;
  targetSpace?: string;
  items?: string[];
  diffFrom?: string;
  diffTo?: string;
  title?: string;
  content?: string;
  projectId?: string;
  taskId?: string;
  reminderId?: string;
  plotId?: string;
  goalId?: string;
  zone?: Zone;
  projectTag?: string;
  projectName?: string;
  projectStatus?: ProjectStatus;
  slot?: string;
  assignee?: string;
  delegationStatus?: 'Actionable' | 'Waiting On';
  taskStatus?: Task['status'];
  priority?: PriorityLevel;
  energyRequired?: EnergyRequired;
  energy?: EnergyLevel;
  durationMinutes?: number;
  overrunMinutes?: number;
  date?: string;
  time?: string;
  startTime?: string;
  endTime?: string;
  category?: string;
  txType?: 'Income' | 'Expense';
  bucket?: FinanceBucket;
  amount?: number;
  projectedMonthlyRent?: number;
  investmentName?: string;
  assetClass?: AssetClass;
  investedAmount?: number;
  currentValue?: number;
  destination?: string;
  dates?: string;
  budget?: number;
  hours?: number;
  recurrenceRule?: 'Daily' | 'Weekdays' | 'Weekly' | 'Monthly';
  recurrenceLabel?: string;
  taskIds?: string[];
  targetDate?: string;
  habitTitle?: string;
  note?: string;
}

export interface ClarificationOption {
  value: string;
  label: string;
  meta?: string;
}

export interface ClarificationField {
  key: string;
  label: string;
  control: 'dropdown' | 'chips' | 'radio';
  required?: boolean;
  default?: string;
  options: Array<string | ClarificationOption>;
}

export interface ClarificationPromptPayload {
  type: 'clarification_prompt';
  draft_summary: string;
  draft_data: {
    log_type?:
      | 'expense'
      | 'income'
      | 'time_log'
      | 'task_reschedule'
      | 'task_create'
      | 'event_create'
      | 'multi_capture'
      | 'project_resolution';
    amount?: number;
    date?: string;
    title?: string;
    durationMinutes?: number;
    hours?: number;
    zone?: Zone;
    projectTag?: string;
    missingProjectName?: string;
    time?: string;
    recurrenceRule?: 'Daily' | 'Weekdays' | 'Weekly' | 'Monthly';
    candidateTasks?: Array<{
      id: string;
      title: string;
      zone: Zone;
      dueDate?: string;
    }>;
    batchItems?: CopilotAction[];
    [key: string]: unknown;
  };
  missing_fields: ClarificationField[];
  resolved?: boolean;
  resolvedSummary?: string;
  previousState?: CadenceState;
}

export interface BreakdownTaskDraft {
  id: string;
  title: string;
  durationMinutes: number;
  energyLabel: 'High focus' | 'Medium' | 'Low energy';
  zone: Zone;
  projectTag?: string;
  selected?: boolean;
}

export interface OverdueTriageItem {
  id: string;
  title: string;
  zone: Zone;
  dueDate?: string;
  priority?: string;
  decision?: 'do_today' | 'reschedule' | 'drop';
}

export interface StrategicDecisionOption {
  id: string;
  label: string;
  summary: string;
  actions: CopilotAction[];
}

export interface StrategicDecisionPayload {
  recommendation: string;
  factors: string[];
  tradeOffs: {
    gain: string;
    slip: string;
  };
  options: StrategicDecisionOption[];
  appliedOptionId?: string;
  previousState?: CadenceState;
}

export interface ExecutionStepItem {
  id: string;
  description: string;
  zone: CopilotBadgeZone;
  completed: boolean;
}

export interface ProposedDiffRow {
  id: string;
  zone: CopilotBadgeZone;
  itemTitle: string;
  currentValue: string;
  proposedValue: string;
  projectId?: string;
  projectBadge?: string;
  statusBadge?: 'Parked' | 'Scheduled' | 'Todo';
  calendarSyncedBadge?: boolean;
  createdTaskId?: string;
  action: CopilotAction;
}

export interface ExecutionProposal {
  id: string;
  title: string;
  summary?: string;
  steps: ExecutionStepItem[];
  diffs: ProposedDiffRow[];
  status: 'proposed' | 'editing' | 'applied' | 'reverted' | 'dismissed';
  appliedSummary?: string;
  previousState?: CadenceState;
  targetView?: ViewId;
  targetSpaceId?: string;
}

export interface CopilotEntityMention {
  id: string;
  name: string;
  kind: 'Project' | 'Asset' | 'Space' | 'Event';
  zone: CopilotBadgeZone;
  meta: string;
}

export const VIEW_DISPLAY_NAMES: Record<ViewId, string> = {
  dashboard: 'Home',
  calendar: 'Calendar',
  notes: 'Notes',
  reports: 'Reports',
  startups: 'Projects',
  career: 'Work & Career',
  finance: 'Finances',
  assets: 'Assets & Property',
  vault: 'Vault & Docs',
  life: 'Family & Travel',
  spaces: 'Spaces',
  wishlist: 'Wishlist & Movies',
  blueprint: 'Weekly Plan',
  reset: 'Weekly Review',
  integrations: 'Connected Apps',
  settings: 'Settings',
};

export const COPILOT_ZONE_STYLES: Record<
  CopilotBadgeZone,
  { bg: string; text: string; border: string; label: string }
> = {
  Work: {
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#2563EB]',
    border: 'border-[#BFDBFE]',
    label: 'WORK',
  },
  Projects: {
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#059669]',
    border: 'border-[#A7F3D0]',
    label: 'PROJECTS',
  },
  Personal: {
    bg: 'bg-[#FFFBEB]',
    text: 'text-[#D97706]',
    border: 'border-[#FDE68A]',
    label: 'PERSONAL',
  },
  Finances: {
    bg: 'bg-[#F5F3FF]',
    text: 'text-[#7C3AED]',
    border: 'border-[#DDD6FE]',
    label: 'FINANCES',
  },
};
