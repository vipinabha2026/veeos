import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import {
  RiArrowDownSLine,
  RiCloseLine,
  RiDownloadLine,
  RiHistoryLine,
  RiSearchLine,
} from 'react-icons/ri';
import { formatDuration } from '../../utils/weeklyPlan';
import {
  exportReviewsAsJson,
  exportReviewsAsMarkdown,
  formatWeekRangeLabel,
  type ReviewZoneKey,
  type WeeklyReviewRecord,
} from '../../utils/weeklyReview';

interface PastReviewsDrawerProps {
  open: boolean;
  reviews: WeeklyReviewRecord[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

type ZoneFilter = 'all' | ReviewZoneKey;

const ZONE_BADGE_MAP: Record<ReviewZoneKey, { label: string; cls: string }> = {
  work: { label: 'Work', cls: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]' },
  projects: { label: 'Projects', cls: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]' },
  personal: { label: 'Personal', cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]' },
};

export function PastReviewsDrawer({
  open,
  reviews,
  loading,
  error,
  onClose,
}: PastReviewsDrawerProps) {
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportMenuOpen) setExportMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, exportMenuOpen]);

  const completedReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.status === 'completed')
        .sort((a, b) => b.week_start.localeCompare(a.week_start)),
    [reviews]
  );

  const filteredReviews = useMemo(() => {
    const q = query.trim().toLowerCase();
    return completedReviews.filter((r) => {
      if (zoneFilter !== 'all' && r.zone !== zoneFilter) return false;
      if (!q) return true;
      const haystack = [
        r.biggest_win,
        r.what_slowed_down,
        r.next_week_tweak,
        r.week_energy ?? '',
        ...(r.top_outcomes ?? []).map((o) => `${o.text} ${o.target_name}`),
        ...(r.pulse_snapshot ?? []).map((p) => `${p.name} ${p.metric_text ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [completedReviews, zoneFilter, query]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/25 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Past Weekly Reviews"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex h-full w-full max-w-[520px] flex-col border-l border-[#E5E7EB] bg-[#F8F9FB] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] bg-white px-5 py-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] text-[#475569]">
                  <RiHistoryLine className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-bold tracking-[-0.015em] text-[#18181B]">
                    Past Reviews
                  </h2>
                  <p className="text-[12px] text-[#6B7280] tabular-nums">
                    {completedReviews.length} permanent{' '}
                    {completedReviews.length === 1 ? 'snapshot' : 'snapshots'} archived
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative">
                  <button
                    type="button"
                    disabled={completedReviews.length === 0}
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#18181B] hover:bg-[#F9FAFB] disabled:opacity-40"
                  >
                    <RiDownloadLine className="h-3.5 w-3.5" />
                    Export
                  </button>
                  {exportMenuOpen && (
                    <div className="absolute right-0 top-full z-20 mt-1.5 w-40 rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          exportReviewsAsJson(filteredReviews);
                          setExportMenuOpen(false);
                        }}
                        className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-[#18181B] hover:bg-[#F3F4F6]"
                      >
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportReviewsAsMarkdown(filteredReviews);
                          setExportMenuOpen(false);
                        }}
                        className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-[#18181B] hover:bg-[#F3F4F6]"
                      >
                        Export Markdown
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Close Past Reviews"
                  onClick={onClose}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F3F4F6] hover:text-[#18181B]"
                >
                  <RiCloseLine className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filters & Search */}
            <div className="space-y-3 border-b border-[#E5E7EB] bg-white px-5 py-3.5">
              <div className="relative">
                <RiSearchLine className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reflections, outcomes, projects..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] py-1.5 pl-8 pr-3 text-[12.5px] text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#5B5BD6] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'work', label: 'Work' },
                    { id: 'projects', label: 'Projects' },
                    { id: 'personal', label: 'Personal' },
                  ] as const
                ).map((pill) => {
                  const active = zoneFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setZoneFilter(pill.id)}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#18181B] text-white'
                          : 'border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Archive List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {error && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12px] text-[#92400E]">
                  Cloud sync notice: {error}. Showing locally saved snapshots.
                </div>
              )}

              {loading ? (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 text-center text-[12.5px] text-[#6B7280]">
                  Loading review history…
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white px-5 py-12 text-center">
                  <RiHistoryLine className="mx-auto h-7 w-7 text-[#CBD5E1]" />
                  <p className="mt-2.5 text-[13.5px] font-semibold text-[#18181B]">
                    No past reviews found
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B7280]">
                    Complete a Weekly Review to archive your first permanent snapshot here.
                  </p>
                </div>
              ) : (
                filteredReviews.map((review) => {
                  const isOpen = expandedId === review.id;
                  const zBadge = ZONE_BADGE_MAP[review.zone];
                  return (
                    <div
                      key={review.id}
                      className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : review.id)}
                        className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F9FAFB]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13.5px] font-bold text-[#18181B] tabular-nums">
                              {formatWeekRangeLabel(review.week_start, review.week_end)}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.2 text-[10px] font-semibold ${zBadge.cls}`}
                            >
                              {zBadge.label}
                            </span>
                            {review.week_energy && (
                              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.2 text-[10px] font-semibold text-[#15803D]">
                                {review.week_energy}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[#6B7280] tabular-nums">
                            <span>
                              <strong className="font-semibold text-[#18181B]">
                                {review.tasks_completed_count}
                              </strong>{' '}
                              tasks done
                            </span>
                            <span>
                              <strong className="font-semibold text-[#18181B]">
                                {formatDuration(review.focus_minutes_logged)}
                              </strong>{' '}
                              focus
                            </span>
                            <span>
                              <strong className="font-semibold text-[#18181B]">
                                {review.notes_sorted_count}
                              </strong>{' '}
                              notes sorted
                            </span>
                          </div>
                        </div>
                        <RiArrowDownSLine
                          className={`mt-1 h-4 w-4 shrink-0 text-[#94A3B8] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="space-y-4 border-t border-[#F1F5F9] bg-[#FCFCFD] px-4 py-4 text-[12px]">
                          {/* Top 3 Outcomes */}
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                              Top 3 Outcomes
                            </div>
                            {(review.top_outcomes ?? []).filter((o) => o.text.trim()).length === 0 ? (
                              <p className="mt-1 italic text-[#94A3B8]">None recorded</p>
                            ) : (
                              <ol className="mt-1.5 space-y-1.5">
                                {review.top_outcomes
                                  .filter((o) => o.text.trim())
                                  .map((o, idx) => (
                                    <li key={o.id} className="flex items-start gap-2">
                                      <span className="font-bold text-[#5B5BD6] tabular-nums">
                                        {idx + 1}.
                                      </span>
                                      <span className="text-[#18181B]">
                                        {o.text}
                                        {o.target_name && (
                                          <span className="ml-1.5 rounded bg-[#F1F5F9] px-1.5 py-0.2 text-[10.5px] font-medium text-[#475569]">
                                            {o.target_name}
                                          </span>
                                        )}
                                      </span>
                                    </li>
                                  ))}
                              </ol>
                            )}
                          </div>

                          {/* Pulse Snapshot */}
                          {(review.pulse_snapshot ?? []).length > 0 && (
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                                Pulse Snapshot
                              </div>
                              <div className="mt-1.5 space-y-1">
                                {review.pulse_snapshot.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5"
                                  >
                                    <span className="truncate font-semibold text-[#18181B]">
                                      {p.name}
                                    </span>
                                    <span className="shrink-0 text-[11px] text-[#6B7280] tabular-nums">
                                      {p.done_count} done · {p.open_count} open
                                      {p.metric_text ? ` · ${p.metric_text}` : ''}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* 3 Reflection Answers */}
                          <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                            <div>
                              <div className="text-[10.5px] font-semibold text-[#64748B]">
                                Biggest win
                              </div>
                              <p className="mt-0.5 text-[#18181B]">
                                {review.biggest_win || '—'}
                              </p>
                            </div>
                            <div>
                              <div className="text-[10.5px] font-semibold text-[#64748B]">
                                What slowed me down
                              </div>
                              <p className="mt-0.5 text-[#18181B]">
                                {review.what_slowed_down || '—'}
                              </p>
                            </div>
                            <div>
                              <div className="text-[10.5px] font-semibold text-[#64748B]">
                                One tweak for next week
                              </div>
                              <p className="mt-0.5 text-[#18181B]">
                                {review.next_week_tweak || '—'}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
