import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { CheckCircle2, Clock, TrendingUp } from 'lucide-react';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  computeVolumeSensitivitySeries,
  FinanceForecastSummary,
  formatCompactVolume,
  formatCurrency,
  formatNumber,
  SCALING_THRESHOLDS,
  VolumeSensitivityPoint
} from '../utils/financeCalculator';

interface VolumeSensitivityChartProps {
  forecast: FinanceForecastSummary;
  cloudProvider: CloudProviderId;
  monthlyRuns: number;
  onSelectVolume: (runs: number) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: VolumeSensitivityPoint;
  }>;
  scenarioLabel: string;
  volumeMultiplier: number;
}

function VolumeSensitivityTooltip({
  active,
  payload,
  scenarioLabel,
  volumeMultiplier
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const point = payload[0].payload;
  const savingsPositive = point.monthlySavings >= 0;

  return (
    <div className="bg-white border border-[#1a1a1a] p-3.5 shadow-sm text-xs min-w-[250px] space-y-2">
      <div className="space-y-0.5 border-b border-gray-200 pb-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
            {formatNumber(point.volume)} planned / mo
          </span>
          <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600">
            {scenarioLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[10px] text-gray-500">
          <span className="font-mono tabular-nums">
            {volumeMultiplier !== 1
              ? `Effective: ${formatNumber(point.effectiveVolume)}/mo (${volumeMultiplier}x)`
              : `Effective: ${formatNumber(point.effectiveVolume)}/mo`}
          </span>
          <span className="font-sans font-semibold">{point.activeTierLabel}</span>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-gray-600">Agentic Pipeline (Tiered)</span>
          <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
            {formatCurrency(point.agenticMonthlyCost)}/mo
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-gray-600">Monolithic Baseline</span>
          <span className="font-mono tabular-nums font-semibold text-amber-700">
            {formatCurrency(point.monolithicMonthlyCost)}/mo
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-gray-600">Effective Unit Rate</span>
          <span className="font-mono tabular-nums text-gray-700">
            {formatCurrency(point.effectiveUnitPer1k)} / 1k runs
          </span>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-1.5 flex items-center justify-between gap-4">
        <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-gray-600">
          Monthly Savings
        </span>
        <span
          className={`font-mono tabular-nums font-bold ${
            savingsPositive ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {savingsPositive
            ? `+${formatCurrency(point.monthlySavings)}`
            : formatCurrency(point.monthlySavings)}
        </span>
      </div>
    </div>
  );
}

export default function VolumeSensitivityChart({
  forecast,
  cloudProvider,
  monthlyRuns,
  onSelectVolume
}: VolumeSensitivityChartProps) {
  const [showMonolithic, setShowMonolithic] = useState<boolean>(true);
  const [showRecursive, setShowRecursive] = useState<boolean>(false);

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const { points, activePoint } = useMemo(
    () => computeVolumeSensitivitySeries(forecast),
    [forecast]
  );

  const formatYAxisCurrency = (val: number) => {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `$${(val / 1_000).toFixed(0)}k`;
    return `$${Math.round(val)}`;
  };

  return (
    <div
      className="border border-gray-200 bg-[#fdfdfc] p-5 space-y-5"
      id="volume-sensitivity-chart-panel"
    >
      {/* Header & Series Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-gray-200 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#1a1a1a] shrink-0" />
            <h4 className="text-base font-serif italic text-[#1a1a1a]">
              Volume Sensitivity &amp; Scaling Thresholds
            </h4>
          </div>
          <p className="text-xs font-serif text-gray-600">
            Total monthly cost curve from 10k to 2M runs on {activeCloud.shortName} ({activeCloud.serverlessCompute}), tracking your active slider position and tier break-even points.
          </p>
        </div>

        {/* Comparison Line Toggles */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            id="toggle-series-monolithic"
            onClick={() => setShowMonolithic((prev) => !prev)}
            className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
              showMonolithic
                ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                : 'bg-white text-gray-600 border-gray-300 hover:border-[#1a1a1a]'
            }`}
          >
            Monolithic Baseline
          </button>
          <button
            type="button"
            id="toggle-series-recursive"
            onClick={() => setShowRecursive((prev) => !prev)}
            className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
              showRecursive
                ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                : 'bg-white text-gray-600 border-gray-300 hover:border-[#1a1a1a]'
            }`}
          >
            Recursive Auto-Loop
          </button>
        </div>
      </div>

      {/* Live Selected Point Readout Bar (Unboxed clean metadata separated by ·) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans text-gray-600">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Scenario: <strong className="text-[#1a1a1a]">{forecast.scenarioLabel}</strong>
          </span>
          <span aria-hidden="true" className="text-gray-300">·</span>
          <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
            {forecast.volumeMultiplier !== 1
              ? `${formatNumber(monthlyRuns)} planned → ${formatNumber(forecast.effectiveMonthlyRuns)} eff./mo`
              : `Selected: ${formatNumber(monthlyRuns)} runs/mo`}
          </span>
          <span aria-hidden="true" className="text-gray-300">·</span>
          <span className="font-mono tabular-nums font-semibold text-emerald-700">
            Tiered Spend: {formatCurrency(activePoint.agenticMonthlyCost)}/mo
          </span>
          <span aria-hidden="true" className="text-gray-300">·</span>
          <span>
            Active Tier: <strong className="text-[#1a1a1a]">{activePoint.activeTierLabel}</strong>
          </span>
        </div>

        {/* Minimal inline chart legend */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-sans text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-[#1a1a1a]" />
            Agentic Pipeline
          </span>
          {showMonolithic && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 bg-amber-600" />
              Monolithic
            </span>
          )}
          {showRecursive && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-0.5 bg-rose-600" />
              Recursive Loop
            </span>
          )}
        </div>
      </div>

      {/* Interactive Recharts LineChart */}
      <div className="w-full h-[300px] bg-white border border-gray-200 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 22, right: 24, left: 8, bottom: 8 }}
            onClick={(state) => {
              const clickedVol = Number(state?.activeLabel);
              if (Number.isFinite(clickedVol) && clickedVol >= 10_000) {
                onSelectVolume(clickedVol);
              }
            }}
          >
            <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="volume"
              type="number"
              domain={[10_000, 2_000_000]}
              ticks={[10_000, 250_000, 500_000, 750_000, 1_000_000, 1_500_000, 2_000_000]}
              tickFormatter={formatCompactVolume}
              tick={{ fontSize: 11, fill: '#4b5563', fontFamily: 'ui-monospace, monospace' }}
              stroke="#d1d5db"
            />
            <YAxis
              tickFormatter={formatYAxisCurrency}
              tick={{ fontSize: 11, fill: '#4b5563', fontFamily: 'ui-monospace, monospace' }}
              stroke="#d1d5db"
              width={62}
            />
            <Tooltip
              content={
                <VolumeSensitivityTooltip
                  scenarioLabel={forecast.scenarioLabel}
                  volumeMultiplier={forecast.volumeMultiplier}
                />
              }
            />

            {/* Scaling Threshold Vertical Reference Lines */}
            {SCALING_THRESHOLDS.map((threshold) => {
              const crossed = forecast.effectiveMonthlyRuns >= threshold.volume;
              return (
                <ReferenceLine
                  key={threshold.volume}
                  x={threshold.volume}
                  stroke={crossed ? '#16a34a' : '#9ca3af'}
                  strokeDasharray="4 4"
                  strokeWidth={crossed ? 1.5 : 1}
                  label={{
                    value: threshold.shortLabel,
                    position: 'top',
                    fill: crossed ? '#15803d' : '#6b7280',
                    fontSize: 10,
                    fontFamily: 'ui-monospace, monospace',
                    fontWeight: 700
                  }}
                />
              );
            })}

            {/* Live Slider Tracking Vertical Guide */}
            <ReferenceLine
              x={monthlyRuns}
              stroke="#1a1a1a"
              strokeWidth={1.5}
              strokeOpacity={0.35}
            />

            {showRecursive && (
              <Line
                type="monotone"
                dataKey="recursiveMonthlyCost"
                name="Recursive Auto-Loop"
                stroke="#dc2626"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                dot={false}
                activeDot={{ r: 4, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            )}

            {showMonolithic && (
              <Line
                type="monotone"
                dataKey="monolithicMonthlyCost"
                name="Monolithic Baseline"
                stroke="#d97706"
                strokeWidth={2}
                strokeDasharray="6 3"
                dot={false}
                activeDot={{ r: 4, fill: '#d97706', stroke: '#ffffff', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            )}

            <Line
              type="monotone"
              dataKey="agenticMonthlyCost"
              name="Agentic Pipeline"
              stroke="#1a1a1a"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 5, fill: '#1a1a1a', stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />

            {/* Highlighted Live Slider Dots */}
            {showMonolithic && (
              <ReferenceDot
                x={activePoint.volume}
                y={activePoint.monolithicMonthlyCost}
                r={4.5}
                fill="#d97706"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
            <ReferenceDot
              x={activePoint.volume}
              y={activePoint.agenticMonthlyCost}
              r={6}
              fill="#1a1a1a"
              stroke="#ffffff"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Scaling Threshold Cards (Click any threshold to jump slider directly) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {SCALING_THRESHOLDS.map((threshold) => {
          const isReached = forecast.effectiveMonthlyRuns >= threshold.volume;
          const isExact = monthlyRuns === threshold.volume;
          return (
            <button
              key={threshold.volume}
              type="button"
              id={`btn-threshold-${threshold.volume}`}
              onClick={() => onSelectVolume(threshold.volume)}
              className={`text-left p-3.5 border transition cursor-pointer flex flex-col justify-between gap-2 ${
                isExact
                  ? 'border-[#1a1a1a] bg-white'
                  : isReached
                    ? 'border-emerald-300 bg-emerald-50/35 hover:border-[#1a1a1a]'
                    : 'border-gray-200 bg-white hover:border-[#1a1a1a]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[#1a1a1a]">
                    {threshold.shortLabel} runs / mo
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-sans font-bold uppercase tracking-wider ${
                      isReached ? 'text-emerald-700' : 'text-gray-500'
                    }`}
                  >
                    {isReached ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        Active Tier
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3 shrink-0" />
                        Upcoming
                      </>
                    )}
                  </span>
                </div>

                <div className="text-xs font-sans font-bold text-[#1a1a1a] leading-snug">
                  {threshold.title}
                </div>
                <p className="text-[11px] font-serif text-gray-600 leading-snug">
                  {threshold.description}
                </p>
              </div>

              <div className="pt-2 border-t border-gray-200 flex items-center justify-between text-[10px] font-mono tabular-nums text-gray-600">
                <span>{threshold.impactLabel}</span>
                <span className="font-sans font-bold text-[#1a1a1a]">Inspect</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
