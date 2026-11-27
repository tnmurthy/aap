import React, { useMemo } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { ShieldCheck } from 'lucide-react';
import { AgentNode } from '../types';
import { validateAllWorkflows } from '../utils/workflowValidator';

interface SecurityPostureRadarProps {
  nodes: AgentNode[];
}

interface PostureDimensionPoint {
  dimension: string;
  score: number;
  target: number;
  statusLabel: string;
  rationale: string;
}

interface RadarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: PostureDimensionPoint;
  }>;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function PostureTooltip({ active, payload }: RadarTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const item = payload[0].payload;
  const meetsTarget = item.score >= item.target;

  return (
    <div className="bg-white border border-[#1a1a1a] p-3 shadow-sm text-xs max-w-[230px] space-y-1.5">
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 pb-1">
        <span className="font-sans font-bold text-[#1a1a1a]">{item.dimension}</span>
        <span
          className={`font-mono tabular-nums font-bold ${
            meetsTarget ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {item.score}%
        </span>
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-gray-500">
        <span>Status: {item.statusLabel}</span>
        <span>Target: {item.target}%</span>
      </div>
      <p className="text-[11px] font-serif text-gray-600 leading-snug">
        {item.rationale}
      </p>
    </div>
  );
}

export function computeSecurityPostureDimensions(
  nodes: AgentNode[]
): PostureDimensionPoint[] {
  if (nodes.length === 0) return [];

  const validationReport = validateAllWorkflows(nodes);
  const triggerNodes = nodes.filter((n) => n.type === 'trigger');
  const routerNodes = nodes.filter((n) => n.type === 'router');
  const workerNodes = nodes.filter((n) => n.type === 'worker');
  const toolNodes = nodes.filter((n) => n.tools && n.tools.length > 0);
  const hasValidationGate = nodes.some((n) => n.type === 'validation_gate');
  const hasHitl = nodes.some((n) => n.type === 'hitl');
  const hasSynthesizerOrOutput = nodes.some(
    (n) => n.type === 'synthesizer' || n.type === 'output'
  );

  const hasTriggerAuth =
    triggerNodes.length > 0 &&
    triggerNodes.every((n) => {
      const txt = `${n.prompt || ''} ${n.description || ''}`.toLowerCase();
      return (
        txt.includes('auth') ||
        txt.includes('bearer') ||
        txt.includes('token') ||
        txt.includes('hmac') ||
        txt.includes('jwt') ||
        txt.includes('signature') ||
        txt.includes('credential') ||
        txt.includes('api-key')
      );
    });

  const hasTriggerRateLimit =
    triggerNodes.length > 0 &&
    triggerNodes.some((n) => {
      const txt = `${n.prompt || ''} ${n.description || ''}`.toLowerCase();
      return txt.includes('rate') || txt.includes('limit') || txt.includes('throttle');
    });

  const schemasEnforced =
    toolNodes.length === 0 ||
    toolNodes.every((n) => {
      const p = (n.prompt || '').toLowerCase();
      return (
        p.includes('json') ||
        p.includes('schema') ||
        p.includes('structure') ||
        p.includes('format')
      );
    });

  const writeToolsActive = nodes.some(
    (n) =>
      n.tools &&
      (n.tools.includes('AWS DynamoDB Writer') ||
        n.tools.includes('Slack Integration Router'))
  );

  const sandboxToolsActive = nodes.some(
    (n) =>
      n.tools &&
      (n.tools.includes('Code Interpreter Execution') ||
        n.tools.includes('PostgreSQL DB Sandbox'))
  );

  // 1. Data Privacy
  let privacyScore = 46;
  if (hasTriggerAuth) privacyScore += 20;
  if (schemasEnforced) privacyScore += 16;
  if (hasHitl || hasValidationGate) privacyScore += 14;
  if (writeToolsActive && !hasHitl) privacyScore -= 22;
  if (sandboxToolsActive && !hasValidationGate && !hasHitl) privacyScore -= 14;
  privacyScore = clamp(privacyScore, 24, 98);

  const privacyRationale = !hasTriggerAuth
    ? 'Add bearer/HMAC auth checks on trigger ingress to harden data boundaries.'
    : writeToolsActive && !hasHitl
      ? 'External write tools run without HITL approval; add a review gate.'
      : 'Authenticated ingress, schema contracts, and gated writes protect sensitive payloads.';

  // 2. Resilience
  let resilienceScore = 40;
  if (hasValidationGate) resilienceScore += 26;
  if (hasHitl) resilienceScore += 18;
  resilienceScore += Math.round((validationReport.score / 100) * 16);
  resilienceScore = clamp(resilienceScore, 22, 99);

  const resilienceRationale =
    hasValidationGate && hasHitl
      ? 'Validation quarantine and HITL callbacks isolate errors and prevent cascading failures.'
      : !hasValidationGate
        ? 'Missing automated Validation Gate leaves retries and schema drift unquarantined.'
        : 'Automated guardrail active; add a HITL stage for high-liability fault recovery.';

  // 3. Latency
  const opusCount = nodes.filter((n) => n.model === 'claude-3-opus').length;
  const sonnetCount = nodes.filter((n) => n.model === 'claude-3-5-sonnet').length;
  const haikuOrCustomCount = nodes.filter(
    (n) => n.model === 'claude-3-5-haiku' || n.model === 'custom'
  ).length;
  const firstRouterIdx = nodes.findIndex((n) => n.type === 'router');
  const firstWorkerIdx = nodes.findIndex((n) => n.type === 'worker');
  const routerBeforeWorker =
    firstRouterIdx !== -1 && (firstWorkerIdx === -1 || firstRouterIdx < firstWorkerIdx);

  let latencyScore = 94;
  latencyScore -= Math.max(0, nodes.length - 4) * 3.5;
  latencyScore -= opusCount * 20;
  latencyScore -= Math.max(0, sonnetCount - 2) * 6;
  if (routerBeforeWorker) latencyScore += 5;
  if (haikuOrCustomCount >= Math.ceil(nodes.length * 0.5)) latencyScore += 4;
  latencyScore = clamp(latencyScore, 26, 97);

  const latencyRationale =
    opusCount > 0
      ? `${opusCount} Opus stage${opusCount === 1 ? '' : 's'} add high tail latency; route routine paths to Haiku/Sonnet.`
      : routerBeforeWorker
        ? 'Fast-path router steers lightweight traffic onto Haiku tiers for tight P95 latency.'
        : 'Add an early router stage before workers to shorten critical-path execution time.';

  // 4. Scalability
  let scalabilityScore = 48;
  if (routerNodes.length > 0) scalabilityScore += 18;
  if (haikuOrCustomCount / Math.max(1, nodes.length) >= 0.4) scalabilityScore += 14;
  if (hasTriggerRateLimit) scalabilityScore += 12;
  if (hasValidationGate) scalabilityScore += 8;
  if (workerNodes.some((n) => n.model === 'claude-3-opus')) scalabilityScore -= 16;
  scalabilityScore = clamp(scalabilityScore, 24, 98);

  const scalabilityRationale =
    routerNodes.length > 0 && hasTriggerRateLimit
      ? 'Rate-limited ingress paired with tiered routing scales horizontally with predictable unit spend.'
      : !hasTriggerRateLimit
        ? 'Configure ingress rate-limiting and tiered routing to absorb high-volume surges safely.'
        : 'Model tier distribution supports elastic serverless concurrency across volume spikes.';

  // 5. Auditability / Compliance
  let auditScore = 42;
  if (hasValidationGate) auditScore += 20;
  if (hasHitl) auditScore += 20;
  if (hasSynthesizerOrOutput) auditScore += 10;
  if (schemasEnforced) auditScore += 6;
  auditScore = clamp(auditScore, 22, 98);

  const auditRationale =
    hasValidationGate && hasHitl
      ? 'Deterministic JSON logs, validation assertions, and human approvals provide full audit lineage.'
      : 'Pair structured output synthesis with Validation and HITL gates for complete compliance traceability.';

  const toStatus = (score: number) =>
    score >= 80 ? 'Strong' : score >= 60 ? 'Moderate' : 'At Risk';

  return [
    {
      dimension: 'Data Privacy',
      score: privacyScore,
      target: 80,
      statusLabel: toStatus(privacyScore),
      rationale: privacyRationale
    },
    {
      dimension: 'Resilience',
      score: resilienceScore,
      target: 80,
      statusLabel: toStatus(resilienceScore),
      rationale: resilienceRationale
    },
    {
      dimension: 'Latency',
      score: latencyScore,
      target: 80,
      statusLabel: toStatus(latencyScore),
      rationale: latencyRationale
    },
    {
      dimension: 'Scalability',
      score: scalabilityScore,
      target: 80,
      statusLabel: toStatus(scalabilityScore),
      rationale: scalabilityRationale
    },
    {
      dimension: 'Auditability',
      score: auditScore,
      target: 80,
      statusLabel: toStatus(auditScore),
      rationale: auditRationale
    }
  ];
}

export default function SecurityPostureRadar({ nodes }: SecurityPostureRadarProps) {
  const dimensions = useMemo(() => computeSecurityPostureDimensions(nodes), [nodes]);

  const compositeAvg = useMemo(() => {
    if (dimensions.length === 0) return 0;
    return Math.round(
      dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length
    );
  }, [dimensions]);

  const lowestDimension = useMemo(() => {
    if (dimensions.length === 0) return null;
    return [...dimensions].sort((a, b) => a.score - b.score)[0];
  }, [dimensions]);

  return (
    <div
      className="bg-white border border-gray-200 p-4 space-y-3"
      id="security-posture-radar-panel"
    >
      {/* Panel Header */}
      <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1a1a1a] shrink-0" />
            <h4 className="font-sans font-bold uppercase tracking-[0.14em] text-[10px] text-[#1a1a1a]">
              Security &amp; Compliance Posture
            </h4>
          </div>
          <p className="text-[11px] font-serif text-gray-500 leading-snug">
            Derived live from active stages, model tiers, tool schemas, and guardrails.
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="block font-mono tabular-nums text-sm font-bold text-[#1a1a1a]">
            {compositeAvg}%
          </span>
          <span className="block text-[9px] font-sans font-semibold uppercase tracking-wider text-gray-400">
            Posture Avg
          </span>
        </div>
      </div>

      {dimensions.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-gray-200 bg-[#fdfdfc] text-xs font-serif text-gray-500">
          Add pipeline nodes on the canvas to map security and compliance dimensions.
        </div>
      ) : (
        <>
          {/* Radar Chart Viewport */}
          <div className="w-full h-[220px] bg-[#fdfdfc] border border-gray-100">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="52%" outerRadius="68%" data={dimensions}>
                <PolarGrid stroke="#e5e7eb" />
                <PolarAngleAxis
                  dataKey="dimension"
                  tick={{
                    fill: '#1a1a1a',
                    fontSize: 10,
                    fontFamily: 'sans-serif',
                    fontWeight: 600
                  }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tickCount={5}
                  tick={{
                    fill: '#9ca3af',
                    fontSize: 8.5,
                    fontFamily: 'ui-monospace, monospace'
                  }}
                  axisLine={false}
                />
                <Tooltip content={<PostureTooltip />} />
                {/* 80% Compliance Target Polygon */}
                <Radar
                  name="Compliance Target"
                  dataKey="target"
                  stroke="#15803d"
                  strokeDasharray="3 3"
                  strokeWidth={1.25}
                  fill="none"
                  isAnimationActive={false}
                />
                {/* Live Architecture Posture Polygon */}
                <Radar
                  name="Active Architecture"
                  dataKey="score"
                  stroke="#1a1a1a"
                  strokeWidth={2}
                  fill="#1a1a1a"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Minimal Inline Legend */}
          <div className="flex items-center justify-between text-[10px] font-sans text-gray-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-0.5 bg-[#1a1a1a]" />
                Active Posture
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 border-t border-dashed border-emerald-700" />
                80% Target
              </span>
            </div>
            {lowestDimension && (
              <span className="font-mono tabular-nums text-[10px] text-gray-600 truncate">
                Focus: <strong className="text-[#1a1a1a]">{lowestDimension.dimension}</strong> ({lowestDimension.score}%)
              </span>
            )}
          </div>

          {/* Compact 5-Row Tabular Posture Breakdown */}
          <div className="divide-y divide-gray-100 border-t border-gray-200 pt-1">
            {dimensions.map((d) => {
              const isStrong = d.score >= 80;
              const isRisk = d.score < 60;
              return (
                <div
                  key={d.dimension}
                  className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  title={d.rationale}
                >
                  <span className="font-sans font-semibold text-[#1a1a1a] truncate">
                    {d.dimension}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-16 h-1.5 bg-gray-100 overflow-hidden">
                      <div
                        className={`h-full ${
                          isStrong
                            ? 'bg-emerald-600'
                            : isRisk
                              ? 'bg-rose-600'
                              : 'bg-amber-600'
                        }`}
                        style={{ width: `${d.score}%` }}
                      />
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold w-9 text-right ${
                        isStrong
                          ? 'text-emerald-700'
                          : isRisk
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {d.score}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
