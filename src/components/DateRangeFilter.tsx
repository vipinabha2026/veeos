import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DATE_RANGE,
  formatDateFilterSummary,
  isDateFilterActive,
  resolveDateRangeBounds,
  type DateRangeFilterValue,
  type DateRangePreset,
} from '../utils/dateFilter';

const PRESET_OPTIONS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7d' },
  { id: '30d', label: 'Last 30d' },
  { id: 'this_month', label: 'This Month' },
  { id: 'this_year', label: 'This Year' },
];

interface DateRangeFilterProps {
  value: DateRangeFilterValue;
  onChange: (next: DateRangeFilterValue) => void;
  variant?: 'popover' | 'inline';
  align?: 'left' | 'right';
  label?: string;
}

export function DateRangeFilter({
  value,
  onChange,
  variant = 'popover',
  align = 'right',
  label = 'Date',
}: DateRangeFilterProps) {
  const [open, setOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const active = isDateFilterActive(value);
  const bounds = resolveDateRangeBounds(value);

  const computePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = 292;
    const margin = 12;
    const preferredLeft =
      align === 'right' ? rect.right - popWidth : rect.left;
    const clampedLeft = Math.max(
      margin,
      Math.min(window.innerWidth - popWidth - margin, preferredLeft)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= 260
        ? rect.bottom + 6
        : Math.max(margin, rect.top - 255);
    setPopoverCoords({ top, left: clampedLeft });
  };

  useEffect(() => {
    if (!open || variant !== 'popover') return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => computePosition();
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, variant, align]);

  const handlePreset = (preset: DateRangePreset) => {
    if (preset === 'all') {
      onChange(DEFAULT_DATE_RANGE);
      return;
    }
    const resolved = resolveDateRangeBounds({ preset, from: '', to: '' });
    onChange({
      preset,
      from: resolved.from,
      to: resolved.to,
    });
  };

  const handleFromChange = (fromVal: string) => {
    const nextTo = value.preset === 'custom' ? value.to : bounds.to;
    if (!fromVal && !nextTo) {
      onChange(DEFAULT_DATE_RANGE);
      return;
    }
    onChange({
      preset: 'custom',
      from: fromVal,
      to: nextTo,
    });
  };

  const handleToChange = (toVal: string) => {
    const nextFrom = value.preset === 'custom' ? value.from : bounds.from;
    if (!nextFrom && !toVal) {
      onChange(DEFAULT_DATE_RANGE);
      return;
    }
    onChange({
      preset: 'custom',
      from: nextFrom,
      to: toVal,
    });
  };

  if (variant === 'inline') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESET_OPTIONS.map((p) => {
          const isSelected = value.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePreset(p.id)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                isSelected
                  ? 'bg-[#18191B] text-white'
                  : 'border border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
              }`}
            >
              {p.label}
            </button>
          );
        })}

        <div className="flex items-center gap-1 rounded-full border border-[#E5E7E0] bg-white px-2 py-0.5 text-[11px] text-[#6C6E68] tabular-nums">
          <span>From</span>
          <input
            type="date"
            aria-label={`${label} from`}
            value={value.preset === 'custom' ? value.from : bounds.from}
            onChange={(e) => handleFromChange(e.target.value)}
            className="bg-transparent text-[11px] font-medium text-[#18191B] focus:outline-none"
          />
          <span>to</span>
          <input
            type="date"
            aria-label={`${label} to`}
            value={value.preset === 'custom' ? value.to : bounds.to}
            onChange={(e) => handleToChange(e.target.value)}
            className="bg-transparent text-[11px] font-medium text-[#18191B] focus:outline-none"
          />
          {active && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_DATE_RANGE)}
              aria-label="Clear date filter"
              className="ml-0.5 rounded-full px-1 text-[#9CA3AF] hover:text-red-600"
            >
              ×
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) computePosition();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`Filter by ${label}`}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors ${
          active
            ? 'border-[#818CF8] bg-[#EEF2FF] text-[#4338CA]'
            : open
              ? 'border-[#18191B] bg-white text-[#18191B]'
              : 'border-[#E5E7E0] bg-white text-[#6C6E68] hover:text-[#18191B]'
        }`}
      >
        <span>{label}:</span>
        <span className={active ? 'font-semibold' : ''}>
          {formatDateFilterSummary(value)}
        </span>
        {active && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Reset date filter"
            onClick={(e) => {
              e.stopPropagation();
              onChange(DEFAULT_DATE_RANGE);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                e.preventDefault();
                onChange(DEFAULT_DATE_RANGE);
              }
            }}
            className="ml-0.5 rounded-full px-1 text-[#4338CA] hover:bg-[#C7D2FE]/60"
          >
            ×
          </span>
        )}
      </button>

      {open && popoverCoords && (
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            top: `${popoverCoords.top}px`,
            left: `${popoverCoords.left}px`,
          }}
          className="z-50 w-[292px] rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Smart Date Range
            </span>
            {active && (
              <button
                type="button"
                onClick={() => {
                  onChange(DEFAULT_DATE_RANGE);
                  setOpen(false);
                }}
                className="text-[11px] font-medium text-[#4F46E5] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESET_OPTIONS.map((p) => {
              const isSelected = value.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    handlePreset(p.id);
                    if (p.id === 'all') setOpen(false);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#18191B] text-white'
                      : 'border border-[#E5E7EB] bg-[#FAFAFC] text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-[#F3F4F6] pt-2.5">
            <div className="text-[10.5px] font-semibold text-[#6B7280]">
              Custom Date Window (Past or Future)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-medium text-[#6B7280]">
                  From
                </label>
                <input
                  type="date"
                  aria-label="Filter start date"
                  value={value.preset === 'custom' ? value.from : bounds.from}
                  onChange={(e) => handleFromChange(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[11px] font-medium text-[#111827] tabular-nums focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-[#6B7280]">
                  To
                </label>
                <input
                  type="date"
                  aria-label="Filter end date"
                  value={value.preset === 'custom' ? value.to : bounds.to}
                  onChange={(e) => handleToChange(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[11px] font-medium text-[#111827] tabular-nums focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full bg-[#18191B] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#2A2C30]"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
