import {
  AgentNode,
  DifferentialComparison,
  EvaluationReport,
  NodeType
} from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';
import { validateAllWorkflows } from './workflowValidator';

export interface StageCostAttribution {
  nodeId: string;
  stepNumber: number;
  name: string;
  type: NodeType;
  stageLabel: string;
  model: AgentNode['model'];
  modelTierLabel: string;
  costPer10kUsd: number;
  monthlyCostUsd: number;
  sharePct: number;
  toolCount: number;
  isSafeguard: boolean;
  executiveSummary: string;
}

export type ThroughputScenarioId = 'optimistic' | 'baseline' | 'stress_test';

export interface ThroughputScenarioProfile {
  id: ThroughputScenarioId;
  label: string;
  shortTag: string;
  shortMetric: string;
  summary: string;
  volumeMultiplier: number;
  costFactor: number;
  monolithicCostFactor: number;
  recursiveCostFactor: number;
  latencyFactor: number;
  reliabilityDelta: number;
  pros: string[];
  cons: string[];
}

export const THROUGHPUT_SCENARIOS: Record<ThroughputScenarioId, ThroughputScenarioProfile> = {
  optimistic: {
    id: 'optimistic',
    label: 'Optimistic',
    shortTag: '0.75x Load · High Cache',
    shortMetric: '0.75x load · 88% cache hit · <1% retries',
    summary:
      'Models steady off-peak demand where prompt caching hits 88%, router fast-path classification handles most payloads on lightweight tiers, and tool retries stay below 1%.',
    volumeMultiplier: 0.75,
    costFactor: 0.84,
    monolithicCostFactor: 0.9,
    recursiveCostFactor: 0.86,
    latencyFactor: 0.85,
    reliabilityDelta: 2,
    pros: [
      'Maximizes prompt cache hit rates (88%+), cutting blended per-10k token spend by ~16%.',
      'Keeps serverless functions within warm concurrency pools with lower P95 latency (-15%).',
      'Minimizes Human-in-the-Loop (HITL) escalation queue volume and reviewer labor overhead.'
    ],
    cons: [
      'Can under-budget cloud commitments if seasonal spikes or product launches exceed forecast.',
      'Delays reaching 250k/750k reserved throughput discount tiers due to lower monthly run volume.',
      'May mask downstream tool rate-limit bottlenecks and dead-letter queue retry amplification.'
    ]
  },
  baseline: {
    id: 'baseline',
    label: 'Baseline',
    shortTag: '1.0x Planned Load',
    shortMetric: '1.0x load · 65% cache hit · 3% retries',
    summary:
      'Models expected steady-state production traffic aligned to your monthly slider volume, typical 65% prompt cache utilization, and normal 3% transient tool retries.',
    volumeMultiplier: 1.0,
    costFactor: 1.0,
    monolithicCostFactor: 1.0,
    recursiveCostFactor: 1.0,
    latencyFactor: 1.0,
    reliabilityDelta: 0,
    pros: [
      'Provides the most balanced finance forecast for quarterly OpEx planning and CFO sign-off.',
      'Reflects realistic production cache hit ratios (65%) and standard schema validation retry rates.',
      'Aligns directly with benchmark peer cohorts for apples-to-apples competitive ROI reporting.'
    ],
    cons: [
      'Does not reserve extra budget headroom for peak holiday, end-of-quarter, or viral traffic surges.',
      'Assumes stable upstream API latency without cascading backoff loops across worker agents.',
      'Leaves limited contingency buffer if prompt lengths expand as new business rules are added.'
    ]
  },
  stress_test: {
    id: 'stress_test',
    label: 'Stress-Test',
    shortTag: '1.85x Surge · Retries',
    shortMetric: '1.85x surge · 28% cache hit · 14% retries',
    summary:
      'Simulates peak traffic surges (1.85x planned volume) with cold cache misses (28% hit rate), elevated tool retry loops (14%), and higher fallback escalations to premium tiers.',
    volumeMultiplier: 1.85,
    costFactor: 1.28,
    monolithicCostFactor: 1.42,
    recursiveCostFactor: 1.48,
    latencyFactor: 1.35,
    reliabilityDelta: -3,
    pros: [
      'Exposes worst-case monthly burn ceilings before signing cloud budgets or enterprise SLAs.',
      'Validates whether validation gates, DLQs, and circuit breakers prevent runaway token loops.',
      'Identifies earlier trigger points for 750k provisioned throughput reservations during peak surges.'
    ],
    cons: [
      'Increases projected monthly spend sharply due to 1.85x volume compounded by +28% retry overhead.',
      'Pushes end-to-end latency up ~35% as rate-limit backoffs and HITL queues absorb overflow.',
      'May appear overly conservative for routine monthly OpEx budgeting if surges are infrequent.'
    ]
  }
};

export const THROUGHPUT_SCENARIO_LIST: ThroughputScenarioProfile[] = [
  THROUGHPUT_SCENARIOS.optimistic,
  THROUGHPUT_SCENARIOS.baseline,
  THROUGHPUT_SCENARIOS.stress_test
];

export interface FinanceForecastSummary {
  scenarioId: ThroughputScenarioId;
  scenarioLabel: string;
  baseMonthlyRuns: number;
  effectiveMonthlyRuns: number;
  volumeMultiplier: number;
  monthlyRuns: number;
  annualRuns: number;
  agenticCostPer10k: number;
  monolithicCostPer10k: number;
  recursiveCostPer10k: number;
  agenticMonthlySpend: number;
  monolithicMonthlySpend: number;
  agenticAnnualSpend: number;
  monolithicAnnualSpend: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
  unitCostPer1kRuns: number;
  avgLatencySec: number;
  monolithicLatencySec: number;
  latencyReductionPct: number;
  reliabilityPct: number;
  monolithicReliabilityPct: number;
  reliabilityGainPts: number;
  validationScorePct: number;
  safeguardCount: number;
  hasValidationGate: boolean;
  hasHitlGate: boolean;
  stageBreakdown: StageCostAttribution[];
}

const MODEL_WEIGHT_PER_10K: Record<AgentNode['model'], number> = {
  'claude-3-5-haiku': 4.2,
  'claude-3-5-sonnet': 14.5,
  'claude-3-opus': 48.0,
  custom: 2.1
};

