import React, { useState, useMemo } from 'react';
import {
  GitCompare,
  Layers,
  Workflow,
  Cloud,
  Copy,
  Check,
  Download,
  Sparkles,
  Undo2,
  Eye,
  Code2,
  ArrowRight,
  CheckCircle2,
  FileText,
  Terminal
} from 'lucide-react';
import { AgentNode } from '../types';
import {
  CLOUD_PROVIDERS,
  CLOUD_PROVIDER_LIST,
  CloudProviderId
} from '../utils/cloudProviders';
import { generateMermaidArchitectureBundle } from '../utils/mermaidArchitectureGenerator';
import { generateCloudInfraCode } from '../utils/cloudInfraCodeGenerator';
import MermaidDiagram from './MermaidDiagram';

interface ArchitectureDiagramsPanelProps {
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
  onCloudProviderChange: (provider: CloudProviderId) => void;
  onApplyRecommendedNodes?: (recommended: AgentNode[]) => void;
}

type DiagramSubTab = 'hld_compare' | 'lld_infra' | 'lld_sequence' | 'lld_state' | 'cloud_matrix';

export default function ArchitectureDiagramsPanel({
  nodes,
  cloudProvider,
  onCloudProviderChange,
  onApplyRecommendedNodes
}: ArchitectureDiagramsPanelProps) {
  const [subTab, setSubTab] = useState<DiagramSubTab>('hld_compare');
  const [viewMode, setViewMode] = useState<'visual' | 'code'>('visual');
  const [sequenceVariant, setSequenceVariant] = useState<'recommended' | 'projected'>('recommended');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previousSnapshot, setPreviousSnapshot] = useState<AgentNode[] | null>(null);
  const [applyNotice, setApplyNotice] = useState<string | null>(null);

  const bundle = useMemo(
    () => generateMermaidArchitectureBundle(nodes, cloudProvider),
    [nodes, cloudProvider]
  );

  const infraCodeBundle = useMemo(
    () => generateCloudInfraCode(nodes, cloudProvider),
    [nodes, cloudProvider]
  );

  const activeProvider = CLOUD_PROVIDERS[cloudProvider];

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleDownload = (content: string, filename: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleApplyRecommended = () => {
    if (!onApplyRecommendedNodes || bundle.recommendedNodes.length === 0) return;
    setPreviousSnapshot(nodes.map((n) => ({ ...n, tools: [...n.tools] })));
    onApplyRecommendedNodes(
      bundle.recommendedNodes.map((n) => ({ ...n, tools: [...n.tools] }))
    );
    setApplyNotice(
      `Applied Recommended ${activeProvider.shortName} Target Architecture (${bundle.recommendedNodes.length} stages, ${bundle.metrics.recommendedScore}% validation score).`
    );
  };

  const handleUndoApply = () => {
    if (!previousSnapshot || !onApplyRecommendedNodes) return;
    onApplyRecommendedNodes(previousSnapshot);
    setPreviousSnapshot(null);
    setApplyNotice('Restored previous canvas architecture.');
    window.setTimeout(() => setApplyNotice(null), 3000);
  };

  const activeSequenceMermaid =
    sequenceVariant === 'recommended'
      ? bundle.recommendedLldSequence
      : bundle.projectedLldSequence;

  return (
    <div className="space-y-5" id="panel-architecture-diagrams">
      {/* Top Toolbar: Cloud Selector + RFC Export */}
      <div className="bg-white border border-gray-300 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#1a1a1a]" />
            <div>
              <h3 className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                Target Cloud Ecosystem
              </h3>
              <p className="text-[10.5px] font-serif text-gray-500">
                Switch cloud providers to recompile Mermaid HLD, LLD sequences, state machines, and RFC docs natively.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-copy-rfc-md"
              onClick={() => handleCopy(bundle.rfcMarkdown, 'rfc')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer"
            >
              {copiedId === 'rfc' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  RFC Copied
                </>
              ) : (
                <>
                  <FileText className="h-3 w-3" />
                  Copy RFC (.md)
                </>
              )}
            </button>
            <button
              type="button"
              id="btn-download-rfc-md"
              onClick={() =>
                handleDownload(
                  bundle.rfcMarkdown,
                  `architecture-rfc-${cloudProvider}.md`,
                  'text/markdown;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Download RFC (.md)
            </button>
          </div>
        </div>

        {/* 4 Cloud Provider Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {CLOUD_PROVIDER_LIST.map((provider) => {
            const active = provider.id === cloudProvider;
            return (
              <button
                key={provider.id}
                type="button"
                id={`btn-cloud-${provider.id}`}
                onClick={() => onCloudProviderChange(provider.id)}
                className={`p-3 text-left border transition cursor-pointer ${
                  active
                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                    : 'bg-[#fafafa] text-gray-800 border-gray-200 hover:border-[#1a1a1a]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-sans font-bold uppercase tracking-wider">
                    {provider.shortName}
                  </span>
                  <span
                    className={`text-[8.5px] font-mono uppercase px-1.5 py-0.5 border ${
                      active
                        ? 'bg-white/15 text-white border-white/25'
                        : 'bg-white text-gray-500 border-gray-200'
                    }`}
                  >
                    {active ? 'Active' : 'Select'}
                  </span>
                </div>
                <div
                  className={`text-[10px] font-serif mt-1 leading-snug ${
                    active ? 'text-gray-300' : 'text-gray-500'
                  }`}
                >
                  {provider.tagline}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Projected vs. Recommended Delta Summary Banner */}
      <div className="bg-white border border-[#1a1a1a] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-200 pb-3">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-[#1a1a1a]" />
            <div>
              <h3 className="text-[10.5px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                Projected (As-Is) vs. Recommended (Target) — {activeProvider.name}
              </h3>
              <p className="text-[11px] font-serif text-gray-500">
                Automated architectural gap analysis comparing your current canvas against a hardened {activeProvider.shortName} reference topology.
              </p>
            </div>
          </div>

          {onApplyRecommendedNodes && (
            <div className="flex items-center gap-2">
              {previousSnapshot && (
                <button
                  type="button"
                  id="btn-undo-recommended"
                  onClick={handleUndoApply}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer"
                >
                  <Undo2 className="h-3 w-3" />
                  Undo Apply
                </button>
              )}
              <button
                type="button"
                id="btn-apply-recommended"
                disabled={bundle.recommendedNodes.length === 0}
                onClick={handleApplyRecommended}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-emerald-700 text-white hover:bg-emerald-800 transition disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Apply Recommended to Canvas
              </button>
            </div>
          )}
        </div>

        {applyNotice && (
          <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 text-xs font-serif text-emerald-900 flex items-center justify-between">
            <span>{applyNotice}</span>
            <button
              type="button"
              onClick={() => setApplyNotice(null)}
              className="text-[10px] font-sans font-bold uppercase underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Comparison KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 bg-[#fafafa] border border-gray-200">
            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
              Cost / 10k Runs
            </span>
            <div className="flex items-center gap-1.5 mt-1 font-mono text-xs">
              <span className="text-gray-500">${bundle.metrics.projectedCostPer10k.toFixed(2)}</span>
              <ArrowRight className="h-3 w-3 text-gray-400" />
              <span className="font-bold text-[#1a1a1a]">
                ${bundle.metrics.recommendedCostPer10k.toFixed(2)}
              </span>
            </div>
            <span
              className={`inline-block mt-1 font-mono text-[9.5px] font-bold ${
                bundle.metrics.costSavingsPct > 0
                  ? 'text-emerald-700'
                  : bundle.metrics.costSavingsPct < 0
                    ? 'text-amber-700'
                    : 'text-gray-500'
              }`}
            >
              {bundle.metrics.costSavingsPct > 0
                ? `${bundle.metrics.costSavingsPct}% lower cost`
                : bundle.metrics.costSavingsPct < 0
                  ? `+${Math.abs(bundle.metrics.costSavingsPct)}% guardrail investment`
                  : 'Cost parity'}
            </span>
          </div>

          <div className="p-3 bg-[#fafafa] border border-gray-200">
            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
              Avg Pipeline Latency
            </span>
            <div className="flex items-center gap-1.5 mt-1 font-mono text-xs">
              <span className="text-gray-500">{bundle.metrics.projectedLatencySec.toFixed(2)}s</span>
              <ArrowRight className="h-3 w-3 text-gray-400" />
              <span className="font-bold text-[#1a1a1a]">
                {bundle.metrics.recommendedLatencySec.toFixed(2)}s
              </span>
            </div>
            <span
              className={`inline-block mt-1 font-mono text-[9.5px] font-bold ${
                bundle.metrics.latencyImprovementPct > 0
                  ? 'text-emerald-700'
                  : 'text-gray-500'
              }`}
            >
              {bundle.metrics.latencyImprovementPct > 0
                ? `${bundle.metrics.latencyImprovementPct}% faster`
                : 'Balanced latency'}
            </span>
          </div>

          <div className="p-3 bg-[#fafafa] border border-gray-200">
            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
              Validation Readiness
            </span>
            <div className="flex items-center gap-1.5 mt-1 font-mono text-xs">
              <span className="text-gray-500">{bundle.metrics.projectedScore}%</span>
              <ArrowRight className="h-3 w-3 text-gray-400" />
              <span className="font-bold text-emerald-700">{bundle.metrics.recommendedScore}%</span>
            </div>
            <span className="inline-block mt-1 font-mono text-[9.5px] text-gray-500">
              {bundle.metrics.recommendedScore > bundle.metrics.projectedScore
                ? `+${bundle.metrics.recommendedScore - bundle.metrics.projectedScore}% compliance uplift`
                : 'Production compliant'}
            </span>
          </div>

          <div className="p-3 bg-[#fafafa] border border-gray-200">
            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
              Active Stage Count
            </span>
            <div className="flex items-center gap-1.5 mt-1 font-mono text-xs">
              <span className="text-gray-500">{bundle.metrics.projectedNodeCount} stages</span>
              <ArrowRight className="h-3 w-3 text-gray-400" />
              <span className="font-bold text-[#1a1a1a]">
                {bundle.metrics.recommendedNodeCount} stages
              </span>
            </div>
            <span className="inline-block mt-1 font-mono text-[9.5px] text-gray-500">
              Target: {activeProvider.orchestratorService}
            </span>
          </div>
        </div>

        {/* Recommended Upgrades List */}
        <div className="space-y-1.5">
          <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
            Delta &amp; Architectural Recommendations
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {bundle.metrics.improvements.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 px-2.5 py-1.5 bg-[#fafafa] border border-gray-200 text-xs font-serif text-gray-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sub-Navigation for Diagram Views */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'hld_compare', label: 'Mermaid HLD (Projected vs Recommended)', icon: Layers },
              { id: 'lld_infra', label: `LLD Infra Code (${activeProvider.serverlessCompute})`, icon: Terminal },
              { id: 'lld_sequence', label: 'Mermaid LLD Sequence', icon: Workflow },
              { id: 'lld_state', label: 'LLD State Machine', icon: GitCompare },
              { id: 'cloud_matrix', label: 'Multi-Cloud Service Matrix', icon: Cloud }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                id={`btn-diagram-${item.id}`}
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer ${
                  active
                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-[#1a1a1a] hover:text-[#1a1a1a]'
                }`}
              >
                <Icon className="h-3 w-3" />
                {item.label}
              </button>
            );
          })}
        </div>

        {subTab !== 'cloud_matrix' && subTab !== 'lld_infra' && (
          <div className="inline-flex items-center border border-gray-300 bg-white self-start">
            <button
              type="button"
              onClick={() => setViewMode('visual')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider cursor-pointer ${
                viewMode === 'visual' ? 'bg-[#1a1a1a] text-white' : 'text-gray-600'
              }`}
            >
              <Eye className="h-3 w-3" />
              Rendered
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider border-l border-gray-300 cursor-pointer ${
                viewMode === 'code' ? 'bg-[#1a1a1a] text-white' : 'text-gray-600'
              }`}
            >
              <Code2 className="h-3 w-3" />
              Mermaid Code
            </button>
          </div>
        )}
      </div>

      {/* VIEW 1: HLD COMPARISON (PROJECTED VS RECOMMENDED) */}
      {subTab === 'hld_compare' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5" id="view-hld-comparison">
          {/* Projected HLD */}
          <div className="bg-white border border-gray-300 flex flex-col">
            <div className="px-4 py-2.5 border-b border-gray-200 bg-[#fafafa] flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-rose-800">
                  Projected HLD (Current Canvas)
                </span>
                <p className="text-[10px] font-serif text-gray-500">
                  Dashed red boxes highlight unguarded paths, ordering issues, or Opus cost hotspots.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy(bundle.projectedHld, 'proj-hld')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[9.5px] font-sans font-bold uppercase border border-gray-300 bg-white hover:border-[#1a1a1a] cursor-pointer"
                >
                  {copiedId === 'proj-hld' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedId === 'proj-hld' ? 'Copied' : '.mmd'}
                </button>
              </div>
            </div>
            {viewMode === 'visual' ? (
              <MermaidDiagram
                code={bundle.projectedHld}
                className="flex-grow"
                exportFilenameBase={`projected-hld-${cloudProvider}`}
              />
            ) : (
              <pre className="p-4 bg-[#161616] text-sky-200 font-mono text-[10.5px] leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto flex-grow">
                <code>{bundle.projectedHld}</code>
              </pre>
            )}
          </div>

          {/* Recommended HLD */}
          <div className="bg-white border border-[#1a1a1a] flex flex-col">
            <div className="px-4 py-2.5 border-b border-gray-200 bg-emerald-50/40 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-emerald-900">
                  Recommended HLD ({activeProvider.shortName} Hardened Target)
                </span>
                <p className="text-[10px] font-serif text-gray-600">
                  Includes causal ordering, {activeProvider.llmService}, Validation Quarantine, HITL Callback &amp; DLQ.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy(bundle.recommendedHld, 'rec-hld')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[9.5px] font-sans font-bold uppercase border border-gray-300 bg-white hover:border-[#1a1a1a] cursor-pointer"
                >
                  {copiedId === 'rec-hld' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedId === 'rec-hld' ? 'Copied' : '.mmd'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownload(
                      bundle.recommendedHld,
                      `recommended-hld-${cloudProvider}.mmd`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[9.5px] font-sans font-bold uppercase bg-[#1a1a1a] text-white cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                </button>
              </div>
            </div>
            {viewMode === 'visual' ? (
              <MermaidDiagram
                code={bundle.recommendedHld}
                className="flex-grow"
                exportFilenameBase={`recommended-hld-${cloudProvider}`}
              />
            ) : (
              <pre className="p-4 bg-[#161616] text-emerald-300 font-mono text-[10.5px] leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto flex-grow">
                <code>{bundle.recommendedHld}</code>
              </pre>
            )}
          </div>
        </div>
      )}

      {/* VIEW 1B: CLOUD-SPECIFIC LLD INFRASTRUCTURE CODE */}
      {subTab === 'lld_infra' && (
        <div className="bg-white border border-[#1a1a1a]" id="view-lld-infra-code">
          <div className="px-4 py-3 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                  {infraCodeBundle.title}
                </span>
                <span className="px-2 py-0.5 text-[9px] font-mono font-bold uppercase bg-[#1a1a1a] text-white">
                  {infraCodeBundle.computeLabel}
                </span>
              </div>
              <p className="text-[10.5px] font-serif text-gray-500 mt-0.5">
                {infraCodeBundle.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] text-gray-400">
                {infraCodeBundle.filename}
              </span>
              <button
                type="button"
                id="btn-copy-lld-infra"
                onClick={() => handleCopy(infraCodeBundle.code, 'lld-infra')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase border border-gray-300 bg-white hover:border-[#1a1a1a] cursor-pointer"
              >
                {copiedId === 'lld-infra' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedId === 'lld-infra' ? 'Copied' : 'Copy Code'}
              </button>
              <button
                type="button"
                id="btn-download-lld-infra"
                onClick={() =>
                  handleDownload(
                    infraCodeBundle.code,
                    infraCodeBundle.filename,
                    'text/typescript;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase bg-[#1a1a1a] text-white hover:bg-gray-800 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                Download .ts
              </button>
            </div>
          </div>
          <pre className="p-4 bg-[#161616] text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[500px] overflow-y-auto">
            <code>{infraCodeBundle.code}</code>
          </pre>
        </div>
      )}

      {/* VIEW 2: LLD SEQUENCE DIAGRAM */}
      {subTab === 'lld_sequence' && (
        <div className="bg-white border border-gray-300" id="view-lld-sequence">
          <div className="px-4 py-2.5 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                LLD Service Sequence Diagram — {activeProvider.name}
              </span>
              <p className="text-[10px] font-serif text-gray-500">
                Traces API calls, backoff retry loops, sandbox execution, guardrail assertions, and HITL callbacks across {activeProvider.shortName} services.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex border border-gray-300 bg-white">
                <button
                  type="button"
                  onClick={() => setSequenceVariant('recommended')}
                  className={`px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase cursor-pointer ${
                    sequenceVariant === 'recommended' ? 'bg-[#1a1a1a] text-white' : 'text-gray-600'
                  }`}
                >
                  Recommended
                </button>
                <button
                  type="button"
                  onClick={() => setSequenceVariant('projected')}
                  className={`px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase border-l border-gray-300 cursor-pointer ${
                    sequenceVariant === 'projected' ? 'bg-[#1a1a1a] text-white' : 'text-gray-600'
                  }`}
                >
                  Projected
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(activeSequenceMermaid, 'lld-seq')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase border border-gray-300 bg-white hover:border-[#1a1a1a] cursor-pointer"
              >
                {copiedId === 'lld-seq' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedId === 'lld-seq' ? 'Copied' : 'Copy .mmd'}
              </button>
            </div>
          </div>

          {viewMode === 'visual' ? (
            <MermaidDiagram
              code={activeSequenceMermaid}
              exportFilenameBase={`lld-sequence-${sequenceVariant}-${cloudProvider}`}
            />
          ) : (
            <pre className="p-4 bg-[#161616] text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[460px] overflow-y-auto">
              <code>{activeSequenceMermaid}</code>
            </pre>
          )}
        </div>
      )}

      {/* VIEW 3: LLD STATE MACHINE */}
      {subTab === 'lld_state' && (
        <div className="bg-white border border-gray-300" id="view-lld-state">
          <div className="px-4 py-2.5 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                LLD Orchestration State Machine — {activeProvider.orchestratorService}
              </span>
              <p className="text-[10px] font-serif text-gray-500">
                Complete state transition map including self-retry loops, Validation Quarantine, Human Rollback, and Dead-Letter Queue terminals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(bundle.recommendedStateDiagram, 'lld-state')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase border border-gray-300 bg-white hover:border-[#1a1a1a] cursor-pointer"
            >
              {copiedId === 'lld-state' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copiedId === 'lld-state' ? 'Copied' : 'Copy .mmd'}
            </button>
          </div>

          {viewMode === 'visual' ? (
            <MermaidDiagram
              code={bundle.recommendedStateDiagram}
              exportFilenameBase={`lld-state-machine-${cloudProvider}`}
            />
          ) : (
            <pre className="p-4 bg-[#161616] text-amber-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[460px] overflow-y-auto">
              <code>{bundle.recommendedStateDiagram}</code>
            </pre>
          )}
        </div>
      )}

      {/* VIEW 4: MULTI-CLOUD SERVICE EQUIVALENCY MATRIX */}
      {subTab === 'cloud_matrix' && (
        <div className="bg-white border border-gray-300 overflow-x-auto" id="view-cloud-matrix">
          <div className="px-4 py-2.5 border-b border-gray-200 bg-[#fafafa]">
            <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
              Multi-Cloud Architecture Mapping (AWS vs. GCP vs. Azure vs. Kubernetes)
            </span>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70 text-[9.5px] font-sans font-bold uppercase tracking-widest text-gray-500">
                <th className="py-2.5 px-3">Pipeline Layer</th>
                {CLOUD_PROVIDER_LIST.map((p) => (
                  <th
                    key={p.id}
                    className={`py-2.5 px-3 ${
                      p.id === cloudProvider ? 'bg-[#1a1a1a] text-white' : ''
                    }`}
                  >
                    {p.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-serif text-[11.5px]">
              {(
                [
                  { label: 'Serverless Compute', key: 'serverlessCompute' },
                  { label: 'Ingress & Auth', key: 'ingressService' },
                  { label: 'Workflow Orchestrator', key: 'orchestratorService' },
                  { label: 'LLM Foundation Runtime', key: 'llmService' },
                  { label: 'Sandboxed Code Compute', key: 'sandboxService' },
                  { label: 'Relational Sandbox DB', key: 'postgresService' },
                  { label: 'State / NoSQL Store', key: 'nosqlService' },
                  { label: 'Object Storage', key: 'storageService' },
                  { label: 'Async Queue / DLQ', key: 'queueDlqService' },
                  { label: 'HITL Callback Pattern', key: 'hitlCallbackMechanism' },
                  { label: 'Identity & Policy', key: 'iamServiceLabel' }
                ] as const
              ).map((row) => (
                <tr key={row.key} className="hover:bg-[#fafafa]">
                  <td className="py-2.5 px-3 font-sans font-bold text-[10.5px] text-[#1a1a1a] whitespace-nowrap">
                    {row.label}
                  </td>
                  {CLOUD_PROVIDER_LIST.map((p) => (
                    <td
                      key={p.id}
                      className={`py-2.5 px-3 ${
                        p.id === cloudProvider
                          ? 'bg-emerald-50/40 font-semibold text-[#1a1a1a]'
                          : 'text-gray-600'
                      }`}
                    >
                      {p[row.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
