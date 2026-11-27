import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  ShieldCheck,
  SlidersHorizontal,
  AlertTriangle,
  BarChart3,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import {
  AgentNode,
  ChatMessage,
  DifferentialComparison,
  EvaluationReport,
  PitchForm
} from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  buildExecutiveBriefMarkdown,
  computeCompetitiveRoiBenchmarks,
  computeFinanceForecast,
  formatCurrency,
  formatNumber,
  INDUSTRY_COHORT_OPTIONS,
  IndustryCohortId,
  THROUGHPUT_SCENARIO_LIST,
  THROUGHPUT_SCENARIOS,
  ThroughputScenarioId
} from '../utils/financeCalculator';
import DifferentialVisualizer from './DifferentialVisualizer';
import AcceleratorAdvisor from './AcceleratorAdvisor';
import VolumeSensitivityChart from './VolumeSensitivityChart';
import StageSpendDonutChart from './StageSpendDonutChart';
import LongTermRoiProjectionChart from './LongTermRoiProjectionChart';
import StrategicVisualizationSelector from './StrategicVisualizationSelector';

interface BusinessFinanceViewProps {
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
  comparison: DifferentialComparison | null;
  evaluation: EvaluationReport | null;
  evaluationError: string | null;
  isEvaluating: boolean;
  onRetryEvaluate: () => void;
  onDismissEvaluationError: () => void;
  onGeneratePitch: (form: PitchForm) => Promise<void>;
  pitchAnswers: {
    coreProblemText: string;
    architectureText: string;
    safetyText: string;
    scalingText: string;
  } | null;
  pitchError: string | null;
  onDismissPitchError: () => void;
  isGeneratingPitch: boolean;
  chatHistory: ChatMessage[];
  chatError: string | null;
  onDismissChatError: () => void;
  onSendMessage: (text: string) => Promise<void>;
  isSendingChat: boolean;
  monthlyRuns: number;
  onMonthlyRunsChange: (runs: number) => void;
  onSwitchToDeveloper: () => void;
}

const VOLUME_PRESETS = [
  { label: '10k / mo', value: 10_000 },
  { label: '50k / mo', value: 50_000 },
  { label: '100k / mo', value: 100_000 },
  { label: '500k / mo', value: 500_000 },
  { label: '1M / mo', value: 1_000_000 }
];

