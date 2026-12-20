import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RiArrowDownSLine,
  RiBatteryChargeLine,
  RiBatteryLowLine,
  RiCalendarCheckLine,
  RiCheckLine,
  RiFireLine,
  RiFlashlightLine,
  RiHistoryLine,
  RiLock2Line,
  RiPencilLine,
} from 'react-icons/ri';
import { formatDuration } from '../../utils/weeklyPlan';
import {
  formatWeekRangeLabel,
  type WeekEnergy,
  type WeeklyReviewRecord,
} from '../../utils/weeklyReview';

const ENERGY_LEVELS: {
  value: WeekEnergy;
  pct: number;
  label: string;
  hint: string;
  barColor: string;
  glowColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  Icon: typeof RiFlashlightLine;
}[] = [
  {
    value: 'Low',
    pct: 25,
    label: 'Low',
    hint: 'Drained — protect rest',
    barColor: 'linear-gradient(90deg, #F59E0B 0%, #FB923C 100%)',
    glowColor: 'rgba(245, 158, 11, 0.35)',
    pillBg: '#FFFBEB',
    pillBorder: '#FCD34D',
    pillText: '#B45309',
    Icon: RiBatteryLowLine,
  },
  {
    value: 'Steady',
    pct: 50,
    label: 'Steady',
    hint: 'Balanced pace',
    barColor: 'linear-gradient(90deg, #F59E0B 0%, #6366F1 100%)',
    glowColor: 'rgba(99, 102, 241, 0.32)',
    pillBg: '#EEF2FF',
    pillBorder: '#A5B4FC',
    pillText: '#4338CA',
    Icon: RiBatteryChargeLine,
  },
  {
    value: 'Strong',
    pct: 75,
    label: 'Strong',
    hint: 'Solid momentum',
    barColor: 'linear-gradient(90deg, #6366F1 0%, #10B981 100%)',
    glowColor: 'rgba(16, 185, 129, 0.34)',
    pillBg: '#ECFDF5',
    pillBorder: '#6EE7B7',
    pillText: '#047857',
    Icon: RiFlashlightLine,
  },
  {
    value: 'Peak',
    pct: 100,
    label: 'Peak',
    hint: 'All-time flow',
    barColor: 'linear-gradient(90deg, #10B981 0%, #16A34A 50%, #059669 100%)',
    glowColor: 'rgba(22, 163, 74, 0.42)',
    pillBg: '#F0FDF4',
    pillBorder: '#4ADE80',
    pillText: '#15803D',
    Icon: RiFireLine,
  },
];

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
  currentReview: WeeklyReviewRecord | null;
  pastReviews: WeeklyReviewRecord[];
  onChangeField: (
    field: 'biggestWin' | 'whatSlowedDown' | 'nextWeekTweak' | 'weekEnergy',
    value: string | WeekEnergy | null
  ) => void;
  onComplete: () => Promise<void> | void;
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
  currentReview,
  pastReviews,
  onChangeField,
  onComplete,
  onOpenPastReviews,
}: ReviewStepReflectLockProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const activeEnergyIdx = weekEnergy
    ? ENERGY_LEVELS.findIndex((e) => e.value === weekEnergy)
    : -1;
  const activeEnergyMeta =
    activeEnergyIdx >= 0 ? ENERGY_LEVELS[activeEnergyIdx] : null;
  const ActiveEnergyIcon = activeEnergyMeta?.Icon ?? RiFlashlightLine;

  const olderReviews = useMemo(
    () =>
      pastReviews
        .filter(
          (r) =>
            r.status === 'completed' &&
            (!currentReview ||
              !(
                r.zone === currentReview.zone &&
                r.week_start === currentReview.week_start
              ))
        )
        .sort((a, b) => b.week_start.localeCompare(a.week_start)),
    [pastReviews, currentReview]
  );

  const showLockedSummary = isCompleted && !isEditing;

  const submittedWin = currentReview?.biggest_win ?? biggestWin;
  const submittedSlow = currentReview?.what_slowed_down ?? whatSlowedDown;
  const submittedTweak = currentReview?.next_week_tweak ?? nextWeekTweak;
  const submittedEnergy = currentReview?.week_energy ?? weekEnergy;
  const submittedEnergyMeta = submittedEnergy
    ? ENERGY_LEVELS.find((e) => e.value === submittedEnergy) ?? null
    : null;
  const SubmittedEnergyIcon = submittedEnergyMeta?.Icon ?? RiFlashlightLine;

  const handleSubmitClick = async () => {
    await onComplete();
    setIsEditing(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#18181B]">
            {showLockedSummary ? 'Weekly Review Submitted' : 'Reflect & Lock In'}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
            {showLockedSummary
              ? 'This week’s snapshot is locked permanently. A fresh blank review opens Sunday night.'
              : 'Capture a brief snapshot of the week before archiving it permanently in Past Reviews.'}
          </p>
        </div>

        {showLockedSummary && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenPastReviews}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#18181B] hover:bg-[#F3F4F6]"
            >
              <RiHistoryLine className="h-3.5 w-3.5 text-[#64748B]" />
              Archive
            </button>
          </div>
        )}
      </div>

      {/* LOCKED SUBMITTED VIEW (hides open form until Edit icon is clicked) */}
      {showLockedSummary ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="overflow-hidden rounded-xl border border-[#BBF7D0] bg-white">
            {/* Green Status Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCFCE7] bg-[#F0FDF4] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <motion.span
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white"
                >
                  <RiCheckLine className="h-4.5 w-4.5" />
                </motion.span>
                <div>
                  <div className="text-[13.5px] font-bold text-[#14532D]">
                    Weekly Review saved permanently
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#15803D] tabular-nums">
                    <span>
                      {completedAt
                        ? `Locked on ${new Date(completedAt).toLocaleString()}`
                        : 'Snapshot archived in Past Reviews'}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <RiCalendarCheckLine className="h-3.5 w-3.5" />
                      New review opens Sunday night
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7]"
              >
                <RiPencilLine className="h-3.5 w-3.5" />
                Edit
              </button>
            </div>

            {/* Read-only Snapshot Summary */}
            <div className="space-y-4 p-4 sm:p-5">
              {/* Energy Summary Bar */}
              {submittedEnergyMeta && (
                <div className="flex flex-col gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#18181B]">
                      <SubmittedEnergyIcon
                        className="h-4 w-4"
                        style={{ color: submittedEnergyMeta.pillText }}
                      />
                      Week Energy: {submittedEnergyMeta.label}
                      <span className="font-normal text-[#6B7280]">
                        · {submittedEnergyMeta.hint}
                      </span>
                    </span>
                    <span
                      className="rounded-full border px-2 py-0.2 text-[10.5px] font-bold tabular-nums"
                      style={{
                        backgroundColor: submittedEnergyMeta.pillBg,
                        borderColor: submittedEnergyMeta.pillBorder,
                        color: submittedEnergyMeta.pillText,
                      }}
                    >
                      {submittedEnergyMeta.pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${submittedEnergyMeta.pct}%`,
                        background: submittedEnergyMeta.barColor,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Reflection Read-only Grid */}
              <div className="grid grid-cols-1 gap-3">
                <div className="rounded-xl border border-[#F1F5F9] bg-[#FCFCFD] px-3.5 py-2.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#64748B]">
                    Biggest win this week
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#18181B]">
                    {submittedWin.trim() || '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#F1F5F9] bg-[#FCFCFD] px-3.5 py-2.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#64748B]">
                    What slowed me down or drained energy
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#18181B]">
                    {submittedSlow.trim() || '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#F1F5F9] bg-[#FCFCFD] px-3.5 py-2.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#64748B]">
                    One tweak for next week
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#18181B]">
                    {submittedTweak.trim() || '—'}
                  </p>
                </div>
              </div>

              {/* Compact KPI Strip */}
              {currentReview && (
                <div className="flex flex-wrap items-center gap-3 border-t border-[#F1F5F9] pt-3 text-[11.5px] text-[#6B7280] tabular-nums">
                  <span>
                    <strong className="font-semibold text-[#18181B]">
                      {currentReview.tasks_completed_count}
                    </strong>{' '}
                    tasks done
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="font-semibold text-[#18181B]">
                      {formatDuration(currentReview.focus_minutes_logged)}
                    </strong>{' '}
                    focus logged
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="font-semibold text-[#18181B]">
                      {currentReview.notes_sorted_count}
                    </strong>{' '}
                    notes sorted
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Older Past Reviews List (excludes current week shown above) */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                Previous Past Reviews ({olderReviews.length})
              </span>
              <button
                type="button"
                onClick={onOpenPastReviews}
                className="text-[11px] font-semibold text-[#5B5BD6] hover:underline"
              >
                Open Full Archive
              </button>
            </div>

            {olderReviews.length === 0 ? (
              <p className="text-[12px] text-[#6B7280]">
                No earlier weeks archived yet. Next Sunday night’s review will start fresh while this week moves here automatically.
              </p>
            ) : (
              <div className="space-y-2">
                {olderReviews.slice(0, 6).map((rev) => {
                  const isOpen = expandedId === rev.id;
                  return (
                    <div
                      key={rev.id}
                      className="overflow-hidden rounded-lg border border-[#E5E7EB] bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : rev.id)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F9FAFB]"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="text-[12.5px] font-bold text-[#18181B] tabular-nums">
                            {formatWeekRangeLabel(rev.week_start, rev.week_end)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.2 text-[10px] font-semibold capitalize ${
                              rev.zone === 'personal'
                                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                                : 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]'
                            }`}
                          >
                            {rev.zone}
                          </span>
                          {rev.week_energy && (
                            <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.2 text-[10px] font-semibold text-[#15803D]">
                              {rev.week_energy}
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5 text-[11px] text-[#6B7280] tabular-nums">
                          <span>{rev.tasks_completed_count} done</span>
                          <span>{formatDuration(rev.focus_minutes_logged)} focus</span>
                          <RiArrowDownSLine
                            className={`h-4 w-4 text-[#94A3B8] transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.16 }}
                            className="overflow-hidden border-t border-[#F1F5F9] bg-[#FCFCFD] px-3.5 py-3 text-[12px]"
                          >
                            {(rev.top_outcomes ?? []).filter((o) => o.text.trim()).length > 0 && (
                              <div className="mb-2">
                                <span className="font-semibold text-[#64748B]">Top Outcomes: </span>
                                <span className="text-[#18181B]">
                                  {rev.top_outcomes
                                    .filter((o) => o.text.trim())
                                    .map((o) => o.text)
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                            <div>
                              <span className="font-semibold text-[#64748B]">Biggest win: </span>
                              <span className="text-[#18181B]">{rev.biggest_win || '—'}</span>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      ) : (
        <>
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

      {/* Animated Week Energy Bar & Selector */}
      <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <motion.span
              key={weekEnergy ?? 'none'}
              initial={{ scale: 0.75, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 18 }}
              className="flex h-7 w-7 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: activeEnergyMeta?.pillBg ?? '#FFFFFF',
                borderColor: activeEnergyMeta?.pillBorder ?? '#E5E7EB',
                color: activeEnergyMeta?.pillText ?? '#64748B',
              }}
            >
              <ActiveEnergyIcon className="h-4 w-4" />
            </motion.span>
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                Week Energy
              </div>
              <div className="text-[12px] font-semibold text-[#18181B]">
                {activeEnergyMeta
                  ? `${activeEnergyMeta.label} · ${activeEnergyMeta.hint}`
                  : 'Slide or tap the bar to set your energy level'}
              </div>
            </div>
          </div>

          {activeEnergyMeta && (
            <motion.span
              key={activeEnergyMeta.value}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: activeEnergyMeta.pillBg,
                borderColor: activeEnergyMeta.pillBorder,
                color: activeEnergyMeta.pillText,
              }}
            >
              {activeEnergyMeta.pct}%
            </motion.span>
          )}
        </div>

        {/* Animated Gradient Progress Bar + Interactive Range Slider */}
        <div className="relative mt-4 flex h-6 items-center">
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
            <motion.div
              className="relative h-full rounded-full"
              initial={false}
              animate={{
                width: `${activeEnergyMeta?.pct ?? 0}%`,
                background:
                  activeEnergyMeta?.barColor ??
                  'linear-gradient(90deg, #CBD5E1, #CBD5E1)',
                boxShadow: activeEnergyMeta
                  ? `0 0 12px ${activeEnergyMeta.glowColor}`
                  : 'none',
              }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            >
              {activeEnergyMeta && (
                <motion.div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{
                    repeat: Infinity,
                    duration: 2.2,
                    ease: 'linear',
                  }}
                />
              )}
            </motion.div>
          </div>

          {/* Animated Thumb Dot */}
          {activeEnergyMeta && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
              initial={false}
              animate={{
                left: `calc(${activeEnergyMeta.pct}% - ${activeEnergyMeta.pct === 100 ? 10 : 0}px)`,
                backgroundColor: activeEnergyMeta.pillText,
                scale: [1, 1.18, 1],
              }}
              transition={{
                left: { type: 'spring', stiffness: 280, damping: 24 },
                scale: { duration: 0.35 },
              }}
            />
          )}

          {/* Invisible accessible range slider overlaying the bar */}
          <input
            type="range"
            min={0}
            max={3}
            step={1}
            aria-label="Week Energy Level"
            value={activeEnergyIdx >= 0 ? activeEnergyIdx : 1}
            onChange={(e) => {
              const idx = Number(e.target.value);
              const picked = ENERGY_LEVELS[idx];
              if (picked) onChangeField('weekEnergy', picked.value);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Stepped Pill Buttons synced with bar */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ENERGY_LEVELS.map((opt) => {
            const selected = weekEnergy === opt.value;
            const OptIcon = opt.Icon;
            return (
              <motion.button
                key={opt.value}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onChangeField('weekEnergy', opt.value)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-semibold transition-colors"
                style={
                  selected
                    ? {
                        backgroundColor: opt.pillBg,
                        borderColor: opt.pillBorder,
                        color: opt.pillText,
                      }
                    : {
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E5E7EB',
                        color: '#475569',
                      }
                }
              >
                {selected ? (
                  <RiCheckLine className="h-3.5 w-3.5" />
                ) : (
                  <OptIcon className="h-3.5 w-3.5 opacity-70" />
                )}
                {opt.label}
              </motion.button>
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

        <div className="flex items-center gap-2">
          {isCompleted && (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F3F4F6]"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmitClick()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-60"
          >
            <RiCheckLine className="h-4 w-4" />
            {saving
              ? 'Saving Snapshot…'
              : isCompleted
                ? 'Save Changes'
                : 'Complete Weekly Review'}
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
