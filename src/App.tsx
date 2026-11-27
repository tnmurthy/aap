import { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Cloud,
  Code2,
  Layers,
  RefreshCw
} from 'lucide-react';
import { AgentNode, NodeType, DifferentialComparison, EvaluationReport, PitchForm, ChatMessage, DryRunNodeStatus } from './types';
import ArchitectureCanvas, { loadSavedArchitectureNodes } from './components/ArchitectureCanvas';
import AcceleratorAdvisor from './components/AcceleratorAdvisor';
import BackendWorkbench, { SpecFormatTab } from './components/BackendWorkbench';
import BusinessFinanceView from './components/BusinessFinanceView';
import PipelineMermaidExporter from './components/PipelineMermaidExporter';
import { getDefaultPriorityForNode, validateAllWorkflows } from './utils/workflowValidator';
import { WORKFLOW_PRESETS, clonePresetNodes } from './data/workflowPresets';
import { CLOUD_PROVIDERS, CLOUD_PROVIDER_LIST, CloudProviderId } from './utils/cloudProviders';

type RoleWorkspaceTab = 'developer' | 'business';

const initialNodes: AgentNode[] = clonePresetNodes(WORKFLOW_PRESETS[0]);
const CLOUD_PROVIDER_STORAGE_KEY = 'aegis_lattice_cloud_provider_v1';
const VALID_CLOUD_PROVIDERS: ReadonlySet<string> = new Set(['aws', 'gcp', 'azure', 'k8s']);