const MODEL_TIER_LABELS: Record<AgentNode['model'], string> = {
  'claude-3-5-haiku': 'Fast Tier (Haiku)',
  'claude-3-5-sonnet': 'Balanced Tier (Sonnet)',
  'claude-3-opus': 'Premium Tier (Opus)',
  custom: 'Deterministic / Cached'
};

const STAGE_PLAIN_LABELS: Record<NodeType, string> = {
  trigger: 'Intake & Auth',
  router: 'Task Routing',
  worker: 'Specialized Agent',
  validation_gate: 'Automated Guardrail',
  hitl: 'Human Approval Gate',
  synthesizer: 'Final Output Assembly',
  output: 'Delivery Endpoint'
};

const STAGE_DEFAULT_EXPLANATIONS: Record<NodeType, string> = {
  trigger: 'Validates incoming requests, credentials, and request rate quotas before compute begins.',
  router: 'Classifies request complexity to route low-risk tasks to lower-cost models.',
  worker: 'Executes domain-specific reasoning and sandboxed external data or code tools.',
  validation_gate: 'Checks accuracy, cost, or latency thresholds automatically before downstream writes.',
  hitl: 'Pauses high-risk or high-value actions for explicit human reviewer sign-off.',
  synthesizer: 'Consolidates verified outputs into structured deliverables and audit records.',
  output: 'Publishes the final approved payload to downstream systems of record.'
};

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return '$0.00';
  if (Math.abs(amount) >= 1000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(amount);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(value));
}

export function computeFinanceForecast(
  nodes: AgentNode[],
  comparison: DifferentialComparison | null,
  monthlyRuns: number,
  scenarioId: ThroughputScenarioId = 'baseline'
): FinanceForecastSummary {
  const scenario = THROUGHPUT_SCENARIOS[scenarioId] ?? THROUGHPUT_SCENARIOS.baseline;
  const baseMonthlyRuns = Math.max(1_000, monthlyRuns);
  const effectiveMonthlyRuns = Math.max(
    1_000,
    Math.round(baseMonthlyRuns * scenario.volumeMultiplier)
  );
  const annualRuns = effectiveMonthlyRuns * 12;
  const runScaleFactor = effectiveMonthlyRuns / 10_000;

  // Deterministic per-node baseline weights
  const rawNodeWeights = nodes.map((node) => {
    const baseModelCost = MODEL_WEIGHT_PER_10K[node.model] ?? 8.0;
    const toolOverhead = (node.tools?.length || 0) * 1.65;
    const stageMultiplier =
      node.type === 'trigger'
        ? 0.35
        : node.type === 'validation_gate'
          ? 0.45
          : node.type === 'hitl'
            ? 0.25
            : 1.0;
    return Math.max(0.5, Number(((baseModelCost + toolOverhead) * stageMultiplier).toFixed(2)));
  });

  const rawTotalPer10k = rawNodeWeights.reduce((sum, w) => sum + w, 0);

  // Anchor to DifferentialComparison when available so every tab displays unified economics
  const baseAgenticCostPer10k =
    comparison?.routerWorker?.cost != null
      ? Number(comparison.routerWorker.cost)
      : Number(Math.max(0, rawTotalPer10k).toFixed(2));

  const baseMonolithicCostPer10k =
    comparison?.monolithic?.cost != null
      ? Number(comparison.monolithic.cost)
      : Number(Math.max(baseAgenticCostPer10k * 1.95, 45).toFixed(2));

  const baseRecursiveCostPer10k =
    comparison?.autonomousAgent?.cost != null
      ? Number(comparison.autonomousAgent.cost)
      : Number((baseAgenticCostPer10k * 2.65).toFixed(2));

  const agenticCostPer10k = Number((baseAgenticCostPer10k * scenario.costFactor).toFixed(2));
  const monolithicCostPer10k = Number(
    (baseMonolithicCostPer10k * scenario.monolithicCostFactor).toFixed(2)
  );
  const recursiveCostPer10k = Number(
    (baseRecursiveCostPer10k * scenario.recursiveCostFactor).toFixed(2)
  );

  const agenticMonthlySpend = agenticCostPer10k * runScaleFactor;
  const monolithicMonthlySpend = monolithicCostPer10k * runScaleFactor;
  const agenticAnnualSpend = agenticMonthlySpend * 12;
  const monolithicAnnualSpend = monolithicMonthlySpend * 12;

  const monthlySavingsUsd = monolithicMonthlySpend - agenticMonthlySpend;
  const annualSavingsUsd = monolithicAnnualSpend - agenticAnnualSpend;
  const savingsPct =
    monolithicMonthlySpend > 0
      ? Math.round((monthlySavingsUsd / monolithicMonthlySpend) * 100)
      : 0;

  const unitCostPer1kRuns = agenticCostPer10k / 10;

  const baseAvgLatencySec =
    comparison?.routerWorker?.latency != null
      ? Number(comparison.routerWorker.latency)
      : Number((nodes.length * 0.65).toFixed(1));

  const baseMonolithicLatencySec =
    comparison?.monolithic?.latency != null
      ? Number(comparison.monolithic.latency)
      : Number(Math.max(baseAvgLatencySec * 1.8, 5.4).toFixed(1));

  const avgLatencySec = Number((baseAvgLatencySec * scenario.latencyFactor).toFixed(1));
  const monolithicLatencySec = Number(
    (
      baseMonolithicLatencySec *
      (scenarioId === 'stress_test' ? 1.48 : scenario.latencyFactor)
    ).toFixed(1)
  );

  const latencyReductionPct =
    monolithicLatencySec > 0
      ? Math.round(((monolithicLatencySec - avgLatencySec) / monolithicLatencySec) * 100)
      : 0;

  const baseReliabilityPct =
    comparison?.routerWorker?.reliability != null
      ? Number(comparison.routerWorker.reliability)
      : 94;

  const baseMonolithicReliabilityPct =
    comparison?.monolithic?.reliability != null
      ? Number(comparison.monolithic.reliability)
      : 72;

  const reliabilityPct = Math.min(
    99.5,
    Math.max(55, Number((baseReliabilityPct + scenario.reliabilityDelta).toFixed(1)))
  );
  const monolithicReliabilityPct = Math.min(
    98,
    Math.max(
      45,
      Number(
        (
          baseMonolithicReliabilityPct +
          (scenarioId === 'stress_test' ? -6 : scenario.reliabilityDelta)
        ).toFixed(1)
      )
    )
  );

  const reliabilityGainPts = Math.round(reliabilityPct - monolithicReliabilityPct);

  const validationReport = validateAllWorkflows(nodes);
  const hasValidationGate = nodes.some((n) => n.type === 'validation_gate');
  const hasHitlGate = nodes.some((n) => n.type === 'hitl');
  const safeguardCount = nodes.filter(
    (n) => n.type === 'validation_gate' || n.type === 'hitl'
  ).length;

  const stageBreakdown: StageCostAttribution[] = nodes.map((node, index) => {
    const share = rawTotalPer10k > 0 ? rawNodeWeights[index] / rawTotalPer10k : 0;
    const attributedPer10k = agenticCostPer10k * share;
    const stageMonthlyCost = attributedPer10k * runScaleFactor;
    return {
      nodeId: node.id,
      stepNumber: index + 1,
      name: node.name || `Stage ${index + 1}`,
      type: node.type,
      stageLabel: STAGE_PLAIN_LABELS[node.type] ?? node.type,
      model: node.model,
      modelTierLabel: MODEL_TIER_LABELS[node.model] ?? node.model,
      costPer10kUsd: attributedPer10k,
      monthlyCostUsd: stageMonthlyCost,
      sharePct: Math.round(share * 100),
      toolCount: node.tools?.length || 0,
      isSafeguard: node.type === 'validation_gate' || node.type === 'hitl',
      executiveSummary:
        node.description && node.description !== 'Configure standard functional responsibilities.'
          ? node.description
          : STAGE_DEFAULT_EXPLANATIONS[node.type]
    };
  });

  return {
    scenarioId: scenario.id,
    scenarioLabel: scenario.label,
    baseMonthlyRuns,
    effectiveMonthlyRuns,
    volumeMultiplier: scenario.volumeMultiplier,
    monthlyRuns: effectiveMonthlyRuns,
    annualRuns,
    agenticCostPer10k,
    monolithicCostPer10k,
    recursiveCostPer10k,
    agenticMonthlySpend,
    monolithicMonthlySpend,
    agenticAnnualSpend,
    monolithicAnnualSpend,
    monthlySavingsUsd,
    annualSavingsUsd,
    savingsPct,
    unitCostPer1kRuns,
    avgLatencySec,
    monolithicLatencySec,
    latencyReductionPct,
    reliabilityPct,
    monolithicReliabilityPct,
    reliabilityGainPts,
    validationScorePct: validationReport.score,
    safeguardCount,
    hasValidationGate,
    hasHitlGate,
    stageBreakdown
  };
}

