import type { CustomSpace, Project, SpaceEntry, ViewId } from '../types/cadence';
import type {
  BreakdownTaskDraft,
  ClarificationPromptPayload,
  ExecutionProposal,
  OverdueTriageItem,
  ProposedDiffRow,
  StrategicDecisionPayload,
} from '../types/copilot';
import {
  extractHighlightMetric,
  parseCopilotResponse,
  resolveHighlightTarget,
  type CopilotHighlightItem,
} from '../utils/parseCopilotResponse';
import {
  BreakdownCard,
  ClarificationCard,
  DecisionCard,
  TriageCard,
} from './CopilotInteractiveCards';
import { ExecutionCard } from './ExecutionCard';
import { ChevronRightIcon, NavIcon } from './Icons';

const HIGHLIGHT_TONE_STYLES: Record<
  NonNullable<CopilotHighlightItem['tone']>,
  {
    bg: string;
    border: string;
    pillText: string;
    valueText: string;
  }
> = {
  emerald: {
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    pillText: 'text-[#059669]',
    valueText: 'text-[#065F46]',
  },
  blue: {
    bg: 'bg-[#EFF6FF]',
    border: 'border-[#BFDBFE]',
    pillText: 'text-[#2563EB]',
    valueText: 'text-[#1E40AF]',
  },
  violet: {
    bg: 'bg-[#F5F3FF]',
    border: 'border-[#DDD6FE]',
    pillText: 'text-[#7C3AED]',
    valueText: 'text-[#5B21B6]',
  },
  amber: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    pillText: 'text-[#D97706]',
    valueText: 'text-[#92400E]',
  },
  rose: {
    bg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3]',
    pillText: 'text-[#E11D48]',
    valueText: 'text-[#9F1239]',
  },
};

interface CopilotMessageCardProps {
  messageId: string;
  headline?: string;
  text: string;
  errorDetail?: string;
  retryPrompt?: string;
  highlights?: CopilotHighlightItem[];
  proposal?: ExecutionProposal;
  clarification?: ClarificationPromptPayload;
  breakdown?: {
    items: BreakdownTaskDraft[];
    applied?: boolean;
    appliedSummary?: string;
    canUndo?: boolean;
  };
  triage?: {
    items: OverdueTriageItem[];
    applied?: boolean;
    appliedSummary?: string;
    canUndo?: boolean;
  };
  decision?: StrategicDecisionPayload;
  expandedWidth: boolean;
  spaces?: CustomSpace[];
  spaceEntries?: SpaceEntry[];
  projects?: Project[];
  googleCalendarConnected?: boolean;
  onJumpToView: (view: ViewId, spaceId?: string) => void;
  onStageHighlightAction: (hl: CopilotHighlightItem) => void;
  onUpdateDiffs: (proposalId: string, nextDiffs: ProposedDiffRow[]) => void;
  onApplyProposal: (proposalId: string) => void;
  onDismissProposal: (proposalId: string) => void;
  onUndoProposal: (proposalId: string) => void;
  onChangeRowProject?: (
    proposalId: string,
    diffId: string,
    nextProjectId: string
  ) => void;
  onResolveClarification?: (
    messageId: string,
    values: Record<string, string>,
    extra?: { date?: string; note?: string }
  ) => void;
  onEditClarification?: (messageId: string) => void;
  onApplyBreakdown?: (
    messageId: string,
    selectedItems: BreakdownTaskDraft[]
  ) => void;
  onApplyTriage?: (
    messageId: string,
    decisions: Record<string, 'do_today' | 'reschedule' | 'drop'>
  ) => void;
  onApplyDecisionOption?: (messageId: string, optionId: string) => void;
  onUndoInteractive?: (
    messageId: string,
    kind: 'clarification' | 'breakdown' | 'triage' | 'decision'
  ) => void;
  onRetry?: (promptText: string) => void;
}

