import { useEffect, useRef } from 'react';
import { RiCheckLine, RiHistoryLine, RiLock2Line } from 'react-icons/ri';
import type { WeekEnergy } from '../../utils/weeklyReview';

const ENERGY_OPTIONS: WeekEnergy[] = ['Low', 'Steady', 'Strong', 'Peak'];

function AutoResizeTextarea({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (val: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(82, el.scrollHeight)}px`;
  }, [value]);

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[12px] font-semibold text-[#374151]"
      >
        {label} <span className="font-normal text-[#9CA3AF]">(Optional)</span>
      </label>
      <textarea
        id={id}
        ref={ref}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full resize-none overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] transition-colors focus:border-[#5B5BD6] focus:bg-white focus:outline-none"
      />
    </div>
  );
}

interface ReviewStepReflectLockProps {
  biggestWin: string;
  whatSlowedDown: string;
  nextWeekTweak: string;
  weekEnergy: WeekEnergy | null;
  saving: boolean;
  isCompleted: boolean;
  completedAt: string | null;
  onChangeField: (
    field: 'biggestWin' | 'whatSlowedDown' | 'nextWeekTweak' | 'weekEnergy',
    value: string | WeekEnergy | null
  ) => void;
  onComplete: () => void;
  onOpenPastReviews: () => void;
}

export function ReviewStepReflectLock({
  biggestWin,
  whatSlowedDown,
  nextWeekTweak,
  weekEnergy,
  saving,
  isCompleted,
  completedAt,
  onChangeField,
  onComplete,
  onOpenPastReviews,
}: ReviewStepReflectLockProps) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#18181B]">
          Reflect &amp; Lock In
        </h2>
        <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
          Capture a brief snapshot of the week before archiving it permanently in Past Reviews.
        </p>
      </div>

      {isCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
              <RiCheckLine className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[13px] font-bold text-[#14532D]">
                Weekly Review saved permanently
              </div>
              <div className="text-[11.5px] text-[#15803D] tabular-nums">
                {completedAt
                  ? `Locked on ${new Date(completedAt).toLocaleString()}`
                  : 'Snapshot archived in Past Reviews'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPastReviews}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
          >
            <RiHistoryLine className="h-3.5 w-3.5" />
            View Past Reviews
          </button>
        </div>
      )}

      <div className="space-y-4">
        <AutoResizeTextarea
          id="wr-biggest-win"
          label="Biggest win this week"
          value={biggestWin}
          onChange={(v) => onChangeField('biggestWin', v)}
          placeholder="What moved the needle or felt genuinely energizing?"
        />
        <AutoResizeTextarea
          id="wr-slowed-down"
          label="What slowed me down or drained energy?"
          value={whatSlowedDown}
          onChange={(v) => onChangeField('whatSlowedDown', v)}
          placeholder="Any blockers, context switching, or late nights?"
        />
        <AutoResizeTextarea
          id="wr-next-tweak"
          label="One tweak for next week"
          value={nextWeekTweak}
          onChange={(v) => onChangeField('nextWeekTweak', v)}
          placeholder="One small adjustment to make next week smoother..."
        />
      </div>

      {/* Week Energy Selector */}
      <div>
        <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
          Week Energy
        </div>
        <div className="flex flex-wrap gap-2">
          {ENERGY_OPTIONS.map((opt) => {
            const selected = weekEnergy === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeField('weekEnergy', opt)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[12.5px] font-semibold transition-colors ${
                  selected
                    ? 'border-[#16A34A] bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1] hover:bg-[#F9FAFB]'
                }`}
              >
                {selected && <RiCheckLine className="h-3.5 w-3.5 text-[#16A34A]" />}
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      {/* Complete Weekly Review Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-4">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#6B7280]">
          <RiLock2Line className="h-3.5 w-3.5" />
          Freezes KPIs, Outcomes &amp; Reflections in Supabase
        </span>

        <button
          type="button"
          disabled={saving}
          onClick={onComplete}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-60"
        >
          <RiCheckLine className="h-4 w-4" />
          {saving
            ? 'Saving Snapshot…'
            : isCompleted
              ? 'Update Completed Snapshot'
              : 'Complete Weekly Review'}
        </button>
      </div>
    </div>
  );
}
