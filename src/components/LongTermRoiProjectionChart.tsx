import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ArrowRight, CheckCircle2, Clock, LineChart as LineChartIcon } from 'lucide-react';
import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  computeLongTermRoiProjection,
  FinanceForecastSummary,
  formatCompactVolume,
  formatCurrency,
  formatNumber,
  IndustryCohortId,
  LongTermRoiPoint,
  RoiBaselineBenchmark,
  RoiProjectionHorizon
} from '../utils/financeCalculator';

interface LongTermRoiProjectionChartProps {
  nodes: AgentNode[];
  forecast: FinanceForecastSummary;
  cloudProvider: CloudProviderId;
  selectedCohort: IndustryCohortId;
  onSwitchToDeveloper?: () => void;
}

type ChartDisplayMode = 'cumulative' | 'monthly_cashflow';

const HORIZON_OPTIONS: { value: RoiProjectionHorizon; label: string }[] = [
  { value: 12, label: '12 Months' },
  { value: 24, label: '24 Months' },
  { value: 36, label: '36 Months' }
];

const GROWTH_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: '0% Flat' },
  { value: 3, label: '+3% MoM' },
  { value: 6, label: '+6% MoM' }
];

const BASELINE_OPTIONS: { id: RoiBaselineBenchmark; label: string }[] = [
  { id: 'monolithic', label: 'vs. Monolithic LLM' },
  { id: 'peer_median', label: 'vs. Peer Median' },
  { id: 'legacy_rpa', label: 'vs. Legacy Manual / RPA' }
];

interface RoiTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: LongTermRoiPoint;
  }>;
  displayMode: ChartDisplayMode;
  baselineLabel: string;
}