function loadSavedCloudProvider(): CloudProviderId {
  if (typeof window === 'undefined' || !window.localStorage) return 'aws';
  try {
    const raw = window.localStorage.getItem(CLOUD_PROVIDER_STORAGE_KEY);
    if (raw && VALID_CLOUD_PROVIDERS.has(raw)) {
      return raw as CloudProviderId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'aws';
}

export default function App() {
  const [nodes, setNodes] = useState<AgentNode[]>(() => loadSavedArchitectureNodes() ?? initialNodes);
  const [evaluation, setEvaluation] = useState<EvaluationReport | null>(null);
  const [comparison, setComparison] = useState<DifferentialComparison | null>(null);
  const [pitchAnswers, setPitchAnswers] = useState<{
    coreProblemText: string;
    architectureText: string;
    safetyText: string;
    scalingText: string;
  } | null>(null);

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [isGeneratingPitch, setIsGeneratingPitch] = useState<boolean>(false);
  const [isSendingChat, setIsSendingChat] = useState<boolean>(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [pitchError, setPitchError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [dryRunNodeStates, setDryRunNodeStates] = useState<Record<string, DryRunNodeStatus>>({});
  const [cloudProvider, setCloudProvider] = useState<CloudProviderId>(() => loadSavedCloudProvider());
  const [activeRoleTab, setActiveRoleTab] = useState<RoleWorkspaceTab>('developer');
  const [monthlyRuns, setMonthlyRuns] = useState<number>(100_000);
  const [workbenchSpecRequest, setWorkbenchSpecRequest] = useState<{
    format: SpecFormatTab;
    nonce: number;
  } | null>(null);

  const handleOpenOpenHandsWorkbench = () => {
    setActiveRoleTab('developer');
    setWorkbenchSpecRequest({ format: 'openhands', nonce: Date.now() });
    window.setTimeout(() => {
      const target = document.getElementById('panel-backend-spec');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleJumpToMermaidFlowchart = () => {
    const target = document.getElementById('panel-mermaid-flowchart-exporter');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const activePresetId = useMemo(() => {
    const currentSignature = nodes.map((n) => n.id).join('|');
    const matched = WORKFLOW_PRESETS.find(
      (preset) => preset.nodes.map((n) => n.id).join('|') === currentSignature
    );
    return matched?.id ?? 'custom';
  }, [nodes]);

  const sharedPipelineStats = useMemo(() => {
    const validation = validateAllWorkflows(nodes);
    const safeguards = nodes.filter(
      (n) => n.type === 'validation_gate' || n.type === 'hitl'
    ).length;
    return {
      stageCount: nodes.length,
      safeguards,
      readinessPct: validation.score
    };
  }, [nodes]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(CLOUD_PROVIDER_STORAGE_KEY, cloudProvider);
    } catch {
      // Ignore storage write errors
    }
  }, [cloudProvider]);

  const handleSelectSharedPreset = (presetId: string) => {
    const preset = WORKFLOW_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const cloned = clonePresetNodes(preset);
    setNodes(cloned);
    evaluatePipeline(cloned, { forceRefresh: false });
  };

  const evalRequestIdRef = useRef(0);

  // Auto-evaluation on mounting to seed workspace immediately
  useEffect(() => {
    evaluatePipeline(undefined, { forceRefresh: false });
  }, []);

  const evaluatePipeline = async (
    overrideNodes?: AgentNode[],
    options?: { forceRefresh?: boolean }
  ) => {
    const requestId = ++evalRequestIdRef.current;
    const activeNodes = Array.isArray(overrideNodes) ? overrideNodes : nodes;
    const forceRefresh = options?.forceRefresh ?? !Array.isArray(overrideNodes);
    setIsEvaluating(true);
    setEvaluationError(null);
    try {
      // Parallel requests to avoid multi-stop lag
      const [evalRes, metricRes] = await Promise.all([
        fetch('/api/evaluate-architecture', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nodes: activeNodes, forceRefresh })
        }),
        fetch('/api/compute-differential-metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nodes: activeNodes })
        })
      ]);

      const [evalData, metricData] = await Promise.all([
        evalRes.json().catch(() => ({})),
        metricRes.json().catch(() => ({}))
      ]);

      if (requestId !== evalRequestIdRef.current) return;

      if (metricRes.ok && metricData.comparison) {
        setComparison(metricData.comparison);
      }

      if (evalRes.ok && evalData.evaluation) {
        setEvaluation(evalData.evaluation);
      } else {
        setEvaluationError(
          evalData?.error || 'Unable to evaluate architecture right now. Please try again.'
        );
      }
    } catch {
      if (requestId !== evalRequestIdRef.current) return;
      setEvaluationError('Network error while contacting the evaluation service. Please retry.');
    } finally {
      if (requestId === evalRequestIdRef.current) {
        setIsEvaluating(false);
      }
    }
  };

  const handleAddNode = (type: NodeType) => {
    const id = `node-${Date.now()}`;
    const formattedName = type === 'validation_gate' 
      ? 'Validation Gate Stage' 
      : `New ${type.charAt(0).toUpperCase() + type.slice(1)} Stage`;

    const newNode: AgentNode = {
      id,
      name: formattedName,
      type,
      priority: getDefaultPriorityForNode({ type, tools: [] }),
      model: type === 'router' || type === 'hitl' ? 'claude-3-5-sonnet' : 'claude-3-5-haiku',
      description: type === 'validation_gate' 
        ? 'Enforces automated error rate, latency, or custom thresholds on active runs.'
        : 'Configure standard functional responsibilities.',
      prompt: type === 'validation_gate'
        ? 'Verify that transaction discrepancy is zero and active latency matches expectations. Return structured JSON pass/fail result.'
        : type === 'trigger'
          ? 'Verify credential bearer token in headers and apply rate limits. Return structured JSON event payload.'
          : 'Instruction details...',
      tools: [],
      ...(type === 'validation_gate' ? {
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 1.5%'
      } : {}),
      ...(type === 'router' ? {
        routerCondition: 'Routing Success'
      } : {})
    };
    setNodes((prev) => [...prev, newNode]);
  };

  const handleUpdateNode = (id: string, updated: Partial<AgentNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...updated } : n)));
  };

  const handleRemoveNode = (id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleResetToDefault = () => {
    setNodes(initialNodes);
    evaluatePipeline(initialNodes, { forceRefresh: false });
  };

  const handleGeneratePitch = async (form: PitchForm) => {
    setIsGeneratingPitch(true);
    setPitchError(null);
    try {
      const response = await fetch('/api/generate-pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ form, nodes })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.responses) {
        setPitchAnswers(data.responses);
      } else {
        setPitchError(
          data?.error || 'Failed to generate application pitch responses. Please try again.'
        );
      }
    } catch {
      setPitchError('Network error while generating application essays. Please retry.');
    } finally {
      setIsGeneratingPitch(false);
    }
  };

  const handleSendChatMessage = async (content: string) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content,
      timestamp
    };
    
    setChatHistory(prev => [...prev, userMsg]);
    setIsSendingChat(true);
    setChatError(null);

    try {
      const response = await fetch('/api/chat-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...chatHistory, userMsg],
          nodes
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.response) {
        setChatError(
          data?.error || 'Advisor consultation could not be completed. Please try again.'
        );
        return;
      }

      setChatHistory(prev => [
        ...prev,
        {
          id: `msg-rep-${Date.now()}`,
          role: 'assistant',
          content: data.response,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch {
      setChatError('Network error while contacting the Systems Architect Co-Pilot.');
    } finally {
      setIsSendingChat(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fdfdfc] text-[#1a1a1a] font-serif antialiased pb-16 px-4 sm:px-8 lg:px-12" id="applet-root-container">
      {/* Editorial Header */}
      <header className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-start sm:items-end border-b border-[#1a1a1a] pb-6 pt-8 mb-6 gap-4" id="main-navigation-header">
        <div className="max-w-xl">
          <p className="text-[10px] uppercase tracking-[0.22em] font-sans mb-2 text-[#777]">
            Agentic Pipeline &amp; Multi-Cloud Strategy Studio
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif leading-[0.98] font-medium tracking-tight italic text-[#1a1a1a]">
            The Agentic Orchestration Layer
          </h1>
        </div>
        <div className="flex items-center gap-5 self-start sm:self-end">
          <a
            href="https://agentic-ai-accelerator.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider font-sans font-bold text-[#1a1a1a] hover:underline whitespace-nowrap shrink-0"
          >
            Accelerator Portal <ArrowUpRight className="h-3.5 w-3.5 inline" />
          </a>
        </div>
      </header>

      {/* Shared Top Pipeline Bar (Always Synced Across Both Role Tabs) */}
      <section
        id="shared-top-pipeline-bar"
        className="max-w-7xl mx-auto bg-white border border-gray-300 mb-6"
      >
        <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Left: Preset Selector + Cloud Provider Selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 border border-gray-300 bg-[#fafafa] px-2.5 py-1.5">
              <Layers className="h-3.5 w-3.5 text-[#1a1a1a] shrink-0" />
              <label
                htmlFor="select-shared-preset"
                className="text-[9.5px] font-sans font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap"
              >
                Blueprint
              </label>
              <select
                id="select-shared-preset"
                value={activePresetId}
                onChange={(e) => handleSelectSharedPreset(e.target.value)}
                className="bg-transparent text-[11px] font-sans font-bold text-[#1a1a1a] focus:outline-none cursor-pointer pr-1 max-w-[210px] truncate"
              >
                {activePresetId === 'custom' && (
                  <option value="custom">Custom Pipeline ({nodes.length} stages)</option>
                )}
                {WORKFLOW_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-2 border border-gray-300 bg-[#fafafa] px-2.5 py-1.5">
              <Cloud className="h-3.5 w-3.5 text-[#1a1a1a] shrink-0" />
              <label
                htmlFor="select-shared-cloud-provider"
                className="text-[9.5px] font-sans font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap"
              >
                Cloud Provider
              </label>
              <select
                id="select-shared-cloud-provider"
                value={cloudProvider}
                onChange={(e) => setCloudProvider(e.target.value as CloudProviderId)}
                className="bg-transparent text-[11px] font-sans font-bold uppercase tracking-wider text-[#1a1a1a] focus:outline-none cursor-pointer pr-1"
              >
                {CLOUD_PROVIDER_LIST.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.shortName} — {provider.serverlessCompute}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Clean Unboxed Live Metadata + Primary Evaluate Action */}
          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-sans text-gray-600">
              <span className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
                {sharedPipelineStats.stageCount} stages
              </span>
              <span aria-hidden="true" className="text-gray-300">·</span>
              <span className="font-mono tabular-nums">
                {sharedPipelineStats.safeguards} safeguard{sharedPipelineStats.safeguards === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true" className="text-gray-300">·</span>
              <span className="font-mono tabular-nums">
                {sharedPipelineStats.readinessPct}% validation
              </span>
              {evaluation && (
                <>
                  <span aria-hidden="true" className="text-gray-300">·</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700">
                    {evaluation.overallScore}% eligibility
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              id="btn-shared-evaluate"
              onClick={() => evaluatePipeline(undefined, { forceRefresh: true })}
              disabled={isEvaluating}
              className="inline-flex items-center gap-2 px-4 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.16em] bg-[#1a1a1a] text-white hover:bg-gray-800 transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
              {isEvaluating ? 'Evaluating...' : 'Evaluate Architecture'}
            </button>
          </div>
        </div>

        {/* 2-Tab Role Workspace Switcher */}
        <div
          role="tablist"
          aria-label="Workspace role views"
          className="grid grid-cols-1 sm:grid-cols-2 border-t border-[#1a1a1a]"
        >
          <button
            type="button"
            role="tab"
            id="role-tab-developer"
            aria-selected={activeRoleTab === 'developer'}
            onClick={() => setActiveRoleTab('developer')}
            className={`flex items-center justify-between gap-3 px-5 py-3.5 text-left transition cursor-pointer ${
              activeRoleTab === 'developer'
                ? 'bg-[#1a1a1a] text-white'
                : 'bg-[#fafafa] text-gray-700 hover:bg-white hover:text-[#1a1a1a]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Code2 className="h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-sans font-bold uppercase tracking-[0.16em] whitespace-nowrap">
                  01. Developer &amp; Architect
                </div>
                <p
                  className={`text-[11px] font-serif truncate ${
                    activeRoleTab === 'developer' ? 'text-gray-300' : 'text-gray-500'
                  }`}
                >
                  Pipeline canvas, {activeCloud.serverlessCompute} LLD code, Mermaid HLD/LLD &amp; simulators
                </p>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 ${
                activeRoleTab === 'developer' ? 'text-emerald-400' : 'text-gray-400'
              }`}
            >
              {activeRoleTab === 'developer' ? 'Active View' : 'Switch'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="role-tab-business"
            aria-selected={activeRoleTab === 'business'}
            onClick={() => setActiveRoleTab('business')}
            className={`flex items-center justify-between gap-3 px-5 py-3.5 text-left border-t sm:border-t-0 sm:border-l border-[#1a1a1a] transition cursor-pointer ${
              activeRoleTab === 'business'
                ? 'bg-[#1a1a1a] text-white'
                : 'bg-[#fafafa] text-gray-700 hover:bg-white hover:text-[#1a1a1a]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Briefcase className="h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-sans font-bold uppercase tracking-[0.16em] whitespace-nowrap">
                  02. Business &amp; Finance Owner
                </div>
                <p
                  className={`text-[11px] font-serif truncate ${
                    activeRoleTab === 'business' ? 'text-gray-300' : 'text-gray-500'
                  }`}
                >
                  Monthly spend calculator, ROI benchmarks, read-only flow &amp; executive brief export
                </p>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 ${
                activeRoleTab === 'business' ? 'text-emerald-400' : 'text-gray-400'
              }`}
            >
              {activeRoleTab === 'business' ? 'Active View' : 'Switch'}
            </span>
          </button>
        </div>
      </section>

      {/* TAB 1: DEVELOPER & ARCHITECT WORKSPACE (Default) */}
      {activeRoleTab === 'developer' && (
        <div className="max-w-7xl mx-auto space-y-10" id="developer-architect-workspace">
          {/* Primary Engineering Grid: Architecture Canvas + Engineering Governance/Co-Pilot Sidebar */}
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="dashboard-layout-grid">
            <div className="lg:col-span-8">
              <div className="bg-white border border-gray-200 p-6">
                <ArchitectureCanvas
                  nodes={nodes}
                  onAddNode={handleAddNode}
                  onUpdateNode={handleUpdateNode}
                  onRemoveNode={handleRemoveNode}
                  isEvaluating={isEvaluating}
                  onTriggerEvaluate={evaluatePipeline}
                  onReorderNodes={setNodes}
                  onResetToDefault={handleResetToDefault}
                  dryRunNodeStates={dryRunNodeStates}
                  cloudProvider={cloudProvider}
                  onCloudProviderChange={setCloudProvider}
                  onJumpToFlowchart={handleJumpToMermaidFlowchart}
                />
              </div>
            </div>

            <aside className="lg:col-span-4">
              <div className="bg-white border border-gray-200 p-6 lg:sticky lg:top-6">
                <AcceleratorAdvisor
                  evaluation={evaluation}
                  evaluationError={evaluationError}
                  isEvaluating={isEvaluating}
                  onRetryEvaluate={() => evaluatePipeline(undefined, { forceRefresh: true })}
                  onDismissEvaluationError={() => setEvaluationError(null)}
                  nodes={nodes}
                  onGeneratePitch={handleGeneratePitch}
                  pitchAnswers={pitchAnswers}
                  pitchError={pitchError}
                  onDismissPitchError={() => setPitchError(null)}
                  isGeneratingPitch={isGeneratingPitch}
                  chatHistory={chatHistory}
                  chatError={chatError}
                  onDismissChatError={() => setChatError(null)}
                  onSendMessage={handleSendChatMessage}
                  isSendingChat={isSendingChat}
                  allowedTabs={['governance', 'chat']}
                  defaultTab="governance"
                  cloudProvider={cloudProvider}
                  showAgenticIntegration={true}
                  onLoadOpenHandsPreset={() => handleSelectSharedPreset('openhands-pr-resolver')}
                  onOpenOpenHandsWorkbench={handleOpenOpenHandsWorkbench}
                />
              </div>
            </aside>
          </main>

          {/* Mermaid.js Architecture Flowchart Visualizer & Downloadable PNG/SVG Exporter */}
          <PipelineMermaidExporter nodes={nodes} cloudProvider={cloudProvider} />

          {/* Backend Engineering Workbench: Cloud LLD Code, Specs, Mermaid HLD/LLD, Payload Dry-Run & Endpoint Simulator */}
          <BackendWorkbench
            nodes={nodes}
            cloudProvider={cloudProvider}
            onCloudProviderChange={setCloudProvider}
            onDryRunNodeStatesChange={setDryRunNodeStates}
            requestedSpecFormat={workbenchSpecRequest}
            onImportNodes={(importedNodes) => {
              setNodes(importedNodes);
              evaluatePipeline(importedNodes, { forceRefresh: false });
            }}
          />
        </div>
      )}

      {/* TAB 2: BUSINESS & FINANCE OWNER WORKSPACE */}
      {activeRoleTab === 'business' && (
        <main className="max-w-7xl mx-auto">
          <BusinessFinanceView
            nodes={nodes}
            cloudProvider={cloudProvider}
            comparison={comparison}
            evaluation={evaluation}
            evaluationError={evaluationError}
            isEvaluating={isEvaluating}
            onRetryEvaluate={() => evaluatePipeline(undefined, { forceRefresh: true })}
            onDismissEvaluationError={() => setEvaluationError(null)}
            onGeneratePitch={handleGeneratePitch}
            pitchAnswers={pitchAnswers}
            pitchError={pitchError}
            onDismissPitchError={() => setPitchError(null)}
            isGeneratingPitch={isGeneratingPitch}
            chatHistory={chatHistory}
            chatError={chatError}
            onDismissChatError={() => setChatError(null)}
            onSendMessage={handleSendChatMessage}
            isSendingChat={isSendingChat}
            monthlyRuns={monthlyRuns}
            onMonthlyRunsChange={setMonthlyRuns}
            onSwitchToDeveloper={() => {
              setActiveRoleTab('developer');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </main>
      )}

      <footer className="max-w-7xl mx-auto mt-16 pt-6 border-t border-[#1a1a1a] flex flex-col sm:flex-row justify-between items-center text-[10px] font-sans uppercase tracking-[0.18em] text-[#777] gap-4">
        <div>Lattice Multi-Cloud Agentic Strategy Workspace</div>
        <div>Active Cloud: {activeCloud.name} · {activeCloud.serverlessCompute}</div>
      </footer>
    </div>
  );
}
