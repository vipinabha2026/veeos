import { useMemo } from 'react';

const DAY_PRESETS = [
  'Mon–Sat',
  'Mon–Fri',
  'Daily',
  'Weekdays',
  'Weekends',
  'Sundays',
  'Saturdays',
  'Flexible',
  'Specific Date',
] as const;

type DayPreset = (typeof DAY_PRESETS)[number];

const TIME_OPTIONS: Array<{ value: string; label: string }> = (() => {
  const list: Array<{ value: string; label: string }> = [];
  for (let m = 5 * 60; m <= 23 * 60 + 30; m += 30) {
    const h24 = Math.floor(m / 60);
    const min = m % 60;
    const value = `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const label = `${h12}:${String(min).padStart(2, '0')} ${period}`;
    list.push({ value, label });
  }
  return list;
})();

function to24h(raw: string): string | null {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  const m = clean.match(/^(\d{1,2})(?::(\d{2}))?(AM|PM)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  const mer = m[3];
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  const snappedMin = min >= 30 ? 30 : 0;
  return `${String(h).padStart(2, '0')}:${String(snappedMin).padStart(2, '0')}`;
}

function formatHHMM12(hhmm: string): string {
  const found = TIME_OPTIONS.find((t) => t.value === hhmm);
  if (found) return found.label;
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const min = Number(mStr);
  if (Number.isNaN(h24) || Number.isNaN(min)) return hhmm;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${period}`;
}

function parseSlotString(
  raw: string,
  defaultWork: boolean
): {
  dayPreset: DayPreset;
  specificDate: string;
  startTime: string;
  endTime: string;
} {
  const todayIso = new Date().toISOString().slice(0, 10);
  const s = (raw ?? '').trim();

  let dayPreset: DayPreset = defaultWork ? 'Mon–Sat' : 'Sundays';
  let specificDate = todayIso;
  let startTime = defaultWork ? '09:00' : '09:00';
  let endTime = defaultWork ? '18:00' : '12:00';

  if (!s) {
    return { dayPreset, specificDate, startTime, endTime };
  }

  const isoMatch = s.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dayPreset = 'Specific Date';
    specificDate = isoMatch[1];
  } else {
    const l = s.toLowerCase();
    if (l.includes('mon–sat') || l.includes('mon-sat')) dayPreset = 'Mon–Sat';
    else if (l.includes('mon–fri') || l.includes('mon-fri')) dayPreset = 'Mon–Fri';
    else if (l.includes('daily')) dayPreset = 'Daily';
    else if (l.includes('weekday')) dayPreset = 'Weekdays';
    else if (l.includes('weekend')) dayPreset = 'Weekends';
    else if (l.includes('sunday')) dayPreset = 'Sundays';
    else if (l.includes('saturday')) dayPreset = 'Saturdays';
    else if (l.includes('flex') || l.includes('anytime') || l.includes('custom'))
      dayPreset = 'Flexible';
  }

  const rangeMatch = s.match(
    /(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*[–—-]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i
  );
  if (rangeMatch) {
    const pStart = to24h(rangeMatch[1]);
    const pEnd = to24h(rangeMatch[2]);
    if (pStart) startTime = pStart;
    if (pEnd) endTime = pEnd;
  } else if (s.toLowerCase().includes('evening')) {
    startTime = '18:30';
    endTime = '20:30';
  }

  return { dayPreset, specificDate, startTime, endTime };
}

function formatSlotOutput(
  dayPreset: DayPreset,
  specificDate: string,
  startTime: string,
  endTime: string
): string {
  const dayLabel = dayPreset === 'Specific Date' ? specificDate : dayPreset;
  if (startTime === 'any' || endTime === 'any') {
    return dayLabel;
  }
  return `${dayLabel} · ${formatHHMM12(startTime)} – ${formatHHMM12(endTime)}`;
}

interface ScheduleSlotPickerProps {
  value: string;
  onChange: (nextSlot: string) => void;
  defaultWork?: boolean;
  compact?: boolean;
}

export function ScheduleSlotPicker({
  value,
  onChange,
  defaultWork = true,
  compact = false,
}: ScheduleSlotPickerProps) {
  const parsed = useMemo(
    () => parseSlotString(value, defaultWork),
    [value, defaultWork]
  );

  const emit = (patch: Partial<typeof parsed>) => {
    const next = { ...parsed, ...patch };
    onChange(
      formatSlotOutput(
        next.dayPreset,
        next.specificDate,
        next.startTime,
        next.endTime
      )
    );
  };

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          aria-label="Schedule days or date"
          value={parsed.dayPreset}
          onChange={(e) => emit({ dayPreset: e.target.value as DayPreset })}
          className={`rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[#0F172A] focus:border-[#4F46E5] focus:outline-none ${
            compact ? 'py-1.5 text-[12px]' : 'py-2 text-[12.5px]'
          }`}
        >
          {DAY_PRESETS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Schedule start time"
          value={parsed.startTime}
          onChange={(e) => emit({ startTime: e.target.value })}
          className={`rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[#0F172A] tabular-nums focus:border-[#4F46E5] focus:outline-none ${
            compact ? 'py-1.5 text-[12px]' : 'py-2 text-[12.5px]'
          }`}
        >
          {TIME_OPTIONS.map((t) => (
            <option key={`start-${t.value}`} value={t.value}>
              From {t.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Schedule end time"
          value={parsed.endTime}
          onChange={(e) => emit({ endTime: e.target.value })}
          className={`rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[#0F172A] tabular-nums focus:border-[#4F46E5] focus:outline-none ${
            compact ? 'py-1.5 text-[12px]' : 'py-2 text-[12.5px]'
          }`}
        >
          {TIME_OPTIONS.map((t) => (
            <option key={`end-${t.value}`} value={t.value}>
              To {t.label}
            </option>
          ))}
        </select>
      </div>

      {parsed.dayPreset === 'Specific Date' && (
        <input
          type="date"
          aria-label="Pick schedule date"
          value={parsed.specificDate}
          onChange={(e) => emit({ specificDate: e.target.value })}
          className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12.5px] text-[#0F172A] tabular-nums focus:border-[#4F46E5] focus:bg-white focus:outline-none"
        />
      )}
    </div>
  );
}

interface TimeRangeDropdownProps {
  value: string;
  onChange: (formattedRange: string) => void;
}

export function TimeRangeDropdown({ value, onChange }: TimeRangeDropdownProps) {
  const parts = useMemo(() => {
    const m = value.match(
      /(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*[–—-]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i
    );
    const start = (m && to24h(m[1])) || '07:00';
    const end = (m && to24h(m[2])) || '08:00';
    return { start, end };
  }, [value]);

  return (
    <div className="grid grid-cols-2 gap-1.5">
      <select
        aria-label="Start time"
        value={parts.start}
        onChange={(e) =>
          onChange(`${formatHHMM12(e.target.value)} – ${formatHHMM12(parts.end)}`)
        }
        className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px] text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
      >
        {TIME_OPTIONS.map((t) => (
          <option key={`tr-s-${t.value}`} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <select
        aria-label="End time"
        value={parts.end}
        onChange={(e) =>
          onChange(`${formatHHMM12(parts.start)} – ${formatHHMM12(e.target.value)}`)
        }
        className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px] text-[#111827] tabular-nums focus:border-[#059669] focus:outline-none"
      >
        {TIME_OPTIONS.map((t) => (
          <option key={`tr-e-${t.value}`} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface SingleTimeDropdownProps {
  value: string;
  onChange: (hhmm: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function SingleTimeDropdown({
  value,
  onChange,
  ariaLabel = 'Time',
  className = '',
}: SingleTimeDropdownProps) {
  const normalized = to24h(value) ?? '09:00';
  return (
    <select
      aria-label={ariaLabel}
      value={normalized}
      onChange={(e) => onChange(e.target.value)}
      className={
        className ||
        'rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] tabular-nums focus:border-[#059669] focus:outline-none'
      }
    >
      {TIME_OPTIONS.map((t) => (
        <option key={`st-${t.value}`} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  );
}
