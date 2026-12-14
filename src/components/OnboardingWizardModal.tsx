import { useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import { formatMoney, type CurrencyCode } from '../types/cadence';
import { CloseIcon } from './Icons';

interface OnboardingWizardModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  { num: 1, title: 'Work & Lunch Hours' },
  { num: 2, title: 'Projects & Team' },
  { num: 3, title: 'Income & 3-Wallets' },
  { num: 4, title: 'Personal Spaces' },
  { num: 5, title: 'Low-Energy Limit' },
];

export function OnboardingWizardModal({
  open,
  onClose,
}: OnboardingWizardModalProps) {
  const { state, applyOnboardingWizard, updateSettings, setCurrency } =
    useCadence();

  const [step, setStep] = useState(1);

  // Step 1
  const [officeStart, setOfficeStart] = useState(state.settings.officeStart);
  const [officeEnd, setOfficeEnd] = useState(state.settings.officeEnd);
  const [lunchStart, setLunchStart] = useState(
    state.settings.lunchStart ?? '13:00'
  );
  const [lunchEnd, setLunchEnd] = useState(state.settings.lunchEnd ?? '13:45');

  // Step 2
  const startups = state.projects.filter(
    (p) => p.isStartup || p.pillar === 'Startup Sprints'
  );
  const [activeVentureIds, setActiveVentureIds] = useState<string[]>(() =>
    startups.filter((s) => s.status === 'Active').map((s) => s.id)
  );
  const [newVentureName, setNewVentureName] = useState('');
  const [teamSize, setTeamSize] = useState(
    state.settings.teamSize ?? '2–3 Freelancers'
  );

  // Step 3
  const [baseMonthlyIncome, setBaseMonthlyIncome] = useState<number>(
    state.walletConfig.baseMonthlyIncome
  );
  const [startupVariableIncome, setStartupVariableIncome] = useState<number>(
    state.walletConfig.startupVariableIncome
  );
  const [personalPct, setPersonalPct] = useState<number>(
    state.walletConfig.personalPct
  );
  const [jointPct, setJointPct] = useState<number>(
    state.walletConfig.jointPct
  );
  const [startupPct, setStartupPct] = useState<number>(
    state.walletConfig.startupPct
  );

  // Step 4
  const [enabledSpaces, setEnabledSpaces] = useState({
    tenants:
      state.spaces.find((s) => s.id === 'space-home-tenants')?.enabled ?? true,
    repairs: true,
    travel:
      state.spaces.find((s) => s.id === 'space-trips-travel')?.enabled ?? true,
    gardening:
      state.spaces.find((s) => s.id === 'space-gardening')?.enabled ?? true,
    watchlist:
      state.spaces.find((s) => s.id === 'space-wishlist-movies')?.enabled ??
      true,
  });

  // Step 5
  const [recoveryMaxMinutes, setRecoveryMaxMinutes] = useState<number>(
    state.settings.recoveryMaxMinutes ?? 15
  );
  const [sleepCutoff, setSleepCutoff] = useState(state.settings.sleepCutoff);

  if (!open) return null;

  const totalIncome = baseMonthlyIncome + startupVariableIncome;
  const pctSum = personalPct + jointPct + startupPct;

  const toggleVenture = (id: string) => {
    setActiveVentureIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSkip = () => {
    updateSettings({ onboardingCompleted: true });
    onClose();
  };

  const handleApply = () => {
    const safeSum = Math.max(1, pctSum);
    const normPersonal = Math.round((personalPct / safeSum) * 100);
    const normJoint = Math.round((jointPct / safeSum) * 100);
    const normStartup = Math.max(0, 100 - normPersonal - normJoint);

    applyOnboardingWizard({
      officeStart,
      officeEnd,
      lunchStart,
      lunchEnd,
      activeVentureIds,
      newVentureName: newVentureName.trim() || undefined,
      teamSize,
      baseMonthlyIncome,
      startupVariableIncome,
      personalPct: normPersonal,
      jointPct: normJoint,
      startupPct: normStartup,
      enabledSpaces,
      recoveryMaxMinutes,
      sleepCutoff,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#059669]">
              60-Second Quick Setup · Step {step} of 5
            </div>
            <h2
              id="onboarding-wizard-title"
              className="mt-0.5 text-[16px] font-semibold text-[#0F172A]"
            >
              {STEPS[step - 1].title}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip onboarding setup"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#64748B] hover:text-[#0F172A]"
          >
            <span>Skip</span>
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-5 gap-1.5 border-b border-[#F1F5F9] bg-white px-6 py-2.5">
          {STEPS.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className="text-left"
            >
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  s.num === step
                    ? 'bg-[#059669]'
                    : s.num < step
                      ? 'bg-[#A7F3D0]'
                      : 'bg-[#E2E8F0]'
                }`}
              />
              <div
                className={`mt-1 truncate text-[10.5px] font-medium ${
                  s.num === step ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                }`}
              >
                {s.num}. {s.title}
              </div>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="min-h-[270px] px-6 py-5">
          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[13px] text-[#64748B]">
                Set your 9–6 work hours and midday lunch break so your Daily
                Events protect your focus time automatically.
              </p>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFAF9] p-3.5">
                  <div className="text-[12px] font-semibold text-[#0F172A]">
                    Work Shift
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#64748B]">
                        Start
                      </label>
                      <input
                        type="time"
                        value={officeStart}
                        onChange={(e) => setOfficeStart(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#64748B]">
                        End
                      </label>
                      <input
                        type="time"
                        value={officeEnd}
                        onChange={(e) => setOfficeEnd(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFAF9] p-3.5">
                  <div className="text-[12px] font-semibold text-[#0F172A]">
                    Lunch Break Window
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#64748B]">
                        Start
                      </label>
                      <input
                        type="time"
                        value={lunchStart}
                        onChange={(e) => setLunchStart(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#64748B]">
                        End
                      </label>
                      <input
                        type="time"
                        value={lunchEnd}
                        onChange={(e) => setLunchEnd(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-[13px] text-[#64748B]">
                Choose which side projects stay Active right now and your
                current team size.
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {startups.map((st) => {
                  const active = activeVentureIds.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleVenture(st.id)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#0D9488] bg-[#F0FDFA]'
                          : 'border-[#E2E8F0] bg-[#FAFAF9]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[#0F172A]">
                          {st.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            active
                              ? 'bg-[#0D9488] text-white'
                              : 'bg-white text-[#64748B]'
                          }`}
                        >
                          {active ? 'Active' : 'Parked'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#64748B]">
                        {st.stage ?? 'MVP'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-medium text-[#334155]">
                    Add Another Project (Optional)
                  </label>
                  <input
                    type="text"
                    value={newVentureName}
                    onChange={(e) => setNewVentureName(e.target.value)}
                    placeholder="e.g. Website Launch or Home Studio"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#334155]">
                    Team / Freelancer Size
                  </label>
                  <select
                    value={teamSize}
                    onChange={(e) => setTeamSize(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px]"
                  >
                    <option value="Solo Founder">Just Me</option>
                    <option value="2–3 Freelancers">2–3 Freelancers</option>
                    <option value="4–8 Team">4–8 Team</option>
                    <option value="10+ Agency / Studio">
                      10+ Agency / Studio
                    </option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] text-[#64748B]">
                  Choose your currency, monthly salary + extra project income,
                  and your 3-Wallet Money split.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Currency & Locale"
                    value={state.currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as CurrencyCode)
                    }
                    className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111827]"
                  >
                    <option value="INR">₹ INR (en-IN)</option>
                    <option value="USD">$ USD (en-US)</option>
                    <option value="EUR">€ EUR (en-IE)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseMonthlyIncome(45000);
                      setStartupVariableIncome(15000);
                    }}
                    className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-medium text-[#065F46] tabular-nums"
                  >
                    {formatMoney(45000, state.currency)} +{' '}
                    {formatMoney(15000, state.currency)}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseMonthlyIncome(45000);
                      setStartupVariableIncome(38000);
                    }}
                    className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-[#374151] tabular-nums"
                  >
                    {formatMoney(45000, state.currency)} +{' '}
                    {formatMoney(38000, state.currency)}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-[#334155]">
                    Monthly Base Salary ({state.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={baseMonthlyIncome}
                    onChange={(e) =>
                      setBaseMonthlyIncome(Math.max(0, Number(e.target.value)))
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[14px] font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#334155]">
                    Variable Startup Income ({state.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={startupVariableIncome}
                    onChange={(e) =>
                      setStartupVariableIncome(
                        Math.max(0, Number(e.target.value))
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#FAFAF9] px-3 py-2 text-[14px] font-semibold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    label: 'Personal & Family (%)',
                    val: personalPct,
                    set: setPersonalPct,
                    tint: 'border-[#BFDBFE] bg-[#EFF6FF]/60',
                  },
                  {
                    label: 'Joint Savings (%)',
                    val: jointPct,
                    set: setJointPct,
                    tint: 'border-[#DDD6FE] bg-[#F5F3FF]/60',
                  },
                  {
                    label: 'Business / Startup (%)',
                    val: startupPct,
                    set: setStartupPct,
                    tint: 'border-[#99F6E4] bg-[#F0FDFA]/60',
                  },
                ].map((w) => (
                  <div
                    key={w.label}
                    className={`rounded-xl border p-3 ${w.tint}`}
                  >
                    <label className="block text-[11px] font-medium text-[#334155]">
                      {w.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={w.val}
                      onChange={(e) =>
                        w.set(
                          Math.min(100, Math.max(0, Number(e.target.value)))
                        )
                      }
                      className="mt-1 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[13px] font-semibold tabular-nums"
                    />
                    <div className="mt-1 text-[11px] font-medium text-[#475569] tabular-nums">
                      ≈{' '}
                      {formatMoney(
                        Math.round(
                          (totalIncome * w.val) / Math.max(1, pctSum)
                        ),
                        state.currency
                      )}
                      /mo
                    </div>
                  </div>
                ))}
              </div>
              {pctSum !== 100 && (
                <p className="text-[11.5px] text-[#D97706] tabular-nums">
                  Current split sums to {pctSum}% — it will normalize cleanly to
                  100% on apply.
                </p>
              )}
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-4">
              <p className="text-[13px] text-[#64748B]">
                Select the Personal Spaces to show in your Family &amp; Travel
                sidebar.
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      key: 'tenants',
                      label: 'Home & Tenants',
                      desc: 'Rent collection & painting contractor quotes',
                    },
                    {
                      key: 'repairs',
                      label: 'Home Repairs',
                      desc: 'Room repair checklists & handyman contacts',
                    },
                    {
                      key: 'travel',
                      label: 'Trips & Travel',
                      desc: 'Couple itineraries & stay bookings',
                    },
                    {
                      key: 'gardening',
                      label: 'Gardening',
                      desc: 'Balcony watering & nursery feed schedule',
                    },
                    {
                      key: 'watchlist',
                      label: 'Wishlist & Movies',
                      desc: 'Weekend movie watchlist & gear goals',
                    },
                  ] as const
                ).map((item) => {
                  const checked = enabledSpaces[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setEnabledSpaces((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        }))
                      }
                      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                        checked
                          ? 'border-[#059669] bg-[#ECFDF5]/60'
                          : 'border-[#E2E8F0] bg-[#FAFAF9]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-[#059669] bg-[#059669]'
                            : 'border-[#CBD5E1] bg-white'
                        }`}
                      >
                        {checked && (
                          <span className="h-2 w-1 -translate-y-[0.5px] rotate-45 border-r-[1.5px] border-b-[1.5px] border-white" />
                        )}
                      </span>
                      <span>
                        <span className="block text-[13px] font-semibold text-[#0F172A]">
                          {item.label}
                        </span>
                        <span className="block text-[11.5px] text-[#64748B]">
                          {item.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5 */}
          {step === 5 && (
            <div className="space-y-4">
              <p className="text-[13px] text-[#64748B]">
                Set the max task length for Low-Energy Mode and your nightly
                sleep cutoff so tired evenings stay calm.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    mins: 10,
                    title: 'Strict (≤ 10m)',
                    desc: 'Only tiny quick tasks when tired',
                  },
                  {
                    mins: 15,
                    title: 'Balanced (≤ 15m)',
                    desc: 'Recommended urgent tasks under 15 mins',
                  },
                  {
                    mins: 20,
                    title: 'Light (≤ 20m)',
                    desc: 'Hide Deep Focus & >20m tasks when resting',
                  },
                ].map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setRecoveryMaxMinutes(opt.mins)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      recoveryMaxMinutes === opt.mins
                        ? 'border-[#059669] bg-[#ECFDF5]/70'
                        : 'border-[#E2E8F0] bg-[#FAFAF9]'
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-[#0F172A] tabular-nums">
                      {opt.title}
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#64748B]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>

              <div className="max-w-xs">
                <label className="block text-[12px] font-medium text-[#334155]">
                  Bedtime Cutoff
                </label>
                <input
                  type="time"
                  value={sleepCutoff}
                  onChange={(e) => setSleepCutoff(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3.5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569] disabled:opacity-40"
          >
            Back
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="rounded-lg bg-[#0F172A] px-5 py-2 text-[12.5px] font-medium text-white hover:bg-[#1E293B]"
            >
              Next Step
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-[#059669] px-5 py-2 text-[12.5px] font-medium text-white hover:bg-[#047857]"
            >
              Apply &amp; Launch VeeOS
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
