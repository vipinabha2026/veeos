import { AnimatePresence, motion } from 'framer-motion';
import {
  RiArchiveLine,
  RiCheckLine,
  RiCheckboxCircleLine,
} from 'react-icons/ri';
import type { Zone } from '../../types/cadence';
import { formatCaptureTimestamp } from '../../utils/weeklyReview';

export interface ReviewInboxTarget {
  id: string;
  name: string;
}

export interface ReviewInboxItem {
  id: string;
  sourceKind: 'brainDump' | 'note';
  text: string;
  subtitle: string;
  createdAt?: string;
}

interface ReviewStepClearInboxProps {
  activeZone: Zone;
  items: ReviewInboxItem[];
  targets: ReviewInboxTarget[];
  onMoveToTarget: (item: ReviewInboxItem, targetId: string) => void;
  onConvertToTask: (item: ReviewInboxItem) => void;
  onArchive: (item: ReviewInboxItem) => void;
}

export function ReviewStepClearInbox({
  activeZone,
  items,
  targets,
  onMoveToTarget,
  onConvertToTask,
  onArchive,
}: ReviewStepClearInboxProps) {
  const isPersonal = activeZone === 'Personal';
  const moveLabel = isPersonal ? 'Move to Space' : 'Move to Project';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#18181B]">
            Clear Inbox &amp; Quick Notes
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#6B7280]">
            Sort any commute captures or unfiled quick notes for the {activeZone} zone.
          </p>
        </div>

        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
            items.length === 0
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
          }`}
        >
          {items.length} unsorted {items.length === 1 ? 'note' : 'notes'}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-6 py-12 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#16A34A] text-white">
            <RiCheckLine className="h-6 w-6" />
          </span>
          <h3 className="mt-3 text-[15px] font-bold text-[#14532D]">
            Quick Notes are clear
          </h3>
          <p className="mt-1 max-w-sm text-[12.5px] text-[#15803D]/90">
            Every capture for {activeZone} has been organized, turned into a task, or archived. Ready for Step 2.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0, overflow: 'hidden' }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 transition-colors hover:border-[#CBD5E1] hover:bg-white"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold leading-snug text-[#18181B]">
                      {item.text}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#6B7280] tabular-nums">
                      {item.subtitle || formatCaptureTimestamp(item.createdAt)}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {/* Move to Project / Space select */}
                    <select
                      aria-label={`${moveLabel} for ${item.text}`}
                      defaultValue=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        onMoveToTarget(item, e.target.value);
                        e.target.value = '';
                      }}
                      className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#18181B] transition-colors hover:border-[#CBD5E1] focus:border-[#5B5BD6] focus:outline-none"
                    >
                      <option value="" disabled>
                        {moveLabel}
                      </option>
                      {targets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => onConvertToTask(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#18181B] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#27272A]"
                    >
                      <RiCheckboxCircleLine className="h-3.5 w-3.5" />
                      To Task
                    </button>

                    <button
                      type="button"
                      aria-label={`Archive ${item.text}`}
                      title="Archive (Undo available)"
                      onClick={() => onArchive(item)}
                      className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:border-[#CBD5E1] hover:text-[#18181B]"
                    >
                      <RiArchiveLine className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