export interface ScalingThreshold {
  volume: number;
  shortLabel: string;
  title: string;
  tierLabel: string;
  impactLabel: string;
  description: string;
}

export interface VolumeSensitivityPoint {
  volume: number;
  effectiveVolume: number;
  volumeLabel: string;
  agenticMonthlyCost: number;
  monolithicMonthlyCost: number;
  recursiveMonthlyCost: number;
  monthlySavings: number;
  effectiveUnitPer1k: number;
  activeTierLabel: string;
  isCurrentSelection: boolean;
}

export const SCALING_THRESHOLDS: ScalingThreshold[] = [
  {
    volume: 250_000,
    shortLabel: '250k',
    title: 'Prompt Cache & Concurrency Break-Even',
    tierLabel: 'Prompt Cache Tier',
    impactLabel: '~10% lower marginal token cost',
    description:
      'System prompts and router schemas remain continuously warm in cache, lowering per-run LLM token cost while serverless concurrency stabilizes.'
  },
  {
    volume: 750_000,
    shortLabel: '750k',
    title: 'Provisioned Throughput Threshold',
    tierLabel: 'Reserved Throughput Tier',
    impactLabel: '~20% blended compute discount',
    description:
      'Committed model throughput reservations beat on-demand per-token billing and eliminate rate-limit throttling bursts.'
  },
  {
    volume: 1_500_000,
    shortLabel: '1.5M',
    title: 'Multi-Region Enterprise Scale',
    tierLabel: 'Multi-Region Dedicated Tier',
    impactLabel: 'Dedicated VPC + active-active failover',
    description:
      'High-volume enterprise traffic warrants multi-region failover, dedicated VPC private links, and automated regional budget circuit breakers.'
  }
];

export function formatCompactVolume(volume: number): string {
  if (volume >= 1_000_000) {
    const m = volume / 1_000_000;
    return Number.isInteger(m) ? `${m}M` : `${m.toFixed(2).replace(/0$/, '')}M`;
  }
  return `${Math.round(volume / 1_000)}k`;
}

export function evaluateAgenticTieredMonthlyCost(
  volume: number,
  baseCostPer10k: number
): { monthlyCost: number; tierLabel: string } {
  // Progressive tiered marginal pricing reflecting real cloud scaling economics:
  // 0 – 250k: 1.00x on-demand rate
  // 250k – 750k: 0.90x prompt caching efficiency
  // 750k – 1.5M: 0.80x provisioned throughput commitment
  // > 1.5M: 0.78x volume commitment + modest multi-region dedicated infra step
  const tier1 = Math.min(volume, 250_000);
  const tier2 = Math.max(0, Math.min(volume, 750_000) - 250_000);
  const tier3 = Math.max(0, Math.min(volume, 1_500_000) - 750_000);
  const tier4 = Math.max(0, volume - 1_500_000);

  const unitPerRun = baseCostPer10k / 10_000;
  let monthlyCost =
    tier1 * unitPerRun * 1.0 +
    tier2 * unitPerRun * 0.9 +
    tier3 * unitPerRun * 0.8 +
    tier4 * unitPerRun * 0.78;

  // Multi-region active-active failover overhead step above 1.5M runs/mo
  if (volume >= 1_500_000 && baseCostPer10k > 0) {
    monthlyCost += Math.max(250, baseCostPer10k * 12);
  }

  const tierLabel =
    volume >= 1_500_000
      ? 'Multi-Region Dedicated Tier'
      : volume >= 750_000
        ? 'Reserved Throughput Tier'
        : volume >= 250_000
          ? 'Prompt Cache Tier'
          : 'On-Demand Serverless';

  return {
    monthlyCost: Number(monthlyCost.toFixed(2)),
    tierLabel
  };
}

