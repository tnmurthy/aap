import React, { useMemo, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { ArrowRight, PieChart as PieChartIcon } from 'lucide-react';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  FinanceForecastSummary,
  formatCurrency,
  formatNumber
} from '../utils/financeCalculator';

interface StageSpendDonutChartProps {
  forecast: FinanceForecastSummary;
  cloudProvider: CloudProviderId;
  onSwitchToDeveloper?: () => void;
}

type BreakdownMode = 'stage' | 'model_tier';

interface DonutSliceDatum {
  id: string;
  label: string;
  sublabel: string;
  monthlyCostUsd: number;
  costPer10kUsd: number;
  sharePct: number;
  color: string;
}

// Restrained architectural ink / slate / sage / amber palette matching editorial monochrome aesthetic
const EDITORIAL_SLICE_COLORS = [
  '#1a1a1a',
  '#15803d',
  '#4b5563',
  '#b45309',
  '#0f766e',
  '#6b7280',
  '#92400e',
  '#9ca3af'
];

interface DonutTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: DonutSliceDatum;
  }>;
}

function StageSpendTooltip({ active, payload }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const item = payload[0].payload;

  return (
    <div className="bg-white border border-[#1a1a1a] p-3 shadow-sm text-xs min-w-[215px] space-y-1.5">
      <div className="border-b border-gray-200 pb-1">
        <div className="font-sans font-bold text-[#1a1a1a] leading-snug">
          {item.label}
        </div>
        <div className="text-[10.5px] font-serif text-gray-500">
          {item.sublabel}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-sans text-gray-600">Est. Monthly Spend</span>
        <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
          {formatCurrency(item.monthlyCostUsd)}/mo
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-sans text-gray-600">Per 10k Runs</span>
        <span className="font-mono tabular-nums text-gray-700">
          {formatCurrency(item.costPer10kUsd)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-gray-100 pt-1">
        <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-gray-500">
          Compute Share
        </span>
        <span className="font-mono tabular-nums font-bold text-emerald-700">
          {item.sharePct}%
        </span>
      </div>
    </div>
  );
}

export default function StageSpendDonutChart({
  forecast,
  cloudProvider,
  onSwitchToDeveloper
}: StageSpendDonutChartProps) {
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('stage');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const slices: DonutSliceDatum[] = useMemo(() => {
    if (forecast.stageBreakdown.length === 0) return [];

    if (breakdownMode === 'stage') {
      return forecast.stageBreakdown.map((stage, idx) => ({
        id: stage.nodeId,
        label: `${String(stage.stepNumber).padStart(2, '0')}. ${stage.name}`,
        sublabel: `${stage.stageLabel} · ${stage.modelTierLabel}`,
        monthlyCostUsd: Number(stage.monthlyCostUsd.toFixed(2)),
        costPer10kUsd: Number(stage.costPer10kUsd.toFixed(2)),
        sharePct: stage.sharePct,
        color: EDITORIAL_SLICE_COLORS[idx % EDITORIAL_SLICE_COLORS.length]
      }));
    }

    // Aggregate by model tier
    const tierMap = new Map<
      string,
      { label: string; count: number; monthlyCostUsd: number; costPer10kUsd: number }
    >();

    forecast.stageBreakdown.forEach((stage) => {
      const existing = tierMap.get(stage.modelTierLabel);
      if (existing) {
        existing.count += 1;
        existing.monthlyCostUsd += stage.monthlyCostUsd;
        existing.costPer10kUsd += stage.costPer10kUsd;
      } else {
        tierMap.set(stage.modelTierLabel, {
          label: stage.modelTierLabel,
          count: 1,
          monthlyCostUsd: stage.monthlyCostUsd,
          costPer10kUsd: stage.costPer10kUsd
        });
      }
    });

    const total = Array.from(tierMap.values()).reduce(
      (sum, t) => sum + t.monthlyCostUsd,
      0
    );

    return Array.from(tierMap.entries())
      .sort((a, b) => b[1].monthlyCostUsd - a[1].monthlyCostUsd)
      .map(([key, val], idx) => ({
        id: `tier-${key}`,
        label: val.label,
        sublabel: `${val.count} active stage${val.count === 1 ? '' : 's'} on ${activeCloud.llmService}`,
        monthlyCostUsd: Number(val.monthlyCostUsd.toFixed(2)),
        costPer10kUsd: Number(val.costPer10kUsd.toFixed(2)),
        sharePct: total > 0 ? Math.round((val.monthlyCostUsd / total) * 100) : 0,
        color: EDITORIAL_SLICE_COLORS[idx % EDITORIAL_SLICE_COLORS.length]
      }));
  }, [forecast.stageBreakdown, breakdownMode, activeCloud.llmService]);

  const topDriver = useMemo(() => {
    if (slices.length === 0) return null;
    return [...slices].sort((a, b) => b.monthlyCostUsd - a.monthlyCostUsd)[0];
  }, [slices]);

  const activeSlice = useMemo(
    () => slices.find((s) => s.id === hoveredId) ?? null,
    [slices, hoveredId]
  );

  return (
    <div
      className="border border-gray-200 bg-[#fdfdfc] p-5 space-y-4"
      id="stage-spend-donut-panel"
    >
      {/* Header & Grouping Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-gray-200 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <PieChartIcon className="h-4 w-4 text-[#1a1a1a] shrink-0" />
            <h4 className="text-base font-serif italic text-[#1a1a1a]">
              Monthly Compute Spend Distribution
            </h4>
          </div>
          <p className="text-xs font-serif text-gray-600">
            Proportional {forecast.scenarioLabel} spend allocation across {forecast.stageBreakdown.length} active stages ({formatNumber(forecast.effectiveMonthlyRuns)} eff. runs/mo on {activeCloud.shortName}).
          </p>
        </div>

        {/* Segmented Mode Control */}
        <div
          className="inline-flex border border-[#1a1a1a] bg-white self-start sm:self-auto shrink-0 divide-x divide-[#1a1a1a]"
          role="group"
          aria-label="Compute Spend Distribution Grouping"
        >
          <button
            type="button"
            id="btn-donut-by-stage"
            aria-pressed={breakdownMode === 'stage'}
            onClick={() => setBreakdownMode('stage')}
            className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
              breakdownMode === 'stage'
                ? 'bg-[#1a1a1a] text-white'
                : 'bg-white text-gray-600 hover:bg-[#fafafa] hover:text-[#1a1a1a]'
            }`}
          >
            By Pipeline Stage
          </button>
          <button
            type="button"
            id="btn-donut-by-tier"
            aria-pressed={breakdownMode === 'model_tier'}
            onClick={() => setBreakdownMode('model_tier')}
            className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
              breakdownMode === 'model_tier'
                ? 'bg-[#1a1a1a] text-white'
                : 'bg-white text-gray-600 hover:bg-[#fafafa] hover:text-[#1a1a1a]'
            }`}
          >
            By Model Tier
          </button>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="border border-dashed border-gray-300 bg-white p-8 text-center space-y-3">
          <p className="text-xs font-serif text-gray-600">
            Add stages to your architecture canvas to visualize monthly compute spend distribution.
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left: Interactive Recharts Donut with Centered Readout */}
          <div className="lg:col-span-5 relative h-[270px] bg-white border border-gray-200 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="monthlyCostUsd"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="58%"
                  outerRadius="86%"
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                  isAnimationActive={false}
                  onMouseEnter={(_, idx) => {
                    if (slices[idx]) setHoveredId(slices[idx].id);
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {slices.map((entry) => {
                    const isDimmed = hoveredId !== null && hoveredId !== entry.id;
                    return (
                      <Cell
                        key={entry.id}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-opacity"
                      />
                    );
                  })}
                </Pie>
                <Tooltip content={<StageSpendTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Donut Metric Overlay (Pointer-events-none so tooltips remain responsive) */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-10">
              <span className="text-[9.5px] font-sans font-bold uppercase tracking-[0.14em] text-gray-500">
                {activeSlice ? `${activeSlice.sharePct}% Share` : 'Monthly Compute'}
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#1a1a1a] mt-0.5">
                {formatCurrency(
                  activeSlice ? activeSlice.monthlyCostUsd : forecast.agenticMonthlySpend
                )}
              </span>
              <span className="text-[10px] font-serif text-gray-500 truncate max-w-[130px]">
                {activeSlice ? activeSlice.label : `${forecast.scenarioLabel} · /mo`}
              </span>
            </div>
          </div>

          {/* Right: Synchronized Interactive Spend Legend & Cost Driver Callout */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3">
            <div className="border border-gray-200 bg-white divide-y divide-gray-100">
              {slices.map((slice) => {
                const isHighlighted = hoveredId === slice.id;
                return (
                  <div
                    key={slice.id}
                    onMouseEnter={() => setHoveredId(slice.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-default ${
                      isHighlighted ? 'bg-[#fafafa]' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="inline-block w-2.5 h-2.5 shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-sans font-bold text-[#1a1a1a] truncate">
                          {slice.label}
                        </div>
                        <div className="text-[10.5px] font-serif text-gray-500 truncate">
                          {slice.sublabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                      <span className="font-bold text-[#1a1a1a]">
                        {formatCurrency(slice.monthlyCostUsd)}/mo
                      </span>
                      <span className="text-[11px] text-gray-500 w-9 text-right">
                        {slice.sharePct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {topDriver && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans text-gray-600 px-1">
                <span>
                  Primary Cost Driver:{' '}
                  <strong className="text-[#1a1a1a]">{topDriver.label}</strong>
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
                  {formatCurrency(topDriver.monthlyCostUsd)}/mo ({topDriver.sharePct}% of total)
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
