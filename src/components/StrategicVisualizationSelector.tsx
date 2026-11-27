import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  GitBranch,
  Infinity as InfinityIcon,
  Network,
  RefreshCw,
  Repeat,
  TrendingUp
} from 'lucide-react';
import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  FinanceForecastSummary,
  formatCompactVolume,
  formatCurrency,
  formatNumber
} from '../utils/financeCalculator';

export type StrategicVizId =
  | 'causal_loop'
  | 'growth_loop'
  | 'infinity_loop'
  | 'value_web'
  | 'expanding_spiral'
  | 'bowtie_model';

interface StrategicVizMeta {
  id: StrategicVizId;
  emphasis: string;
  name: string;
  shortCategory: string;
  executiveUseCase: string;
  metricFocus: string;
  keyMechanism: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STRATEGIC_VIZ_CATALOG: StrategicVizMeta[] = [
  {
    id: 'causal_loop',
    emphasis: 'How specific metrics/variables amplify each other',
    name: 'Reinforcing Causal Loop',
    shortCategory: 'System Dynamics',
    executiveUseCase:
      'Use in board and finance reviews to prove how model routing precision, prompt caching, and lower unit costs compound into higher throughput capacity.',
    metricFocus: 'Positive feedback polarity (+ / R1)',
    keyMechanism:
      'Each variable amplifies the next in a closed reinforcing cycle; every efficiency gain lowers marginal cost and feeds telemetry back into routing accuracy.',
    icon: RefreshCw
  },
  {
    id: 'growth_loop',
    emphasis: 'Tactical user or content acquisition mechanics',
    name: 'Growth Loop',
    shortCategory: 'Acquisition Engine',
    executiveUseCase:
      'Use in GTM and product strategy decks to illustrate how automated pipeline outputs directly generate new inbound demand, referrals, or reusable content.',
    metricFocus: 'Self-funding cycle velocity',
    keyMechanism:
      'Unlike linear funnels that leak at the bottom, every completed workflow output reinvests margin and proof into the top of the intake cycle.',
    icon: Repeat
  },
  {
    id: 'infinity_loop',
    emphasis: 'Two teams or processes feeding each other continuously',
    name: 'Infinity Loop',
    shortCategory: 'Dual-Team Operating Model',
    executiveUseCase:
      'Use to align Engineering and Finance stakeholders around how technical architecture tuning and live spend telemetry continuously govern each other.',
    metricFocus: 'Bi-directional handoff cadence',
    keyMechanism:
      'Two distinct operating loops intersect at the shared orchestration layer—engineering hardens reliability while finance feeds scenario demand back into tier sizing.',
    icon: InfinityIcon
  },
  {
    id: 'value_web',
    emphasis: 'Multi-sided ecosystem or partner network effects',
    name: 'Value Web',
    shortCategory: 'Ecosystem Topology',
    executiveUseCase:
      'Use for platform, logistics, or marketplace pitches to highlight how value compounds across customers, tool APIs, cloud providers, and human reviewers.',
    metricFocus: 'Cross-side network density',
    keyMechanism:
      'Every additional integrated tool, partner carrier, or reviewer node increases the utility and defensibility of the central orchestration hub for all participants.',
    icon: Network
  },
  {
    id: 'expanding_spiral',
    emphasis: 'Upward scale and higher baselines with every cycle',
    name: 'Expanding Spiral / Helix',
    shortCategory: 'Compounding Scale',
    executiveUseCase:
      'Use for multi-quarter scale-out roadmaps to show that each deployment tier permanently raises baseline throughput while unlocking deeper compute discounts.',
    metricFocus: 'Progressive baseline elevation',
    keyMechanism:
      'Instead of repeating the same flat loop, each scaling threshold (250k → 750k → 1.5M+) locks in a higher structural floor for margin and resilience.',
    icon: TrendingUp
  },
  {
    id: 'bowtie_model',
    emphasis: 'Initial conversion transitioning into post-sale expansion',
    name: 'Bowtie Model',
    shortCategory: 'Full-Lifecycle Revenue',
    executiveUseCase:
      'Use in enterprise SaaS and RevOps reviews to prove that initial technical conversion is only the midpoint—the majority of ROI compounds post-deployment.',
    metricFocus: 'Net dollar retention & expansion',
    keyMechanism:
      'Left wing narrows prospects through validation and security into production commit; right wing expands across departments, volume tiers, and annual savings.',
    icon: GitBranch
  }
];

interface StrategicVisualizationSelectorProps {
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
  forecast: FinanceForecastSummary;
}

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export default function StrategicVisualizationSelector({
  nodes,
  cloudProvider,
  forecast
}: StrategicVisualizationSelectorProps) {
  const [selectedId, setSelectedId] = useState<StrategicVizId>('causal_loop');
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [downloadedSvg, setDownloadedSvg] = useState(false);
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = useMemo(
    () => STRATEGIC_VIZ_CATALOG.find((item) => item.id === selectedId) ?? STRATEGIC_VIZ_CATALOG[0],
    [selectedId]
  );

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const pipelineMetrics = useMemo(() => {
    const totalTools = nodes.reduce((sum, n) => sum + (n.tools?.length || 0), 0);
    const firstNode = nodes[0]?.name ? truncateLabel(nodes[0].name, 22) : 'Event Intake';
    const lastNode =
      nodes[nodes.length - 1]?.name
        ? truncateLabel(nodes[nodes.length - 1].name, 22)
        : 'Verified Output';
    const workerNode =
      nodes.find((n) => n.type === 'worker')?.name ??
      nodes[1]?.name ??
      'Specialized Workers';

    const activeCycleIndex =
      forecast.effectiveMonthlyRuns >= 1_500_000
        ? 3
        : forecast.effectiveMonthlyRuns >= 750_000
          ? 2
          : forecast.effectiveMonthlyRuns >= 250_000
            ? 1
            : 0;

    return {
      stageCount: nodes.length,
      totalTools,
      firstNode,
      lastNode,
      workerNode: truncateLabel(workerNode, 22),
      activeCycleIndex,
      compactVolume: formatCompactVolume(forecast.effectiveMonthlyRuns),
      monthlySpend: formatCurrency(forecast.agenticMonthlySpend),
      annualSavings:
        forecast.annualSavingsUsd >= 0
          ? formatCurrency(forecast.annualSavingsUsd)
          : `-${formatCurrency(Math.abs(forecast.annualSavingsUsd))}`,
      unitPer1k: formatCurrency(forecast.unitCostPer1kRuns)
    };
  }, [nodes, forecast]);

  const getSerializedSvg = (): string | null => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return null;
    const serializer = new XMLSerializer();
    return serializer.serializeToString(svgEl);
  };