export function computeVolumeSensitivitySeries(
  forecast: FinanceForecastSummary
): {
  points: VolumeSensitivityPoint[];
  activePoint: VolumeSensitivityPoint;
} {
  const baseCheckpoints = [
    10_000,
    50_000,
    100_000,
    200_000,
    250_000,
    400_000,
    500_000,
    750_000,
    1_000_000,
    1_250_000,
    1_500_000,
    1_750_000,
    2_000_000
  ];

  const volumeSet = new Set<number>(baseCheckpoints);
  volumeSet.add(forecast.baseMonthlyRuns);
  const sortedVolumes = Array.from(volumeSet).sort((a, b) => a - b);

  const points: VolumeSensitivityPoint[] = sortedVolumes.map((volume) => {
    const effectiveVolume = Math.max(1_000, Math.round(volume * forecast.volumeMultiplier));
    const scale = effectiveVolume / 10_000;
    const { monthlyCost: agenticMonthlyCost, tierLabel } =
      evaluateAgenticTieredMonthlyCost(effectiveVolume, forecast.agenticCostPer10k);
    const monolithicMonthlyCost = Number((forecast.monolithicCostPer10k * scale).toFixed(2));
    const recursiveMonthlyCost = Number((forecast.recursiveCostPer10k * scale).toFixed(2));
    const monthlySavings = Number((monolithicMonthlyCost - agenticMonthlyCost).toFixed(2));
    const effectiveUnitPer1k =
      effectiveVolume > 0
        ? Number(((agenticMonthlyCost / effectiveVolume) * 1_000).toFixed(2))
        : 0;

    return {
      volume,
      effectiveVolume,
      volumeLabel: formatCompactVolume(volume),
      agenticMonthlyCost,
      monolithicMonthlyCost,
      recursiveMonthlyCost,
      monthlySavings,
      effectiveUnitPer1k,
      activeTierLabel: tierLabel,
      isCurrentSelection: volume === forecast.baseMonthlyRuns
    };
  });

  const activePoint =
    points.find((p) => p.volume === forecast.baseMonthlyRuns) ?? points[0];

  return { points, activePoint };
}

export type IndustryCohortId = 'auto' | 'logistics' | 'fintech' | 'cx' | 'devops';

export interface CompetitiveBenchmarkRow {
  id: string;
  label: string;
  cohortPeriod: string;
  summary: string;
  isCurrentArchitecture?: boolean;
  costPer10kUsd: number;
  monthlyCostUsd: number;
  annualCostUsd: number;
  monthlyVarianceUsd: number;
  variancePct: number;
  avgLatencySec: number;
  reliabilityPct: number;
}

export interface CompetitiveRoiAnalysis {
  resolvedCohortId: Exclude<IndustryCohortId, 'auto'>;
  resolvedCohortLabel: string;
  peerMedianMonthlyUsd: number;
  monthlySavingsVsPeerMedian: number;
  savingsPctVsPeerMedian: number;
  roiPositionLabel: string;
  rows: CompetitiveBenchmarkRow[];
}

export const INDUSTRY_COHORT_OPTIONS: { id: IndustryCohortId; label: string }[] = [
  { id: 'auto', label: 'Auto-Matched Domain Cohort' },
  { id: 'logistics', label: 'Logistics & Carrier Distribution' },
  { id: 'fintech', label: 'FinTech & Automated Reconciliation' },
  { id: 'cx', label: 'Enterprise Support & CX Triage' },
  { id: 'devops', label: 'DevOps & Autonomous Engineering' }
];

const COHORT_PROFILES: Record<
  Exclude<IndustryCohortId, 'auto'>,
  {
    label: string;
    peerMedianCostPer10k: number;
    peerMedianLatencySec: number;
    peerMedianReliabilityPct: number;
    rpaLegacyCostPer10k: number;
    rpaLegacyLatencySec: number;
    rpaLegacyReliabilityPct: number;
    topQuartileCostPer10k: number;
    topQuartileLatencySec: number;
    topQuartileReliabilityPct: number;
  }
> = {
  logistics: {
    label: 'Logistics & Carrier Distribution',
    peerMedianCostPer10k: 58.5,
    peerMedianLatencySec: 4.8,
    peerMedianReliabilityPct: 91,
    rpaLegacyCostPer10k: 132.0,
    rpaLegacyLatencySec: 16.5,
    rpaLegacyReliabilityPct: 79,
    topQuartileCostPer10k: 34.0,
    topQuartileLatencySec: 2.9,
    topQuartileReliabilityPct: 96
  },
  fintech: {
    label: 'FinTech & Automated Reconciliation',
    peerMedianCostPer10k: 64.0,
    peerMedianLatencySec: 5.4,
    peerMedianReliabilityPct: 92,
    rpaLegacyCostPer10k: 148.0,
    rpaLegacyLatencySec: 18.2,
    rpaLegacyReliabilityPct: 81,
    topQuartileCostPer10k: 38.5,
    topQuartileLatencySec: 3.1,
    topQuartileReliabilityPct: 97
  },
  cx: {
    label: 'Enterprise Support & CX Triage',
    peerMedianCostPer10k: 41.0,
    peerMedianLatencySec: 3.6,
    peerMedianReliabilityPct: 89,
    rpaLegacyCostPer10k: 98.0,
    rpaLegacyLatencySec: 12.0,
    rpaLegacyReliabilityPct: 76,
    topQuartileCostPer10k: 21.5,
    topQuartileLatencySec: 1.9,
    topQuartileReliabilityPct: 94
  },
  devops: {
    label: 'DevOps & Autonomous Engineering',
    peerMedianCostPer10k: 78.0,
    peerMedianLatencySec: 6.9,
    peerMedianReliabilityPct: 90,
    rpaLegacyCostPer10k: 165.0,
    rpaLegacyLatencySec: 21.0,
    rpaLegacyReliabilityPct: 78,
    topQuartileCostPer10k: 46.0,
    topQuartileLatencySec: 4.1,
    topQuartileReliabilityPct: 95
  }
};

