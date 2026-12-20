import { useEffect, useRef, useState } from 'react';
import { RiTimeLine } from 'react-icons/ri';

interface ClockTimePickerProps {
  /** 24-hour "HH:MM" string */
  value: string;
  onChange: (hhmm: string) => void;
  prefix?: string;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}

const HOUR_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTE_NUMBERS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const QUICK_TIMES = [
  { label: '6 AM', hhmm: '06:00' },
  { label: '9 AM', hhmm: '09:00' },
  { label: '12 PM', hhmm: '12:00' },
  { label: '3 PM', hhmm: '15:00' },
  { label: '6 PM', hhmm: '18:00' },
  { label: '9 PM', hhmm: '21:00' },
];

function parse24h(hhmm: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const m = (hhmm ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return { hour12: 9, minute: 0, period: 'AM' };
  const h24 = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: min, period };
}

function to24hString(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(Math.max(0, Math.min(59, minute))).padStart(2, '0')}`;
}

export function formatTimeDisplay12(hhmm: string): string {
  const { hour12, minute, period } = parse24h(hhmm);
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function ClockTimePicker({
  value,
  onChange,
  prefix,
  ariaLabel = 'Choose time',
  compact = false,
  className = '',
}: ClockTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [dialMode, setDialMode] = useState<'hour' | 'minute'>('hour');
  const rootRef = useRef<HTMLDivElement>(null);

  const { hour12, minute, period } = parse24h(value);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const setHour = (h: number) => {
    onChange(to24hString(h, minute, period));
    setDialMode('minute');
  };

  const setMinute = (min: number) => {
    onChange(to24hString(hour12, min, period));
  };

  const setPeriod = (nextPeriod: 'AM' | 'PM') => {
    onChange(to24hString(hour12, minute, nextPeriod));
  };

  const CX = 94;
  const CY = 94;
  const R_NUM = 70;
  const angleDeg =
    dialMode === 'hour' ? (hour12 % 12) * 30 - 90 : (minute / 60) * 360 - 90;
  const angleRad = (angleDeg * Math.PI) / 180;
  const handX = CX + Math.cos(angleRad) * (R_NUM - 2);
  const handY = CY + Math.sin(angleRad) * (R_NUM - 2);

  const handleDialClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const rawAngle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const normalized = (rawAngle + 360) % 360;
    if (dialMode === 'hour') {
      const idx = Math.round(normalized / 30) % 12;
      setHour(idx === 0 ? 12 : idx);
    } else {
      const m = (Math.round(normalized / 30) * 5) % 60;
      setMinute(m);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setDialMode('hour');
          setOpen((v) => !v);
        }}
        className={
          className ||
          `inline-flex w-full items-center justify-between gap-1.5 whitespace-nowrap rounded-lg border bg-white px-2.5 text-[#0F172A] tabular-nums transition-colors ${
            open
              ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/15'
              : 'border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#FAFBFD]'
          } ${compact ? 'py-1.5 text-[11.5px]' : 'py-2 text-[12.5px]'}`
        }
      >
        <span className="inline-flex items-center gap-1.5">
          <RiTimeLine className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
          {prefix && (
            <span className="text-[#64748B] font-normal">{prefix}</span>
          )}
          <span className="font-semibold text-[#0F172A]">
            {formatTimeDisplay12(value)}
          </span>
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Clock time picker"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[238px] rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_14px_40px_rgba(15,23,42,0.16)]"
        >
          {/* Digital Readout + AM/PM */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#F8FAFC] p-1 border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setDialMode('hour')}
                className={`rounded-lg px-2 py-1 text-[16px] font-bold tabular-nums transition-colors ${
                  dialMode === 'hour'
                    ? 'bg-[#EEF2FF] text-[#4338CA]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {String(hour12).padStart(2, '0')}
              </button>
              <span className="text-[15px] font-bold text-[#94A3B8]">:</span>
              <button
                type="button"
                onClick={() => setDialMode('minute')}
                className={`rounded-lg px-2 py-1 text-[16px] font-bold tabular-nums transition-colors ${
                  dialMode === 'minute'
                    ? 'bg-[#EEF2FF] text-[#4338CA]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {String(minute).padStart(2, '0')}
              </button>
            </div>

            <div className="inline-flex flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-bold">
              {(['AM', 'PM'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-2 py-0.5 transition-colors ${
                    period === p
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive SVG Clock Face */}
          <div className="flex justify-center">
            <svg
              viewBox="0 0 188 188"
              className="h-[188px] w-[188px] cursor-pointer select-none"
              onClick={handleDialClick}
            >
              <circle
                cx={CX}
                cy={CY}
                r={90}
                fill="#F8FAFC"
                stroke="#E2E8F0"
                strokeWidth="1.5"
              />
              {/* Subtle minute ticks */}
              {Array.from({ length: 12 }).map((_, i) => {
                const rad = ((i * 30 - 90) * Math.PI) / 180;
                const x1 = CX + Math.cos(rad) * 82;
                const y1 = CY + Math.sin(rad) * 82;
                const x2 = CX + Math.cos(rad) * 86;
                const y2 = CY + Math.sin(rad) * 86;
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                );
              })}
              {/* Clock Hand */}
              <line
                x1={CX}
                y1={CY}
                x2={handX}
                y2={handY}
                stroke="#4F46E5"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={handX} cy={handY} r={14} fill="#4F46E5" />
              <circle cx={CX} cy={CY} r={3.5} fill="#4F46E5" />

              {/* Dial Numbers */}
              {(dialMode === 'hour' ? HOUR_NUMBERS : MINUTE_NUMBERS).map(
                (num, idx) => {
                  const rad = ((idx * 30 - 90) * Math.PI) / 180;
                  const nx = CX + Math.cos(rad) * (R_NUM - 2);
                  const ny = CY + Math.sin(rad) * (R_NUM - 2);
                  const isActive =
                    dialMode === 'hour' ? hour12 === num : minute === num;
                  return (
                    <g
                      key={num}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dialMode === 'hour') setHour(num);
                        else setMinute(num);
                      }}
                    >
                      <circle cx={nx} cy={ny} r={15} fill="transparent" />
                      <text
                        x={nx}
                        y={ny + 4}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight={isActive ? '700' : '600'}
                        fill={isActive ? '#FFFFFF' : '#334155'}
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {dialMode === 'hour'
                          ? num
                          : String(num).padStart(2, '0')}
                      </text>
                    </g>
                  );
                }
              )}
            </svg>
          </div>

          {/* Quick Presets */}
          <div className="mt-2.5 flex flex-wrap gap-1">
            {QUICK_TIMES.map((q) => (
              <button
                key={q.hhmm}
                type="button"
                onClick={() => {
                  onChange(q.hhmm);
                  setOpen(false);
                }}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  value === q.hhmm
                    ? 'bg-[#EEF2FF] text-[#4338CA]'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2">
            <span className="text-[10px] text-[#94A3B8]">
              {dialMode === 'hour' ? 'Tap hour' : 'Tap minute'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
