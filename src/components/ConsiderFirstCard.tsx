import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { ViewId, Zone } from '../types/cadence';
import {
  analyzeConsiderFirst,
  buildAiSystemContext,
  isTaskSnoozedRecently,
} from '../utils/aiIntelligence';
import { formatEnergyRequiredLabel } from '../utils/zoneFirewall';
import {
  playSnoozeSound,
  playTaskCompleteSound,
  unlockAudioContext,
} from '../utils/soundEffects';
import { formatTime12h, formatTimeRange12h } from '../utils/timeFormat';
import {
  AlarmClockIcon,
  CircleCheckIcon,
  PauseIcon,
  PlayIcon,
} from './Icons';

interface ConsiderFirstCardProps {
  onNavigate?: (view: ViewId) => void;
}

const ZONE_BADGE_STYLES: Record<Zone, string> = {
  Work: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  Projects: 'bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]',
  Personal: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
};

export function ConsiderFirstCard({ onNavigate }: ConsiderFirstCardProps) {
  const {
    state,
    activeSprintTaskId,
    sprintPaused,
    startSprint,
    toggleSprintPause,
    toggleTask,
    snoozeTask,
    unsnoozeAllTasks,
    scheduleTaskToSlot,
  } = useCadence();

  const effectiveZone: Zone = state.partnerMode ? 'Personal' : state.activeZone;
  // Defaults strictly to activeZone Only (preserving focus), with explicit All Zones toggle
  const [scopeMode, setScopeMode] = useState<'zone' | 'all'>('zone');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [snoozingId, setSnoozingId] = useState<string | null>(null);
  const [showAfterHoursOverride, setShowAfterHoursOverride] = useState(false);
  const noteTimerRef = useRef<number | null>(null);

  const showFloatingNote = (msg: string, ms = 3200) => {
    setStatusNote(msg);
    if (noteTimerRef.current !== null) {
      window.clearTimeout(noteTimerRef.current);
    }
    noteTimerRef.current = window.setTimeout(() => {
      setStatusNote(null);
      noteTimerRef.current = null;
    }, ms);
  };

  const sysCtx = useMemo(() => buildAiSystemContext(state), [state]);

  const snoozedInScope = useMemo(
    () =>
      sysCtx.allPendingTasks.filter((t) => {
        if (scopeMode === 'zone' && t.zone !== effectiveZone) return false;
        return t.assignee === 'Me' && isTaskSnoozedRecently(t);
      }),
    [sysCtx.allPendingTasks, scopeMode, effectiveZone]
  );

  const recommendations = useMemo(() => {
    if (scopeMode === 'zone') {
      return analyzeConsiderFirst(sysCtx, {
        strictZone: effectiveZone,
        anonymizeCrossZoneEvents: true,
        includeAfterHours: showAfterHoursOverride,
      });
    }
    return analyzeConsiderFirst(sysCtx, {
      includeAfterHours: showAfterHoursOverride,
    });
  }, [sysCtx, scopeMode, effectiveZone, showAfterHoursOverride]);

  if (state.partnerMode) return null;

  const isRecovery = sysCtx.currentEnergyMode === 'Recovery Mode';

  const handleSnoozeClick = (taskId: string, taskTitle: string) => {
    unlockAudioContext();
    playSnoozeSound();
    setSnoozingId(taskId);
    window.setTimeout(() => {
      snoozeTask(taskId, false);
      setSnoozingId((curr) => (curr === taskId ? null : curr));
      showFloatingNote(
        `Snoozed "${taskTitle}" — skipped for now & kept in Today's Tasks queue.`,
        3000
      );
    }, 280);
  };

  const handleBlockSlot = (
    taskId: string,
    taskTitle: string,
    taskZone: Zone,
    date: string,
    time: string,
    endTime: string
  ) => {
    const res = scheduleTaskToSlot(taskId, date, time, endTime);
    if (!res) return;
    const rangeLabel = formatTimeRange12h(
      res.scheduledTime,
      res.scheduledEndTime
    );
    showFloatingNote(
      `Blocked "${taskTitle}" on ${taskZone} Calendar (${date} ${rangeLabel}).`,
      4000
    );
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      aria-label="What Should I Consider First"
      className="min-w-0 rounded-[22px] border border-[#E5E7E0] bg-white px-5 py-4 shadow-[0_1px_4px_-2px_rgba(17,24,39,0.04)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1.5">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#18191B]">
            Focus Now / Priority #1
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#4338CA] ring-1 ring-[#C7D2FE]">
              <motion.span
                animate={{ opacity: [1, 0.45, 1] }}
                transition={{
                  duration: 2.2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="h-1.5 w-1.5 rounded-full bg-[#4F46E5]"
              />
              Consider First
            </span>
            {(sysCtx.currentEnergyMode !== 'Normal' ||
              sysCtx.freeWindowBeforeNextEventMinutes !== null) && (
              <span className="text-[12px] font-medium text-[#6C6E68] tabular-nums">
                {sysCtx.currentEnergyMode !== 'Normal'
                  ? sysCtx.currentEnergyMode
                  : ''}
                {sysCtx.currentEnergyMode !== 'Normal' &&
                sysCtx.freeWindowBeforeNextEventMinutes !== null
                  ? ' · '
                  : ''}
                {sysCtx.freeWindowBeforeNextEventMinutes !== null
                  ? `${sysCtx.freeWindowBeforeNextEventMinutes}m before next block`
                  : ''}
              </span>
            )}
            {isRecovery && (
              <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#92400E]">
                Deep Focus hidden in Recovery
              </span>
            )}
            {showAfterHoursOverride && (
              <button
                type="button"
                onClick={() => setShowAfterHoursOverride(false)}
                className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[10.5px] font-medium text-[#1E40AF] hover:bg-[#DBEAFE]"
              >
                After-hours preview · Hide
              </button>
            )}
            {snoozedInScope.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  unsnoozeAllTasks(snoozedInScope.map((t) => t.id));
                  showFloatingNote(
                    `Brought ${snoozedInScope.length} snoozed task(s) back to Focus Now.`
                  );
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[10.5px] font-medium text-[#92400E] transition-colors hover:bg-[#FEF3C7]"
              >
                <span>Queued ({snoozedInScope.length}) · Show</span>
              </button>
            )}
          </div>
        </div>

        {/* Explicit Active Zone Only / All Zones Toggle */}
        <div
          role="group"
          aria-label="Consider First Scope Toggle"
          className="inline-flex shrink-0 rounded-full border border-[#E5E7E0] bg-[#FAFBF8] p-0.5 text-[11px] font-medium"
        >
          {(
            [
              { id: 'zone', label: `${effectiveZone} Only` },
              { id: 'all', label: 'All Zones' },
            ] as const
          ).map((opt) => {
            const active = scopeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScopeMode(opt.id)}
                className={`relative rounded-full px-3 py-0.5 transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-[#6C6E68] hover:text-[#18191B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="consider-first-scope-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[#18191B]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {statusNote && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed right-5 bottom-6 z-50 flex max-w-md flex-wrap items-center gap-2.5 rounded-2xl border border-[#334155]/70 bg-[#18191B] px-4 py-2.5 text-[12px] font-medium text-white shadow-xl"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
            <span className="leading-snug">{statusNote}</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="rounded-full bg-[#10B981] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#059669]"
              >
                Open Calendar
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusNote(null)}
              aria-label="Dismiss notification"
              className="ml-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[11px] text-[#9CA3AF] hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {recommendations.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAECE5] bg-[#FAFBF8] px-4 py-3 text-[12px] text-[#6C6E68]"
        >
          <span>
            {sysCtx.isPastSleepCutoff && !showAfterHoursOverride
              ? `Past ${formatTime12h(sysCtx.sleepCutoff)} Sleep Cutoff — focus blocks paused for rest until tomorrow morning.`
              : scopeMode === 'zone' &&
                  effectiveZone === 'Work' &&
                  !sysCtx.isWithinOfficeHours &&
                  !showAfterHoursOverride
                ? `Outside working hours (${formatTime12h(sysCtx.officeStart)} to ${formatTime12h(sysCtx.officeEnd)}) — Work tasks are hidden after office hours (Sleep cutoff: ${formatTime12h(sysCtx.sleepCutoff)}).`
                : snoozedInScope.length > 0
                  ? `All ${snoozedInScope.length} task(s) snoozed for now — kept safely in Today's Tasks queue.`
                  : isRecovery
                    ? `No light/recovery tasks left in ${scopeMode === 'zone' ? effectiveZone : 'any zone'}. Enjoy your rest window.`
                    : `No pending actionable tasks in ${scopeMode === 'zone' ? effectiveZone : 'any zone'}.`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(sysCtx.isPastSleepCutoff ||
              (scopeMode === 'zone' &&
                effectiveZone === 'Work' &&
                !sysCtx.isWithinOfficeHours)) &&
              !showAfterHoursOverride && (
                <button
                  type="button"
                  onClick={() => setShowAfterHoursOverride(true)}
                  className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#18191B] hover:bg-[#F3F4EE]"
                >
                  {effectiveZone === 'Work'
                    ? 'Preview Work Queue'
                    : 'Show Queue Anyway'}
                </button>
              )}
            {snoozedInScope.length > 0 && (
              <button
                type="button"
                onClick={() => unsnoozeAllTasks(snoozedInScope.map((t) => t.id))}
                className="rounded-full border border-[#E5E7E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#18191B] hover:bg-[#F3F4EE]"
              >
                Show Snoozed Queue ({snoozedInScope.length})
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        <div className="mt-3 space-y-2.5">
          <AnimatePresence initial={false} mode="popLayout">
            {recommendations.map((rec, idx) => {
              const { task, recommendedSlot } = rec;
              const liveTask = state.tasks.find((t) => t.id === task.id);
              const rawScheduledSlot =
                liveTask?.scheduledSlot ?? task.scheduledSlot;
              const eventIdToCheck =
                liveTask?.scheduledEventId ?? task.scheduledEventId;
              const hasActiveCalendarEvent =
                !eventIdToCheck ||
                state.calendarReminders.some((r) => r.id === eventIdToCheck);
              const scheduledSlot = hasActiveCalendarEvent
                ? rawScheduledSlot
                : undefined;
              const priority = liveTask?.priority ?? 'Medium';
              const isHighPriority =
                priority === 'Urgent' || priority === 'High';
              const isSnoozing = snoozingId === task.id;
              const isThisActive = activeSprintTaskId === task.id;
              const isThisRunning = isThisActive && !sprintPaused;
              const isThisPaused = isThisActive && sprintPaused;

              const slotTimeRange = formatTimeRange12h(
                recommendedSlot.time,
                recommendedSlot.endTime
              );
              const scheduledTimeRange = scheduledSlot
                ? formatTimeRange12h(scheduledSlot.time, scheduledSlot.endTime)
                : '';

              return (
                <motion.div
                  key={task.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={
                    isSnoozing
                      ? {
                          opacity: 0.45,
                          x: 18,
                          scale: 0.98,
                        }
                      : { opacity: 1, y: 0, x: 0, scale: 1 }
                  }
                  exit={{ opacity: 0, x: 24 }}
                  transition={{ duration: 0.22 }}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border px-4 py-3 transition-all sm:flex-row sm:items-center ${
                    isSnoozing
                      ? 'border-[#FDE68A] bg-[#FFFBEB]/70'
                      : idx === 0
                        ? 'border-[#A5B4FC] bg-white shadow-[0_2px_10px_-3px_rgba(79,70,229,0.12)]'
                        : 'border-[#EAECE5] bg-[#FAFBF8]/75 hover:border-[#D5D8CE] hover:bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11.5px] font-semibold text-[#8C8E87] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#18191B]">
                        {task.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${ZONE_BADGE_STYLES[task.zone]}`}
                      >
                        {task.zone}
                        {task.projectTag ? ` · ${task.projectTag}` : ''}
                      </span>
                      <span className="rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-medium text-[#4338CA]">
                        {formatEnergyRequiredLabel(task.energyRequired)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
                          isHighPriority
                            ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                            : 'border-[#E5E7E0] bg-white text-[#4B5563]'
                        }`}
                      >
                        {priority}
                      </span>
                      <span className="text-[11px] font-medium text-[#6C6E68] tabular-nums">
                        {task.durationMins}m
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {/* 3-stage Start Now / Pause / Resume color-coded button */}
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => {
                        unlockAudioContext();
                        if (isThisActive) {
                          toggleSprintPause();
                        } else {
                          startSprint(task.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11.5px] font-semibold shadow-2xs transition-colors ${
                        isThisRunning
                          ? 'border border-[#F59E0B]/60 bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                          : isThisPaused
                            ? 'bg-[#059669] text-white hover:bg-[#047857]'
                            : 'bg-[#18191B] text-white hover:bg-[#2A2C30]'
                      }`}
                    >
                      {isThisRunning ? (
                        <>
                          <PauseIcon className="h-3 w-3" />
                          <span>Pause</span>
                        </>
                      ) : isThisPaused ? (
                        <>
                          <PlayIcon className="h-3 w-3" />
                          <span>Resume</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="h-3 w-3" />
                          <span>Start Now</span>
                        </>
                      )}
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      onClick={() => handleSnoozeClick(task.id, task.title)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                        isSnoozing
                          ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                          : 'border-[#E5E7E0] bg-white text-[#374151] hover:bg-[#FAFBF8] hover:text-[#18191B]'
                      }`}
                    >
                      <motion.span
                        animate={
                          isSnoozing
                            ? {
                                rotate: [0, -22, 22, -14, 14, 0],
                                scale: [1, 1.18, 1],
                              }
                            : { rotate: 0, scale: 1 }
                        }
                        transition={{ duration: 0.28 }}
                        className="inline-flex items-center"
                      >
                        <AlarmClockIcon className="h-3.5 w-3.5" />
                      </motion.span>
                      <span>{isSnoozing ? 'Snoozing...' : 'Snooze'}</span>
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => {
                        unlockAudioContext();
                        playTaskCompleteSound();
                        toggleTask(task.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#374151] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#065F46]"
                    >
                      <CircleCheckIcon className="h-3.5 w-3.5" />
                      <span>Mark Done</span>
                    </motion.button>

                    {scheduledSlot ? (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => onNavigate?.('calendar')}
                        className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-semibold text-[#065F46] tabular-nums"
                      >
                        Scheduled {scheduledTimeRange}
                      </motion.button>
                    ) : (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() =>
                          handleBlockSlot(
                            task.id,
                            task.title,
                            task.zone,
                            recommendedSlot.date,
                            recommendedSlot.time,
                            recommendedSlot.endTime
                          )
                        }
                        className="rounded-xl border border-[#E5E7E0] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#18191B] tabular-nums transition-colors hover:border-[#C7D2FE] hover:bg-[#EEF2FF] hover:text-[#4338CA]"
                      >
                        Block{' '}
                        {recommendedSlot.fitsToday
                          ? ''
                          : recommendedSlot.isTomorrow
                            ? 'Tomorrow · '
                            : `${new Date(`${recommendedSlot.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · `}
                        {slotTimeRange}
                      </motion.button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </motion.section>
  );
}
