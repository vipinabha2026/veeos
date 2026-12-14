import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { Task } from '../types/cadence';
import {
  isSoundEnabled,
  playExtendTimeSound,
  playFocusStartSound,
  playFocusTimeoutSound,
  playTaskCompleteSound,
  setSoundEnabled,
  unlockAudioContext,
} from '../utils/soundEffects';
import {
  formatEnergyRequiredLabel,
  resolveTaskEnergyRequired,
  selectTasksForZone,
} from '../utils/zoneFirewall';
import {
  CheckIcon,
  CloseIcon,
  FolderIcon,
  PauseIcon,
  PlayIcon,
  SparkleIcon,
  VolumeIcon,
} from './Icons';

function getTaskBaseMinutes(durationMinutes?: number, durationMins?: number): number {
  const raw = Number(durationMinutes ?? durationMins ?? 25);
  if (!Number.isFinite(raw) || raw <= 0) return 25;
  return Math.min(480, Math.max(1, Math.round(raw)));
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SPARKLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function TickTimerRing({
  elapsedPct,
  paused,
  isComplete,
  clockText,
  onTogglePause,
}: {
  elapsedPct: number;
  paused: boolean;
  isComplete: boolean;
  clockText: string;
  onTogglePause: () => void;
}) {
  const size = 56;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 22;
  const circumference = 2 * Math.PI * radius;

  // Sweep smoothly from a minimal active lead up to 100%
  const visualPct = isComplete ? 100 : Math.min(99, Math.max(4, elapsedPct));
  const strokeDashoffset =
    circumference - (visualPct / 100) * circumference;

  const activeColor = isComplete ? '#10B981' : '#F59E0B';
  const badgeBg = isComplete ? '#059669' : '#F59E0B';

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      {/* 100% Completion Celebration: Dual Expanding Emerald Rings & Radial Sparkle Burst */}
      <AnimatePresence>
        {isComplete && (
          <>
            <motion.span
              key="emerald-pulse-1"
              initial={{ scale: 0.85, opacity: 0.8 }}
              animate={{ scale: 1.75, opacity: 0 }}
              transition={{
                duration: 1.25,
                repeat: 2,
                ease: 'easeOut',
              }}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#10B981]"
            />
            <motion.span
              key="emerald-pulse-2"
              initial={{ scale: 0.9, opacity: 0.7 }}
              animate={{ scale: 1.45, opacity: 0 }}
              transition={{
                duration: 1.0,
                delay: 0.18,
                repeat: 2,
                ease: 'easeOut',
              }}
              className="pointer-events-none absolute inset-0 rounded-full bg-[#10B981]/25"
            />
            {SPARKLE_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = 34;
              return (
                <motion.span
                  key={`spark-${deg}`}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                  animate={{
                    x: Math.cos(rad) * dist,
                    y: Math.sin(rad) * dist,
                    scale: [0, 1.25, 0],
                    opacity: [0, 1, 0],
                  }}
                  transition={{
                    duration: 0.85,
                    delay: idx * 0.03,
                    ease: 'easeOut',
                  }}
                  className={`pointer-events-none absolute h-1.5 w-1.5 rounded-full ${
                    idx % 2 === 0 ? 'bg-[#10B981]' : 'bg-[#34D399]'
                  }`}
                />
              );
            })}
          </>
        )}
      </AnimatePresence>

      <motion.svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        animate={isComplete ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="-rotate-90 overflow-visible"
      >
        {/* Background track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill={isComplete ? '#ECFDF5' : 'none'}
          stroke="#E5E7EB"
          strokeWidth={4.5}
          className="transition-colors duration-300"
        />
        {/* Smooth progress arc */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke={activeColor}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{
            strokeDashoffset,
            stroke: activeColor,
          }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        />
      </motion.svg>

      {/* Center Digital Clock */}
      <span
        className={`pointer-events-none absolute font-bold tracking-tight tabular-nums transition-colors duration-300 ${
          isComplete ? 'text-[#059669]' : 'text-[#111827]'
        } ${clockText.length >= 6 ? 'text-[8.5px]' : 'text-[11px]'}`}
      >
        {clockText}
      </span>

      {/* Bottom-Right Rim Status Badge (Clickable Pause / Resume / Complete Check) */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        onClick={() => {
          if (!isComplete) {
            unlockAudioContext();
            onTogglePause();
          }
        }}
        animate={
          isComplete
            ? { scale: [1, 1.25, 1] }
            : !paused
              ? { scale: [1, 1.06, 1] }
              : { scale: 1 }
        }
        transition={
          isComplete
            ? { duration: 0.4 }
            : !paused
              ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.2 }
        }
        aria-label={
          isComplete ? 'Session 100% complete' : paused ? 'Resume timer' : 'Pause timer'
        }
        title={
          isComplete
            ? '100% Complete!'
            : paused
              ? 'Paused — click to resume'
              : 'Running — click to pause'
        }
        style={{ backgroundColor: badgeBg }}
        className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white shadow-xs transition-colors duration-300"
      >
        {isComplete ? (
          <CheckIcon className="h-2.5 w-2.5 stroke-[3]" />
        ) : paused ? (
          <PauseIcon className="h-2.5 w-2.5" />
        ) : (
          <PlayIcon className="ml-0.5 h-2.5 w-2.5" />
        )}
      </motion.button>
    </div>
  );
}