export default function BusinessFinanceView({
  nodes,
  cloudProvider,
  comparison,
  evaluation,
  evaluationError,
  isEvaluating,
  onRetryEvaluate,
  onDismissEvaluationError,
  onGeneratePitch,
  pitchAnswers,
  pitchError,
  onDismissPitchError,
  isGeneratingPitch,
  chatHistory,
  chatError,
  onDismissChatError,
  onSendMessage,
  isSendingChat,
  monthlyRuns,
  onMonthlyRunsChange,
  onSwitchToDeveloper
}: BusinessFinanceViewProps) {
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [downloadedBrief, setDownloadedBrief] = useState(false);
  const [selectedCohort, setSelectedCohort] = useState<IndustryCohortId>('auto');
  const [scenarioId, setScenarioId] = useState<ThroughputScenarioId>('baseline');

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];
  const activeScenario = THROUGHPUT_SCENARIOS[scenarioId];

  const forecast = useMemo(
    () => computeFinanceForecast(nodes, comparison, monthlyRuns, scenarioId),
    [nodes, comparison, monthlyRuns, scenarioId]
  );

  const competitiveRoi = useMemo(
    () => computeCompetitiveRoiBenchmarks(nodes, forecast, selectedCohort),
    [nodes, forecast, selectedCohort]
  );

  const executiveBriefMarkdown = useMemo(
    () =>
      buildExecutiveBriefMarkdown({
        nodes,
        cloudProvider,
        forecast,
        evaluation,
        comparison,
        selectedCohort,
        pitchAnswers
      }),
    [nodes, cloudProvider, forecast, evaluation, comparison, selectedCohort, pitchAnswers]
  );

  const handleCopyExecutiveBrief = async () => {
    try {
      await navigator.clipboard.writeText(executiveBriefMarkdown);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  const handleDownloadExecutiveBrief = () => {
    const blob = new Blob([executiveBriefMarkdown], {
      type: 'text/markdown;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `executive-finance-brief-${cloudProvider}-${scenarioId}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedBrief(true);
    window.setTimeout(() => setDownloadedBrief(false), 2000);
  };

  return (
    <div className="space-y-8" id="business-finance-workspace">
      {/* 1. Executive KPI Strip & One-Click Summary Export */}
      <section className="bg-white border border-gray-200 p-6 space-y-6" id="executive-summary-strip">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1a1a1a] pb-4">
          <div>
            <p className="text-[10px] font-sans font-semibold uppercase tracking-[0.2em] text-gray-500 mb-1">
              Business &amp; Finance Owner Perspective
            </p>
            <h2 className="text-2xl font-serif italic text-[#1a1a1a] leading-tight">
              Executive ROI, Budget Forecast &amp; Readiness
            </h2>
            <p className="text-xs font-serif text-gray-600 mt-1">
              Live unit economics for {activeCloud.name} ({activeCloud.serverlessCompute} · {activeCloud.llmService}), synchronized automatically with the technical blueprint.
            </p>
          </div>

          {/* One-Click Executive Summary Export Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              id="btn-copy-executive-brief"
              onClick={handleCopyExecutiveBrief}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.15em] bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Brief Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Executive Brief
                </>
              )}
            </button>
            <button
              type="button"
              id="btn-download-executive-brief"
              onClick={handleDownloadExecutiveBrief}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.15em] bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {downloadedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Brief Downloaded
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Export Executive Brief (.md)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Throughput Scenario Toggle & Pros/Cons Trade-Off Panel */}
        <div
          className="border border-gray-200 bg-[#fdfdfc] p-4 sm:p-5 space-y-4"
          id="throughput-scenario-panel"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-200 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-gray-500">
                  Throughput Scenario Model
                </span>
                <span aria-hidden="true" className="text-gray-300">·</span>
                <span className="text-xs font-mono tabular-nums text-[#1a1a1a] font-semibold">
                  {forecast.volumeMultiplier !== 1
                    ? `${formatNumber(forecast.baseMonthlyRuns)} planned → ${formatNumber(forecast.effectiveMonthlyRuns)} effective runs/mo (${forecast.volumeMultiplier}x)`
                    : `${formatNumber(forecast.effectiveMonthlyRuns)} effective runs/mo (1.0x)`}
                </span>
              </div>
              <p className="text-xs font-serif text-gray-600 leading-relaxed">
                {activeScenario.summary}
              </p>
            </div>

            {/* 3-State Segmented Scenario Toggle */}
            <div
              className="inline-flex border border-[#1a1a1a] bg-white self-start lg:self-auto shrink-0 divide-x divide-[#1a1a1a]"
              role="group"
              aria-label="Throughput Scenario Toggle"
              id="throughput-scenario-toggle"
            >
              {THROUGHPUT_SCENARIO_LIST.map((option) => {
                const isSelected = option.id === scenarioId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    id={`btn-scenario-${option.id}`}
                    aria-pressed={isSelected}
                    onClick={() => setScenarioId(option.id)}
                    className={`px-3.5 py-2 text-left transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#1a1a1a] text-white'
                        : 'bg-white text-[#1a1a1a] hover:bg-[#fafafa]'
                    }`}
                  >
                    <span className="block text-[10.5px] font-sans font-bold uppercase tracking-[0.12em]">
                      {option.label}
                    </span>
                    <span
                      className={`block text-[10px] font-mono tabular-nums mt-0.5 ${
                        isSelected ? 'text-gray-300' : 'text-gray-500'
                      }`}
                    >
                      {option.shortTag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scenario Parameters Line (Unboxed clean metadata separated by ·) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-sans text-gray-600">
            <span className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
              {activeScenario.shortMetric}
            </span>
            <span aria-hidden="true" className="text-gray-300">·</span>
            <span>
              Unit Cost Factor:{' '}
              <strong className="font-mono tabular-nums text-[#1a1a1a]">
                {activeScenario.costFactor.toFixed(2)}x
              </strong>
            </span>
            <span aria-hidden="true" className="text-gray-300">·</span>
            <span>
              Latency Factor:{' '}
              <strong className="font-mono tabular-nums text-[#1a1a1a]">
                {activeScenario.latencyFactor.toFixed(2)}x
              </strong>
            </span>
            <span aria-hidden="true" className="text-gray-300">·</span>
            <span>
              Reliability Shift:{' '}
              <strong
                className={`font-mono tabular-nums ${
                  activeScenario.reliabilityDelta > 0
                    ? 'text-emerald-700'
                    : activeScenario.reliabilityDelta < 0
                      ? 'text-amber-700'
                      : 'text-[#1a1a1a]'
                }`}
              >
                {activeScenario.reliabilityDelta > 0
                  ? `+${activeScenario.reliabilityDelta} pts`
                  : activeScenario.reliabilityDelta < 0
                    ? `${activeScenario.reliabilityDelta} pts`
                    : '0 pts'}
              </strong>
            </span>
          </div>

          {/* Two-Column Pros & Cons Breakdown */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 border border-gray-200 bg-white divide-y md:divide-y-0 md:divide-x divide-gray-200"
            id="scenario-pros-cons-panel"
          >
            <div className="p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-[0.15em] text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                {activeScenario.label} Scenario — Pros
              </div>
              <ul className="space-y-1.5 text-xs font-serif text-gray-700">
                {activeScenario.pros.map((item) => (
                  <li key={item} className="flex items-start gap-2 leading-snug">
                    <span
                      aria-hidden="true"
                      className="text-emerald-700 font-mono font-bold text-xs mt-0.5 shrink-0"
                    >
                      +
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-[0.15em] text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                {activeScenario.label} Scenario — Cons &amp; Risks
              </div>
              <ul className="space-y-1.5 text-xs font-serif text-gray-700">
                {activeScenario.cons.map((item) => (
                  <li key={item} className="flex items-start gap-2 leading-snug">
                    <span
                      aria-hidden="true"
                      className="text-amber-700 font-mono font-bold text-xs mt-0.5 shrink-0"
                    >
                      –
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* 4-Column Executive KPI Grid (Tabular Numerals, Flat Single-Elevation Hairlines) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="border border-gray-200 bg-[#fdfdfc] p-4 space-y-1">
            <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
              Projected Monthly Spend ({forecast.scenarioLabel})
            </span>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#1a1a1a]" id="kpi-monthly-spend">
              {formatCurrency(forecast.agenticMonthlySpend)}
            </div>
            <p className="text-[11px] font-serif text-gray-600">
              At {formatNumber(forecast.effectiveMonthlyRuns)} eff. runs/mo · {formatCurrency(forecast.unitCostPer1kRuns)} / 1k runs
            </p>
          </div>

          <div className="border border-gray-200 bg-[#fdfdfc] p-4 space-y-1">
            <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
              Annual Savings vs. Monolith
            </span>
            <div
              className={`font-mono tabular-nums text-2xl font-bold ${
                forecast.annualSavingsUsd >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
              id="kpi-annual-savings"
            >
              {forecast.annualSavingsUsd >= 0
                ? formatCurrency(forecast.annualSavingsUsd)
                : `-${formatCurrency(Math.abs(forecast.annualSavingsUsd))}`}
            </div>
            <p className="text-[11px] font-serif text-gray-600">
              {forecast.savingsPct >= 0
                ? `${forecast.savingsPct}% reduction vs. single-prompt baseline`
                : `${Math.abs(forecast.savingsPct)}% guardrail investment over baseline`}
            </p>
          </div>

          <div className="border border-gray-200 bg-[#fdfdfc] p-4 space-y-1">
            <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
              Reliability &amp; Latency
            </span>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#1a1a1a]">
              {forecast.reliabilityPct}% <span className="text-sm font-normal text-gray-500">· {forecast.avgLatencySec}s</span>
            </div>
            <p className="text-[11px] font-serif text-gray-600">
              +{forecast.reliabilityGainPts} pts reliability · {forecast.latencyReductionPct >= 0 ? `${forecast.latencyReductionPct}% faster` : `${Math.abs(forecast.latencyReductionPct)}% slower`}
            </p>
          </div>

          <div className="border border-gray-200 bg-[#fdfdfc] p-4 space-y-1">
            <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-gray-500">
              Eligibility &amp; Risk Readiness
            </span>
            <div className="font-mono tabular-nums text-2xl font-bold text-[#1a1a1a]">
              {evaluation ? `${evaluation.overallScore}%` : `${forecast.validationScorePct}%`}
            </div>
            <p className="text-[11px] font-serif text-gray-600 truncate">
              {evaluation ? evaluation.eligibilityVerdict : `${forecast.safeguardCount} active governance safeguard${forecast.safeguardCount === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Monthly Volume & Spend Cost Calculator */}
      <section className="bg-white border border-gray-200 p-6 space-y-6" id="monthly-spend-calculator">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-4">
          <div className="flex items-start gap-2.5">
            <Calculator className="h-4 w-4 text-[#1a1a1a] mt-1 shrink-0" />
            <div>
              <h3 className="text-xl font-serif italic text-[#1a1a1a]">
                Monthly Volume &amp; Spend Cost Calculator
              </h3>
              <p className="text-xs font-serif text-gray-600">
                Adjust projected monthly workflow executions to model budget impact, annual run-rate, and per-stage compute allocation.
              </p>
            </div>
          </div>

          {/* Volume Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {VOLUME_PRESETS.map((preset) => {
              const isSelected = monthlyRuns === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  id={`btn-volume-${preset.value}`}
                  onClick={() => onMonthlyRunsChange(preset.value)}
                  className={`px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                      : 'bg-[#fafafa] text-gray-700 border-gray-300 hover:border-[#1a1a1a]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Slider Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-monthly-runs"
                className="text-xs font-sans font-bold uppercase tracking-wider text-gray-700"
              >
                Expected Monthly Pipeline Executions
              </label>
              <span className="font-mono tabular-nums text-lg font-bold text-[#1a1a1a]">
                {formatNumber(monthlyRuns)} runs / month
              </span>
            </div>
            <input
              id="slider-monthly-runs"
              type="range"
              min={10_000}
              max={2_000_000}
              step={10_000}
              value={monthlyRuns}
              onChange={(e) => onMonthlyRunsChange(Number(e.target.value))}
              className="w-full accent-[#1a1a1a] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-gray-500">
              <span>10,000 / mo</span>
              <span>500,000 / mo</span>
              <span>1,000,000 / mo</span>
              <span>2,000,000 / mo</span>
            </div>
          </div>

          {/* Side-by-Side Monthly vs. Annual Budget Summary */}
          <div className="lg:col-span-5 border border-gray-200 bg-[#fafafa] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-2">
              <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-gray-500">
                {forecast.scenarioLabel} Scenario ({formatNumber(forecast.annualRuns)} runs/yr)
              </span>
              <span className="font-mono tabular-nums text-[10px] text-gray-500">
                {activeCloud.shortName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-serif text-gray-600">Monolithic Wrapper (Annual)</span>
              <span className="font-mono tabular-nums font-semibold text-gray-700">
                {formatCurrency(forecast.monolithicAnnualSpend)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-serif text-[#1a1a1a] font-semibold">Agentic Pipeline (Annual)</span>
              <span className="font-mono tabular-nums font-bold text-[#1a1a1a]">
                {formatCurrency(forecast.agenticAnnualSpend)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-2">
              <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-emerald-800">
                Net Annual Impact
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  forecast.annualSavingsUsd >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {forecast.annualSavingsUsd >= 0
                  ? `Saves ${formatCurrency(forecast.annualSavingsUsd)} / yr`
                  : `+${formatCurrency(Math.abs(forecast.annualSavingsUsd))} / yr`}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Recharts Volume Sensitivity Line Chart */}
        <VolumeSensitivityChart
          forecast={forecast}
          cloudProvider={cloudProvider}
          monthlyRuns={monthlyRuns}
          onSelectVolume={onMonthlyRunsChange}
        />

        {/* Interactive Recharts Monthly Compute Spend Distribution Donut Chart */}
        <StageSpendDonutChart
          forecast={forecast}
          cloudProvider={cloudProvider}
          onSwitchToDeveloper={onSwitchToDeveloper}
        />

        {/* Per-Stage Spend Attribution Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-sans font-bold uppercase tracking-[0.15em] text-gray-500">
              Cost Attribution by Pipeline Stage
            </span>
            <span className="text-[11px] font-serif text-gray-500">
              Right-aligned tabular USD estimates based on model tier and tool complexity
            </span>
          </div>

          {forecast.stageBreakdown.length === 0 ? (
            <div className="border border-dashed border-gray-300 bg-[#fafafa] p-8 text-center space-y-3">
              <p className="text-xs font-serif text-gray-600">
                No pipeline stages are currently configured. Add workflow stages in the Developer &amp; Architect view to forecast stage-level costs.
              </p>
              <button
                type="button"
                onClick={onSwitchToDeveloper}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans font-bold uppercase tracking-wider bg-[#1a1a1a] text-white hover:bg-gray-800 transition cursor-pointer"
              >
                Open Developer &amp; Architect Tab
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 bg-[#fafafa] text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
                    <th className="py-2.5 px-3">Step</th>
                    <th className="py-2.5 px-3">Stage &amp; Role</th>
                    <th className="py-2.5 px-3">Assigned Model Tier</th>
                    <th className="py-2.5 px-3 text-right">Per 10k Runs</th>
                    <th className="py-2.5 px-3 text-right">Est. Monthly Spend</th>
                    <th className="py-2.5 px-3 text-right">Budget Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {forecast.stageBreakdown.map((stage) => (
                    <tr key={stage.nodeId} className="hover:bg-[#fafafa] transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-gray-500">
                        {String(stage.stepNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-sans font-bold text-[#1a1a1a] text-[11px]">
                          {stage.name}
                        </div>
                        <div className="text-[11px] font-serif text-gray-500">
                          {stage.stageLabel}
                          {stage.toolCount > 0 ? ` · ${stage.toolCount} integrated tool${stage.toolCount === 1 ? '' : 's'}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-sans text-gray-700">
                        {stage.modelTierLabel}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-gray-700">
                        {formatCurrency(stage.costPer10kUsd)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#1a1a1a]">
                        {formatCurrency(stage.monthlyCostUsd)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2 w-24">
                          <div className="w-12 bg-gray-200 h-1.5 overflow-hidden">
                            <div
                              className="bg-[#1a1a1a] h-full"
                              style={{ width: `${Math.min(100, stage.sharePct)}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-gray-700 w-8 text-right">
                            {stage.sharePct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#1a1a1a] bg-[#fafafa] text-xs font-bold">
                    <td colSpan={3} className="py-2.5 px-3 font-sans uppercase tracking-wider text-[10px] text-[#1a1a1a]">
                      Total Active Pipeline ({forecast.stageBreakdown.length} stages)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1a1a1a]">
                      {formatCurrency(forecast.agenticCostPer10k)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1a1a1a]">
                      {formatCurrency(forecast.agenticMonthlySpend)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1a1a1a]">
                      100%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 2A. Long-Term ROI & Payback Projection Chart */}
      <LongTermRoiProjectionChart
        nodes={nodes}
        forecast={forecast}
        cloudProvider={cloudProvider}
        selectedCohort={selectedCohort}
        onSwitchToDeveloper={onSwitchToDeveloper}
      />

      {/* 2B. Competitive ROI vs. Historical Industry Benchmarks */}
      <section
        className="bg-white border border-gray-200 p-6 space-y-5"
        id="competitive-roi-section"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-gray-200 pb-4">
          <div className="flex items-start gap-2.5">
            <BarChart3 className="h-4 w-4 text-[#1a1a1a] mt-1 shrink-0" />
            <div>
              <h3 className="text-xl font-serif italic text-[#1a1a1a]">
                Competitive ROI &amp; Historical Industry Benchmarks
              </h3>
              <p className="text-xs font-serif text-gray-600 mt-0.5">
                Compares your active monthly spend under the <strong className="text-[#1a1a1a]">{forecast.scenarioLabel}</strong> scenario ({formatNumber(forecast.effectiveMonthlyRuns)} effective runs/mo) against historical multi-agent and legacy automation cohorts.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 border border-gray-300 bg-[#fafafa] px-2.5 py-1.5 self-start md:self-auto shrink-0">
            <label
              htmlFor="select-roi-benchmark-cohort"
              className="text-[9.5px] font-sans font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap"
            >
              Peer Cohort
            </label>
            <select
              id="select-roi-benchmark-cohort"
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value as IndustryCohortId)}
              className="bg-transparent text-[11px] font-sans font-bold text-[#1a1a1a] focus:outline-none cursor-pointer pr-1"
            >
              {INDUSTRY_COHORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Unboxed Standing Summary Line */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-sans text-gray-600">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Benchmark Domain:{' '}
              <strong className="text-[#1a1a1a]">{competitiveRoi.resolvedCohortLabel}</strong>
            </span>
            <span aria-hidden="true" className="text-gray-300">·</span>
            <span>
              Standing:{' '}
              <strong
                className={
                  competitiveRoi.monthlySavingsVsPeerMedian >= 0
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }
              >
                {competitiveRoi.roiPositionLabel}
              </strong>
            </span>
          </div>
          <div className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
            {competitiveRoi.monthlySavingsVsPeerMedian >= 0
              ? `Saves ${formatCurrency(competitiveRoi.monthlySavingsVsPeerMedian)}/mo (${competitiveRoi.savingsPctVsPeerMedian}%) vs. peer median`
              : `+${formatCurrency(Math.abs(competitiveRoi.monthlySavingsVsPeerMedian))}/mo above peer median`}
          </div>
        </div>

        {/* High-Density Tabular Comparison Table */}
        <div className="overflow-x-auto border border-gray-200">
          <table className="w-full text-left border-collapse" id="competitive-roi-table">
            <thead>
              <tr className="border-b border-gray-200 bg-[#fafafa] text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
                <th className="py-2.5 px-3">Architecture / Historical Cohort</th>
                <th className="py-2.5 px-3 text-right">Cost / 10k Runs</th>
                <th className="py-2.5 px-3 text-right">Monthly Spend</th>
                <th className="py-2.5 px-3 text-right">Annual Run-Rate</th>
                <th className="py-2.5 px-3 text-right">Monthly ROI vs. Active</th>
                <th className="py-2.5 px-3 text-right">Latency · Reliability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {competitiveRoi.rows.map((row) => {
                const isActive = Boolean(row.isCurrentArchitecture);
                const savesMoney = row.monthlyVarianceUsd >= 0;
                return (
                  <tr
                    key={row.id}
                    className={
                      isActive
                        ? 'bg-[#fafafa] font-semibold'
                        : 'bg-white hover:bg-[#fafafa] transition-colors'
                    }
                  >
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-sans font-bold text-[#1a1a1a] text-[11.5px]">
                          {row.label}
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {row.cohortPeriod}
                        </span>
                      </div>
                      <div className="text-[11px] font-serif font-normal text-gray-600 mt-0.5">
                        {row.summary}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-gray-700 whitespace-nowrap">
                      {formatCurrency(row.costPer10kUsd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#1a1a1a] whitespace-nowrap">
                      {formatCurrency(row.monthlyCostUsd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-gray-700 whitespace-nowrap">
                      {formatCurrency(row.annualCostUsd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {isActive ? (
                        <span className="text-[11px] font-sans font-bold uppercase tracking-wider text-[#1a1a1a]">
                          Active Baseline
                        </span>
                      ) : savesMoney ? (
                        <span className="inline-flex items-center justify-end gap-1 font-bold text-emerald-700">
                          <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                          Saves {formatCurrency(row.monthlyVarianceUsd)} ({row.variancePct}%)
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-end gap-1 font-bold text-amber-700">
                          <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                          +{formatCurrency(Math.abs(row.monthlyVarianceUsd))} ({Math.abs(row.variancePct)}%)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-gray-700 whitespace-nowrap">
                      {row.avgLatencySec}s · {row.reliabilityPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2C. Strategic Visualization Selector (Causal Loop, Growth Loop, Infinity Loop, Value Web, Helix, Bowtie) */}
      <StrategicVisualizationSelector
        nodes={nodes}
        cloudProvider={cloudProvider}
        forecast={forecast}
      />

      {/* 3. Read-Only Visual Pipeline Summary */}
      <section className="bg-white border border-gray-200 p-6 space-y-5" id="readonly-pipeline-summary">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <h3 className="text-xl font-serif italic text-[#1a1a1a]">
              Read-Only Visual Pipeline Summary
            </h3>
            <p className="text-xs font-serif text-gray-600">
              Non-technical execution overview of the active workflow, governance gates, and model allocation on {activeCloud.name}.
            </p>
          </div>

          <button
            type="button"
            id="btn-edit-in-architect-view"
            onClick={onSwitchToDeveloper}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.15em] bg-white text-[#1a1a1a] border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Edit in Architect View
          </button>
        </div>

        {/* Safeguard Coverage Line (Unboxed clean metadata with semantic icons + text labels) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-sans text-gray-700 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-1.5">
            {forecast.hasValidationGate ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            )}
            <span>
              Automated Cost &amp; Accuracy Gate:{' '}
              <strong className={forecast.hasValidationGate ? 'text-emerald-800' : 'text-amber-800'}>
                {forecast.hasValidationGate ? 'Active' : 'Missing'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {forecast.hasHitlGate ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            )}
            <span>
              Human-in-the-Loop Approval:{' '}
              <strong className={forecast.hasHitlGate ? 'text-emerald-800' : 'text-amber-800'}>
                {forecast.hasHitlGate ? 'Active' : 'Not Configured'}
              </strong>
            </span>
          </div>

          <div className="text-gray-500">
            Compute: <strong className="text-[#1a1a1a]">{activeCloud.serverlessCompute}</strong> · DLQ Recovery:{' '}
            <strong className="text-[#1a1a1a]">{activeCloud.queueDlqService}</strong>
          </div>
        </div>

        {/* Clean Horizontal Connected Flow Diagram (Read-Only) */}
        {forecast.stageBreakdown.length > 0 && (
          <div className="overflow-x-auto pb-2">
            <div className="flex items-stretch gap-2 min-w-max">
              {forecast.stageBreakdown.map((stage, idx) => (
                <React.Fragment key={stage.nodeId}>
                  <div
                    className={`w-56 border p-3.5 flex flex-col justify-between gap-2 ${
                      stage.isSafeguard
                        ? 'border-[#1a1a1a] bg-[#fafafa]'
                        : 'border-gray-200 bg-[#fdfdfc]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-gray-500">
                        <span>STEP {String(stage.stepNumber).padStart(2, '0')}</span>
                        <span>{stage.sharePct}% spend</span>
                      </div>
                      <h4 className="text-xs font-sans font-bold text-[#1a1a1a] leading-snug">
                        {stage.name}
                      </h4>
                      <p className="text-[11px] font-serif text-gray-600 leading-snug line-clamp-3">
                        {stage.executiveSummary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-200 flex items-center justify-between text-[10px] font-sans text-gray-500">
                      <span>{stage.stageLabel}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
                        {formatCurrency(stage.monthlyCostUsd)}/mo
                      </span>
                    </div>
                  </div>
                  {idx < forecast.stageBreakdown.length - 1 && (
                    <div className="flex items-center justify-center px-0.5 text-gray-400">
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. Differential Comparison & Benchmark */}
      <section className="bg-white border border-gray-200 p-6">
        <DifferentialVisualizer comparison={comparison} isLoading={isEvaluating} />
      </section>

      {/* 5. Business Readiness Scorecard & Application Pitch Forge */}
      <section className="bg-white border border-gray-200 p-6 space-y-4" id="business-eligibility-and-pitch">
        <div className="flex items-center justify-between border-b border-gray-200 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#1a1a1a]" />
            <h3 className="text-xl font-serif italic text-[#1a1a1a]">
              Program Eligibility Assessment &amp; Business Case Forge
            </h3>
          </div>
          <span className="text-[11px] font-serif text-gray-500">
            Powered by live architecture evaluation
          </span>
        </div>

        <AcceleratorAdvisor
          evaluation={evaluation}
          evaluationError={evaluationError}
          isEvaluating={isEvaluating}
          onRetryEvaluate={onRetryEvaluate}
          onDismissEvaluationError={onDismissEvaluationError}
          nodes={nodes}
          onGeneratePitch={onGeneratePitch}
          pitchAnswers={pitchAnswers}
          pitchError={pitchError}
          onDismissPitchError={onDismissPitchError}
          isGeneratingPitch={isGeneratingPitch}
          chatHistory={chatHistory}
          chatError={chatError}
          onDismissChatError={onDismissChatError}
          onSendMessage={onSendMessage}
          isSendingChat={isSendingChat}
          allowedTabs={['advisor', 'form']}
          defaultTab="advisor"
        />
      </section>
    </div>
  );
}