  const handleCopySvg = async () => {
    const svgCode = getSerializedSvg();
    if (!svgCode) return;
    try {
      await navigator.clipboard.writeText(svgCode);
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1800);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  const handleDownloadSvg = () => {
    const svgCode = getSerializedSvg();
    if (!svgCode) return;
    const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedId}-${cloudProvider}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedSvg(true);
    window.setTimeout(() => setDownloadedSvg(false), 1800);
  };

  return (
    <section
      className="bg-white border border-gray-200 p-6 space-y-6"
      id="strategic-visualization-studio"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-gray-200 pb-4">
        <div className="flex items-start gap-2.5">
          <Compass className="h-4 w-4 text-[#1a1a1a] mt-1 shrink-0" />
          <div>
            <p className="text-[10px] font-sans font-semibold uppercase tracking-[0.2em] text-gray-500 mb-0.5">
              Executive Storytelling &amp; System Dynamics
            </p>
            <h3 className="text-xl font-serif italic text-[#1a1a1a]">
              Strategic Visualization Selector
            </h3>
            <p className="text-xs font-serif text-gray-600 mt-0.5">
              Choose the business dynamic you want to emphasize—each model renders live with your active {pipelineMetrics.stageCount}-stage {activeCloud.shortName} architecture and {forecast.scenarioLabel} forecast.
            </p>
          </div>
        </div>

        {/* Export Active Diagram Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            id="btn-copy-strategic-svg"
            onClick={handleCopySvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedSvg ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                SVG Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy SVG
              </>
            )}
          </button>
          <button
            type="button"
            id="btn-download-strategic-svg"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {downloadedSvg ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Downloaded
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Export .svg
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Split: Left = Decision Matrix Table ("If you want to emphasize..."), Right = Live SVG Canvas */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: 6-Row Strategic Emphasis Matrix */}
        <div className="xl:col-span-5 flex flex-col border border-gray-200 bg-[#fdfdfc]">
          <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 border-b border-gray-200 bg-[#fafafa] text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
            <div className="col-span-7">If you want to emphasize...</div>
            <div className="col-span-5 text-right">Use this visualization</div>
          </div>

          <div className="divide-y divide-gray-200 flex-grow flex flex-col" role="tablist" aria-label="Strategic Visualization Matrix">
            {STRATEGIC_VIZ_CATALOG.map((item) => {
              const Icon = item.icon;
              const isSelected = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`btn-strategic-viz-${item.id}`}
                  aria-selected={isSelected}
                  onClick={() => setSelectedId(item.id)}
                  className={`grid grid-cols-12 gap-3 px-3.5 py-3 text-left transition cursor-pointer items-center flex-1 ${
                    isSelected
                      ? 'bg-[#1a1a1a] text-white'
                      : 'bg-white text-[#1a1a1a] hover:bg-[#fafafa]'
                  }`}
                >
                  <div className="col-span-7 text-xs font-serif leading-snug pr-1">
                    {item.emphasis}
                  </div>
                  <div className="col-span-5 flex items-center justify-end gap-1.5 text-right">
                    <span className="text-[11px] font-sans font-bold leading-tight">
                      {item.name}
                    </span>
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-emerald-400' : 'text-gray-400'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Live Rendered Visualization Canvas & Executive Context */}
        <div className="xl:col-span-7 flex flex-col border border-[#1a1a1a] bg-white">
          {/* Canvas Top Metadata Strip */}
          <div className="px-4 py-3 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-serif italic font-semibold text-[#1a1a1a]">
                  {activeMeta.name}
                </span>
                <span aria-hidden="true" className="text-gray-300">·</span>
                <span className="text-[11px] font-sans text-gray-600">
                  {activeMeta.shortCategory}
                </span>
              </div>
              <p className="text-[11px] font-serif text-gray-600 mt-0.5">
                Emphasis: {activeMeta.emphasis}
              </p>
            </div>
            <div className="text-[10.5px] font-mono tabular-nums text-gray-600 whitespace-nowrap">
              {forecast.scenarioLabel} · {formatNumber(forecast.effectiveMonthlyRuns)}/mo · {activeCloud.shortName}
            </div>
          </div>

          {/* Interactive SVG Diagram Viewport */}
          <div
            ref={svgContainerRef}
            className="flex-grow flex items-center justify-center p-4 sm:p-5 bg-[#fdfdfc] min-h-[340px]"
            id={`svg-canvas-${selectedId}`}
          >
            {selectedId === 'causal_loop' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Reinforcing Causal Loop Diagram"
              >
                <defs>
                  <marker
                    id="arrow-ink"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1a1a1a" />
                  </marker>
                  <marker
                    id="arrow-emerald"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#15803d" />
                  </marker>
                </defs>

                {/* Central Reinforcing Core R1 */}
                <circle
                  cx="340"
                  cy="170"
                  r="48"
                  fill="#ffffff"
                  stroke="#1a1a1a"
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                />
                <path
                  d="M 322 156 A 22 22 0 1 1 319 178"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="1.75"
                  markerEnd="url(#arrow-emerald)"
                />
                <text
                  x="340"
                  y="168"
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                  fill="#1a1a1a"
                >
                  R1
                </text>
                <text
                  x="340"
                  y="184"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fontFamily="sans-serif"
                  fill="#4b5563"
                >
                  REINFORCING
                </text>

                {/* Curved Causal Arcs */}
                <path
                  d="M 432 64 Q 532 76 545 132"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="1.8"
                  markerEnd="url(#arrow-ink)"
                />
                <path
                  d="M 545 208 Q 532 264 432 276"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="1.8"
                  markerEnd="url(#arrow-ink)"
                />
                <path
                  d="M 248 276 Q 148 264 135 208"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="1.8"
                  markerEnd="url(#arrow-ink)"
                />
                <path
                  d="M 135 132 Q 148 76 248 64"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="2"
                  markerEnd="url(#arrow-emerald)"
                />

                {/* Polarity + Labels */}
                <text x="515" y="88" fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#15803d">+</text>
                <text x="515" y="260" fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#15803d">+</text>
                <text x="155" y="260" fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#15803d">+</text>
                <text x="155" y="88" fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#15803d">+</text>

                {/* Top Node */}
                <rect x="248" y="28" width="184" height="62" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="340" y="51" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Routing &amp; Guardrail Precision
                </text>
                <text x="340" y="70" textAnchor="middle" fontSize="11" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {forecast.reliabilityPct}% Reliability · {forecast.safeguardCount} Gates
                </text>

                {/* Right Node */}
                <rect x="464" y="138" width="196" height="64" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="562" y="162" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Unit Cost Efficiency
                </text>
                <text x="562" y="181" textAnchor="middle" fontSize="11" fontFamily="ui-monospace, monospace" fill="#1a1a1a">
                  {pipelineMetrics.unitPer1k} / 1k · {forecast.savingsPct}% vs Mono
                </text>

                {/* Bottom Node */}
                <rect x="248" y="250" width="184" height="62" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="340" y="273" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Throughput Adoption Scale
                </text>
                <text x="340" y="292" textAnchor="middle" fontSize="11" fontFamily="ui-monospace, monospace" fill="#1a1a1a">
                  {pipelineMetrics.compactVolume} eff. runs/mo ({forecast.volumeMultiplier}x)
                </text>

                {/* Left Node */}
                <rect x="20" y="138" width="196" height="64" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="118" y="162" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Cache Warmth &amp; Eval Signal
                </text>
                <text x="118" y="181" textAnchor="middle" fontSize="11" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {forecast.avgLatencySec}s Latency · {activeCloud.shortName}
                </text>
              </svg>
            )}

            {selectedId === 'growth_loop' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Growth Loop Diagram"
              >
                <defs>
                  <marker id="gl-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1a1a1a" />
                  </marker>
                  <marker id="gl-arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#15803d" />
                  </marker>
                </defs>

                {/* Entry Feeder Channel */}
                <rect x="18" y="34" width="154" height="52" fill="#fafafa" stroke="#9ca3af" strokeDasharray="4 3" strokeWidth="1.2" />
                <text x="95" y="55" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#4b5563">
                  NEW COHORT SEED
                </text>
                <text x="95" y="72" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, monospace" fill="#1a1a1a">
                  {pipelineMetrics.firstNode}
                </text>
                <line x1="172" y1="60" x2="232" y2="60" stroke="#6b7280" strokeWidth="1.5" strokeDasharray="3 3" markerEnd="url(#gl-arrow)" />

                {/* Main Loop Ring */}
                <path
                  d="M 442 62 C 562 62 590 120 582 174"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="2"
                  markerEnd="url(#gl-arrow)"
                />
                <path
                  d="M 564 238 C 534 282 478 292 436 292"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="2"
                  markerEnd="url(#gl-arrow)"
                />
                <path
                  d="M 244 292 C 154 292 108 242 122 184"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="2.2"
                  markerEnd="url(#gl-arrow-green)"
                />
                <path
                  d="M 150 126 C 176 92 204 74 236 66"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="2.2"
                  markerEnd="url(#gl-arrow-green)"
                />

                {/* Step 1: Acquisition / Intake */}
                <rect x="240" y="30" width="202" height="62" fill="#1a1a1a" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="341" y="52" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#d1d5db">
                  01 · ACQUISITION &amp; TRIGGER
                </text>
                <text x="341" y="73" textAnchor="middle" fontSize="11.5" fontWeight="700" fontFamily="sans-serif" fill="#ffffff">
                  {pipelineMetrics.compactVolume} Monthly Requests
                </text>

                {/* Step 2: Automated Value Creation */}
                <rect x="466" y="178" width="194" height="62" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="563" y="200" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#6b7280">
                  02 · CORE MECHANIC
                </text>
                <text x="563" y="220" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  {pipelineMetrics.workerNode}
                </text>

                {/* Step 3: Output / Proof Artifact */}
                <rect x="244" y="260" width="192" height="62" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="340" y="282" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#6b7280">
                  03 · OUTPUT ARTIFACT
                </text>
                <text x="340" y="302" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  {pipelineMetrics.lastNode}
                </text>

                {/* Step 4: Reinvestment / Compounding Driver */}
                <rect x="34" y="128" width="194" height="62" fill="#f0fdf4" stroke="#15803d" strokeWidth="1.5" />
                <text x="131" y="150" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  04 · COMPOUNDING RETURN
                </text>
                <text x="131" y="170" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.annualSavings}/yr Reinvested
                </text>

                {/* Center Caption */}
                <text x="340" y="166" textAnchor="middle" fontSize="12" fontStyle="italic" fontFamily="Georgia, serif" fill="#1a1a1a">
                  Self-Funding Growth Loop
                </text>
                <text x="340" y="185" textAnchor="middle" fontSize="10" fontFamily="ui-monospace, monospace" fill="#6b7280">
                  {forecast.reliabilityPct}% SLA · {forecast.avgLatencySec}s Cycle
                </text>
              </svg>
            )}

            {selectedId === 'infinity_loop' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Infinity Loop Dual-Process Diagram"
              >
                <defs>
                  <marker id="inf-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1a1a1a" />
                  </marker>
                  <marker id="inf-arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#15803d" />
                  </marker>
                </defs>

                {/* True Figure-8 Infinity Path */}
                {/* Left Loop: Engineering & Architecture */}
                <path
                  d="M 340 170 C 275 68 95 62 95 170 C 95 278 275 272 340 170"
                  fill="none"
                  stroke="#1a1a1a"
                  strokeWidth="2.5"
                />
                {/* Right Loop: Finance & Operations */}
                <path
                  d="M 340 170 C 405 68 585 62 585 170 C 585 278 405 272 340 170"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="2.5"
                />

                {/* Directional Chevrons along the figure-8 */}
                <line x1="168" y1="86" x2="152" y2="94" stroke="#1a1a1a" strokeWidth="2.2" markerEnd="url(#inf-arrow)" />
                <line x1="176" y1="252" x2="196" y2="256" stroke="#1a1a1a" strokeWidth="2.2" markerEnd="url(#inf-arrow)" />
                <line x1="504" y1="86" x2="522" y2="94" stroke="#15803d" strokeWidth="2.2" markerEnd="url(#inf-arrow-green)" />
                <line x1="496" y1="252" x2="478" y2="256" stroke="#15803d" strokeWidth="2.2" markerEnd="url(#inf-arrow-green)" />

                {/* Left Wing Labels */}
                <text x="192" y="148" textAnchor="middle" fontSize="11.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Developer &amp; Architect
                </text>
                <text x="192" y="168" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {pipelineMetrics.stageCount} Stages · {forecast.safeguardCount} Safeguards
                </text>
                <text x="192" y="187" textAnchor="middle" fontSize="10" fontFamily="Georgia, serif" fill="#6b7280">
                  Prompt Routing &amp; {activeCloud.serverlessCompute}
                </text>

                {/* Right Wing Labels */}
                <text x="488" y="148" textAnchor="middle" fontSize="11.5" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  Business &amp; Finance
                </text>
                <text x="488" y="168" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.monthlySpend}/mo ({forecast.scenarioLabel})
                </text>
                <text x="488" y="187" textAnchor="middle" fontSize="10" fontFamily="Georgia, serif" fill="#6b7280">
                  ROI Telemetry &amp; Budget Guardrails
                </text>

                {/* Outer Anchor Callouts */}
                <rect x="28" y="34" width="176" height="36" fill="#ffffff" stroke="#d1d5db" strokeWidth="1" />
                <text x="116" y="56" textAnchor="middle" fontSize="10" fontFamily="sans-serif" fontWeight="600" fill="#1a1a1a">
                  Hardens Latency ({forecast.avgLatencySec}s)
                </text>

                <rect x="476" y="34" width="176" height="36" fill="#ffffff" stroke="#d1d5db" strokeWidth="1" />
                <text x="564" y="56" textAnchor="middle" fontSize="10" fontFamily="sans-serif" fontWeight="600" fill="#166534">
                  Funds Tier Scale ({pipelineMetrics.compactVolume})
                </text>

                <rect x="28" y="274" width="176" height="36" fill="#ffffff" stroke="#d1d5db" strokeWidth="1" />
                <text x="116" y="296" textAnchor="middle" fontSize="10" fontFamily="sans-serif" fontWeight="600" fill="#1a1a1a">
                  Validates {forecast.validationScorePct}% Readiness
                </text>

                <rect x="476" y="274" width="176" height="36" fill="#ffffff" stroke="#d1d5db" strokeWidth="1" />
                <text x="564" y="296" textAnchor="middle" fontSize="10" fontFamily="sans-serif" fontWeight="600" fill="#166534">
                  Saves {pipelineMetrics.annualSavings}/yr
                </text>

                {/* Central Intersection Hub */}
                <rect x="272" y="142" width="136" height="56" fill="#1a1a1a" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="340" y="166" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#ffffff">
                  SHARED ORCHESTRATOR
                </text>
                <text x="340" y="184" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#86efac">
                  {truncateLabel(activeCloud.orchestratorService, 18)}
                </text>
              </svg>
            )}

            {selectedId === 'value_web' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Multi-Sided Value Web Diagram"
              >
                {/* Outer Network Effect Mesh Chords */}
                <polygon
                  points="340,46 572,118 518,286 162,286 108,118"
                  fill="none"
                  stroke="#d1d5db"
                  strokeWidth="1.25"
                  strokeDasharray="4 4"
                />
                {/* Cross-Web Synergy Diagonals */}
                <line x1="108" y1="118" x2="572" y2="118" stroke="#e5e7eb" strokeWidth="1" />
                <line x1="162" y1="286" x2="572" y2="118" stroke="#e5e7eb" strokeWidth="1" />
                <line x1="518" y1="286" x2="108" y2="118" stroke="#e5e7eb" strokeWidth="1" />

                {/* Hub-to-Spoke Bidirectional Value Lines */}
                <line x1="340" y1="172" x2="340" y2="66" stroke="#1a1a1a" strokeWidth="1.8" />
                <line x1="340" y1="172" x2="554" y2="122" stroke="#1a1a1a" strokeWidth="1.8" />
                <line x1="340" y1="172" x2="504" y2="274" stroke="#15803d" strokeWidth="1.8" />
                <line x1="340" y1="172" x2="176" y2="274" stroke="#1a1a1a" strokeWidth="1.8" />
                <line x1="340" y1="172" x2="126" y2="122" stroke="#15803d" strokeWidth="1.8" />

                {/* Central Orchestration Hub */}
                <circle cx="340" cy="172" r="56" fill="#1a1a1a" />
                <text x="340" y="164" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#ffffff">
                  AGENTIC VALUE HUB
                </text>
                <text x="340" y="182" textAnchor="middle" fontSize="10" fontFamily="ui-monospace, monospace" fill="#86efac">
                  {pipelineMetrics.stageCount} Stages · {pipelineMetrics.totalTools} APIs
                </text>

                {/* Top Node: Enterprise Buyers / Shippers */}
                <rect x="242" y="18" width="196" height="48" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="340" y="38" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  End Users &amp; Customers
                </text>
                <text x="340" y="55" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {pipelineMetrics.compactVolume} requests · {forecast.avgLatencySec}s SLA
                </text>

                {/* Top-Right Node: Cloud Runtime */}
                <rect x="492" y="92" width="170" height="52" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="577" y="113" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Cloud Ecosystem
                </text>
                <text x="577" y="131" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {activeCloud.shortName} · {truncateLabel(activeCloud.serverlessCompute, 16)}
                </text>

                {/* Bottom-Right Node: Finance & Budget Owners */}
                <rect x="434" y="264" width="186" height="52" fill="#f0fdf4" stroke="#15803d" strokeWidth="1.5" />
                <text x="527" y="285" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  Finance &amp; Margin Owners
                </text>
                <text x="527" y="303" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.annualSavings}/yr Net Savings
                </text>

                {/* Bottom-Left Node: Governance & HITL Desk */}
                <rect x="60" y="264" width="186" height="52" fill="#ffffff" stroke="#1a1a1a" strokeWidth="1.5" />
                <text x="153" y="285" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Compliance &amp; HITL Reviewers
                </text>
                <text x="153" y="303" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {forecast.safeguardCount} Safeguards · {forecast.reliabilityPct}% Pass
                </text>

                {/* Top-Left Node: Partner APIs & Tools */}
                <rect x="18" y="92" width="170" height="52" fill="#ffffff" stroke="#15803d" strokeWidth="1.5" />
                <text x="103" y="113" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Partner &amp; Tool APIs
                </text>
                <text x="103" y="131" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.totalTools} Connected Integrations
                </text>
              </svg>
            )}

            {selectedId === 'expanding_spiral' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Expanding Spiral and Helix Scale Diagram"
              >
                <defs>
                  <marker id="sp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#15803d" />
                  </marker>
                </defs>

                {/* Vertical Scale Axis */}
                <line x1="74" y1="305" x2="74" y2="34" stroke="#1a1a1a" strokeWidth="1.5" markerEnd="url(#sp-arrow)" />
                <text
                  x="44"
                  y="175"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="sans-serif"
                  fill="#4b5563"
                  transform="rotate(-90 44 175)"
                >
                  HIGHER BASELINE &amp; MARGIN
                </text>

                {/* 4 Rising Horizontal Baseline Guides */}
                {[
                  {
                    y: 282,
                    rx: 68,
                    ry: 16,
                    cycle: 'Cycle 1 · Pilot Floor',
                    metric: '10k–249k · On-Demand Serverless',
                    idx: 0
                  },
                  {
                    y: 214,
                    rx: 108,
                    ry: 20,
                    cycle: 'Cycle 2 · Prompt Cache Floor',
                    metric: '250k+ · ~10% Lower Marginal Token Cost',
                    idx: 1
                  },
                  {
                    y: 142,
                    rx: 148,
                    ry: 24,
                    cycle: 'Cycle 3 · Reserved Throughput',
                    metric: '750k+ · ~20% Blended Compute Discount',
                    idx: 2
                  },
                  {
                    y: 68,
                    rx: 186,
                    ry: 27,
                    cycle: 'Cycle 4 · Multi-Region Enterprise',
                    metric: '1.5M+ · Dedicated VPC + Active-Active',
                    idx: 3
                  }
                ].map((ring) => {
                  const isActive = pipelineMetrics.activeCycleIndex === ring.idx;
                  const isPassed = pipelineMetrics.activeCycleIndex > ring.idx;
                  return (
                    <g key={ring.idx}>
                      {/* Baseline Dashed Reference */}
                      <line
                        x1="74"
                        y1={ring.y}
                        x2="450"
                        y2={ring.y}
                        stroke={isActive ? '#15803d' : '#e5e7eb'}
                        strokeDasharray="3 3"
                        strokeWidth={isActive ? '1.3' : '1'}
                      />
                      {/* Spiral Turn Ellipse */}
                      <ellipse
                        cx="268"
                        cy={ring.y}
                        rx={ring.rx}
                        ry={ring.ry}
                        fill={isActive ? '#f0fdf4' : 'none'}
                        fillOpacity={isActive ? 0.65 : 0}
                        stroke={isActive ? '#15803d' : isPassed ? '#1a1a1a' : '#9ca3af'}
                        strokeWidth={isActive ? '2.5' : '1.4'}
                      />
                      {/* Active Indicator Node */}
                      <circle
                        cx={268 + ring.rx}
                        cy={ring.y}
                        r={isActive ? '5.5' : '3.5'}
                        fill={isActive ? '#15803d' : isPassed ? '#1a1a1a' : '#9ca3af'}
                      />
                      {/* Right-hand Baseline Label */}
                      <text
                        x="468"
                        y={ring.y - 3}
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="sans-serif"
                        fill={isActive ? '#15803d' : '#1a1a1a'}
                      >
                        {ring.cycle}
                        {isActive ? ' (ACTIVE)' : ''}
                      </text>
                      <text
                        x="468"
                        y={ring.y + 12}
                        fontSize="9.5"
                        fontFamily="ui-monospace, monospace"
                        fill="#4b5563"
                      >
                        {ring.metric}
                      </text>
                    </g>
                  );
                })}

                {/* Ascending Helix Spine Connector */}
                <path
                  d="M 200 282 C 135 256 140 228 160 214 C 110 186 108 158 120 142 C 74 114 76 84 82 68"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="2.2"
                  markerEnd="url(#sp-arrow)"
                />

                {/* Bottom Active Forecast Callout */}
                <text x="268" y="324" textAnchor="middle" fontSize="10.5" fontFamily="ui-monospace, monospace" fill="#1a1a1a">
                  Current Effective Throughput: {formatNumber(forecast.effectiveMonthlyRuns)} runs/mo · {pipelineMetrics.monthlySpend}/mo
                </text>
              </svg>
            )}

            {selectedId === 'bowtie_model' && (
              <svg
                viewBox="0 0 680 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Bowtie Lifecycle Conversion and Expansion Diagram"
              >
                {/* Left Wing: Acquisition -> Conversion */}
                <polygon
                  points="26,56 126,84 126,246 26,274"
                  fill="#fafafa"
                  stroke="#1a1a1a"
                  strokeWidth="1.2"
                />
                <polygon
                  points="126,84 222,110 222,220 126,246"
                  fill="#f3f4f6"
                  stroke="#1a1a1a"
                  strokeWidth="1.2"
                />
                <polygon
                  points="222,110 302,134 302,196 222,220"
                  fill="#e5e7eb"
                  stroke="#1a1a1a"
                  strokeWidth="1.2"
                />

                {/* Center Knot: Initial Conversion / Production Commit */}
                <rect x="302" y="128" width="76" height="74" fill="#1a1a1a" />
                <text x="340" y="158" textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="sans-serif" fill="#86efac">
                  COMMIT
                </text>
                <text x="340" y="176" textAnchor="middle" fontSize="9.5" fontFamily="sans-serif" fill="#ffffff">
                  Go-Live
                </text>
                <text x="340" y="191" textAnchor="middle" fontSize="8.5" fontFamily="ui-monospace, monospace" fill="#d1d5db">
                  {activeCloud.shortName}
                </text>

                {/* Right Wing: Onboarding -> Post-Sale Expansion */}
                <polygon
                  points="378,134 458,110 458,220 378,196"
                  fill="#f0fdf4"
                  stroke="#15803d"
                  strokeWidth="1.3"
                />
                <polygon
                  points="458,110 554,84 554,246 458,220"
                  fill="#dcfce7"
                  stroke="#15803d"
                  strokeWidth="1.3"
                />
                <polygon
                  points="554,84 654,56 654,274 554,246"
                  fill="#bbf7d0"
                  stroke="#15803d"
                  strokeWidth="1.4"
                />

                {/* Top Wing Headers */}
                <text x="164" y="34" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  PRE-COMMIT · ACQUISITION &amp; CONVERSION
                </text>
                <text x="516" y="34" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  POST-COMMIT · ADOPTION &amp; EXPANSION
                </text>

                {/* Left Wing Stage Labels */}
                <text x="76" y="158" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Discovery
                </text>
                <text x="76" y="175" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  Blueprint
                </text>

                <text x="174" y="158" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Evaluate
                </text>
                <text x="174" y="175" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {forecast.validationScorePct}% Score
                </text>

                <text x="262" y="158" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#1a1a1a">
                  Validate
                </text>
                <text x="262" y="175" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#4b5563">
                  {forecast.safeguardCount} Gates
                </text>

                {/* Right Wing Stage Labels */}
                <text x="418" y="158" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  Adopt
                </text>
                <text x="418" y="175" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.compactVolume}/mo
                </text>

                <text x="506" y="158" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#166534">
                  Expand
                </text>
                <text x="506" y="175" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#15803d">
                  {pipelineMetrics.stageCount} Stages
                </text>

                <text x="604" y="154" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#14532d">
                  Advocate &amp;
                </text>
                <text x="604" y="169" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="sans-serif" fill="#14532d">
                  Compound
                </text>
                <text x="604" y="187" textAnchor="middle" fontSize="9" fontFamily="ui-monospace, monospace" fill="#14532d">
                  {pipelineMetrics.annualSavings}/yr
                </text>

                {/* Bottom Explanatory Axis */}
                <line x1="26" y1="302" x2="654" y2="302" stroke="#d1d5db" strokeWidth="1" />
                <text x="164" y="320" textAnchor="middle" fontSize="9.5" fontFamily="Georgia, serif" fill="#4b5563">
                  De-risk technical &amp; budget approval
                </text>
                <text x="340" y="320" textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#1a1a1a">
                  CONVERSION POINT
                </text>
                <text x="516" y="320" textAnchor="middle" fontSize="9.5" fontFamily="Georgia, serif" fill="#166534">
                  Recurring ROI scales with post-sale volume ({forecast.savingsPct}% savings)
                </text>
              </svg>
            )}
          </div>

          {/* Bottom Executive Guidance Strip */}
          <div className="px-4 py-3.5 border-t border-gray-200 bg-white grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <span className="block text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
                When To Use This Model
              </span>
              <p className="font-serif text-gray-700 leading-snug">
                {activeMeta.executiveUseCase}
              </p>
            </div>
            <div className="space-y-1">
              <span className="block text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500">
                Core Mechanism · {activeMeta.metricFocus}
              </span>
              <p className="font-serif text-gray-700 leading-snug">
                {activeMeta.keyMechanism}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