export function detectIndustryCohort(nodes: AgentNode[]): Exclude<IndustryCohortId, 'auto'> {
  const text = nodes
    .map((n) => `${n.name} ${n.description}`)
    .join(' ')
    .toLowerCase();

  if (
    text.includes('parcel') ||
    text.includes('hub') ||
    text.includes('warehouse') ||
    text.includes('distribution') ||
    text.includes('customs') ||
    text.includes('waybill') ||
    text.includes('courier') ||
    text.includes('last-mile')
  ) {
    return 'logistics';
  }
  if (
    text.includes('zendesk') ||
    text.includes('ticket') ||
    text.includes('support') ||
    text.includes('customer')
  ) {
    return 'cx';
  }
  if (
    text.includes('github') ||
    text.includes('openhands') ||
    text.includes('codeact') ||
    text.includes('pull_request') ||
    text.includes('maintainer') ||
    text.includes('diff') ||
    text.includes('cve') ||
    text.includes('pr ')
  ) {
    return 'devops';
  }
  return 'fintech';
}

export function computeCompetitiveRoiBenchmarks(
  nodes: AgentNode[],
  forecast: FinanceForecastSummary,
  selectedCohort: IndustryCohortId = 'auto'
): CompetitiveRoiAnalysis {
  const resolvedCohortId =
    selectedCohort === 'auto' ? detectIndustryCohort(nodes) : selectedCohort;
  const cohort = COHORT_PROFILES[resolvedCohortId];

  const scale = forecast.effectiveMonthlyRuns / 10_000;
  const { monthlyCost: activeTieredMonthly, tierLabel } =
    evaluateAgenticTieredMonthlyCost(forecast.effectiveMonthlyRuns, forecast.agenticCostPer10k);
  const activeEffectivePer10k =
    scale > 0 ? Number((activeTieredMonthly / scale).toFixed(2)) : forecast.agenticCostPer10k;

  const buildRow = (params: {
    id: string;
    label: string;
    cohortPeriod: string;
    summary: string;
    costPer10kUsd: number;
    avgLatencySec: number;
    reliabilityPct: number;
    isCurrentArchitecture?: boolean;
    overrideMonthlyCost?: number;
  }): CompetitiveBenchmarkRow => {
    const monthlyCostUsd =
      params.overrideMonthlyCost != null
        ? params.overrideMonthlyCost
        : Number((params.costPer10kUsd * scale).toFixed(2));
    const annualCostUsd = Number((monthlyCostUsd * 12).toFixed(2));
    const monthlyVarianceUsd = params.isCurrentArchitecture
      ? 0
      : Number((monthlyCostUsd - activeTieredMonthly).toFixed(2));
    const variancePct =
      params.isCurrentArchitecture || monthlyCostUsd <= 0
        ? 0
        : Math.round(((monthlyCostUsd - activeTieredMonthly) / monthlyCostUsd) * 100);

    return {
      id: params.id,
      label: params.label,
      cohortPeriod: params.cohortPeriod,
      summary: params.summary,
      isCurrentArchitecture: params.isCurrentArchitecture,
      costPer10kUsd: Number(params.costPer10kUsd.toFixed(2)),
      monthlyCostUsd,
      annualCostUsd,
      monthlyVarianceUsd,
      variancePct,
      avgLatencySec: params.avgLatencySec,
      reliabilityPct: params.reliabilityPct
    };
  };

  const activeRow = buildRow({
    id: 'current-architecture',
    label: 'Your Active Architecture',
    cohortPeriod: `${forecast.scenarioLabel} · ${tierLabel}`,
    summary: `${nodes.length}-stage multi-agent pipeline with ${forecast.safeguardCount} active governance safeguard${forecast.safeguardCount === 1 ? '' : 's'}.`,
    costPer10kUsd: activeEffectivePer10k,
    overrideMonthlyCost: activeTieredMonthly,
    avgLatencySec: forecast.avgLatencySec,
    reliabilityPct: forecast.reliabilityPct,
    isCurrentArchitecture: true
  });

  const topQuartileRow = buildRow({
    id: 'industry-top-quartile',
    label: `${cohort.label} — Top-Quartile Multi-Agent`,
    cohortPeriod: '2025–2026 Industry Leaders',
    summary: 'Heavily cached Haiku/Sonnet router-worker systems with deterministic guardrails.',
    costPer10kUsd: cohort.topQuartileCostPer10k,
    avgLatencySec: cohort.topQuartileLatencySec,
    reliabilityPct: cohort.topQuartileReliabilityPct
  });

  const peerMedianRow = buildRow({
    id: 'industry-peer-median',
    label: `${cohort.label} — Multi-Agent Peer Median`,
    cohortPeriod: '2025–2026 Production Cohort',
    summary: 'Typical multi-agent enterprise deployment prior to model-tier right-sizing.',
    costPer10kUsd: cohort.peerMedianCostPer10k,
    avgLatencySec: cohort.peerMedianLatencySec,
    reliabilityPct: cohort.peerMedianReliabilityPct
  });

  const monolithicRow = buildRow({
    id: 'monolithic-wrapper',
    label: 'Monolithic Single-Prompt Wrapper',
    cohortPeriod: '2024–2025 Baseline Cohort',
    summary: 'Single unrouted flagship model prompt handling intake, reasoning, and tool calls.',
    costPer10kUsd: forecast.monolithicCostPer10k,
    avgLatencySec: forecast.monolithicLatencySec,
    reliabilityPct: forecast.monolithicReliabilityPct
  });

  const legacyRpaRow = buildRow({
    id: 'legacy-rpa-manual',
    label: 'Legacy RPA + Manual Exception Desk',
    cohortPeriod: '2022–2024 Historical Benchmark',
    summary: 'Rule-based scripts paired with human exception queues and manual reconciliation.',
    costPer10kUsd: cohort.rpaLegacyCostPer10k,
    avgLatencySec: cohort.rpaLegacyLatencySec,
    reliabilityPct: cohort.rpaLegacyReliabilityPct
  });

  const monthlySavingsVsPeerMedian = Number(
    (peerMedianRow.monthlyCostUsd - activeTieredMonthly).toFixed(2)
  );
  const savingsPctVsPeerMedian =
    peerMedianRow.monthlyCostUsd > 0
      ? Math.round((monthlySavingsVsPeerMedian / peerMedianRow.monthlyCostUsd) * 100)
      : 0;

  const roiPositionLabel =
    activeTieredMonthly <= topQuartileRow.monthlyCostUsd
      ? 'Top-Quartile Cost Efficiency'
      : activeTieredMonthly <= peerMedianRow.monthlyCostUsd
        ? 'Outperforms Industry Median'
        : 'Above Peer Median (Optimize Model Tiers)';

  return {
    resolvedCohortId,
    resolvedCohortLabel: cohort.label,
    peerMedianMonthlyUsd: peerMedianRow.monthlyCostUsd,
    monthlySavingsVsPeerMedian,
    savingsPctVsPeerMedian,
    roiPositionLabel,
    rows: [activeRow, topQuartileRow, peerMedianRow, monolithicRow, legacyRpaRow]
  };
}