function LongTermRoiTooltip({
  active,
  payload,
  displayMode,
  baselineLabel
}: RoiTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const point = payload[0].payload;
  const isPositiveNet = point.cumulativeNetRoiUsd >= 0;

  return (
    <div className="bg-white border border-[#1a1a1a] p-3.5 shadow-sm text-xs min-w-[265px] space-y-2">
      <div className="border-b border-gray-200 pb-1.5 space-y-0.5">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
            {point.month === 0 ? 'Month 0 — Rollout' : `Month ${point.month}`}
          </span>
          <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
            {point.activeTierLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[10.5px] text-gray-500">
          <span className="font-mono tabular-nums">
            {formatNumber(point.effectiveRuns)} eff. runs/mo
          </span>
          <span className="font-serif truncate max-w-[130px]">{baselineLabel}</span>
        </div>
      </div>

      {displayMode === 'cumulative' ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-gray-600">Cumulative Gross Savings</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {formatCurrency(point.cumulativeGrossSavings)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-gray-600">Cumulative Agentic Spend</span>
            <span className="font-mono tabular-nums text-gray-700">
              {formatCurrency(point.cumulativeAgenticInvestment)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-gray-200 pt-1.5">
            <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-[#1a1a1a]">
              Cumulative Net ROI
            </span>
            <span
              className={`font-mono tabular-nums font-bold ${
                isPositiveNet ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isPositiveNet
                ? `+${formatCurrency(point.cumulativeNetRoiUsd)}`
                : `-${formatCurrency(Math.abs(point.cumulativeNetRoiUsd))}`}{' '}
              ({point.roiPct}%)
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-gray-600">Monthly Baseline Cost</span>
            <span className="font-mono tabular-nums text-amber-700 font-semibold">
              {formatCurrency(point.monthlyBaselineCost)}/mo
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-gray-600">Monthly Agentic OpEx</span>
            <span className="font-mono tabular-nums text-[#1a1a1a] font-semibold">
              {formatCurrency(point.monthlyAgenticCost)}/mo
            </span>
          </div>
          {point.monthlyReworkSavings > 0 && (
            <div className="flex items-center justify-between gap-4">
              <span className="font-sans text-gray-600">Reliability Rework Avoided</span>
              <span className="font-mono tabular-nums text-emerald-700">
                +{formatCurrency(point.monthlyReworkSavings)}/mo
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-gray-200 pt-1.5">
            <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-[#1a1a1a]">
              Monthly Net Cash Benefit
            </span>
            <span
              className={`font-mono tabular-nums font-bold ${
                point.monthlyNetBenefit >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {point.monthlyNetBenefit >= 0
                ? `+${formatCurrency(point.monthlyNetBenefit)}/mo`
                : `-${formatCurrency(Math.abs(point.monthlyNetBenefit))}/mo`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LongTermRoiProjectionChart({
  nodes,
  forecast,
  cloudProvider,
  selectedCohort,
  onSwitchToDeveloper
}: LongTermRoiProjectionChartProps) {
  const [horizonMonths, setHorizonMonths] = useState<RoiProjectionHorizon>(36);
  const [baselineId, setBaselineId] = useState<RoiBaselineBenchmark>('monolithic');
  const [monthlyGrowthRatePct, setMonthlyGrowthRatePct] = useState<number>(3);
  const [displayMode, setDisplayMode] = useState<ChartDisplayMode>('cumulative');

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const projection = useMemo(
    () =>
      computeLongTermRoiProjection({
        nodes,
        forecast,
        horizonMonths,
        baselineId,
        monthlyGrowthRatePct,
        selectedCohort
      }),
    [nodes, forecast, horizonMonths, baselineId, monthlyGrowthRatePct, selectedCohort]
  );

  const chartData = useMemo(() => {
    if (displayMode === 'monthly_cashflow') {
      return projection.points.filter((p) => p.month > 0);
    }
    return projection.points;
  }, [projection.points, displayMode]);

  const xAxisTicks = useMemo(() => {
    if (horizonMonths === 12) return [0, 3, 6, 9, 12];
    if (horizonMonths === 24) return [0, 6, 12, 18, 24];
    return [0, 6, 12, 18, 24, 30, 36];
  }, [horizonMonths]);

  const formatYAxisCurrency = (val: number) => {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}k`;
    return `${sign}$${Math.round(abs)}`;
  };

  const milestoneSnapshots = useMemo(() => {
    const targetMonths = horizonMonths === 12 ? [3, 6, 12] : horizonMonths === 24 ? [6, 12, 24] : [12, 24, 36];
    return targetMonths
      .map((m) => projection.points.find((p) => p.month === m))
      .filter((p): p is LongTermRoiPoint => Boolean(p));
  }, [projection.points, horizonMonths]);

  return (
    <section
      className="bg-white border border-gray-200 p-6 space-y-5"
      id="long-term-roi-projection-section"
    >
      {/* Header & Horizon Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-gray-200 pb-4">
        <div className="flex items-start gap-2.5">
          <LineChartIcon className="h-4 w-4 text-[#1a1a1a] mt-1 shrink-0" />
          <div>
            <h3 className="text-xl font-serif italic text-[#1a1a1a]">
              Long-Term ROI &amp; Payback Projection
            </h3>
            <p className="text-xs font-serif text-gray-600 mt-0.5">
              Multi-year cumulative return modeled from your active {nodes.length}-stage architecture efficiency on {activeCloud.shortName}, tiered volume discounts, and {formatNumber(forecast.effectiveMonthlyRuns)} starting effective runs/mo.
            </p>
          </div>
        </div>

        {/* Projection Horizon Segmented Control */}
        <div
          className="inline-flex border border-[#1a1a1a] bg-white self-start lg:self-auto shrink-0 divide-x divide-[#1a1a1a]"
          role="group"
          aria-label="ROI Projection Horizon"
          id="roi-horizon-toggle"
        >
          {HORIZON_OPTIONS.map((opt) => {
            const isSelected = horizonMonths === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                id={`btn-roi-horizon-${opt.value}`}
                aria-pressed={isSelected}
                onClick={() => setHorizonMonths(opt.value)}
                className={`px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-white text-gray-700 hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="border border-dashed border-gray-300 bg-[#fafafa] p-8 text-center space-y-3">
          <p className="text-xs font-serif text-gray-600">
            Configure at least one stage in the Developer &amp; Architect view to estimate multi-year ROI, payback month, and architecture efficiency gains.
          </p>
          {onSwitchToDeveloper && (
            <button
              type="button"
              onClick={onSwitchToDeveloper}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans font-bold uppercase tracking-wider bg-[#1a1a1a] text-white hover:bg-gray-800 transition cursor-pointer"
            >
              Open Developer &amp; Architect Tab
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Secondary Control Strip: Baseline Benchmark, MoM Growth, View Mode */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border border-gray-200 bg-[#fdfdfc] px-4 py-3">
            <div className="flex flex-wrap items-center gap-4">
              {/* Baseline Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 mr-1">
                  Baseline:
                </span>
                {BASELINE_OPTIONS.map((option) => {
                  const active = baselineId === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      id={`btn-roi-baseline-${option.id}`}
                      aria-pressed={active}
                      onClick={() => setBaselineId(option.id)}
                      className={`px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-[#1a1a1a]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {/* Monthly Volume Compound Growth Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 mr-1">
                  Volume Growth:
                </span>
                {GROWTH_OPTIONS.map((opt) => {
                  const active = monthlyGrowthRatePct === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      id={`btn-roi-growth-${opt.value}`}
                      aria-pressed={active}
                      onClick={() => setMonthlyGrowthRatePct(opt.value)}
                      className={`px-2.5 py-1 text-[10px] font-mono tabular-nums font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-[#1a1a1a]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart Mode Switch */}
            <div
              className="inline-flex border border-gray-300 bg-white self-start xl:self-auto shrink-0 divide-x divide-gray-300"
              role="group"
              aria-label="ROI Chart Metric View"
            >
              <button
                type="button"
                id="btn-roi-view-cumulative"
                aria-pressed={displayMode === 'cumulative'}
                onClick={() => setDisplayMode('cumulative')}
                className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                  displayMode === 'cumulative'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-white text-gray-600 hover:text-[#1a1a1a]'
                }`}
              >
                Cumulative ROI ($)
              </button>
              <button
                type="button"
                id="btn-roi-view-monthly"
                aria-pressed={displayMode === 'monthly_cashflow'}
                onClick={() => setDisplayMode('monthly_cashflow')}
                className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                  displayMode === 'monthly_cashflow'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-white text-gray-600 hover:text-[#1a1a1a]'
                }`}
              >
                Monthly Run-Rate
              </button>
            </div>
          </div>

          {/* 4-Column Flat KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-gray-200 bg-[#fdfdfc] divide-y sm:divide-y-0 sm:divide-x divide-gray-200">
            <div className="p-4 space-y-1">
              <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
                {horizonMonths}-Month Net ROI Value
              </span>
              <div
                id="kpi-longterm-net-roi"
                className={`font-mono tabular-nums text-xl font-bold ${
                  projection.horizonNetRoiUsd >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {projection.horizonNetRoiUsd >= 0
                  ? `+${formatCurrency(projection.horizonNetRoiUsd)}`
                  : `-${formatCurrency(Math.abs(projection.horizonNetRoiUsd))}`}
              </div>
              <p className="text-[11px] font-serif text-gray-600">
                After {formatCurrency(projection.implementationCostUsd)} initial build CapEx
              </p>
            </div>

            <div className="p-4 space-y-1">
              <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
                Projected Return Multiple
              </span>
              <div
                id="kpi-longterm-roi-pct"
                className={`font-mono tabular-nums text-xl font-bold ${
                  projection.horizonRoiPct >= 0 ? 'text-[#1a1a1a]' : 'text-amber-700'
                }`}
              >
                {projection.horizonRoiPct >= 0
                  ? `${projection.horizonRoiPct}%`
                  : `${projection.horizonRoiPct}%`}
              </div>
              <p className="text-[11px] font-serif text-gray-600">
                On {formatCurrency(projection.horizonAgenticTotalSpendUsd)} total CapEx + OpEx
              </p>
            </div>

            <div className="p-4 space-y-1">
              <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
                Estimated Payback Period
              </span>
              <div
                id="kpi-longterm-payback"
                className="font-mono tabular-nums text-xl font-bold text-[#1a1a1a] flex items-center gap-1.5"
              >
                {projection.paybackMonth !== null ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Month {projection.paybackMonth}</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>&gt; {horizonMonths} mos</span>
                  </>
                )}
              </div>
              <p className="text-[11px] font-serif text-gray-600">
                {projection.paybackMonth !== null
                  ? `Break-even achieved within ${horizonMonths}-month window`
                  : 'Increase volume or optimize model tiers to accelerate payback'}
              </p>
            </div>

            <div className="p-4 space-y-1">
              <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
                Architecture Efficiency Index
              </span>
              <div className="font-mono tabular-nums text-xl font-bold text-[#1a1a1a]">
                {projection.architectureEfficiencyScore}
                <span className="text-xs font-normal text-gray-500"> / 100</span>
              </div>
              <p className="text-[11px] font-serif text-gray-600">
                {projection.costEfficiencyPct >= 0
                  ? `${projection.costEfficiencyPct}% unit savings`
                  : `${Math.abs(projection.costEfficiencyPct)}% premium`}{' '}
                · {projection.reliabilityAdvantagePts >= 0 ? `+${projection.reliabilityAdvantagePts}` : projection.reliabilityAdvantagePts} pts reliability
              </p>
            </div>
          </div>

          {/* Unboxed Context & Legend Line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans text-gray-600">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Volume Trajectory:{' '}
                <strong className="font-mono tabular-nums text-[#1a1a1a]">
                  {formatCompactVolume(forecast.effectiveMonthlyRuns)}/mo →{' '}
                  {formatCompactVolume(projection.endingMonthlyRuns)}/mo
                </strong>
              </span>
              <span aria-hidden="true" className="text-gray-300">·</span>
              <span>
                Scenario: <strong className="text-[#1a1a1a]">{forecast.scenarioLabel}</strong>
              </span>
              <span aria-hidden="true" className="text-gray-300">·</span>
              <span>
                Includes up to <strong className="font-mono tabular-nums text-[#1a1a1a]">12%</strong> prompt-cache maturity gain
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-sans text-gray-600">
              {displayMode === 'cumulative' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-emerald-700" />
                    Cumulative Net ROI
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-[#1a1a1a]" />
                    Gross Savings Avoided
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-amber-600" />
                    Total Agentic Spend
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-amber-600" />
                    Baseline Monthly Cost
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-[#1a1a1a]" />
                    Agentic Monthly OpEx
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-emerald-700" />
                    Monthly Net Benefit
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Interactive Recharts AreaChart */}
          <div
            className="w-full h-[310px] bg-white border border-gray-200 p-3"
            id="long-term-roi-chart-canvas"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 22, right: 24, left: 10, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="roiNetFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#15803d" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#15803d" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="roiSpendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.01} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  type="number"
                  domain={displayMode === 'cumulative' ? [0, horizonMonths] : [1, horizonMonths]}
                  ticks={
                    displayMode === 'cumulative'
                      ? xAxisTicks
                      : xAxisTicks.map((t) => (t === 0 ? 1 : t))
                  }
                  tickFormatter={(m) => `M${m}`}
                  tick={{ fontSize: 11, fill: '#4b5563', fontFamily: 'ui-monospace, monospace' }}
                  stroke="#d1d5db"
                />
                <YAxis
                  tickFormatter={formatYAxisCurrency}
                  tick={{ fontSize: 11, fill: '#4b5563', fontFamily: 'ui-monospace, monospace' }}
                  stroke="#d1d5db"
                  width={68}
                />
                <Tooltip
                  content={
                    <LongTermRoiTooltip
                      displayMode={displayMode}
                      baselineLabel={projection.baselineLabel}
                    />
                  }
                />

                {/* Zero Cash-Flow / Break-Even Horizontal Guide */}
                <ReferenceLine y={0} stroke="#1a1a1a" strokeWidth={1} strokeOpacity={0.35} />

                {/* Break-Even Month Vertical Marker (Cumulative Mode) */}
                {displayMode === 'cumulative' && projection.breakEvenPoint && (
                  <>
                    <ReferenceLine
                      x={projection.breakEvenPoint.month}
                      stroke="#15803d"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{
                        value: `Payback M${projection.paybackMonth}`,
                        position: 'top',
                        fill: '#15803d',
                        fontSize: 10,
                        fontFamily: 'ui-monospace, monospace',
                        fontWeight: 700
                      }}
                    />
                    <ReferenceDot
                      x={projection.breakEvenPoint.month}
                      y={projection.breakEvenPoint.cumulativeNetRoiUsd}
                      r={5}
                      fill="#15803d"
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                  </>
                )}

                {displayMode === 'cumulative' ? (
                  <>
                    <Area
                      type="monotone"
                      dataKey="cumulativeAgenticInvestment"
                      name="Total Agentic Spend"
                      stroke="#d97706"
                      strokeWidth={1.75}
                      strokeDasharray="5 3"
                      fill="url(#roiSpendFill)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeGrossSavings"
                      name="Gross Savings Avoided"
                      stroke="#1a1a1a"
                      strokeWidth={1.75}
                      fill="none"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeNetRoiUsd"
                      name="Cumulative Net ROI"
                      stroke="#15803d"
                      strokeWidth={2.5}
                      fill="url(#roiNetFill)"
                      activeDot={{ r: 5, fill: '#15803d', stroke: '#ffffff', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </>
                ) : (
                  <>
                    <Area
                      type="monotone"
                      dataKey="monthlyBaselineCost"
                      name="Baseline Monthly Cost"
                      stroke="#d97706"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      fill="url(#roiSpendFill)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="monthlyAgenticCost"
                      name="Agentic Monthly OpEx"
                      stroke="#1a1a1a"
                      strokeWidth={2}
                      fill="none"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="monthlyNetBenefit"
                      name="Monthly Net Benefit"
                      stroke="#15803d"
                      strokeWidth={2.5}
                      fill="url(#roiNetFill)"
                      activeDot={{ r: 5, fill: '#15803d', stroke: '#ffffff', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Milestone Checkpoints Row (Year 1 / Year 2 / Year 3) */}
          <div className="grid grid-cols-1 md:grid-cols-3 border border-gray-200 bg-white divide-y md:divide-y-0 md:divide-x divide-gray-200">
            {milestoneSnapshots.map((snap) => {
              const positive = snap.cumulativeNetRoiUsd >= 0;
              return (
                <div key={snap.month} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
                    <span>
                      {snap.month % 12 === 0
                        ? `Year ${snap.month / 12} (Month ${snap.month})`
                        : `Month ${snap.month} Checkpoint`}
                    </span>
                    <span className="font-mono tabular-nums text-[#1a1a1a]">
                      {formatCompactVolume(snap.effectiveRuns)}/mo
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-mono tabular-nums text-base font-bold ${
                        positive ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {positive
                        ? `+${formatCurrency(snap.cumulativeNetRoiUsd)}`
                        : `-${formatCurrency(Math.abs(snap.cumulativeNetRoiUsd))}`}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-gray-700">
                      {snap.roiPct}% ROI
                    </span>
                  </div>
                  <div className="text-[11px] font-serif text-gray-600 flex items-center justify-between">
                    <span>{snap.activeTierLabel}</span>
                    <span className="font-mono tabular-nums text-gray-500">
                      {formatCurrency(snap.monthlyAgenticCost)}/mo OpEx
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
