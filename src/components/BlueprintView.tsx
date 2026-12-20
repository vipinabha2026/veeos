import { useEffect, useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import type { BlueprintColumn } from '../types/cadence';
import {
  computeWeeklyCapacity,
  enrichScheduleBlock,
  type EnrichedScheduleBlock,
  type OpenSlotGap,
  type WeeklyPlanViewMode,
} from '../utils/weeklyPlan';
import { selectProjectsForZone } from '../utils/zoneFirewall';
import {
  BlockEditorModal,
  type BlockEditorInitialState,
} from './weekly-plan/BlockEditorModal';
import { CardsView } from './weekly-plan/CardsView';
import { SplitView } from './weekly-plan/SplitView';
import { TimelineGridView } from './weekly-plan/TimelineGridView';
import { WeeklyPlanHeader } from './weekly-plan/WeeklyPlanHeader';

const VIEW_STORAGE_KEY = 'veeos_weekly_plan_view';

function loadSavedViewMode(): WeeklyPlanViewMode {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === 'cards' || saved === 'timeline' || saved === 'split') {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return 'timeline';
}

export function BlueprintView() {
  const { state, updateScheduleBlock, addScheduleBlock, deleteScheduleBlock } =
    useCadence();

  const effectiveZone = state.partnerMode ? 'Personal' : state.activeZone;

  const activeProjects = useMemo(
    () =>
      selectProjectsForZone(
        state.projects,
        state.activeZone,
        state.partnerMode
      ).filter((p) => p.status === 'Active'),
    [state.projects, state.activeZone, state.partnerMode]
  );

  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );

  const [viewMode, setViewMode] = useState<WeeklyPlanViewMode>(() =>
    loadSavedViewMode()
  );

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [manualMobileTimeline, setManualMobileTimeline] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleChangeView = (next: WeeklyPlanViewMode) => {
    setViewMode(next);
    if (isMobileViewport && next === 'timeline') {
      setManualMobileTimeline(true);
    }
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore storage quota issues
    }
  };

  // Enrich all blocks with parsed times, AM/PM fix, zone privacy & capacity math
  const allEnrichedBlocks = useMemo(
    () =>
      state.scheduleBlocks.map((b) =>
        enrichScheduleBlock(b, projectMap, effectiveZone)
      ),
    [state.scheduleBlocks, projectMap, effectiveZone]
  );

  const blocksByColumn = useMemo<Record<BlueprintColumn, EnrichedScheduleBlock[]>>(
    () => ({
      weekday: allEnrichedBlocks.filter((b) => b.block.column === 'weekday'),
      saturday: allEnrichedBlocks.filter((b) => b.block.column === 'saturday'),
      sunday: allEnrichedBlocks.filter((b) => b.block.column === 'sunday'),
    }),
    [allEnrichedBlocks]
  );

  const capacity = useMemo(
    () => computeWeeklyCapacity(allEnrichedBlocks),
    [allEnrichedBlocks]
  );

  const [editorInitial, setEditorInitial] =
    useState<BlockEditorInitialState | null>(null);

  const openCreateModal = (
    column: BlueprintColumn = 'weekday',
    startHHMM = '07:45',
    endHHMM = '08:45'
  ) => {
    setEditorInitial({
      mode: 'create',
      column,
      title: '',
      startHHMM,
      endHHMM,
      kind: 'focus',
      assignedProjectId: activeProjects[0]?.id ?? '',
    });
  };

  const openGapSlotModal = (gap: OpenSlotGap) => {
    openCreateModal(gap.column, gap.startHHMM, gap.endHHMM);
  };

  const openEditModal = (item: EnrichedScheduleBlock) => {
    if (item.isOtherZoneSlot) return;
    setEditorInitial({
      mode: 'edit',
      blockId: item.block.id,
      column: item.block.column,
      title: item.displayTitle,
      startHHMM: item.parsed.startHHMM,
      endHHMM: item.parsed.endHHMM,
      kind: item.kind,
      daySubset: item.parsed.daySubset,
      assignedProjectId:
        item.block.assignedProjectId ?? activeProjects[0]?.id ?? '',
    });
  };

  const handleAssignProject = (blockId: string, projectId: string) => {
    updateScheduleBlock(blockId, { assignedProjectId: projectId || undefined });
  };

  const handleSaveBlock = (payload: {
    mode: 'create' | 'edit';
    blockId?: string;
    column: BlueprintColumn;
    title: string;
    timeRange: string;
    type: 'hard-lock' | 'sprint-slot';
    isProtected: boolean;
    daySubset?: string;
    assignedProjectId?: string;
  }) => {
    if (payload.mode === 'edit' && payload.blockId) {
      updateScheduleBlock(payload.blockId, {
        column: payload.column,
        title: payload.title,
        timeRange: payload.timeRange,
        type: payload.type,
        isProtected: payload.isProtected,
        daySubset: payload.daySubset,
        assignedProjectId: payload.assignedProjectId,
      });
    } else {
      addScheduleBlock({
        column: payload.column,
        title: payload.title,
        timeRange: payload.timeRange,
        type: payload.type,
        isProtected: payload.isProtected,
        daySubset: payload.daySubset,
        assignedProjectId: payload.assignedProjectId,
      });
    }
  };

  // Below 1024px, default cleanly to Split View tabbed list until the user taps Timeline explicitly
  const effectiveView: WeeklyPlanViewMode =
    isMobileViewport && viewMode === 'timeline' && !manualMobileTimeline
      ? 'split'
      : viewMode;

  return (
    <div className="min-h-full rounded-2xl bg-[#F8F9FB] p-1 sm:p-2 space-y-5">
      <WeeklyPlanHeader
        viewMode={effectiveView}
        onChangeView={handleChangeView}
        focusMinutesPerWeek={capacity.focusMinutes}
        onAddBlock={() => openCreateModal('weekday')}
      />

      {effectiveView === 'timeline' && (
        <TimelineGridView
          blocksByColumn={blocksByColumn}
          activeProjects={activeProjects}
          onEditBlock={openEditModal}
          onAssignProject={handleAssignProject}
          onAddGapSlot={openGapSlotModal}
        />
      )}

      {effectiveView === 'cards' && (
        <CardsView
          blocksByColumn={blocksByColumn}
          activeProjects={activeProjects}
          onEditBlock={openEditModal}
          onAssignProject={handleAssignProject}
          onAddBlockForColumn={(col) => openCreateModal(col)}
        />
      )}

      {effectiveView === 'split' && (
        <SplitView
          blocksByColumn={blocksByColumn}
          capacity={capacity}
          activeProjects={activeProjects}
          onEditBlock={openEditModal}
          onAssignProject={handleAssignProject}
          onAddBlockForColumn={(col) => openCreateModal(col)}
        />
      )}

      <BlockEditorModal
        open={editorInitial !== null}
        initial={editorInitial}
        activeProjects={activeProjects}
        allEnrichedBlocks={allEnrichedBlocks}
        onClose={() => setEditorInitial(null)}
        onSave={handleSaveBlock}
        onDelete={deleteScheduleBlock}
      />
    </div>
  );
}
