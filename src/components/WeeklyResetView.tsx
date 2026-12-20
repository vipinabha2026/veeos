import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RiArrowLeftLine, RiArrowRightLine, RiCheckLine, RiHistoryLine } from 'react-icons/ri';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';
import type { Task, ViewId, Zone } from '../types/cadence';
import { enrichScheduleBlock } from '../utils/weeklyPlan';
import {
  buildFocusBlocksSnapshot,
  computeWeeklyReviewMetrics,
  fetchWeeklyReviewsFromSupabase,
  formatCaptureTimestamp,
  getWeekBounds,
  loadDraftFromStorage,
  loadLocalArchive,
  saveDraftToStorage,
  saveLocalArchiveRecord,
  toReviewZone,
  upsertWeeklyReviewToSupabase,
  type ReviewOutcomeItem,
  type ReviewZoneKey,
  type WeeklyReviewDraft,
  type WeeklyReviewRecord,
} from '../utils/weeklyReview';
import {
  selectBrainDumpForZone,
  selectNotesForZone,
  selectProjectsForZone,
  zoneToDefaultNoteScope,
} from '../utils/zoneFirewall';
import { PastReviewsDrawer } from './weekly-review/PastReviewsDrawer';
import {
  ReviewStepClearInbox,
  type ReviewInboxItem,
  type ReviewInboxTarget,
} from './weekly-review/ReviewStepClearInbox';
import { ReviewStepPlanNextWeek } from './weekly-review/ReviewStepPlanNextWeek';
import { ReviewStepProgress } from './weekly-review/ReviewStepProgress';
import { ReviewStepReflectLock } from './weekly-review/ReviewStepReflectLock';
import { ReviewStepper } from './weekly-review/ReviewStepper';
import { WeekAtAGlanceSidebar } from './weekly-review/WeekAtAGlanceSidebar';
import { WeeklyReviewHeader } from './weekly-review/WeeklyReviewHeader';

interface WeeklyResetViewProps {
  onFinish?: (targetView: ViewId) => void;
}