export type RoiProjectionHorizon = 12 | 24 | 36;
export type RoiBaselineBenchmark = 'monolithic' | 'peer_median' | 'legacy_rpa';

export interface LongTermRoiPoint {
  month: number;
  monthLabel: string;
  plannedRuns: number;
  effectiveRuns: number;
  activeTierLabel: string;
  monthlyAgenticCost: number;
  monthlyBaselineCost: number;
  monthlyReworkSavings: number;
  monthlyNetBenefit: number;
  cumulativeAgenticInvestment: number;
  cumulativeGrossSavings: number;
  cumulativeNetRoiUsd: number;
  roiPct: number;
}

export interface LongTermRoiProjection {
  horizonMonths: RoiProjectionHorizon;
  baselineId: RoiBaselineBenchmark;
  baselineLabel: string;
  monthlyGrowthRatePct: number;
  implementationCostUsd: number;
  architectureEfficiencyScore: number;
  costEfficiencyPct: number;
  reliabilityAdvantagePts: number;
  horizonNetRoiUsd: number;
  horizonGrossSavingsUsd: number;
  horizonAgenticTotalSpendUsd: number;
  horizonRoiPct: number;
  paybackMonth: number | null;
  breakEvenPoint: LongTermRoiPoint | null;
  endingMonthlyRuns: number;
  points: LongTermRoiPoint[];
}

export function computeLongTermRoiProjection(params: {
  nodes: AgentNode[];
  forecast: FinanceForecastSummary;
  horizonMonths?: RoiProjectionHorizon;
  baselineId?: RoiBaselineBenchmark;
  monthlyGrowthRatePct?: number;
  selectedCohort?: IndustryCohortId;
}): LongTermRoiProjection {
  const {
    nodes,
    forecast,
    horizonMonths = 36,
    baselineId = 'monolithic',
    monthlyGrowthRatePct = 3,
    selectedCohort = 'auto'
  } = params;

  const resolvedCohortId =
    selectedCohort === 'auto' ? detectIndustryCohort(nodes) : selectedCohort;
  const cohort = COHORT_PROFILES[resolvedCohortId];

  const totalTools = nodes.reduce((sum, n) => sum + (n.tools?.length || 0), 0);
  const implementationCostUsd =
    nodes.length === 0
      ? 0
      : Math.round(
          6_500 +
            nodes.length * 1_850 +
            totalTools * 750 +
            forecast.safeguardCount * 1_200
        );

  const baselineConfig =
    baselineId === 'peer_median'
      ? {
          label: `${cohort.label} Peer Median`,
          costPer10k: cohort.peerMedianCostPer10k,
          reliabilityPct: cohort.peerMedianReliabilityPct
        }
      : baselineId === 'legacy_rpa'
        ? {
            label: 'Legacy RPA + Manual Exception Desk',
            costPer10k: cohort.rpaLegacyCostPer10k,
            reliabilityPct: cohort.rpaLegacyReliabilityPct
          }
        : {
            label: 'Monolithic Single-Prompt Baseline',
            costPer10k: forecast.monolithicCostPer10k,
            reliabilityPct: forecast.monolithicReliabilityPct
          };

  const monthlyGrowthRate = Math.max(0, monthlyGrowthRatePct) / 100;
  const reliabilityAdvantagePts = Number(
    (forecast.reliabilityPct - baselineConfig.reliabilityPct).toFixed(1)
  );
  const preventedFailureRatio = Math.max(0, reliabilityAdvantagePts / 100);

  // Architecture efficiency index (0–100) derived from cost delta, reliability, latency, and validation readiness
  const costAdvantagePct =
    baselineConfig.costPer10k > 0
      ? ((baselineConfig.costPer10k - forecast.agenticCostPer10k) /
          baselineConfig.costPer10k) *
        100
      : 0;
  const normalizedCostScore = Math.max(15, Math.min(100, 50 + costAdvantagePct * 0.7));
  const normalizedLatencyScore = Math.max(
    20,
    Math.min(100, 55 + forecast.latencyReductionPct * 0.6)
  );
  const architectureEfficiencyScore =
    nodes.length === 0
      ? 0
      : Math.round(
          normalizedCostScore * 0.42 +
            forecast.reliabilityPct * 0.25 +
            forecast.validationScorePct * 0.2 +
            normalizedLatencyScore * 0.13
        );

  const points: LongTermRoiPoint[] = [
    {
      month: 0,
      monthLabel: 'M0',
      plannedRuns: forecast.baseMonthlyRuns,
      effectiveRuns: forecast.effectiveMonthlyRuns,
      activeTierLabel: 'Initial Rollout',
      monthlyAgenticCost: 0,
      monthlyBaselineCost: 0,
      monthlyReworkSavings: 0,
      monthlyNetBenefit: -implementationCostUsd,
      cumulativeAgenticInvestment: implementationCostUsd,
      cumulativeGrossSavings: 0,
      cumulativeNetRoiUsd: -implementationCostUsd,
      roiPct: implementationCostUsd > 0 ? -100 : 0
    }
  ];

  let cumulativeOpEx = 0;
  let cumulativeGrossSavings = 0;
  let paybackMonth: number | null = null;
  let breakEvenPoint: LongTermRoiPoint | null = null;

  for (let month = 1; month <= horizonMonths; month++) {
    const growthFactor = Math.pow(1 + monthlyGrowthRate, month - 1);
    const plannedRuns = Math.round(forecast.baseMonthlyRuns * growthFactor);
    const effectiveRuns = Math.max(1_000, Math.round(plannedRuns * forecast.volumeMultiplier));
    const scale = effectiveRuns / 10_000;

    // Prompt caching & router tuning compound up to 12% unit-cost efficiency over 24 months
    const maturityEfficiencyMultiplier = Math.max(0.88, 1 - (month - 1) * 0.005);
    const adjustedAgenticPer10k = forecast.agenticCostPer10k * maturityEfficiencyMultiplier;

    const { monthlyCost: monthlyAgenticCost, tierLabel } =
      evaluateAgenticTieredMonthlyCost(effectiveRuns, adjustedAgenticPer10k);
    const monthlyBaselineCost = Number((baselineConfig.costPer10k * scale).toFixed(2));

    // Operational rework avoided by higher reliability & automated validation gates ($0.015 blended exception cost)
    const monthlyReworkSavings = Number(
      (effectiveRuns * preventedFailureRatio * 0.015).toFixed(2)
    );

    const monthlyNetBenefit = Number(
      (monthlyBaselineCost - monthlyAgenticCost + monthlyReworkSavings).toFixed(2)
    );

    const prevNetRoi = cumulativeGrossSavings - implementationCostUsd;
    cumulativeOpEx += monthlyAgenticCost;
    cumulativeGrossSavings += monthlyNetBenefit;

    const cumulativeAgenticInvestment = Number(
      (implementationCostUsd + cumulativeOpEx).toFixed(2)
    );
    const cumulativeNetRoiUsd = Number(
      (cumulativeGrossSavings - implementationCostUsd).toFixed(2)
    );
    const roiPct =
      cumulativeAgenticInvestment > 0
        ? Math.round((cumulativeNetRoiUsd / cumulativeAgenticInvestment) * 100)
        : 0;

    const point: LongTermRoiPoint = {
      month,
      monthLabel: `M${month}`,
      plannedRuns,
      effectiveRuns,
      activeTierLabel: tierLabel,
      monthlyAgenticCost,
      monthlyBaselineCost,
      monthlyReworkSavings,
      monthlyNetBenefit,
      cumulativeAgenticInvestment,
      cumulativeGrossSavings: Number(cumulativeGrossSavings.toFixed(2)),
      cumulativeNetRoiUsd,
      roiPct
    };

    if (paybackMonth === null && cumulativeNetRoiUsd >= 0) {
      const monthlyDelta = cumulativeNetRoiUsd - prevNetRoi;
      const fractionalOffset =
        monthlyDelta > 0 ? Math.max(0, Math.min(1, -prevNetRoi / monthlyDelta)) : 0;
      paybackMonth = Number((month - 1 + fractionalOffset).toFixed(1));
      breakEvenPoint = point;
    }

    points.push(point);
  }

  const finalPoint = points[points.length - 1];

  return {
    horizonMonths,
    baselineId,
    baselineLabel: baselineConfig.label,
    monthlyGrowthRatePct,
    implementationCostUsd,
    architectureEfficiencyScore,
    costEfficiencyPct: Math.round(costAdvantagePct),
    reliabilityAdvantagePts,
    horizonNetRoiUsd: finalPoint?.cumulativeNetRoiUsd ?? 0,
    horizonGrossSavingsUsd: finalPoint?.cumulativeGrossSavings ?? 0,
    horizonAgenticTotalSpendUsd: finalPoint?.cumulativeAgenticInvestment ?? 0,
    horizonRoiPct: finalPoint?.roiPct ?? 0,
    paybackMonth,
    breakEvenPoint,
    endingMonthlyRuns: finalPoint?.effectiveRuns ?? forecast.effectiveMonthlyRuns,
    points
  };
}