export function CopilotMessageCard({
  messageId,
  headline,
  text,
  errorDetail,
  retryPrompt,
  highlights,
  proposal,
  clarification,
  breakdown,
  triage,
  decision,
  expandedWidth,
  spaces,
  spaceEntries,
  projects,
  googleCalendarConnected,
  onJumpToView,
  onStageHighlightAction,
  onUpdateDiffs,
  onApplyProposal,
  onDismissProposal,
  onUndoProposal,
  onChangeRowProject,
  onResolveClarification,
  onEditClarification,
  onApplyBreakdown,
  onApplyTriage,
  onApplyDecisionOption,
  onUndoInteractive,
  onRetry,
}: CopilotMessageCardProps) {
  // Defensive runtime safeguard: never render raw JSON text
  const trimmedText = text.trim();
  const safeParsed =
    trimmedText.startsWith('{') ||
    trimmedText.startsWith('```') ||
    /"headline"\s*:|"reply"\s*:/i.test(trimmedText)
      ? parseCopilotResponse(trimmedText)
      : null;

  const resolvedHeadline = headline ?? safeParsed?.headline;
  const resolvedReply = safeParsed ? safeParsed.reply : text;
  const rawHighlights =
    highlights && highlights.length > 0
      ? highlights
      : safeParsed?.highlights;
  const resolvedHighlights = rawHighlights?.filter(
    (hl) =>
      Boolean(hl?.title?.trim()) ||
      Boolean(hl?.meta?.trim()) ||
      Boolean(hl?.proposedAction)
  );

  const resolvedClarification =
    clarification ?? safeParsed?.clarification_prompt;
  const resolvedBreakdown =
    breakdown ??
    (safeParsed?.breakdown_tasks && safeParsed.breakdown_tasks.length > 0
      ? { items: safeParsed.breakdown_tasks }
      : undefined);
  const resolvedTriage =
    triage ??
    (safeParsed?.triage_items && safeParsed.triage_items.length > 0
      ? { items: safeParsed.triage_items }
      : undefined);
  const resolvedDecision = decision ?? safeParsed?.decision_card;

  const hasSubsections =
    Boolean(resolvedHighlights && resolvedHighlights.length > 0) ||
    Boolean(proposal) ||
    Boolean(resolvedClarification) ||
    Boolean(resolvedBreakdown) ||
    Boolean(resolvedTriage) ||
    Boolean(resolvedDecision) ||
    Boolean(errorDetail);

  const isWelcomeCard = messageId === 'init-1';

  return (
    <div
      className={`w-full max-w-[95%] rounded-2xl border px-4 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] ${
        errorDetail
          ? 'border-[#FECDD3] bg-[#FFF1F2]/70'
          : isWelcomeCard
            ? 'border-[#E0E7FF] bg-gradient-to-b from-[#F5F7FF] to-white'
            : 'border-[#E2E8F0] bg-white'
      }`}
    >
      {resolvedHeadline && (
        <div className="mb-2 flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              errorDetail ? 'bg-[#E11D48]' : 'bg-[#4F46E5]'
            }`}
          />
          <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[#0F172A]">
            {resolvedHeadline}
          </h3>
        </div>
      )}

      <p
        className={`whitespace-pre-wrap text-[13px] leading-[1.5] text-[#475569] ${
          hasSubsections ? 'mb-3' : ''
        }`}
      >
        {resolvedReply}
      </p>

      {errorDetail && (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#FECDD3] bg-white px-3 py-2 text-[12px] text-[#9F1239]">
          <span className="min-w-0 flex-1 break-words">{errorDetail}</span>
          {retryPrompt && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(retryPrompt)}
              className="shrink-0 rounded-lg bg-[#E11D48] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#BE123C]"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Beautified Highlights Metric Cards */}
      {resolvedHighlights && resolvedHighlights.length > 0 && (
        <div
          className={`grid gap-2.5 ${
            expandedWidth && resolvedHighlights.length > 1
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1'
          }`}
        >
          {resolvedHighlights.map((hl, idx) => {
            const style =
              HIGHLIGHT_TONE_STYLES[hl.tone ?? 'violet'] ??
              HIGHLIGHT_TONE_STYLES.violet;
            const { view: targetView, spaceId: targetSpaceId } =
              resolveHighlightTarget(hl, spaces, spaceEntries);
            const { value, subtext } = extractHighlightMetric(hl.meta);
            const badgeLabel = hl.label?.trim() || 'Item';

            return (
              <div
                key={`${messageId}-hl-${idx}`}
                role="button"
                tabIndex={0}
                onClick={() => onJumpToView(targetView, targetSpaceId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onJumpToView(targetView, targetSpaceId);
                  }
                }}
                className={`group cursor-pointer rounded-[10px] border px-3 py-[10px] transition-all hover:brightness-[0.985] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 ${style.border} ${style.bg}`}
              >
                {/* Top Row: Uppercase Zone Pill + Category Icon & Chevron */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${style.pillText}`}
                  >
                    {badgeLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium transition-transform group-hover:translate-x-0.5 ${style.pillText}`}
                  >
                    <NavIcon view={targetView} className="h-3.5 w-3.5" />
                    <ChevronRightIcon className="h-3.5 w-3.5" />
                  </span>
                </div>

                {/* Main Row: Title Left + Prominent Value Right (wraps cleanly without collisions) */}
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
                  <div className="min-w-[110px] flex-1 break-words text-[13px] font-semibold leading-snug text-[#0F172A]">
                    {hl.title}
                  </div>
                  {value && (
                    <div
                      className={`max-w-full break-words text-right text-[13px] font-bold leading-tight tabular-nums ${style.valueText}`}
                    >
                      {value}
                    </div>
                  )}
                </div>

                {subtext && (
                  <div className="mt-1 break-words text-[11.5px] leading-snug text-[#64748B] tabular-nums">
                    {subtext}
                  </div>
                )}

                {hl.proposedAction && (
                  <div className="mt-2.5 flex items-center justify-end border-t border-black/5 pt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStageHighlightAction(hl);
                      }}
                      className="rounded-lg bg-[#4F46E5] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#4338CA]"
                    >
                      Stage Proposal
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Smart Clarification Card */}
      {resolvedClarification && onResolveClarification && onUndoInteractive && (
        <ClarificationCard
          messageId={messageId}
          payload={resolvedClarification}
          onConfirm={onResolveClarification}
          onUndo={onUndoInteractive}
          onEditResolved={onEditClarification}
        />
      )}

      {/* Goal-to-Tasks Breakdown Checklist */}
      {resolvedBreakdown && onApplyBreakdown && onUndoInteractive && (
        <BreakdownCard
          messageId={messageId}
          items={resolvedBreakdown.items}
          applied={resolvedBreakdown.applied}
          appliedSummary={resolvedBreakdown.appliedSummary}
          canUndo={resolvedBreakdown.canUndo}
          onApply={onApplyBreakdown}
          onUndo={onUndoInteractive}
        />
      )}

      {/* Overdue Task Triage Card */}
      {resolvedTriage && onApplyTriage && onUndoInteractive && (
        <TriageCard
          messageId={messageId}
          items={resolvedTriage.items}
          applied={resolvedTriage.applied}
          appliedSummary={resolvedTriage.appliedSummary}
          canUndo={resolvedTriage.canUndo}
          onApply={onApplyTriage}
          onUndo={onUndoInteractive}
        />
      )}

      {/* Strategic Trade-Off Decision Card */}
      {resolvedDecision && onApplyDecisionOption && onUndoInteractive && (
        <DecisionCard
          messageId={messageId}
          payload={resolvedDecision}
          onApplyOption={onApplyDecisionOption}
          onUndo={onUndoInteractive}
        />
      )}

      {/* Interactive Execution Card with Diff Review, Inline Edit, Apply & Snapshot Undo */}
      {proposal && (
        <ExecutionCard
          proposal={proposal}
          projects={projects}
          googleCalendarConnected={googleCalendarConnected}
          onUpdateDiffs={onUpdateDiffs}
          onApply={onApplyProposal}
          onDismiss={onDismissProposal}
          onUndo={onUndoProposal}
          onChangeRowProject={onChangeRowProject}
          onJumpTo={onJumpToView}
        />
      )}
    </div>
  );
}