function SprintDockContent({
  task,
  nextTask,
  projectName,
  paused,
  onTogglePause,
  onSetPaused,
  onCompleteAndNext,
  onStop,
}: {
  task: Task;
  nextTask: Task | null;
  projectName: string;
  paused: boolean;
  onTogglePause: () => void;
  onSetPaused: (p: boolean) => void;
  onCompleteAndNext: (nextId: string | null, elapsedMinutes?: number) => void;
  onStop: (elapsedMinutes?: number) => void;
}) {
  const initialDuration = getTaskBaseMinutes(
    task.durationMinutes,
    task.durationMins
  );
  const presets = useMemo(() => {
    const list = [15, 25, 45];
    if (!list.includes(initialDuration)) {
      list.push(initialDuration);
    }
    return list.sort((a, b) => a - b);
  }, [initialDuration]);

  const [presetMinutes, setPresetMinutes] = useState<number>(initialDuration);
  const [totalSessionSeconds, setTotalSessionSeconds] = useState<number>(
    initialDuration * 60
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialDuration * 60
  );
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [extendPulseCount, setExtendPulseCount] = useState(0);
  const [showExtendBadge, setShowExtendBadge] = useState(false);
  const extendTimerRef = useRef<number | null>(null);
  const completionFiredRef = useRef(false);
  const elapsedSecondsRef = useRef(0);

  const energyLabel = formatEnergyRequiredLabel(
    resolveTaskEnergyRequired(task)
  );

  useEffect(() => {
    const onPref = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') setSoundOn(detail);
    };
    window.addEventListener('cadence-sound-pref', onPref);
    return () => window.removeEventListener('cadence-sound-pref', onPref);
  }, []);

  useEffect(() => {
    unlockAudioContext();
    playFocusStartSound();
  }, [task.id]);

  useEffect(() => {
    if (paused || remainingSeconds <= 0) return;
    const id = window.setInterval(() => {
      elapsedSecondsRef.current += 1;
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, remainingSeconds]);

  useEffect(() => {
    if (remainingSeconds === 0 && !completionFiredRef.current) {
      completionFiredRef.current = true;
      playFocusTimeoutSound();
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification('Focus Session Time Out', {
            body: `Time's up for "${task.title}"`,
          });
        } catch {
          // ignore
        }
      }
    }
  }, [remainingSeconds, task.title]);

  const isComplete = remainingSeconds === 0;
  const elapsedPct = Math.min(
    100,
    Math.max(
      0,
      ((totalSessionSeconds - remainingSeconds) /
        Math.max(1, totalSessionSeconds)) *
        100
    )
  );

  const handleSelectPreset = (mins: number) => {
    unlockAudioContext();
    completionFiredRef.current = false;
    setPresetMinutes(mins);
    setTotalSessionSeconds(mins * 60);
    setRemainingSeconds(mins * 60);
    onSetPaused(false);
  };

  const handleExtendFiveMinutes = () => {
    unlockAudioContext();
    playExtendTimeSound();
    completionFiredRef.current = false;
    setTotalSessionSeconds((prev) => prev + 300);
    setRemainingSeconds((prev) => prev + 300);
    onSetPaused(false);
    setExtendPulseCount((c) => c + 1);
    setShowExtendBadge(true);
    if (extendTimerRef.current !== null) {
      window.clearTimeout(extendTimerRef.current);
    }
    extendTimerRef.current = window.setTimeout(() => {
      setShowExtendBadge(false);
      extendTimerRef.current = null;
    }, 950);
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      unlockAudioContext();
      playFocusStartSound();
    }
  };

  const handleComplete = () => {
    unlockAudioContext();
    if (!isComplete) {
      playTaskCompleteSound();
    }
    const elapsedMins =
      elapsedSecondsRef.current > 0
        ? Math.max(1, Math.round(elapsedSecondsRef.current / 60))
        : undefined;
    onCompleteAndNext(nextTask ? nextTask.id : null, elapsedMins);
  };

  const handleStopSession = () => {
    const elapsedMins =
      elapsedSecondsRef.current >= 30
        ? Math.max(1, Math.round(elapsedSecondsRef.current / 60))
        : 0;
    onStop(elapsedMins > 0 ? elapsedMins : undefined);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 28, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="pointer-events-none fixed inset-x-0 bottom-4 z-40 px-4 lg:pl-[calc(var(--cadence-sidebar-offset,0px)+1rem)]"
    >
      <motion.div
        animate={
          isComplete
            ? { scale: [1, 1.016, 1] }
            : { scale: 1 }
        }
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className={`pointer-events-auto relative mx-auto max-w-4xl overflow-hidden rounded-[22px] border backdrop-blur-md transition-colors duration-300 ${
          isComplete
            ? 'border-[#10B981] bg-[#ECFDF5]/95 shadow-[0_18px_46px_-10px_rgba(16,185,129,0.34)]'
            : 'border-[#E5E7EB]/95 bg-white/95 shadow-[0_14px_38px_-12px_rgba(17,24,39,0.16)]'
        }`}
      >
        {/* Top-edge completion hairline + celebratory shimmer sweep */}
        <motion.div
          animate={{ width: `${isComplete ? 100 : elapsedPct}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className={`h-[2.5px] transition-colors duration-300 ${
            isComplete ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
          }`}
        />
        {isComplete && (
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 1.15, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#10B981]/20 to-transparent"
          />
        )}
        <div className="flex flex-col gap-3 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Left: Smooth Circular Progress Ring + Task Details */}
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <motion.div
              key={extendPulseCount}
              initial={extendPulseCount > 0 ? { scale: 1.14 } : false}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 460, damping: 22 }}
              className="relative shrink-0"
            >
              <TickTimerRing
                elapsedPct={elapsedPct}
                paused={paused}
                isComplete={isComplete}
                clockText={formatClock(remainingSeconds)}
                onTogglePause={onTogglePause}
              />
              <AnimatePresence>
                {showExtendBadge && (
                  <motion.span
                    key={`badge-${extendPulseCount}`}
                    initial={{ opacity: 0, y: 6, scale: 0.85 }}
                    animate={{ opacity: 1, y: -10, scale: 1 }}
                    exit={{ opacity: 0, y: -18, scale: 0.9 }}
                    transition={{ duration: 0.4 }}
                    className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-[#059669] px-1.5 py-0.2 text-[9.5px] font-bold text-white shadow-sm tabular-nums"
                  >
                    +5m
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F3F4EE] px-2 py-0.5 text-[11px] font-medium text-[#374151]">
                  <FolderIcon className="h-3 w-3 text-[#6B7280]" />
                  <span className="max-w-[140px] truncate">{projectName}</span>
                </span>
                <AnimatePresence mode="wait">
                  <motion.span
                    key={isComplete ? 'done' : paused ? 'paused' : 'active'}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16 }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                      isComplete
                        ? 'border-[#059669] bg-[#059669] text-white'
                        : paused
                          ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                          : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                    }`}
                  >
                    {isComplete ? (
                      <>
                        <SparkleIcon className="h-3 w-3" />
                        <span>Session Complete!</span>
                      </>
                    ) : paused ? (
                      <>
                        <PauseIcon className="h-3 w-3" />
                        <span>Paused · {energyLabel}</span>
                      </>
                    ) : (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                        <span>Active · {energyLabel}</span>
                      </>
                    )}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="mt-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[#18191B]">
                {task.title}
              </div>
            </div>
          </div>

          {/* Right: Presets + Toolbar Pill + Sound & Close */}
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {/* Presets */}
            <div className="flex items-center rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-0.5 text-[11.5px] font-medium tabular-nums">
              {presets.map((m) => {
                const active = presetMinutes === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectPreset(m)}
                    className={`relative rounded-lg px-2.5 py-1 transition-colors ${
                      active
                        ? 'font-semibold text-[#111827]'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="focus-preset-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 36,
                        }}
                        className="absolute inset-0 rounded-lg bg-white shadow-2xs ring-1 ring-[#E5E7EB]"
                      />
                    )}
                    <span className="relative z-10">{m}m</span>
                  </button>
                );
              })}
            </div>

            {/* Unified Action Bar (Play/Pause + Complete & Next + +5m) */}
            <div className="inline-flex items-center gap-1 rounded-2xl border border-[#E5E7EB] bg-white p-1 shadow-2xs">
              {!isComplete && (
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    onTogglePause();
                  }}
                  aria-label={paused ? 'Resume' : 'Pause'}
                  title={paused ? 'Resume timer' : 'Pause timer'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                    paused
                      ? 'bg-[#059669] text-white hover:bg-[#047857]'
                      : 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                  }`}
                >
                  {paused ? (
                    <PlayIcon className="h-3.5 w-3.5" />
                  ) : (
                    <PauseIcon className="h-3.5 w-3.5" />
                  )}
                </motion.button>
              )}

              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={handleComplete}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  isComplete
                    ? 'border-[#059669] bg-[#059669] font-semibold text-white hover:bg-[#047857]'
                    : 'border-[#E5E7EB] bg-white text-[#18191B] hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#065F46]'
                }`}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                <span>{nextTask ? 'Complete & Next' : 'Complete'}</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.92 }}
                animate={
                  showExtendBadge
                    ? {
                        scale: [1, 1.09, 1],
                        borderColor: '#10B981',
                        backgroundColor: '#ECFDF5',
                        color: '#065F46',
                      }
                    : {
                        scale: 1,
                        borderColor: '#E5E7EB',
                        backgroundColor: '#FAFBF8',
                        color: '#6B7280',
                      }
                }
                transition={{ duration: 0.25 }}
                type="button"
                onClick={handleExtendFiveMinutes}
                className="rounded-xl border border-[#E5E7EB] bg-[#FAFBF8] px-2.5 py-1.5 text-[11.5px] font-semibold tabular-nums transition-colors hover:bg-white hover:text-[#18191B]"
              >
                +5m
              </motion.button>
            </div>

            {/* Subtle Sound + Close */}
            <button
              type="button"
              onClick={handleToggleSound}
              title={
                soundOn
                  ? 'Completion chime enabled (click to mute)'
                  : 'Sound muted (click to unmute)'
              }
              aria-label={
                soundOn ? 'Mute session chime' : 'Enable session chime'
              }
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                soundOn
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] hover:bg-[#D1FAE5]'
                  : 'border-[#E5E7EB] bg-white text-[#9CA3AF] hover:text-[#374151]'
              }`}
            >
              <VolumeIcon className="h-3.5 w-3.5" />
            </button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={handleStopSession}
              aria-label="Close Focus Player"
              title="End focus session"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors hover:bg-[#FAFAFA] hover:text-[#111827]"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function FocusSprintBar() {
  const {
    state,
    activeSprintTaskId,
    sprintPaused,
    toggleSprintPause,
    setSprintPaused,
    stopSprint,
    completeSprintAndNext,
  } = useCadence();

  const activeTask = useMemo(
    () =>
      activeSprintTaskId
        ? state.tasks.find((t) => t.id === activeSprintTaskId) ?? null
        : null,
    [state.tasks, activeSprintTaskId]
  );

  const nextTask = useMemo(() => {
    if (!activeTask) return null;
    const activeProjectIds = new Set(
      state.projects.filter((p) => p.status === 'Active').map((p) => p.id)
    );
    const zoneTasks = selectTasksForZone(
      state.tasks,
      state.projects,
      state.activeZone,
      state.partnerMode
    );
    return (
      zoneTasks.find(
        (t) =>
          t.id !== activeTask.id &&
          t.status === 'Todo' &&
          activeProjectIds.has(t.projectId) &&
          (t.assignee ?? 'Me') === 'Me' &&
          (t.delegationStatus ?? 'Actionable') === 'Actionable' &&
          !t.deferredToSunday
      ) ?? null
    );
  }, [
    state.tasks,
    state.projects,
    state.activeZone,
    state.partnerMode,
    activeTask,
  ]);

  const project = activeTask
    ? state.projects.find((p) => p.id === activeTask.projectId)
    : undefined;

  return (
    <AnimatePresence>
      {activeTask && (
        <SprintDockContent
          key={activeTask.id}
          task={activeTask}
          nextTask={nextTask}
          projectName={project?.name ?? 'General Project'}
          paused={sprintPaused}
          onTogglePause={toggleSprintPause}
          onSetPaused={setSprintPaused}
          onCompleteAndNext={(nextId, elapsedMins) =>
            completeSprintAndNext(nextId, elapsedMins)
          }
          onStop={(elapsedMins) => stopSprint(elapsedMins)}
        />
      )}
    </AnimatePresence>
  );
}
