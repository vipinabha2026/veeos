import { RiCheckLine } from 'react-icons/ri';
import type { Zone } from '../../types/cadence';
import { getZoneAccentTokens } from '../../utils/weeklyReview';

interface ReviewStepperProps {
  step: number;
  visitedSteps: number[];
  activeZone: Zone;
  onSelectStep: (nextStep: number) => void;
}

function getReviewStepsMeta(zone: Zone) {
  return [
    {
      number: 1,
      label: 'Clear Inbox',
      shortLabel: 'Inbox',
    },
    {
      number: 2,
      label: zone === 'Personal' ? 'Review Life & Home' : 'Review Progress',
      shortLabel: zone === 'Personal' ? 'Life & Home' : 'Progress',
    },
    {
      number: 3,
      label: 'Plan Next Week',
      shortLabel: 'Plan',
    },
    {
      number: 4,
      label: 'Reflect & Lock',
      shortLabel: 'Reflect',
    },
  ];
}

export function ReviewStepper({
  step,
  visitedSteps,
  activeZone,
  onSelectStep,
}: ReviewStepperProps) {
  const accent = getZoneAccentTokens(activeZone);
  const steps = getReviewStepsMeta(activeZone);

  return (
    <nav
      aria-label="Weekly review steps"
      className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] sm:px-5"
    >
      {/* Desktop full-width horizontal stepper */}
      <ol className="hidden items-center gap-2 lg:flex">
        {steps.map((s, idx) => {
          const isCompleted = s.number < step;
          const isCurrent = s.number === step;
          const canJump = isCompleted || isCurrent || visitedSteps.includes(s.number);
          const lineFilled = s.number < step;

          return (
            <li
              key={s.number}
              className={`flex items-center gap-2 ${idx < steps.length - 1 ? 'flex-1' : ''}`}
            >
              <button
                type="button"
                disabled={!canJump}
                onClick={() => onSelectStep(s.number)}
                className={`group flex shrink-0 items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors ${
                  canJump ? 'cursor-pointer hover:bg-[#F8F9FB]' : 'cursor-default opacity-75'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold transition-all tabular-nums ${
                    isCompleted
                      ? 'border-[#16A34A] bg-[#16A34A] text-white'
                      : isCurrent
                        ? 'bg-white ring-4'
                        : 'border-[#E5E7EB] bg-[#F8F9FB] text-[#94A3B8]'
                  }`}
                  style={
                    isCurrent
                      ? {
                          borderColor: accent.primary,
                          color: accent.primary,
                          boxShadow: `0 0 0 3px ${accent.primary}22`,
                        }
                      : undefined
                  }
                >
                  {isCompleted ? <RiCheckLine className="h-4 w-4" /> : s.number}
                </span>

                <div className="min-w-0">
                  <div
                    className={`whitespace-nowrap text-[12.5px] font-semibold ${
                      isCurrent
                        ? 'text-[#18181B]'
                        : isCompleted
                          ? 'text-[#15803D]'
                          : 'text-[#64748B]'
                    }`}
                  >
                    {s.number}. {s.label}
                  </div>
                  <div
                    className="whitespace-nowrap text-[10.5px] font-medium"
                    style={{
                      color: isCurrent
                        ? accent.primary
                        : isCompleted
                          ? '#16A34A'
                          : '#94A3B8',
                    }}
                  >
                    {isCurrent ? 'Current Step' : isCompleted ? 'Completed' : 'Upcoming'}
                  </div>
                </div>
              </button>

              {idx < steps.length - 1 && (
                <div
                  className={`h-[2px] flex-1 rounded-full transition-colors ${
                    lineFilled ? 'bg-[#16A34A]' : 'bg-[#E5E7EB]'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile / Tablet condensed stepper (< 1024px) */}
      <div className="flex flex-col gap-2 lg:hidden">
        <div className="flex items-center gap-2">
          {steps.map((s, idx) => {
            const isCompleted = s.number < step;
            const isCurrent = s.number === step;
            const canJump = isCompleted || isCurrent || visitedSteps.includes(s.number);
            return (
              <div
                key={s.number}
                className={`flex items-center gap-2 ${idx < steps.length - 1 ? 'flex-1' : ''}`}
              >
                <button
                  type="button"
                  disabled={!canJump}
                  onClick={() => onSelectStep(s.number)}
                  aria-label={`Step ${s.number}: ${s.label}`}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold tabular-nums ${
                    isCompleted
                      ? 'border-[#16A34A] bg-[#16A34A] text-white'
                      : isCurrent
                        ? 'bg-white'
                        : 'border-[#E5E7EB] bg-[#F8F9FB] text-[#94A3B8]'
                  }`}
                  style={
                    isCurrent
                      ? {
                          borderColor: accent.primary,
                          color: accent.primary,
                          boxShadow: `0 0 0 3px ${accent.primary}22`,
                        }
                      : undefined
                  }
                >
                  {isCompleted ? <RiCheckLine className="h-3.5 w-3.5" /> : s.number}
                </button>
                {idx < steps.length - 1 && (
                  <div
                    className={`h-[2px] flex-1 rounded-full ${
                      isCompleted ? 'bg-[#16A34A]' : 'bg-[#E5E7EB]'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-semibold text-[#18181B]">
            {step}. {steps[step - 1].label}
          </span>
          <span className="font-medium" style={{ color: accent.primary }}>
            Current Step
          </span>
        </div>
      </div>
    </nav>
  );
}
