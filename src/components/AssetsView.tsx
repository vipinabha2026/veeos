import React, { useMemo, useState } from 'react';
import { useCadence } from '../context/CadenceContext';
import {
  ASSET_CATEGORIES,
  formatMoney,
  type AssetBuildItem,
  type AssetCategory,
  type LandPlotStatus,
} from '../types/cadence';
import { CircularProgress } from './CircularProgress';
import { Modal } from './Modal';

const LAND_PLOT_PHASES: LandPlotStatus[] = [
  'Acquired',
  'Boundary & Soil',
  'Architect BOQ',
  'Approvals',
  'Construction',
  'Rental Active',
];

export function AssetsView() {
  const {
    state,
    addOwnedAsset,
    deleteOwnedAsset,
    addAssetBuild,
    updateAssetBuildProgress,
    deleteAssetBuild,
    updateLandPlot,
    toggleLandPlotMilestone,
    addLandPlotMilestone,
    deleteLandPlotMilestone,
  } = useCadence();

  const [newMilestoneByPlot, setNewMilestoneByPlot] = useState<
    Record<string, string>
  >({});

  const isPartner = state.partnerMode;
  const visibleOwnedAssets = isPartner
    ? state.ownedAssets.filter((a) => a.category === 'Real Estate')
    : state.ownedAssets;
  const visiblePipeline = isPartner
    ? state.assetPipeline.filter((p) => p.category === 'Real Estate')
    : state.assetPipeline;

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [pipeModalOpen, setPipeModalOpen] = useState(false);

  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] =
    useState<AssetCategory>('Digital IP');
  const [assetVal, setAssetVal] = useState('');
  const [assetYield, setAssetYield] = useState('');
  const [assetNotes, setAssetNotes] = useState('');

  const [pipeName, setPipeName] = useState('');
  const [pipeCategory, setPipeCategory] =
    useState<AssetBuildItem['category']>('Digital IP');
  const [pipeTarget, setPipeTarget] = useState('');
  const [pipeAction, setPipeAction] = useState('');

  // 2027 Land Plot Deal Analyzer
  const [plotSqFt, setPlotSqFt] = useState(1200);
  const [ratePerSqFt, setRatePerSqFt] = useState(2100);
  const [stampRegPct, setStampRegPct] = useState(8);
  const [downpaymentPct, setDownpaymentPct] = useState(35);

  const basePlotPrice = plotSqFt * ratePerSqFt;
  const regCost = Math.round((basePlotPrice * stampRegPct) / 100);
  const totalAllInCost = basePlotPrice + regCost;
  const downpaymentAmt = Math.round((totalAllInCost * downpaymentPct) / 100);
  const loanPrincipal = Math.max(0, totalAllInCost - downpaymentAmt);
  const monthlyRate = 0.0875 / 12;
  const loanMonths = 120;
  const estimatedEmi =
    loanPrincipal > 0
      ? Math.round(
          (loanPrincipal *
            monthlyRate *
            Math.pow(1 + monthlyRate, loanMonths)) /
            (Math.pow(1 + monthlyRate, loanMonths) - 1)
        )
      : 0;

  const totalOwnedValuation = useMemo(
    () =>
      state.ownedAssets.reduce(
        (s, a) => s + (a.valuation * a.ownershipPct) / 100,
        0
      ),
    [state.ownedAssets]
  );

  const totalMonthlyYield = useMemo(
    () => state.ownedAssets.reduce((s, a) => s + a.monthlyYield, 0),
    [state.ownedAssets]
  );

  const totalInvestments = useMemo(
    () => state.investments.reduce((s, i) => s + i.currentValue, 0),
    [state.investments]
  );

  const pipelineTargetTotal = useMemo(
    () => state.assetPipeline.reduce((s, p) => s + p.targetValue, 0),
    [state.assetPipeline]
  );

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    addOwnedAsset({
      name: assetName,
      category: assetCategory,
      valuation: Number(assetVal) || 0,
      monthlyYield: Number(assetYield) || 0,
      ownershipPct: 100,
      notes: assetNotes.trim() || 'Owned asset',
    });
    setAssetName('');
    setAssetVal('');
    setAssetYield('');
    setAssetNotes('');
    setAssetModalOpen(false);
  };

  const handleAddPipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipeName.trim()) return;
    addAssetBuild({
      name: pipeName,
      category: pipeCategory,
      targetValue: Number(pipeTarget) || 0,
      progressPct: 10,
      nextAction: pipeAction.trim() || 'Define build milestone',
    });
    setPipeName('');
    setPipeTarget('');
    setPipeAction('');
    setPipeModalOpen(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Assets &amp; Property
          </h1>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Manage property, investments, and future assets you are building.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAssetModalOpen(true)}
            className="rounded-lg bg-[#6D28D9] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#5B21B6]"
          >
            + Add Owned Asset
          </button>
          <button
            type="button"
            onClick={() => setPipeModalOpen(true)}
            className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-[12.5px] font-medium text-[#5B21B6] hover:bg-[#EDE9FE]"
          >
            + New Asset Goal
          </button>
        </div>
      </div>

      {/* Calm Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#6C6E68]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#6D28D9]" />
            Owned Assets (Your Share)
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#18191B] tabular-nums">
            {formatMoney(totalOwnedValuation, state.currency)}
          </div>
        </div>
        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#6C6E68]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
            Monthly Asset Income
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#15803D] tabular-nums">
            {formatMoney(totalMonthlyYield, state.currency)} / mo
          </div>
        </div>
        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#6C6E68]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
            Financial Investments
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#18191B] tabular-nums">
            {formatMoney(totalInvestments, state.currency)}
          </div>
        </div>
        <div className="rounded-[20px] border border-[#E5E7E0] bg-white p-5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#6C6E68]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
            Goal Target Value
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#18191B] tabular-nums">
            {formatMoney(pipelineTargetTotal, state.currency)}
          </div>
        </div>
      </div>

      {/* Owned Assets Registry */}
      <section className="space-y-3">
        <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#18191B]">
          {isPartner ? 'Shared Properties' : 'Owned Assets'} (
          {visibleOwnedAssets.length})
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {visibleOwnedAssets.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col justify-between rounded-[20px] border border-[#E5E7E0] bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[#0F172A]">
                    {asset.name}
                  </span>
                  <span className="shrink-0 rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[10.5px] font-medium text-[#5B21B6]">
                    {asset.category}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] text-[#64748B]">
                  {asset.notes}
                </p>
              </div>

              <div className="mt-4 flex items-end justify-between border-t border-[#F1F5F9] pt-3">
                <div className="tabular-nums">
                  <div className="text-[16px] font-semibold text-[#0F172A]">
                    {formatMoney(asset.valuation, state.currency)}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {asset.ownershipPct}% share · Earns{' '}
                    {formatMoney(asset.monthlyYield, state.currency)}/mo
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteOwnedAsset(asset.id)}
                  className="text-[11px] text-[#94A3B8] hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Asset-Building Pipeline */}
      <section className="space-y-3">
        <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
          Upcoming Asset Builds ({visiblePipeline.length})
        </h2>

        <div className="overflow-hidden rounded-[20px] border border-[#E5E7E0] bg-white">
          <ul className="divide-y divide-[#EAECE5]">
            {visiblePipeline.map((item) => (
              <li key={item.id} className="space-y-2.5 px-5 py-4 hover:bg-[#FAFBF8]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14px] font-semibold text-[#18191B]">
                      {item.name}
                    </span>
                    <span className="rounded-full bg-[#ECEEFE] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4338CA]">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[12px] tabular-nums">
                    <span className="text-[#6C6E68]">
                      Target: {formatMoney(item.targetValue, state.currency)}
                    </span>
                    <CircularProgress
                      value={item.progressPct}
                      size={32}
                      strokeWidth={3}
                      color="#4F46E5"
                    />
                    <button
                      type="button"
                      onClick={() => deleteAssetBuild(item.id)}
                      className="rounded-full px-2 py-0.5 text-[11px] text-[#8C8E87] hover:bg-red-50 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F5F3FF]">
                    <div
                      className="h-full rounded-full bg-[#8B5CF6] transition-all"
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    aria-label={`Progress for ${item.name}`}
                    value={item.progressPct}
                    onChange={(e) =>
                      updateAssetBuildProgress(item.id, Number(e.target.value))
                    }
                    className="w-24 accent-[#6D28D9]"
                  />
                </div>
                <p className="text-[12px] text-[#64748B]">
                  Next action: {item.nextAction}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Dual Land Plot Construction & Rental Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
              Land Plots &amp; Construction Plan
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
              Track Plot 1 &amp; Plot 2 progress, savings vs. loan funding, expected rent, and design steps.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {state.landPlots.map((plot) => {
            const totalProjectValue = plot.landValue + plot.constructionBudget;
            const totalFunding = plot.savingsAllocation + plot.loanAllocation;
            const savingsPct =
              totalFunding > 0
                ? Math.round((plot.savingsAllocation / totalFunding) * 100)
                : 0;
            const loanPct = Math.max(0, 100 - savingsPct);
            const annualGrossYield = plot.projectedMonthlyYield * 12;
            const grossYieldPct =
              totalProjectValue > 0
                ? ((annualGrossYield / totalProjectValue) * 100).toFixed(1)
                : '0.0';
            const doneMilestones = plot.milestones.filter((m) => m.done).length;
            const phaseIdx = LAND_PLOT_PHASES.indexOf(plot.phase);

            return (
              <div
                key={plot.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5"
              >
                <div className="space-y-4">
                  {/* Plot Header + Phase Selector */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3F4F6] pb-3.5">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#111827]">
                        {plot.name}
                      </h3>
                      <div className="mt-0.5 text-[11.5px] text-[#6B7280] tabular-nums">
                        {plot.location} · {plot.areaSqFt.toLocaleString('en-IN')} sq.ft
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={plot.phase}
                        onChange={(e) =>
                          updateLandPlot(plot.id, {
                            phase: e.target.value as LandPlotStatus,
                          })
                        }
                        aria-label={`${plot.name} phase`}
                        className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[12px] font-medium text-[#111827]"
                      >
                        {LAND_PLOT_PHASES.map((ph) => (
                          <option key={ph} value={ph}>
                            {ph}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Phase Stepper Bar */}
                  <div className="grid grid-cols-6 gap-1">
                    {LAND_PLOT_PHASES.map((ph, idx) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => updateLandPlot(plot.id, { phase: ph })}
                        title={ph}
                        className={`truncate rounded px-1 py-1 text-center text-[9.5px] font-medium transition-colors ${
                          idx <= phaseIdx
                            ? 'bg-[#111827] text-white'
                            : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {ph.split(' ')[0]}
                      </button>
                    ))}
                  </div>

                  {/* Financial & Construction Metrics */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                      <label className="block text-[10.5px] text-[#6B7280]">
                        Land Value
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={plot.landValue}
                        onChange={(e) =>
                          updateLandPlot(plot.id, {
                            landValue: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        aria-label={`${plot.name} land value`}
                        className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-1.5 py-1 text-[12px] font-semibold text-[#111827] tabular-nums"
                      />
                    </div>

                    <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                      <label className="block text-[10.5px] text-[#6B7280]">
                        Construction Budget
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={plot.constructionBudget}
                        onChange={(e) =>
                          updateLandPlot(plot.id, {
                            constructionBudget: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        aria-label={`${plot.name} construction budget`}
                        className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-1.5 py-1 text-[12px] font-semibold text-[#111827] tabular-nums"
                      />
                    </div>

                    <div className="rounded-lg border border-[#D1FAE5] bg-[#ECFDF5]/60 p-2.5">
                      <label className="block text-[10.5px] text-[#065F46]">
                        Expected Rent / mo
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={plot.projectedMonthlyYield}
                        onChange={(e) =>
                          updateLandPlot(plot.id, {
                            projectedMonthlyYield: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        aria-label={`${plot.name} monthly rental yield`}
                        className="mt-1 w-full rounded border border-[#A7F3D0] bg-white px-1.5 py-1 text-[12px] font-semibold text-[#059669] tabular-nums"
                      />
                    </div>

                    <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                      <div className="text-[10.5px] text-[#6B7280]">
                        Total Cost &amp; Return
                      </div>
                      <div className="mt-1 text-[12px] font-semibold text-[#111827] tabular-nums">
                        {formatMoney(totalProjectValue, state.currency)}
                      </div>
                      <div className="text-[10.5px] font-medium text-[#059669] tabular-nums">
                        {grossYieldPct}% per year
                      </div>
                    </div>
                  </div>

                  {/* Funding Mix: Savings vs Loan */}
                  <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                      <span className="font-medium text-[#111827]">
                        How It Is Funded
                      </span>
                      <span className="text-[#6B7280] tabular-nums">
                        Savings {savingsPct}% ({formatMoney(plot.savingsAllocation, state.currency)}) · Loan {loanPct}% ({formatMoney(plot.loanAllocation, state.currency)})
                      </span>
                    </div>
                    <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                      <div
                        className="h-full bg-[#059669]"
                        style={{ width: `${savingsPct}%` }}
                      />
                      <div
                        className="h-full bg-[#6D28D9]"
                        style={{ width: `${loanPct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-[11px]">
                      <div>
                        <span className="text-[#6B7280]">Savings Allocation</span>
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={plot.savingsAllocation}
                          onChange={(e) =>
                            updateLandPlot(plot.id, {
                              savingsAllocation: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          aria-label={`${plot.name} savings allocation`}
                          className="mt-0.5 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 font-medium text-[#111827] tabular-nums"
                        />
                      </div>
                      <div>
                        <span className="text-[#6B7280]">Loan Allocation</span>
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={plot.loanAllocation}
                          onChange={(e) =>
                            updateLandPlot(plot.id, {
                              loanAllocation: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          aria-label={`${plot.name} loan allocation`}
                          className="mt-0.5 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 font-medium text-[#111827] tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Milestone Checklist Linked to Architect BOQ Board */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[11.5px]">
                      <span className="font-medium text-[#111827]">
                        Construction &amp; Design Steps
                      </span>
                      <span className="text-[#6B7280] tabular-nums">
                        {doneMilestones} / {plot.milestones.length} Done
                      </span>
                    </div>

                    <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
                      {plot.milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#FAFAFA]"
                        >
                          <button
                            type="button"
                            onClick={() => toggleLandPlotMilestone(plot.id, ms.id)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                ms.done
                                  ? 'border-[#059669] bg-[#059669]'
                                  : 'border-[#D1D5DB] bg-white'
                              }`}
                            >
                              {ms.done && (
                                <span className="block h-1.5 w-2 -translate-y-[1px] -rotate-45 border-b-2 border-l-2 border-white" />
                              )}
                            </span>
                            <span
                              className={`truncate text-[12px] ${
                                ms.done
                                  ? 'text-[#6B7280] line-through'
                                  : 'text-[#111827]'
                              }`}
                            >
                              {ms.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteLandPlotMilestone(plot.id, ms.id)}
                            aria-label={`Remove milestone ${ms.title}`}
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-[#9CA3AF] hover:bg-red-50 hover:text-red-600"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = newMilestoneByPlot[plot.id] ?? '';
                        if (!text.trim()) return;
                        addLandPlotMilestone(plot.id, text);
                        setNewMilestoneByPlot((prev) => ({
                          ...prev,
                          [plot.id]: '',
                        }));
                      }}
                      className="mt-2 flex gap-2"
                    >
                      <input
                        type="text"
                        value={newMilestoneByPlot[plot.id] ?? ''}
                        onChange={(e) =>
                          setNewMilestoneByPlot((prev) => ({
                            ...prev,
                            [plot.id]: e.target.value,
                          }))
                        }
                        placeholder="Add plot milestone..."
                        className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 py-1 text-[12px] text-[#111827] placeholder:text-[#9CA3AF]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111827] hover:bg-[#FAFAFA]"
                      >
                        + Add
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2027 Real Estate / Land Plot Deal Analyzer */}
      <section className="rounded-xl border border-[#DDD6FE] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
              2027 Land Plot Cost Calculator
            </h2>
            <p className="text-[12px] text-[#64748B]">
              Estimate total cost, stamp duty, down payment, and 10-yr loan EMI (@ 8.75% p.a.)
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              addAssetBuild({
                name: `${plotSqFt} sq.ft Land Plot (@ ${ratePerSqFt}/sq.ft)`,
                category: 'Real Estate',
                targetValue: totalAllInCost,
                progressPct: 25,
                nextAction: `Arrange ${formatMoney(downpaymentAmt, state.currency)} downpayment`,
              })
            }
            className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#5B21B6]"
          >
            + Save to Upcoming Builds
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Plot Area (sq.ft)
            </label>
            <input
              type="number"
              min={100}
              step={50}
              value={plotSqFt}
              onChange={(e) => setPlotSqFt(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Rate / sq.ft
            </label>
            <input
              type="number"
              min={100}
              step={50}
              value={ratePerSqFt}
              onChange={(e) => setRatePerSqFt(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Stamp Duty & Reg (%)
            </label>
            <input
              type="number"
              min={0}
              max={20}
              step={0.5}
              value={stampRegPct}
              onChange={(e) => setStampRegPct(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Downpayment (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={downpaymentPct}
              onChange={(e) =>
                setDownpaymentPct(
                  Math.min(100, Math.max(0, Number(e.target.value) || 0))
                )
              }
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg bg-[#F5F3FF]/70 p-3 tabular-nums">
            <div className="text-[11px] text-[#5B21B6]">All-In Cost</div>
            <div className="mt-1 text-[15px] font-semibold text-[#0F172A]">
              {formatMoney(totalAllInCost, state.currency)}
            </div>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 tabular-nums">
            <div className="text-[11px] text-[#64748B]">Stamp & Reg</div>
            <div className="mt-1 text-[15px] font-semibold text-[#0F172A]">
              {formatMoney(regCost, state.currency)}
            </div>
          </div>
          <div className="rounded-lg bg-[#ECFDF5]/70 p-3 tabular-nums">
            <div className="text-[11px] text-[#065F46]">Cash Downpayment</div>
            <div className="mt-1 text-[15px] font-semibold text-[#059669]">
              {formatMoney(downpaymentAmt, state.currency)}
            </div>
          </div>
          <div className="rounded-lg bg-[#EFF6FF]/70 p-3 tabular-nums">
            <div className="text-[11px] text-[#1E40AF]">Est. Monthly EMI</div>
            <div className="mt-1 text-[15px] font-semibold text-[#1D4ED8]">
              {formatMoney(estimatedEmi, state.currency)} / mo
            </div>
          </div>
        </div>
      </section>

      {/* MODAL: ADD OWNED ASSET */}
      <Modal
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        title="Add Owned Asset"
        subtitle="Record property, online projects, investments, or savings"
        accentColor="#6D28D9"
      >
        <form onSubmit={handleAddAsset} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Asset Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="e.g. East Corridor Residential Plot"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={assetCategory}
                onChange={(e) =>
                  setAssetCategory(e.target.value as AssetCategory)
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-[12.5px]"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Valuation
              </label>
              <input
                type="number"
                min={0}
                value={assetVal}
                onChange={(e) => setAssetVal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Monthly Income
              </label>
              <input
                type="number"
                min={0}
                value={assetYield}
                onChange={(e) => setAssetYield(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Notes
            </label>
            <input
              type="text"
              value={assetNotes}
              onChange={(e) => setAssetNotes(e.target.value)}
              placeholder="Ownership details, income source..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssetModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#6D28D9] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#5B21B6]"
            >
              Save Asset
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: NEW ASSET INITIATIVE */}
      <Modal
        open={pipeModalOpen}
        onClose={() => setPipeModalOpen(false)}
        title="New Asset Goal"
        subtitle="Track a property or project you are building for future value"
        accentColor="#6D28D9"
      >
        <form onSubmit={handleAddPipe} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Goal Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={pipeName}
              onChange={(e) => setPipeName(e.target.value)}
              placeholder="e.g. Second Floor Rental Unit"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Category
              </label>
              <select
                value={pipeCategory}
                onChange={(e) =>
                  setPipeCategory(e.target.value as AssetBuildItem['category'])
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px]"
              >
                <option value="Digital IP">Online Projects</option>
                <option value="Real Estate">Real Estate</option>
                <option value="Equity">Investments / Stocks</option>
                <option value="Audience">Audience</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">
                Target Value
              </label>
              <input
                type="number"
                min={0}
                value={pipeTarget}
                onChange={(e) => setPipeTarget(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">
              Next Action
            </label>
            <input
              type="text"
              value={pipeAction}
              onChange={(e) => setPipeAction(e.target.value)}
              placeholder="First concrete milestone..."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPipeModalOpen(false)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#6D28D9] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#5B21B6]"
            >
              Add Goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
