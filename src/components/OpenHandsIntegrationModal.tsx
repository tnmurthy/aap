import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Layers,
  Link2,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Terminal,
  X
} from 'lucide-react';
import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';

export type OpenHandsConnectionState = 'ready' | 'connected';

interface OpenHandsIntegrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
  connectionState: OpenHandsConnectionState;
  runtimeEndpoint: string;
  onRuntimeEndpointChange: (value: string) => void;
  onToggleConnection: () => void;
  onLoadOpenHandsPreset?: () => void;
  onOpenOpenHandsWorkbench?: () => void;
  isOpenHandsPresetActive?: boolean;
}

type LoopStageId = 'blueprint' | 'lld' | 'sandbox' | 'iterate';

interface LoopStageInfo {
  id: LoopStageId;
  step: string;
  title: string;
  shortLabel: string;
  detail: string;
  artifact: string;
}

export default function OpenHandsIntegrationModal({
  isOpen,
  onClose,
  nodes,
  cloudProvider,
  connectionState,
  runtimeEndpoint,
  onRuntimeEndpointChange,
  onToggleConnection,
  onLoadOpenHandsPreset,
  onOpenOpenHandsWorkbench,
  isOpenHandsPresetActive = false
}: OpenHandsIntegrationModalProps) {
  const [activeStage, setActiveStage] = useState<LoopStageId>('sandbox');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];
  const safeguardCount = nodes.filter(
    (n) => n.type === 'validation_gate' || n.type === 'hitl'
  ).length;
  const quickStartCmd = `docker compose -f docker-compose.openhands-${cloudProvider}.yml up -d`;

  const loopStages: LoopStageInfo[] = [
    {
      id: 'blueprint',
      step: '01',
      title: 'Architecture Canvas Blueprint',
      shortLabel: `${nodes.length} Stages · ${safeguardCount} Gates`,
      detail: `Reads your active ${nodes.length}-stage pipeline topology, model tiers, tool bindings, and guardrail thresholds directly from the canvas manifest.`,
      artifact: `aegis-pipeline-${cloudProvider}-manifest.json`
    },
    {
      id: 'lld',
      step: '02',
      title: `${activeCloud.shortName} Cloud LLD Code`,
      shortLabel: activeCloud.serverlessCompute,
      detail: `Ingests the generated ${activeCloud.name} infrastructure code (${activeCloud.serverlessCompute}, ${activeCloud.orchestratorService}, and ${activeCloud.iamServiceLabel}) as an executable scaffold.`,
      artifact: `Generated ${activeCloud.shortName} LLD + OpenHands SDK`
    },
    {
      id: 'sandbox',
      step: '03',
      title: 'OpenHands Docker Sandbox',
      shortLabel: 'CodeActAgent · Shell · Tests',
      detail: `Spins up an isolated OpenHands Docker runtime to install dependencies, execute generated ${activeCloud.shortName} handlers, run unit/integration tests, and capture EventStream logs.`,
      artifact: `openhands_pipeline_${cloudProvider}.py`
    },
    {
      id: 'iterate',
      step: '04',
      title: 'Autonomous Iteration & PR Loop',
      shortLabel: 'Auto-Patch · HITL Review',
      detail: `Diagnoses latency, schema, or IAM failures from sandbox test traces, patches the LLD code automatically, and opens a draft PR gated by human maintainer sign-off.`,
      artifact: `openhands-pr-resolver-${cloudProvider}.yml`
    }
  ];

  const selectedStageInfo =
    loopStages.find((s) => s.id === activeStage) ?? loopStages[2];

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(quickStartCmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="openhands-modal-title"
      id="modal-openhands-integration"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white border border-[#1a1a1a] my-auto overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#1a1a1a] bg-[#fdfdfc] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-gray-500">
              <span>Agentic Integration</span>
              <span aria-hidden="true" className="text-gray-300">·</span>
              <span className="font-mono text-[#1a1a1a]">{activeCloud.shortName} Target</span>
            </div>
            <h3
              id="openhands-modal-title"
              className="text-xl font-serif italic text-[#1a1a1a] leading-tight"
            >
              OpenHands Autonomous Execution &amp; Architecture Loop
            </h3>
            <p className="text-xs font-serif text-gray-600 leading-relaxed">
              OpenHands takes your generated {activeCloud.name} LLD code ({activeCloud.serverlessCompute} &amp; {activeCloud.orchestratorService}), runs it inside an isolated Docker coding sandbox, verifies tests and guardrails, and iteratively refines your agent architecture.
            </p>
          </div>
          <button
            type="button"
            id="btn-close-openhands-modal"
            onClick={onClose}
            aria-label="Close OpenHands modal"
            className="p-1.5 text-gray-500 hover:text-[#1a1a1a] border border-transparent hover:border-gray-300 transition cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Interactive Autonomous Execution Canvas */}
          <div className="border border-gray-200 bg-[#fdfdfc] p-4 space-y-3" id="openhands-loop-canvas">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-[#1a1a1a]" />
                <span className="text-[10px] font-sans font-bold uppercase tracking-[0.16em] text-[#1a1a1a]">
                  Interactive Execution &amp; Iteration Canvas
                </span>
              </div>
              <span className="text-[10.5px] font-serif text-gray-500">
                Click any stage to inspect how OpenHands iterates on {activeCloud.shortName} code
              </span>
            </div>

            {/* Interactive SVG Architecture Loop Canvas */}
            <div className="bg-white border border-gray-200 p-3">
              <svg
                viewBox="0 0 680 185"
                className="w-full h-auto"
                role="img"
                aria-label="OpenHands Autonomous Execution Loop Canvas"
              >
                <defs>
                  <marker
                    id="oh-arrow-ink"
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
                    id="oh-arrow-emerald"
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

                {/* Forward Flow Connectors */}
                <line x1="158" y1="62" x2="180" y2="62" stroke="#1a1a1a" strokeWidth="1.6" markerEnd="url(#oh-arrow-ink)" />
                <line x1="326" y1="62" x2="348" y2="62" stroke="#1a1a1a" strokeWidth="1.6" markerEnd="url(#oh-arrow-ink)" />
                <line x1="494" y1="62" x2="516" y2="62" stroke="#15803d" strokeWidth="1.8" markerEnd="url(#oh-arrow-emerald)" />

                {/* Autonomous Feedback Return Arc (Stage 4 -> Stage 1) */}
                <path
                  d="M 594 102 L 594 148 L 86 148 L 86 108"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="1.8"
                  strokeDasharray="5 3"
                  markerEnd="url(#oh-arrow-emerald)"
                />
                <rect x="218" y="136" width="244" height="24" fill="#f0fdf4" stroke="#86efac" strokeWidth="1" />
                <text
                  x="340"
                  y="152"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                  fill="#166534"
                >
                  AUTONOMOUS DIFF &amp; ARCHITECTURE FEEDBACK
                </text>

                {/* 4 Clickable Stage Nodes */}
                {loopStages.map((stage, idx) => {
                  const x = 16 + idx * 168;
                  const isSelected = stage.id === activeStage;
                  return (
                    <g
                      key={stage.id}
                      onClick={() => setActiveStage(stage.id)}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveStage(stage.id);
                        }
                      }}
                    >
                      <rect
                        x={x}
                        y="20"
                        width="142"
                        height="82"
                        fill={isSelected ? '#1a1a1a' : '#ffffff'}
                        stroke={isSelected ? '#1a1a1a' : '#9ca3af'}
                        strokeWidth={isSelected ? '2' : '1.25'}
                      />
                      <text
                        x={x + 12}
                        y="39"
                        fontSize="9"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                        fill={isSelected ? '#86efac' : '#6b7280'}
                      >
                        STEP {stage.step}
                      </text>
                      <text
                        x={x + 12}
                        y="59"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="sans-serif"
                        fill={isSelected ? '#ffffff' : '#1a1a1a'}
                      >
                        {stage.id === 'blueprint'
                          ? 'Canvas Blueprint'
                          : stage.id === 'lld'
                            ? `${activeCloud.shortName} LLD Code`
                            : stage.id === 'sandbox'
                              ? 'OpenHands Sandbox'
                              : 'Iterate & Draft PR'}
                      </text>
                      <text
                        x={x + 12}
                        y="79"
                        fontSize="9"
                        fontFamily="ui-monospace, monospace"
                        fill={isSelected ? '#d1d5db' : '#4b5563'}
                      >
                        {stage.shortLabel.length > 22
                          ? `${stage.shortLabel.slice(0, 21)}…`
                          : stage.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Selected Stage Detail Bar */}
            <div className="bg-white border border-gray-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold text-[#1a1a1a]">
                    STEP {selectedStageInfo.step}
                  </span>
                  <span aria-hidden="true" className="text-gray-300">·</span>
                  <span className="text-xs font-sans font-bold text-[#1a1a1a]">
                    {selectedStageInfo.title}
                  </span>
                </div>
                <p className="text-xs font-serif text-gray-600 leading-snug">
                  {selectedStageInfo.detail}
                </p>
              </div>
              <div className="font-mono text-[10px] text-gray-600 bg-[#fafafa] border border-gray-200 px-2.5 py-1.5 whitespace-nowrap shrink-0 self-start sm:self-center">
                {selectedStageInfo.artifact}
              </div>
            </div>
          </div>

          {/* Quick-Start Runtime Connection & Docker Command */}
          <div className="border border-gray-200 bg-white p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <PlugZap className="h-3.5 w-3.5 text-[#1a1a1a]" />
                <span className="text-[10px] font-sans font-bold uppercase tracking-[0.16em] text-[#1a1a1a]">
                  Quick-Start Runtime Connection
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-sans">
                {connectionState === 'connected' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span className="font-bold text-emerald-800">Connected · Sandbox Ready</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span className="font-semibold text-amber-800">Standby · Awaiting Local Runtime</span>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-8 space-y-1">
                <label
                  htmlFor="input-openhands-endpoint"
                  className="block text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500"
                >
                  OpenHands Runtime URL (Local Docker or Self-Hosted)
                </label>
                <input
                  id="input-openhands-endpoint"
                  type="url"
                  value={runtimeEndpoint}
                  onChange={(e) => onRuntimeEndpointChange(e.target.value)}
                  placeholder="http://localhost:3001"
                  className="w-full border border-gray-300 bg-[#fdfdfc] px-3 py-2 text-xs font-mono text-[#1a1a1a] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>
              <div className="md:col-span-4">
                <button
                  type="button"
                  id="btn-modal-toggle-openhands-connection"
                  onClick={onToggleConnection}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] border transition cursor-pointer whitespace-nowrap ${
                    connectionState === 'connected'
                      ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                      : 'bg-[#1a1a1a] text-white border-[#1a1a1a] hover:bg-gray-800'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {connectionState === 'connected' ? 'Disconnect Runtime' : 'Connect Runtime'}
                </button>
              </div>
            </div>

            {/* One-Line Docker Quick-Start Command */}
            <div className="bg-[#161616] text-gray-100 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <code className="font-mono text-[11px] text-emerald-300 truncate">
                {quickStartCmd}
              </code>
              <button
                type="button"
                id="btn-copy-openhands-cmd"
                onClick={handleCopyCommand}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider bg-white/10 text-white hover:bg-white/20 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy CLI
                  </>
                )}
              </button>
            </div>

            {/* Governance Assurance Line */}
            <div className="flex items-start gap-2 text-[11px] font-serif text-gray-600">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <span>
                All autonomous runs inherit your active budget cap (<strong className="font-mono text-[#1a1a1a]">$2.50/task</strong>), Docker microVM isolation, and <strong className="text-[#1a1a1a]">{safeguardCount}</strong> canvas governance gate{safeguardCount === 1 ? '' : 's'}.
              </span>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-3.5 border-t border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onLoadOpenHandsPreset && (
              <button
                type="button"
                id="btn-modal-load-openhands-preset"
                onClick={() => {
                  onLoadOpenHandsPreset();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] bg-white text-[#1a1a1a] border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="h-3.5 w-3.5" />
                {isOpenHandsPresetActive ? 'Reload OpenHands Canvas' : 'Load OpenHands PR Canvas'}
              </button>
            )}
            {onOpenOpenHandsWorkbench && (
              <button
                type="button"
                id="btn-modal-open-openhands-sdk"
                onClick={() => {
                  onClose();
                  onOpenOpenHandsWorkbench();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Terminal className="h-3.5 w-3.5" />
                Open OpenHands SDK &amp; Compose
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600 hover:text-[#1a1a1a] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
