import { useState, type ReactNode } from 'react';
import { RiCheckLine, RiFileCopyLine } from 'react-icons/ri';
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
    dot: string;
    pillText: string;
    valueText: string;
  }
> = {
  emerald: {
    dot: 'bg-[#10B981]',
    pillText: 'text-[#059669]',
    valueText: 'text-[#065F46]',
  },
  blue: {
    dot: 'bg-[#3B82F6]',
    pillText: 'text-[#2563EB]',
    valueText: 'text-[#1E40AF]',
  },
  violet: {
    dot: 'bg-[#6366F1]',
    pillText: 'text-[#4F46E5]',
    valueText: 'text-[#3730A3]',
  },
  amber: {
    dot: 'bg-[#F59E0B]',
    pillText: 'text-[#D97706]',
    valueText: 'text-[#92400E]',
  },
  rose: {
    dot: 'bg-[#F43F5E]',
    pillText: 'text-[#E11D48]',
    valueText: 'text-[#9F1239]',
  },
};

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\((https?:\/\/[^)]+)\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#0F172A]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[12px] text-[#334155]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic text-[#334155]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('![') && match[3]) {
      parts.push(
        <img
          key={key++}
          src={match[3]}
          alt={match[2] || 'Attachment'}
          className="my-2 max-h-72 rounded-xl border border-[#E5E7EB] object-contain shadow-2xs"
        />
      );
    } else if (match[4] && match[5]) {
      parts.push(
        <a
          key={key++}
          href={match[5]}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[#4F46E5] underline decoration-[#4F46E5]/40 underline-offset-2 hover:decoration-[#4F46E5]"
        >
          {match[4]}
        </a>
      );
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

function renderFormattedReply(raw: string): ReactNode {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code blocks ```lang ... ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim() || 'code';
      i++;
      const codeLines: string[] = [];
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-2.5 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]"
        >
          <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-wider text-slate-300">
            <span>{lang}</span>
          </div>
          <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-[1.55] text-slate-100">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // GFM Markdown Tables (| Col1 | Col2 |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-3 overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white shadow-2xs"
        >
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC]">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569] whitespace-nowrap"
                  >
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="transition-colors hover:bg-[#FAFAFC]">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 text-[#1E293B] tabular-nums"
                    >
                      {renderInlineMarkdown(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-3 border-[#E2E8F0]" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <h4
          key={`h-${i}`}
          className="mt-3 mb-1 text-[13.5px] font-semibold tracking-[-0.01em] text-[#0F172A] first:mt-0"
        >
          {renderInlineMarkdown(headingMatch[2])}
        </h4>
      );
      i++;
      continue;
    }

    if (/^[•\-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[•\-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[•\-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 space-y-1.5 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-[13.5px] leading-[1.6] text-[#334155] tabular-nums"
            >
              <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#94A3B8]" />
              <span className="min-w-0 flex-1">{renderInlineMarkdown(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2 space-y-1.5 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[13.5px] leading-[1.6] text-[#334155] tabular-nums"
            >
              <span className="mt-[1px] min-w-[18px] shrink-0 text-[12px] font-semibold text-[#64748B]">
                {idx + 1}.
              </span>
              <span className="min-w-0 flex-1">{renderInlineMarkdown(item)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-2 border-l-2 border-[#6366F1] bg-[#F8FAFC] py-1.5 pr-3 pl-3 text-[13px] leading-[1.55] text-[#334155]"
        >
          {renderInlineMarkdown(trimmed.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(```|#{1,3}\s+|[•\-*]\s+|\d+\.\s+|>\s+|---+$)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p
        key={`p-${i}`}
        className="text-[13.5px] leading-[1.65] text-[#334155] tabular-nums [&:not(:first-child)]:mt-2"
      >
        {renderInlineMarkdown(paraLines.join(' '))}
      </p>
    );
  }

  return blocks;
}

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

  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const fullText = [resolvedHeadline, resolvedReply].filter(Boolean).join('\n\n');
    void navigator.clipboard?.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isWelcomeCard = messageId === 'init-1';

  return (
    <div
      className={`group/msg w-full rounded-2xl border px-4 py-3.5 transition-all ${
        errorDetail
          ? 'border-[#FECDD3] bg-[#FFF1F2]/80 shadow-[0_2px_8px_rgba(225,29,72,0.05)]'
          : isWelcomeCard
            ? 'border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
            : 'border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
      }`}
    >
      {/* Editorial Assistant Header + Copy Action */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F3F4F6] text-[10px]">
            🪄
          </span>
          <span className="text-[11.5px] font-semibold tracking-[-0.01em] text-[#64748B]">
            VeeOS Co-Pilot
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          title="Copy response"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#94A3B8] opacity-0 transition group-hover/msg:opacity-100 hover:bg-[#F1F5F9] hover:text-[#334155]"
        >
          {copied ? (
            <>
              <RiCheckLine className="h-3.5 w-3.5 text-[#10B981]" />
              <span className="text-[#10B981]">Copied</span>
            </>
          ) : (
            <>
              <RiFileCopyLine className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {resolvedHeadline && (
        <h3 className="mb-2 text-[15px] font-semibold tracking-[-0.02em] text-[#0F172A]">
          {resolvedHeadline}
        </h3>
      )}

      <div className={hasSubsections ? 'mb-3.5' : ''}>
        {renderFormattedReply(resolvedReply)}
      </div>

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

      {/* Clean Hairline Highlights Grid */}
      {resolvedHighlights && resolvedHighlights.length > 0 && (
        <div
          className={`grid gap-2 ${
            resolvedHighlights.length > 1
              ? expandedWidth
                ? 'grid-cols-1 sm:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2'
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
                className="group cursor-pointer rounded-xl border border-[#E5E7EB] bg-[#FAFAFC] px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#D1D5DB] hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-[0.06em] ${style.pillText}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-[#94A3B8] transition-all group-hover:translate-x-0.5 group-hover:text-[#475569]">
                    <NavIcon view={targetView} className="h-3 w-3" />
                    <ChevronRightIcon className="h-3 w-3" />
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <div className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[#0F172A]">
                    {hl.title}
                  </div>
                  {value && (
                    <div
                      className={`shrink-0 text-right text-[12.5px] font-bold tabular-nums ${style.valueText}`}
                    >
                      {value}
                    </div>
                  )}
                </div>

                {subtext && (
                  <div className="mt-0.5 truncate text-[11px] text-[#64748B] tabular-nums">
                    {subtext}
                  </div>
                )}

                {hl.proposedAction && (
                  <div className="mt-2 flex items-center justify-end border-t border-[#F1F5F9] pt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStageHighlightAction(hl);
                      }}
                      className="rounded-lg bg-[#18181B] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#27272A]"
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
