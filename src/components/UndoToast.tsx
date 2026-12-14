import { AnimatePresence, motion } from 'framer-motion';
import { useCadence } from '../context/CadenceContext';

export function UndoToast() {
  const { lastDeleted, undoDelete, dismissUndo } = useCadence();

  return (
    <AnimatePresence>
      {lastDeleted && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#334155] bg-[#0F172A] px-4 py-2 text-[12.5px] text-white shadow-xl"
        >
          <span className="max-w-[240px] truncate">{lastDeleted.label}</span>
          <button
            type="button"
            onClick={undoDelete}
            className="rounded-full bg-[#10B981] px-2.5 py-0.5 text-[11.5px] font-semibold text-white hover:bg-[#059669]"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={dismissUndo}
            className="text-[11px] text-[#94A3B8] hover:text-white"
          >
            Dismiss
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
