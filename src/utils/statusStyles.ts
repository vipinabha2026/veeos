import {
  DEFAULT_BOARD_STATUSES,
  type BoardStatusColor,
  type BoardStatusColumn,
  type CadenceState,
  type ProjectStatus,
  type Task,
} from '../types/cadence';

export function getProjectStatusStyle(status: ProjectStatus): {
  pillClass: string;
  selectClass: string;
  dotColor: string;
} {
  switch (status) {
    case 'Active':
      return {
        pillClass:
          'border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]',
        selectClass:
          'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]',
        dotColor: '#16A34A',
      };
    case 'Parked':
      return {
        pillClass:
          'border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
        selectClass:
          'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
        dotColor: '#D97706',
      };
    case 'Completed':
      return {
        pillClass:
          'border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
        selectClass:
          'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
        dotColor: '#2563EB',
      };
    case 'Maintenance':
    default:
      return {
        pillClass:
          'border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]',
        selectClass:
          'border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]',
        dotColor: '#7C3AED',
      };
  }
}

export const BOARD_STATUS_COLOR_OPTIONS: Array<{
  value: BoardStatusColor;
  label: string;
  dotHex: string;
}> = [
  { value: 'amber', label: 'Amber', dotHex: '#D97706' },
  { value: 'blue', label: 'Blue', dotHex: '#2563EB' },
  { value: 'emerald', label: 'Green', dotHex: '#059669' },
  { value: 'violet', label: 'Violet', dotHex: '#7C3AED' },
  { value: 'rose', label: 'Rose', dotHex: '#E11D48' },
  { value: 'slate', label: 'Slate', dotHex: '#475569' },
];

export function getBoardStatusStyle(color: BoardStatusColor): {
  columnBorder: string;
  columnTint: string;
  headerText: string;
  countBadge: string;
  pillClass: string;
  dotColor: string;
} {
  switch (color) {
    case 'amber':
      return {
        columnBorder: 'border-[#FDE68A]',
        columnTint: 'bg-[#FFFBEB]/45',
        headerText: 'text-[#B45309]',
        countBadge: 'border-[#FDE68A] bg-white text-[#92400E]',
        pillClass: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
        dotColor: '#D97706',
      };
    case 'blue':
      return {
        columnBorder: 'border-[#BFDBFE]',
        columnTint: 'bg-[#EFF6FF]/45',
        headerText: 'text-[#1D4ED8]',
        countBadge: 'border-[#BFDBFE] bg-white text-[#1E40AF]',
        pillClass: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
        dotColor: '#2563EB',
      };
    case 'emerald':
      return {
        columnBorder: 'border-[#BBF7D0]',
        columnTint: 'bg-[#ECFDF5]/45',
        headerText: 'text-[#047857]',
        countBadge: 'border-[#BBF7D0] bg-white text-[#065F46]',
        pillClass: 'border-[#BBF7D0] bg-[#ECFDF5] text-[#065F46]',
        dotColor: '#059669',
      };
    case 'violet':
      return {
        columnBorder: 'border-[#DDD6FE]',
        columnTint: 'bg-[#F5F3FF]/45',
        headerText: 'text-[#6D28D9]',
        countBadge: 'border-[#DDD6FE] bg-white text-[#5B21B6]',
        pillClass: 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]',
        dotColor: '#7C3AED',
      };
    case 'rose':
      return {
        columnBorder: 'border-[#FECDD3]',
        columnTint: 'bg-[#FFF1F2]/45',
        headerText: 'text-[#BE123C]',
        countBadge: 'border-[#FECDD3] bg-white text-[#9F1239]',
        pillClass: 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]',
        dotColor: '#E11D48',
      };
    case 'slate':
    default:
      return {
        columnBorder: 'border-[#E2E8F0]',
        columnTint: 'bg-[#F8FAFC]/65',
        headerText: 'text-[#334155]',
        countBadge: 'border-[#E2E8F0] bg-white text-[#1E293B]',
        pillClass: 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]',
        dotColor: '#475569',
      };
  }
}

export function resolveBoardStatuses(
  state: Pick<CadenceState, 'boardStatuses' | 'taskStatuses'>
): BoardStatusColumn[] {
  if (Array.isArray(state.boardStatuses) && state.boardStatuses.length > 0) {
    return state.boardStatuses;
  }
  const activeLabel = state.taskStatuses?.[0] || 'Next Steps (In Progress)';
  const waitingLabel = state.taskStatuses?.[1] || 'Waiting (Team / Review)';
  return [
    { ...DEFAULT_BOARD_STATUSES[0], label: waitingLabel },
    { ...DEFAULT_BOARD_STATUSES[1], label: activeLabel },
    DEFAULT_BOARD_STATUSES[2],
  ];
}

export function getTaskBoardColumnId(
  task: Pick<Task, 'status' | 'delegationStatus' | 'boardStatus'>,
  columns: BoardStatusColumn[]
): string {
  const doneCol = columns.find((c) => c.kind === 'done');
  const waitingCol = columns.find((c) => c.kind === 'waiting');
  const activeCol =
    columns.find((c) => c.kind === 'active') ??
    columns.find((c) => c.kind !== 'done');

  if (task.status === 'Completed') {
    if (
      task.boardStatus &&
      columns.some((c) => c.id === task.boardStatus && c.kind === 'done')
    ) {
      return task.boardStatus;
    }
    return doneCol?.id ?? 'Completed';
  }

  if (
    task.boardStatus &&
    columns.some((c) => c.id === task.boardStatus && c.kind !== 'done')
  ) {
    return task.boardStatus;
  }

  if (task.delegationStatus === 'Waiting On') {
    return waitingCol?.id ?? activeCol?.id ?? 'Waiting On';
  }

  return activeCol?.id ?? 'Actionable';
}