export function buildExecutiveBriefMarkdown(params: {
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
  forecast: FinanceForecastSummary;
  evaluation: EvaluationReport | null;
  comparison: DifferentialComparison | null;
  selectedCohort?: IndustryCohortId;
  pitchAnswers: {
    coreProblemText: string;
    architectureText: string;
    safetyText: string;
    scalingText: string;
  } | null;
}): string {
  const {
    nodes,
    cloudProvider,
    forecast,
    evaluation,
    comparison,
    selectedCohort = 'auto',
    pitchAnswers
  } = params;
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const scenario = THROUGHPUT_SCENARIOS[forecast.scenarioId] ?? THROUGHPUT_SCENARIOS.baseline;
  const dateStr = new Date().toISOString().split('T')[0];
  const competitiveRoi = computeCompetitiveRoiBenchmarks(nodes, forecast, selectedCohort);
  const longTermRoi = computeLongTermRoiProjection({
    nodes,
    forecast,
    horizonMonths: 36,
    baselineId: 'monolithic',
    monthlyGrowthRatePct: 3,
    selectedCohort
  });

  const stageRows = forecast.stageBreakdown
    .map(
      (s) =>
        `| ${s.stepNumber} | ${s.name} | ${s.stageLabel} | ${s.modelTierLabel} | ${formatCurrency(s.monthlyCostUsd)} | ${s.sharePct}% |`
    )
    .join('\n');

  const benchmarkRows = competitiveRoi.rows
    .map((r) => {
      const varianceText = r.isCurrentArchitecture
        ? 'Active Baseline'
        : r.monthlyVarianceUsd >= 0
          ? `Saves ${formatCurrency(r.monthlyVarianceUsd)}/mo (${r.variancePct}%)`
          : `+${formatCurrency(Math.abs(r.monthlyVarianceUsd))}/mo above`;
      return `| ${r.label} | ${formatCurrency(r.costPer10kUsd)} | ${formatCurrency(r.monthlyCostUsd)} | ${varianceText} | ${r.avgLatencySec}s / ${r.reliabilityPct}% |`;
    })
    .join('\n');

  const evaluationSection = evaluation
    ? `## 5. Accelerator Eligibility & Executive Assessment

- **Overall Readiness Score:** ${evaluation.overallScore}% (Target threshold: >= 75%)
- **Verdict:** ${evaluation.eligibilityVerdict}
- **Autonomy:** ${evaluation.feedback.autonomy.score}% — ${evaluation.feedback.autonomy.text}
- **Tool Execution Loop:** ${evaluation.feedback.toolUse.score}% — ${evaluation.feedback.toolUse.text}
- **Differential Architecture:** ${evaluation.feedback.architecture.score}% — ${evaluation.feedback.architecture.text}
- **Business Viability:** ${evaluation.feedback.businessValue.score}% — ${evaluation.feedback.businessValue.text}

### Priority Executive Recommendations
${evaluation.recommendations.map((rec) => `- ${rec}`).join('\n')}`
    : `## 5. Accelerator Eligibility & Executive Assessment

- Run **Evaluate Architecture** in the workspace to populate the live eligibility scorecard.`;

  const pitchSection = pitchAnswers
    ? `## 6. Business Case & Application Narratives

### Core Business Problem & Traction
${pitchAnswers.coreProblemText}

### Multi-Agent Architecture Differentiator
${pitchAnswers.architectureText}

### Governance, Sandboxing & Human-in-the-Loop Controls
${pitchAnswers.safetyText}

### Production Scale-Out Plan
${pitchAnswers.scalingText}`
    : '';

  return `# Executive Business & Finance Brief — Agentic AI Pipeline

- **Prepared On:** ${dateStr}
- **Target Cloud Infrastructure:** ${provider.name} (${provider.serverlessCompute} · ${provider.orchestratorService} · ${provider.llmService})
- **Throughput Scenario:** ${scenario.label} (${scenario.shortMetric})
- **Monthly Volume:** Planned ${formatNumber(forecast.baseMonthlyRuns)} runs/mo → Effective ${formatNumber(forecast.effectiveMonthlyRuns)} runs/mo (${forecast.volumeMultiplier}x)
- **Active Pipeline Footprint:** ${nodes.length} stages (${forecast.safeguardCount} active governance safeguard${forecast.safeguardCount === 1 ? '' : 's'})
- **Workflow Readiness Score:** ${forecast.validationScorePct}%

---

## 1. Monthly & Annual Budget Forecast — ${scenario.label} Scenario (${formatNumber(forecast.effectiveMonthlyRuns)} Effective Runs / Month)

> **Scenario Modeling Note:** ${scenario.summary}

### Scenario Trade-Offs (Pros & Cons)
- **Pros:**
${scenario.pros.map((pro) => `  - ${pro}`).join('\n')}
- **Cons:**
${scenario.cons.map((con) => `  - ${con}`).join('\n')}

| Financial & Operational Metric | Monolithic Baseline | Agentic Architecture | Net Advantage |
| :--- | ---: | ---: | ---: |
| **Unit Cost per 10k Runs** | ${formatCurrency(forecast.monolithicCostPer10k)} | ${formatCurrency(forecast.agenticCostPer10k)} | ${forecast.savingsPct >= 0 ? `${forecast.savingsPct}% lower` : `${Math.abs(forecast.savingsPct)}% higher`} |
| **Projected Monthly Spend** | ${formatCurrency(forecast.monolithicMonthlySpend)} | ${formatCurrency(forecast.agenticMonthlySpend)} | ${forecast.monthlySavingsUsd >= 0 ? `Save ${formatCurrency(forecast.monthlySavingsUsd)}/mo` : `+${formatCurrency(Math.abs(forecast.monthlySavingsUsd))}/mo`} |
| **Projected Annual Spend (${formatNumber(forecast.annualRuns)} runs)** | ${formatCurrency(forecast.monolithicAnnualSpend)} | ${formatCurrency(forecast.agenticAnnualSpend)} | ${forecast.annualSavingsUsd >= 0 ? `Save ${formatCurrency(forecast.annualSavingsUsd)}/yr` : `+${formatCurrency(Math.abs(forecast.annualSavingsUsd))}/yr`} |
| **Average End-to-End Latency** | ${forecast.monolithicLatencySec}s | ${forecast.avgLatencySec}s | ${forecast.latencyReductionPct >= 0 ? `${forecast.latencyReductionPct}% faster` : `${Math.abs(forecast.latencyReductionPct)}% slower`} |
| **Execution Reliability** | ${forecast.monolithicReliabilityPct}% | ${forecast.reliabilityPct}% | +${forecast.reliabilityGainPts} pts |

${comparison?.analysisText ? `> **Benchmark Takeaway:** ${comparison.analysisText}` : ''}

---

## 1B. 36-Month Long-Term ROI Projection (3% MoM Volume Growth vs. Monolithic Baseline)

- **Architecture Efficiency Index:** ${longTermRoi.architectureEfficiencyScore}/100
- **Initial Implementation & Governance CapEx:** ${formatCurrency(longTermRoi.implementationCostUsd)}
- **36-Month Cumulative Net ROI Value:** ${longTermRoi.horizonNetRoiUsd >= 0 ? formatCurrency(longTermRoi.horizonNetRoiUsd) : `-${formatCurrency(Math.abs(longTermRoi.horizonNetRoiUsd))}`} (${longTermRoi.horizonRoiPct}% ROI)
- **Estimated Payback Period:** ${longTermRoi.paybackMonth !== null ? `Month ${longTermRoi.paybackMonth}` : 'Beyond 36 months'}

---

## 2. Competitive ROI vs. Historical Industry Benchmarks (${competitiveRoi.resolvedCohortLabel})

- **Competitive Standing:** ${competitiveRoi.roiPositionLabel} (${competitiveRoi.monthlySavingsVsPeerMedian >= 0 ? `Saves ${formatCurrency(competitiveRoi.monthlySavingsVsPeerMedian)}/mo` : `+${formatCurrency(Math.abs(competitiveRoi.monthlySavingsVsPeerMedian))}/mo`} vs. peer median)

| Architecture / Industry Benchmark | Cost / 10k Runs | Monthly Spend | Variance vs. Active | Latency / Reliability |
| :--- | ---: | ---: | ---: | ---: |
${benchmarkRows}

---

## 3. Pipeline Stage Cost Attribution & Executive Overview

| # | Stage Name | Business Function | Model Tier | Est. Monthly Spend | Budget Share |
| :---: | :--- | :--- | :--- | ---: | ---: |
${stageRows || '| - | No stages configured | - | - | $0.00 | 0% |'}

---

## 4. Operational Risk & Safeguard Coverage

- **Automated Cost / Error Validation Gate:** ${forecast.hasValidationGate ? 'Enabled (blocks runaway spend and schema drift)' : 'Not configured (recommended before production rollout)'}
- **Human-in-the-Loop (HITL) Approval:** ${forecast.hasHitlGate ? 'Enabled (pauses high-liability writes for executive/reviewer sign-off)' : 'Not configured (add if executing financial or external state writes)'}
- **Cloud Security & Isolation:** ${provider.iamServiceLabel} with ${provider.sandboxService} and ${provider.queueDlqService} dead-letter recovery.

---

${evaluationSection}

${pitchSection}
`;
}