function mergeArchiveRecords(
  cloud: WeeklyReviewRecord[],
  local: WeeklyReviewRecord[]
): WeeklyReviewRecord[] {
  const map = new Map<string, WeeklyReviewRecord>();
  for (const r of local) {
    map.set(`${r.zone}-${r.week_start}`, r);
  }
  for (const r of cloud) {
    const key = `${r.zone}-${r.week_start}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, r);
    } else {
      const cTs = Date.parse(r.updated_at || r.completed_at || '') || 0;
      const lTs = Date.parse(existing.updated_at || existing.completed_at || '') || 0;
      if (cTs >= lTs || (r.status === 'completed' && existing.status !== 'completed')) {
        map.set(key, r);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.week_start.localeCompare(a.week_start)
  );
}

function WeeklyReviewWorkspace({
  effectiveZone,
  reviewZone,
  weekBounds,
  userId,
  archiveRecords,
  archiveLoading,
  archiveError,
  onArchiveUpdated,
  onOpenPastReviews,
}: {
  effectiveZone: Zone;
  reviewZone: ReviewZoneKey;
  weekBounds: ReturnType<typeof getWeekBounds>;
  userId?: string | null;
  archiveRecords: WeeklyReviewRecord[];
  archiveLoading: boolean;
  archiveError: string | null;
  onArchiveUpdated: (next: WeeklyReviewRecord) => void;
  onOpenPastReviews: () => void;
}) {
  const {
    state,
    addNote,
    updateNote,
    toggleNoteArchive,
    assignBrainDumpToTask,
    deleteBrainDump,
    addTask,
    updateTask,
    deleteTask,
    updateScheduleBlock,
    completeReset,
  } = useCadence();

  const existingThisWeek = useMemo(
    () =>
      archiveRecords.find(
        (r) => r.zone === reviewZone && r.week_start === weekBounds.weekStart
      ) ?? null,
    [archiveRecords, reviewZone, weekBounds.weekStart]
  );

  const [draft, setDraft] = useState<WeeklyReviewDraft>(() =>
    loadDraftFromStorage(reviewZone, weekBounds.weekStart)
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [draftCloudError, setDraftCloudError] = useState<string | null>(null);
  const [completionToast, setCompletionToast] = useState<string | null>(null);

  const draftTimerRef = useRef<number | null>(null);
  const skipFirstDraftSaveRef = useRef(true);

  const isCompleted = existingThisWeek?.status === 'completed';

  const zoneProjects = useMemo(
    () =>
      selectProjectsForZone(state.projects, effectiveZone, state.partnerMode),
    [state.projects, effectiveZone, state.partnerMode]
  );

  const activeProjects = useMemo(
    () => zoneProjects.filter((p) => p.status === 'Active'),
    [zoneProjects]
  );

  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );

  const projectNameMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p.name])),
    [state.projects]
  );

  // Move / Outcome targets: Projects (Work/Projects) or Personal Spaces (Personal)
  const targets = useMemo<ReviewInboxTarget[]>(() => {
    if (effectiveZone === 'Personal') {
      const enabledSpaces = (state.spaces ?? [])
        .filter((s) => s.enabled)
        .map((s) => ({ id: s.id, name: s.name }));
      if (enabledSpaces.length > 0) return enabledSpaces;
    }
    return activeProjects.map((p) => ({ id: p.id, name: p.name }));
  }, [effectiveZone, state.spaces, activeProjects]);

  // Step 1: Unsorted Quick Notes / Commute Captures for the active zone
  const inboxItems = useMemo<ReviewInboxItem[]>(() => {
    const bdItems: ReviewInboxItem[] = selectBrainDumpForZone(
      state.brainDump,
      effectiveZone,
      state.partnerMode
    ).map((bd) => ({
      id: bd.id,
      sourceKind: 'brainDump',
      text: bd.text,
      subtitle: formatCaptureTimestamp(bd.createdAt),
      createdAt: bd.createdAt,
    }));

    const unfiledNotes: ReviewInboxItem[] = selectNotesForZone(
      state.notes,
      effectiveZone,
      state.partnerMode
    )
      .filter(
        (n) =>
          !n.archived &&
          !n.projectTag &&
          /^(inbox|quick notes?|commute)$/i.test((n.folder ?? '').trim())
      )
      .map((n) => ({
        id: n.id,
        sourceKind: 'note',
        text: n.title.trim() || n.content.trim().slice(0, 90) || 'Untitled Quick Note',
        subtitle: `Quick Note · ${formatCaptureTimestamp(n.updatedAt || n.createdAt).replace(/^Commute Note · /, '')}`,
        createdAt: n.updatedAt || n.createdAt,
      }));

    return [...bdItems, ...unfiledNotes];
  }, [state.brainDump, state.notes, effectiveZone, state.partnerMode]);

  // Step 2: Live Metrics, Pulse & Stale Tasks
  const metrics = useMemo(
    () =>
      computeWeeklyReviewMetrics({
        state,
        effectiveZone,
        zoneProjects,
        weekStart: weekBounds.weekStart,
        weekEnd: weekBounds.weekEnd,
        prevWeekStart: weekBounds.prevWeekStart,
        prevWeekEnd: weekBounds.prevWeekEnd,
      }),
    [state, effectiveZone, zoneProjects, weekBounds]
  );

  // Step 3: Weekly Plan Sync (Focus blocks for Work/Projects, Protected blocks for Personal)
  const sidebarBlocks = useMemo(() => {
    const enriched = state.scheduleBlocks.map((b) =>
      enrichScheduleBlock(b, projectMap, effectiveZone)
    );
    if (effectiveZone === 'Personal') {
      return enriched.filter((item) => item.kind === 'protected' && !item.isOtherZoneSlot);
    }
    return enriched.filter((item) => item.kind === 'focus' && !item.isOtherZoneSlot);
  }, [state.scheduleBlocks, projectMap, effectiveZone]);

  // Persist draft immediately to localStorage + debounced (1.5s) to Supabase (if not completed)
  useEffect(() => {
    saveDraftToStorage(reviewZone, weekBounds.weekStart, draft);
    if (skipFirstDraftSaveRef.current) {
      skipFirstDraftSaveRef.current = false;
      return;
    }
    if (!userId || isCompleted) return;

    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      setSavingDraft(true);
      void upsertWeeklyReviewToSupabase(userId, {
        zone: reviewZone,
        week_start: weekBounds.weekStart,
        week_end: weekBounds.weekEnd,
        status: 'draft',
        notes_sorted_count: draft.notesSortedCount,
        tasks_completed_count: metrics.tasksCompletedCount,
        tasks_completed_delta: metrics.tasksCompletedDelta,
        focus_minutes_logged: metrics.focusMinutesLogged,
        stale_tasks_triaged_count: draft.staleTriagedCount,
        pulse_snapshot: metrics.pulseItems,
        top_outcomes: draft.topOutcomes,
        focus_blocks_snapshot: buildFocusBlocksSnapshot(sidebarBlocks),
        biggest_win: draft.biggestWin,
        what_slowed_down: draft.whatSlowedDown,
        next_week_tweak: draft.nextWeekTweak,
        week_energy: draft.weekEnergy,
        completed_at: null,
      }).then((res) => {
        setSavingDraft(false);
        setDraftCloudError(res.error);
        if (res.record) onArchiveUpdated(res.record);
      });
    }, 1500);

    return () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
    };
  }, [
    draft,
    reviewZone,
    weekBounds.weekStart,
    weekBounds.weekEnd,
    userId,
    isCompleted,
    metrics.tasksCompletedCount,
    metrics.tasksCompletedDelta,
    metrics.focusMinutesLogged,
    metrics.pulseItems,
    sidebarBlocks,
    onArchiveUpdated,
  ]);

  const updateDraft = useCallback(
    (updater: (prev: WeeklyReviewDraft) => WeeklyReviewDraft) => {
      setDraft((prev) => ({
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  const goToStep = useCallback(
    (nextStep: number) => {
      const clamped = Math.min(4, Math.max(1, nextStep));
      updateDraft((prev) => ({
        ...prev,
        step: clamped,
        visitedSteps: prev.visitedSteps.includes(clamped)
          ? prev.visitedSteps
          : [...prev.visitedSteps, clamped],
      }));
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [updateDraft]
  );

  // Step 1 handlers
  const handleMoveToTarget = (item: ReviewInboxItem, targetId: string) => {
    const target = targets.find((t) => t.id === targetId);
    if (!target) return;
    if (item.sourceKind === 'brainDump') {
      addNote({
        title: item.text,
        content: `Sorted from Weekly Review (${effectiveZone}).`,
        scope: zoneToDefaultNoteScope(effectiveZone),
        zone: effectiveZone,
        projectTag: target.name,
        folder: target.name,
        tags: ['weekly-review'],
      });
      deleteBrainDump(item.id);
    } else {
      updateNote(item.id, { projectTag: target.name, folder: target.name });
    }
    updateDraft((prev) => ({
      ...prev,
      notesSortedCount: prev.notesSortedCount + 1,
    }));
  };

  const handleConvertToTask = (item: ReviewInboxItem) => {
    const fallbackProjectId =
      activeProjects[0]?.id ?? zoneProjects[0]?.id ?? state.projects[0]?.id ?? '';
    if (!fallbackProjectId) return;
    if (item.sourceKind === 'brainDump') {
      assignBrainDumpToTask(item.id, fallbackProjectId, 'Low Admin', 30);
    } else {
      addTask({
        title: item.text,
        projectId: fallbackProjectId,
        zone: effectiveZone,
        energy: 'Low Admin',
        durationMinutes: 30,
      });
      toggleNoteArchive(item.id);
    }
    updateDraft((prev) => ({
      ...prev,
      notesSortedCount: prev.notesSortedCount + 1,
    }));
  };

  const handleArchiveInboxItem = (item: ReviewInboxItem) => {
    if (item.sourceKind === 'brainDump') {
      deleteBrainDump(item.id);
    } else {
      toggleNoteArchive(item.id);
    }
    updateDraft((prev) => ({
      ...prev,
      notesSortedCount: prev.notesSortedCount + 1,
    }));
  };

  // Step 2 handlers
  const handleTriageNextWeek = (task: Task) => {
    updateTask(task.id, {
      lastSnoozedAt: new Date().toISOString(),
      starredForWeek: true,
    });
    updateDraft((prev) => ({
      ...prev,
      staleTriagedCount: prev.staleTriagedCount + 1,
    }));
  };

  const handleTriageBacklog = (task: Task) => {
    updateTask(task.id, {
      status: 'Parked',
      starredForWeek: false,
    });
    updateDraft((prev) => ({
      ...prev,
      staleTriagedCount: prev.staleTriagedCount + 1,
    }));
  };

  const handleTriageDrop = (task: Task) => {
    deleteTask(task.id);
    updateDraft((prev) => ({
      ...prev,
      staleTriagedCount: prev.staleTriagedCount + 1,
    }));
  };

  // Step 3 handlers
  const handleChangeOutcome = (
    idx: number,
    patch: Partial<Pick<ReviewOutcomeItem, 'text' | 'target_id' | 'target_name'>>
  ) => {
    updateDraft((prev) => {
      const next = [...prev.topOutcomes];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, topOutcomes: next };
    });
  };

  const handleReassignBlockProject = (blockId: string, projectId: string) => {
    updateScheduleBlock(blockId, { assignedProjectId: projectId || undefined });
  };

  // Step 4 completion snapshot
  const handleCompleteReview = useCallback(async () => {
    setCompleting(true);
    setDraftCloudError(null);
    const nowIso = new Date().toISOString();

    const payload: Omit<WeeklyReviewRecord, 'id' | 'created_at' | 'updated_at'> = {
      user_id: userId ?? undefined,
      zone: reviewZone,
      week_start: weekBounds.weekStart,
      week_end: weekBounds.weekEnd,
      status: 'completed',
      notes_sorted_count: draft.notesSortedCount,
      tasks_completed_count: metrics.tasksCompletedCount,
      tasks_completed_delta: metrics.tasksCompletedDelta,
      focus_minutes_logged: metrics.focusMinutesLogged,
      stale_tasks_triaged_count: draft.staleTriagedCount,
      pulse_snapshot: metrics.pulseItems,
      top_outcomes: draft.topOutcomes,
      focus_blocks_snapshot: buildFocusBlocksSnapshot(sidebarBlocks),
      biggest_win: draft.biggestWin,
      what_slowed_down: draft.whatSlowedDown,
      next_week_tweak: draft.nextWeekTweak,
      week_energy: draft.weekEnergy,
      completed_at: nowIso,
    };

    const localRecord: WeeklyReviewRecord = {
      ...payload,
      id: existingThisWeek?.id ?? `wr-${reviewZone}-${weekBounds.weekStart}`,
      created_at: existingThisWeek?.created_at ?? nowIso,
      updated_at: nowIso,
    };

    // Always save locally immediately so zero snapshots are ever lost
    saveLocalArchiveRecord(localRecord);
    onArchiveUpdated(localRecord);
    completeReset();

    if (userId) {
      const res = await upsertWeeklyReviewToSupabase(userId, payload);
      if (res.record) {
        saveLocalArchiveRecord(res.record);
        onArchiveUpdated(res.record);
      } else if (res.error) {
        setDraftCloudError(res.error);
      }
    }

    setCompleting(false);
    setCompletionToast(
      userId
        ? 'Weekly Review locked & saved to Supabase Past Reviews'
        : 'Weekly Review locked & saved locally to Past Reviews'
    );
    window.setTimeout(() => setCompletionToast(null), 5000);
  }, [
    userId,
    reviewZone,
    weekBounds.weekStart,
    weekBounds.weekEnd,
    draft,
    metrics,
    sidebarBlocks,
    existingThisWeek,
    onArchiveUpdated,
    completeReset,
  ]);

  // Keyboard shortcut: Cmd/Ctrl + Enter advances steps (or completes on step 4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (draft.step < 4) goToStep(draft.step + 1);
        else void handleCompleteReview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draft.step, goToStep, handleCompleteReview]);

  const completedCount = archiveRecords.filter((r) => r.status === 'completed').length;

  const syncBadge = isCompleted
    ? { label: 'Completed', tone: 'emerald' as const }
    : savingDraft
      ? { label: 'Saving draft…', tone: 'indigo' as const }
      : draftCloudError
        ? { label: 'Saved locally', tone: 'amber' as const }
        : userId
          ? { label: 'Draft auto-saved', tone: 'slate' as const }
          : { label: 'Local draft', tone: 'slate' as const };

  const hasReflectionInput = Boolean(
    draft.biggestWin.trim() ||
      draft.whatSlowedDown.trim() ||
      draft.nextWeekTweak.trim() ||
      draft.weekEnergy
  );

  return (
    <div className="min-h-full space-y-5 rounded-2xl bg-[#F8F9FB] p-1 sm:p-2">
      <WeeklyReviewHeader
        weekRangeLabel={weekBounds.label}
        activeZone={effectiveZone}
        step={draft.step}
        savedCount={completedCount}
        syncBadge={syncBadge}
        onOpenPastReviews={onOpenPastReviews}
      />

      <ReviewStepper
        step={draft.step}
        visitedSteps={draft.visitedSteps}
        activeZone={effectiveZone}
        onSelectStep={goToStep}
      />

      {archiveError && !draftCloudError && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-[12px] text-[#92400E]">
          Supabase table sync notice: {archiveError}. Run the updated `supabase/schema.sql` once to enable cloud history — local snapshots remain active.
        </div>
      )}

      {/* Two-Column Split: 65% Main Card / 35% Sticky Sidebar */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,65%)_minmax(0,35%)]">
        <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
          <div className="p-5 sm:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${reviewZone}-step-${draft.step}`}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
              >
                {draft.step === 1 && (
                  <ReviewStepClearInbox
                    activeZone={effectiveZone}
                    items={inboxItems}
                    targets={targets}
                    onMoveToTarget={handleMoveToTarget}
                    onConvertToTask={handleConvertToTask}
                    onArchive={handleArchiveInboxItem}
                  />
                )}

                {draft.step === 2 && (
                  <ReviewStepProgress
                    activeZone={effectiveZone}
                    metrics={metrics}
                    projectNameMap={projectNameMap}
                    onTriageNextWeek={handleTriageNextWeek}
                    onTriageBacklog={handleTriageBacklog}
                    onTriageDrop={handleTriageDrop}
                  />
                )}

                {draft.step === 3 && (
                  <ReviewStepPlanNextWeek
                    activeZone={effectiveZone}
                    outcomes={draft.topOutcomes}
                    targets={targets}
                    activeProjects={activeProjects}
                    focusBlocks={sidebarBlocks}
                    onChangeOutcome={handleChangeOutcome}
                    onReassignBlockProject={handleReassignBlockProject}
                  />
                )}

                {draft.step === 4 && (
                  <ReviewStepReflectLock
                    biggestWin={draft.biggestWin}
                    whatSlowedDown={draft.whatSlowedDown}
                    nextWeekTweak={draft.nextWeekTweak}
                    weekEnergy={draft.weekEnergy}
                    saving={completing}
                    isCompleted={isCompleted}
                    completedAt={existingThisWeek?.completed_at ?? null}
                    onChangeField={(field, val) =>
                      updateDraft((prev) => ({ ...prev, [field]: val }))
                    }
                    onComplete={() => void handleCompleteReview()}
                    onOpenPastReviews={onOpenPastReviews}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Step Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] bg-[#FCFCFD] px-5 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={draft.step === 1}
              onClick={() => goToStep(draft.step - 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#475569] transition-colors hover:bg-[#F3F4F6] hover:text-[#18181B] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RiArrowLeftLine className="h-3.5 w-3.5" />
              Back
            </button>

            <span className="hidden text-[11px] text-[#94A3B8] sm:inline">
              Tip: Press <kbd className="rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">Ctrl</kbd> + <kbd className="rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">Enter</kbd>{' '}
              {draft.step < 4 ? 'to advance' : 'to complete & lock'}
            </span>

            {draft.step < 4 ? (
              <button
                type="button"
                onClick={() => goToStep(draft.step + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#27272A]"
              >
                Next Step
                <RiArrowRightLine className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={archiveLoading}
                onClick={onOpenPastReviews}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#18181B] hover:bg-[#F3F4F6]"
              >
                <RiHistoryLine className="h-3.5 w-3.5" />
                Past Reviews
              </button>
            )}
          </div>
        </section>

        <WeekAtAGlanceSidebar
          activeZone={effectiveZone}
          step={draft.step}
          unsortedNotesCount={inboxItems.length}
          notesSortedCount={draft.notesSortedCount}
          staleTasksCount={metrics.staleTasks.length}
          staleTriagedCount={draft.staleTriagedCount}
          outcomes={draft.topOutcomes}
          hasReflectionInput={hasReflectionInput}
          isCompleted={isCompleted}
          scheduleBlocks={sidebarBlocks}
        />
      </div>

      {/* Confirmation Toast on Complete */}
      <AnimatePresence>
        {completionToast && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-[#18181B] px-4 py-3 text-[12.5px] font-medium text-white shadow-xl"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#16A34A]">
              <RiCheckLine className="h-3.5 w-3.5 text-white" />
            </span>
            <span>{completionToast}</span>
            <button
              type="button"
              onClick={onOpenPastReviews}
              className="rounded-lg bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-white/25"
            >
              Past Reviews
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function WeeklyResetView(_props: WeeklyResetViewProps) {
  const { state } = useCadence();
  const { user } = useAuth();

  const effectiveZone: Zone = state.partnerMode ? 'Personal' : state.activeZone;
  const reviewZone = toReviewZone(effectiveZone);
  const weekBounds = useMemo(() => getWeekBounds(), []);

  const [archiveRecords, setArchiveRecords] = useState<WeeklyReviewRecord[]>(() =>
    loadLocalArchive()
  );
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const archiveLoading = Boolean(user?.id && loadedForUserId !== user.id);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void fetchWeeklyReviewsFromSupabase(user.id).then((res) => {
      if (cancelled) return;
      setLoadedForUserId(user.id);
      if (res.error) {
        setArchiveError(res.error);
      } else {
        setArchiveError(null);
        setArchiveRecords((prev) => mergeArchiveRecords(res.records, prev));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleArchiveUpdated = useCallback((record: WeeklyReviewRecord) => {
    setArchiveRecords((prev) => {
      const idx = prev.findIndex(
        (r) => r.zone === record.zone && r.week_start === record.week_start
      );
      const next = [...prev];
      if (idx >= 0) next[idx] = record;
      else next.unshift(record);
      return next.sort((a, b) => b.week_start.localeCompare(a.week_start));
    });
  }, []);

  return (
    <>
      <WeeklyReviewWorkspace
        key={`${reviewZone}-${weekBounds.weekStart}`}
        effectiveZone={effectiveZone}
        reviewZone={reviewZone}
        weekBounds={weekBounds}
        userId={user?.id ?? null}
        archiveRecords={archiveRecords}
        archiveLoading={archiveLoading}
        archiveError={archiveError}
        onArchiveUpdated={handleArchiveUpdated}
        onOpenPastReviews={() => setDrawerOpen(true)}
      />

      <PastReviewsDrawer
        open={drawerOpen}
        reviews={archiveRecords}
        loading={archiveLoading}
        error={archiveError}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}
