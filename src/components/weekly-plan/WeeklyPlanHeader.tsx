import {
  RiAddLine,
  RiCalendarScheduleLine,
  RiFlashlightLine,
  RiLayoutColumnLine,
  RiLayoutGridLine,
  RiLockLine,
} from 'react-icons/ri';
import { formatDuration, type WeeklyPlanViewMode } from '../../utils/weeklyPlan';

interface WeeklyPlanHeaderProps {
  viewMode: WeeklyPlanViewMode;
  onChangeView: (mode: WeeklyPlanViewMode) => void;
  focusMinutesPerWeek: number;
  onAddBlock: () => void;
}

const VIEW_OPTIONS: {
  id: WeeklyPlanViewMode;
  label: string;
  Icon: typeof RiLayoutGridLine;
}[] = [
  { id: 'cards', label: 'Cards', Icon: RiLayoutGridLine },
  { id: 'timeline', label: 'Timeline (Grid)', Icon: RiCalendarScheduleLine },
  { id: 'split', label: 'Split View', Icon: RiLayoutColumnLine },
];

export function WeeklyPlanHeader({
  viewMode,
  onChangeView,
  focusMinutesPerWeek,
  onAddBlock,
}: WeeklyPlanHeaderProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <div className="text-[11.5px] font-medium text-[#6B7280]">
            Planning <span className="mx-1 text-[#CBD5E1]">/</span>{' '}
            <span className="text-[#18181B]">Weekly Plan</span>
          </div>
          <h1 className="mt-1 text-[22px] font-bold tracking-[-0.025em] text-[#18181B]">
            Weekly Plan
          </h1>
          <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
            Keep daily tasks out of your weekly template. Assign Active projects to open focus blocks instead.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 xl:flex-nowrap">
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#475569]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9CA3AF]" />
            Fixed
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[11px] font-semibold text-[#15803D]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            Focus
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-2 py-1 text-[11px] font-medium text-[#475569]">
            <RiLockLine className="h-3 w-3 text-[#64748B]" />
            Protected
          </span>

          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] tabular-nums">
            <RiFlashlightLine className="h-3.5 w-3.5 text-[#16A34A]" />
            {formatDuration(focusMinutesPerWeek)} Focus / wk
          </span>

          <button
            type="button"
            onClick={onAddBlock}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#18181B] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#27272A]"
          >
            <RiAddLine className="h-4 w-4" />
            Add Block
          </button>
        </div>
      </div>

      {/* Segmented View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Weekly Plan view mode"
          className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white p-1"
        >
          {VIEW_OPTIONS.map(({ id, label, Icon }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeView(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#64748B] hover:bg-[#F3F4F6] hover:text-[#18181B]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
