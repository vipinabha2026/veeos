import { RiHistoryLine } from 'react-icons/ri';
import type { Zone } from '../../types/cadence';
import { getZoneAccentTokens } from '../../utils/weeklyReview';

interface WeeklyReviewHeaderProps {
  weekRangeLabel: string;
  activeZone: Zone;
  step: number;
  isCompleted?: boolean;
  savedCount: number;
  syncBadge: { label: string; tone: 'emerald' | 'indigo' | 'slate' | 'amber' };
  onOpenPastReviews: () => void;
}

export function WeeklyReviewHeader({
  weekRangeLabel,
  activeZone,
  step,
  isCompleted = false,
  savedCount,
  syncBadge,
  onOpenPastReviews,
}: WeeklyReviewHeaderProps) {
  const accent = getZoneAccentTokens(activeZone);
  const badgeClasses =
    syncBadge.tone === 'emerald'
      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
      : syncBadge.tone === 'amber'
        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
        : syncBadge.tone === 'indigo'
          ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]'
          : 'border-[#E5E7EB] bg-white text-[#64748B]';

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="text-[11.5px] font-medium text-[#6B7280]">
          Planning <span className="mx-1 text-[#CBD5E1]">/</span>{' '}
          <span className="text-[#18181B]">Weekly Review</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#18181B]">
            Weekly Review
          </h1>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${badgeClasses}`}
          >
            {syncBadge.label}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-[#6B7280] tabular-nums">
          {weekRangeLabel} · {activeZone} Zone · ~15 min Sunday reset
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-3">
        <button
          type="button"
          onClick={onOpenPastReviews}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#18181B] shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:bg-[#F9FAFB]"
        >
          <RiHistoryLine className="h-4 w-4 text-[#64748B]" />
          <span>Past Reviews</span>
          <span className="rounded-full bg-[#F3F4F6] px-1.5 py-0.2 text-[10.5px] font-semibold text-[#475569] tabular-nums">
            {savedCount}
          </span>
        </button>

        {!isCompleted && (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold tabular-nums"
            style={{
              backgroundColor: accent.softBg,
              borderColor: accent.softBorder,
              color: accent.softText,
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: accent.primary }}
            />
            Step {step} of 4
          </span>
        )}
      </div>
    </div>
  );
}
