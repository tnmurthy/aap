import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Code2,
  Play,
  StepForward,
  RotateCcw,
  Copy,
  Check,
  Download,
  Upload,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  PauseCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Terminal,
  Braces,
  FileJson,
  Lock,
  Cpu,
  Clock,
  RefreshCw,
  Wrench,
  Server,
  GitCompare,
  Cloud
} from 'lucide-react';
import {
  AgentNode,
  DryRunNodeStatus,
  DryRunScenario,
  DryRunStepTrace
} from '../types';
import { generateBackendSpec } from '../utils/backendSpecGenerator';
import {
  executeDryRunStep,
  getSamplePayloadsForPipeline
} from '../utils/dryRunSimulator';
import {
  CLOUD_PROVIDERS,
  CLOUD_PROVIDER_LIST,
  CloudProviderId
} from '../utils/cloudProviders';
import { generateCloudInfraCode } from '../utils/cloudInfraCodeGenerator';
import {
  generateOpenHandsArtifacts,
  OpenHandsArtifactFormat
} from '../utils/openhandsCodeGenerator';
import EndpointSimulatorPanel from './EndpointSimulatorPanel';
import ArchitectureDiagramsPanel from './ArchitectureDiagramsPanel';

export type SpecFormatTab = 'infra' | 'openhands' | 'asl' | 'openapi' | 'iam' | 'manifest';

interface BackendWorkbenchProps {
  nodes: AgentNode[];
  cloudProvider?: CloudProviderId;
  onCloudProviderChange?: (provider: CloudProviderId) => void;
  onDryRunNodeStatesChange?: (states: Record<string, DryRunNodeStatus>) => void;
  onImportNodes?: (nodes: AgentNode[]) => void;
  requestedSpecFormat?: { format: SpecFormatTab; nonce: number } | null;
}

type WorkbenchTab = 'spec' | 'diagrams' | 'dryrun' | 'endpoint';
type RunOverallStatus =
  | 'idle'
  | 'running'
  | 'paused_hitl'
  | 'completed'
  | 'blocked'
  | 'failed';

const SCENARIO_OPTIONS: {
  id: DryRunScenario;
  label: string;
  desc: string;
}[] = [
  {
    id: 'normal',
    label: 'Happy Path',
    desc: 'Standard payload, healthy tools'
  },
  {
    id: 'high_liability',
    label: 'High-Liability',
    desc: 'Escalated route & HITL review'
  },
  {
    id: 'gate_breach',
    label: 'Gate Breach',
    desc: 'Trips Validation Gate quarantine'
  },
  {
    id: 'tool_timeout',
    label: 'Tool 503 Timeout',
    desc: 'Injects backoff retry / DLQ test'
  }
];

const VALID_NODE_TYPES = new Set([
  'trigger',
  'router',
  'worker',
  'hitl',
  'synthesizer',
  'output',
  'validation_gate'
]);
const VALID_MODELS = new Set([
  'claude-3-5-sonnet',
  'claude-3-5-haiku',
  'claude-3-opus',
  'custom'
]);

export default function BackendWorkbench({
  nodes,
  cloudProvider: controlledCloudProvider,
  onCloudProviderChange,
  onDryRunNodeStatesChange,
  onImportNodes,
  requestedSpecFormat
}: BackendWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('spec');
  const [internalCloudProvider, setInternalCloudProvider] = useState<CloudProviderId>('aws');
  const [specFormat, setSpecFormat] = useState<SpecFormatTab>('infra');
  const [openHandsFormat, setOpenHandsFormat] = useState<OpenHandsArtifactFormat>('python_sdk');
  const [copiedSpec, setCopiedSpec] = useState(false);

  useEffect(() => {
    if (!requestedSpecFormat) return;
    setActiveTab('spec');
    setSpecFormat(requestedSpecFormat.format);
  }, [requestedSpecFormat]);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cloudProvider = controlledCloudProvider ?? internalCloudProvider;
  const setCloudProvider = (next: CloudProviderId) => {
    setInternalCloudProvider(next);
    onCloudProviderChange?.(next);
  };

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  // Compile Backend Specs & Cloud-Specific LLD Infrastructure Code live from active nodes + selected cloud provider
  const specBundle = useMemo(
    () => generateBackendSpec(nodes, cloudProvider),
    [nodes, cloudProvider]
  );

  const infraCodeBundle = useMemo(
    () => generateCloudInfraCode(nodes, cloudProvider),
    [nodes, cloudProvider]
  );

  const openHandsBundle = useMemo(
    () => generateOpenHandsArtifacts(nodes, cloudProvider),
    [nodes, cloudProvider]
  );

  const activeSpecArtifact = useMemo(() => {
    switch (specFormat) {
      case 'infra':
        return {
          filename: infraCodeBundle.filename,
          title: infraCodeBundle.title,
          subtitle: infraCodeBundle.subtitle,
          content: infraCodeBundle.code,
          mimeType: 'text/typescript;charset=utf-8',
          copyLabel: 'Copy Code'
        };
      case 'openhands': {
        const oh = openHandsBundle[openHandsFormat];
        return {
          filename: oh.filename,
          title: oh.title,
          subtitle: oh.subtitle,
          content: oh.code,
          mimeType: oh.mimeType,
          copyLabel: oh.copyLabel
        };
      }
      case 'asl':
        return {
          filename: activeCloud.orchestratorFilename,
          title: `${activeCloud.orchestratorSpecLabel} (${activeCloud.shortName})`,
          subtitle: `Compiled for ${activeCloud.orchestratorService} with exponential backoff retries, ${activeCloud.queueDlqService} catch blocks, and ${activeCloud.hitlCallbackMechanism}.`,
          content: JSON.stringify(specBundle.stepFunctionsAsl, null, 2),
          mimeType: 'application/json;charset=utf-8',
          copyLabel: 'Copy JSON'
        };
      case 'openapi':
        return {
          filename: `openapi-3.1-${cloudProvider}-contracts.json`,
          title: `OpenAPI 3.1 Ingress & Tool Contracts (${activeCloud.shortName})`,
          subtitle: `Strict JSON request/response schemas for ${activeCloud.ingressService} and every attached backend tool.`,
          content: JSON.stringify(specBundle.openApiSpec, null, 2),
          mimeType: 'application/json;charset=utf-8',
          copyLabel: 'Copy JSON'
        };
      case 'iam':
        return {
          filename: activeCloud.iamFilename,
          title: `${activeCloud.iamServiceLabel} (${activeCloud.name})`,
          subtitle: `Least-privilege policy statements restricted strictly to ${activeCloud.llmService} models and active sandbox tools.`,
          content: JSON.stringify(specBundle.iamPolicy, null, 2),
          mimeType: 'application/json;charset=utf-8',
          copyLabel: 'Copy JSON'
        };
      case 'manifest':
        return {
          filename: `aegis-pipeline-${cloudProvider}-manifest.json`,
          title: `Portable Multi-Cloud Pipeline Manifest (${activeCloud.shortName})`,
          subtitle:
            'Versioned blueprint combining node definitions and runtime contracts. Can be re-imported directly into this workspace.',
          content: JSON.stringify(specBundle.pipelineManifest, null, 2),
          mimeType: 'application/json;charset=utf-8',
          copyLabel: 'Copy JSON'
        };
    }
  }, [
    specFormat,
    specBundle,
    infraCodeBundle,
    openHandsBundle,
    openHandsFormat,
    activeCloud,
    cloudProvider
  ]);

  // Dry-Run Simulator State
  const samplePayloads = useMemo(() => getSamplePayloadsForPipeline(nodes), [nodes]);
  const pipelineSignature = useMemo(
    () => nodes.map((n) => `${n.id}:${n.type}`).join('|'),
    [nodes]
  );

  const [payloadText, setPayloadText] = useState<string>(() =>
    JSON.stringify(samplePayloads[0]?.payload ?? {}, null, 2)
  );
  const [scenario, setScenario] = useState<DryRunScenario>('normal');
  const [runStatus, setRunStatus] = useState<RunOverallStatus>('idle');
  const [traces, setTraces] = useState<DryRunStepTrace[]>([]);
  const [expandedTraceSteps, setExpandedTraceSteps] = useState<Record<number, boolean>>({});
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [liveState, setLiveState] = useState<Record<string, unknown> | null>(null);
  const [pausedHitlIndex, setPausedHitlIndex] = useState<number | null>(null);

  const autoRunTimerRef = useRef<number | null>(null);
  const isAutoRunningRef = useRef<boolean>(false);

  const clearAutoRunTimer = () => {
    if (autoRunTimerRef.current !== null) {
      window.clearTimeout(autoRunTimerRef.current);
      autoRunTimerRef.current = null;
    }
    isAutoRunningRef.current = false;
  };

  // Validate JSON payload live
  const parsedPayloadResult = useMemo(() => {
    try {
      const parsed = JSON.parse(payloadText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { valid: false as const, error: 'Root payload must be a JSON object ({ ... }).' };
      }
      return { valid: true as const, value: parsed as Record<string, unknown> };
    } catch (err: any) {
      return { valid: false as const, error: err?.message || 'Invalid JSON syntax.' };
    }
  }, [payloadText]);

  // Reset simulator and refresh sample payload when node sequence changes significantly
  useEffect(() => {
    clearAutoRunTimer();
    setTraces([]);
    setCurrentStepIdx(0);
    setLiveState(null);
    setPausedHitlIndex(null);
    setRunStatus('idle');
    setExpandedTraceSteps({});
    onDryRunNodeStatesChange?.({});
    if (samplePayloads[0]) {
      setPayloadText(JSON.stringify(samplePayloads[0].payload, null, 2));
      setScenario(samplePayloads[0].recommendedScenario);
    }
  }, [pipelineSignature]);

  useEffect(() => {
    return () => clearAutoRunTimer();
  }, []);

  const syncFlowchartStates = (
    nextTraces: DryRunStepTrace[],
    runningNodeId?: string
  ) => {
    if (!onDryRunNodeStatesChange) return;
    const map: Record<string, DryRunNodeStatus> = {};
    nextTraces.forEach((t) => {
      map[t.nodeId] = t.status;
    });
    if (runningNodeId) {
      map[runningNodeId] = 'running';
    }
    onDryRunNodeStatesChange(map);
  };

  const handleResetDryRun = () => {
    clearAutoRunTimer();
    setTraces([]);
    setCurrentStepIdx(0);
    setLiveState(null);
    setPausedHitlIndex(null);
    setRunStatus('idle');
    setExpandedTraceSteps({});
    onDryRunNodeStatesChange?.({});
  };

  const executeSingleStep = (
    stepIndex: number,
    baseState: Record<string, unknown>,
    existingTraces: DryRunStepTrace[],
    continueAuto: boolean
  ) => {
    if (stepIndex >= nodes.length) {
      clearAutoRunTimer();
      setRunStatus('completed');
      syncFlowchartStates(existingTraces);
      return;
    }

    const node = nodes[stepIndex];
    const { trace, nextState } = executeDryRunStep({
      node,
      stepNumber: stepIndex + 1,
      currentState: baseState,
      scenario
    });

    const updatedTraces = [...existingTraces, trace];
    setTraces(updatedTraces);
    setLiveState(nextState);
    setCurrentStepIdx(stepIndex + 1);

    if (trace.status === 'paused') {
      clearAutoRunTimer();
      setPausedHitlIndex(stepIndex);
      setRunStatus('paused_hitl');
      setExpandedTraceSteps((prev) => ({ ...prev, [trace.stepNumber]: true }));
      syncFlowchartStates(updatedTraces);
      return;
    }

    if (trace.status === 'blocked') {
      clearAutoRunTimer();
      setRunStatus('blocked');
      setExpandedTraceSteps((prev) => ({ ...prev, [trace.stepNumber]: true }));
      syncFlowchartStates(updatedTraces);
      return;
    }

    if (trace.status === 'failed') {
      clearAutoRunTimer();
      setRunStatus('failed');
      setExpandedTraceSteps((prev) => ({ ...prev, [trace.stepNumber]: true }));
      syncFlowchartStates(updatedTraces);
      return;
    }

    if (stepIndex + 1 >= nodes.length) {
      clearAutoRunTimer();
      setRunStatus('completed');
      syncFlowchartStates(updatedTraces);
      return;
    }

    if (continueAuto && isAutoRunningRef.current) {
      const nextNode = nodes[stepIndex + 1];
      syncFlowchartStates(updatedTraces, nextNode.id);
      autoRunTimerRef.current = window.setTimeout(() => {
        executeSingleStep(stepIndex + 1, nextState, updatedTraces, true);
      }, 420);
    } else {
      setRunStatus('idle');
      syncFlowchartStates(updatedTraces);
    }
  };

  const handleRunAll = () => {
    if (!parsedPayloadResult.valid || nodes.length === 0) return;
    clearAutoRunTimer();
    setTraces([]);
    setCurrentStepIdx(0);
    setPausedHitlIndex(null);
    setExpandedTraceSteps({});
    setRunStatus('running');
    isAutoRunningRef.current = true;

    const initialPayload = parsedPayloadResult.value;
    setLiveState(initialPayload);
    syncFlowchartStates([], nodes[0].id);

    autoRunTimerRef.current = window.setTimeout(() => {
      executeSingleStep(0, initialPayload, [], true);
    }, 320);
  };

  const handleStepNext = () => {
    if (!parsedPayloadResult.valid || nodes.length === 0) return;
    if (runStatus === 'paused_hitl' || runStatus === 'running') return;
    clearAutoRunTimer();

    // If finished or blocked/failed, start fresh from step 0
    if (
      runStatus === 'completed' ||
      runStatus === 'blocked' ||
      runStatus === 'failed' ||
      currentStepIdx >= nodes.length
    ) {
      const initialPayload = parsedPayloadResult.value;
      setExpandedTraceSteps({});
      executeSingleStep(0, initialPayload, [], false);
      return;
    }

    const baseState = liveState ?? parsedPayloadResult.value;
    executeSingleStep(currentStepIdx, baseState, traces, false);
  };

  const handleHitlDecision = (decision: 'approved' | 'rejected') => {
    if (pausedHitlIndex === null) return;
    const hitlNode = nodes[pausedHitlIndex];
    if (!hitlNode) return;

    const priorTraces = traces.slice(0, pausedHitlIndex);
    const inputBeforeHitl =
      traces[pausedHitlIndex]?.inputSnapshot ?? liveState ?? {};

    const { trace, nextState } = executeDryRunStep({
      node: hitlNode,
      stepNumber: pausedHitlIndex + 1,
      currentState: inputBeforeHitl,
      scenario,
      hitlDecision: decision
    });

    const updatedTraces = [...priorTraces, trace];
    setTraces(updatedTraces);
    setLiveState(nextState);
    setPausedHitlIndex(null);

    if (decision === 'rejected') {
      setRunStatus('blocked');
      setExpandedTraceSteps((prev) => ({ ...prev, [trace.stepNumber]: true }));
      syncFlowchartStates(updatedTraces);
      return;
    }

    const nextIdx = pausedHitlIndex + 1;
    setCurrentStepIdx(nextIdx);

    if (nextIdx >= nodes.length) {
      setRunStatus('completed');
      syncFlowchartStates(updatedTraces);
      return;
    }

    // Resume automatic execution through remaining stages
    setRunStatus('running');
    isAutoRunningRef.current = true;
    syncFlowchartStates(updatedTraces, nodes[nextIdx].id);
    autoRunTimerRef.current = window.setTimeout(() => {
      executeSingleStep(nextIdx, nextState, updatedTraces, true);
    }, 420);
  };

  const handleCopySpec = async () => {
    try {
      await navigator.clipboard.writeText(activeSpecArtifact.content);
      setCopiedSpec(true);
      window.setTimeout(() => setCopiedSpec(false), 1800);
    } catch {
      // Clipboard API may be restricted in some iframe contexts
    }
  };

  const handleDownloadSpec = () => {
    const blob = new Blob([activeSpecArtifact.content], {
      type: activeSpecArtifact.mimeType
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeSpecArtifact.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportManifestFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportNodes) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const candidateNodes = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.nodes)
            ? parsed.nodes
            : null;

        if (!candidateNodes || candidateNodes.length === 0) {
          setImportFeedback({
            type: 'error',
            message: 'JSON file must contain a non-empty "nodes" array.'
          });
          return;
        }

        const isValid = candidateNodes.every(
          (n: any) =>
            n &&
            typeof n.id === 'string' &&
            typeof n.name === 'string' &&
            VALID_NODE_TYPES.has(n.type) &&
            VALID_MODELS.has(n.model) &&
            typeof n.description === 'string' &&
            typeof n.prompt === 'string' &&
            Array.isArray(n.tools)
        );

        if (!isValid) {
          setImportFeedback({
            type: 'error',
            message: 'Manifest nodes failed schema validation (check node types, models, and tools).'
          });
          return;
        }

        onImportNodes(candidateNodes);
        setImportFeedback({
          type: 'success',
          message: `Imported ${candidateNodes.length} pipeline nodes from ${file.name}.`
        });
        window.setTimeout(() => setImportFeedback(null), 4000);
      } catch {
        setImportFeedback({
          type: 'error',
          message: 'Could not parse JSON manifest file.'
        });
      }
    };
    reader.readAsText(file);
  };

  // Aggregate Dry-Run Telemetry
  const traceTelemetry = useMemo(() => {
    const totalMs = traces.reduce((acc, t) => acc + t.durationMs, 0);
    const totalCost = traces.reduce((acc, t) => acc + t.estimatedCostUsd, 0);
    const totalRetries = traces.reduce((acc, t) => acc + t.retries, 0);
    const totalTokens = traces.reduce(
      (acc, t) => acc + t.inputTokens + t.outputTokens,
      0
    );
    return {
      totalMs,
      totalCost,
      totalRetries,
      totalTokens
    };
  }, [traces]);

  const toggleTraceExpand = (stepNum: number) => {
    setExpandedTraceSteps((prev) => ({
      ...prev,
      [stepNum]: !prev[stepNum]
    }));
  };

  return (
    <section
      id="backend-engineering-workbench"
      className="max-w-7xl mx-auto mt-10 bg-[#fdfdfc] border border-gray-200 rounded-sm p-6 shadow-sm space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1a1a1a] pb-4">
        <div>
          <span className="text-[10px] uppercase tracking-[0.25em] font-sans text-[#777] block mb-1">
            Engineering Handoff &amp; Runtime Verification
          </span>
          <h2 className="text-2xl font-serif italic text-[#1a1a1a] leading-tight">
            Multi-Cloud Backend Spec, Mermaid HLD/LLD &amp; Simulators
          </h2>
          <p className="text-xs text-gray-500 font-serif mt-1 max-w-2xl">
            Compile buildable specs and Projected vs. Recommended Mermaid HLD/LLD diagrams across AWS, GCP, Azure, and Kubernetes—then dry-run full pipelines or trigger per-agent endpoints.
          </p>
        </div>

        {/* Cloud Provider Dropdown + Primary Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 self-start md:self-auto">
          <div className="inline-flex items-center gap-2 border border-gray-300 bg-[#fafafa] px-3 py-1.5">
            <Cloud className="h-3.5 w-3.5 text-[#1a1a1a] flex-shrink-0" />
            <label
              htmlFor="select-cloud-provider-workbench"
              className="text-[9px] font-sans font-bold uppercase tracking-[0.15em] text-gray-500 whitespace-nowrap"
            >
              Cloud Provider
            </label>
            <select
              id="select-cloud-provider-workbench"
              value={cloudProvider}
              onChange={(e) => setCloudProvider(e.target.value as CloudProviderId)}
              className="rounded-none bg-transparent text-[10.5px] font-sans font-bold uppercase tracking-wider text-[#1a1a1a] focus:outline-none cursor-pointer pr-1"
            >
              {CLOUD_PROVIDER_LIST.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.shortName} ({provider.serverlessCompute})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center border border-[#1a1a1a] bg-white">
            <button
              type="button"
              id="tab-backend-spec"
              onClick={() => setActiveTab('spec')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] transition cursor-pointer ${
                activeTab === 'spec'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-[#1a1a1a]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Backend Spec
            </button>
            <button
              type="button"
              id="tab-hld-lld-diagrams"
              onClick={() => setActiveTab('diagrams')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] border-l border-[#1a1a1a] transition cursor-pointer ${
                activeTab === 'diagrams'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-[#1a1a1a]'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              HLD / LLD &amp; Cloud RFC
            </button>
            <button
              type="button"
              id="tab-payload-dry-run"
              onClick={() => setActiveTab('dryrun')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] border-l border-[#1a1a1a] transition cursor-pointer ${
                activeTab === 'dryrun'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-[#1a1a1a]'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              Payload Dry-Run
            </button>
            <button
              type="button"
              id="tab-endpoint-simulator"
              onClick={() => setActiveTab('endpoint')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] border-l border-[#1a1a1a] transition cursor-pointer ${
                activeTab === 'endpoint'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-[#1a1a1a]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              Endpoint Simulator
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: BACKEND SPEC & CONTRACTS */}
      {activeTab === 'spec' && (
        <div className="space-y-6" id="panel-backend-spec">
          {/* Active Cloud Compute Target Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-300 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Cloud className="h-3.5 w-3.5 text-[#1a1a1a]" />
              <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                Active Target: {activeCloud.name}
              </span>
              <span className="text-[11px] font-serif text-gray-500">
                Compute: <strong className="text-[#1a1a1a]">{activeCloud.serverlessCompute}</strong> · Orchestrator: {activeCloud.orchestratorService} · LLM: {activeCloud.llmService}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {CLOUD_PROVIDER_LIST.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCloudProvider(p.id)}
                  className={`px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer ${
                    cloudProvider === p.id
                      ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                      : 'bg-[#fafafa] text-gray-600 border-gray-200 hover:border-[#1a1a1a]'
                  }`}
                >
                  {p.shortName}
                </button>
              ))}
            </div>
          </div>
          {/* Quick Spec Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-gray-200 p-3">
              <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                Compiled Workflow States
              </span>
              <span className="font-mono text-lg font-bold text-[#1a1a1a]">
                {specBundle.summary.totalStates}
              </span>
              <span className="block text-[10px] font-serif text-gray-500">
                {activeCloud.serverlessCompute} + Retry &amp; DLQ
              </span>
            </div>
            <div className="bg-white border border-gray-200 p-3">
              <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                {activeCloud.llmService} Models
              </span>
              <span className="font-mono text-lg font-bold text-[#1a1a1a]">
                {specBundle.summary.uniqueModels.length}
              </span>
              <span className="block text-[10px] font-serif text-gray-500">
                Strict scoped model endpoints
              </span>
            </div>
            <div className="bg-white border border-gray-200 p-3">
              <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                OpenAPI Tool Contracts
              </span>
              <span className="font-mono text-lg font-bold text-[#1a1a1a]">
                {specBundle.summary.uniqueTools.length + 1}
              </span>
              <span className="block text-[10px] font-serif text-gray-500">
                1 ingress + {specBundle.summary.uniqueTools.length} action tools
              </span>
            </div>
            <div className="bg-white border border-gray-200 p-3">
              <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                {activeCloud.iamServiceLabel}
              </span>
              <span className="font-mono text-lg font-bold text-[#1a1a1a]">
                {specBundle.summary.iamStatementCount}
              </span>
              <span className="block text-[10px] font-serif text-gray-500">
                {specBundle.summary.hasHitlCallback
                  ? 'HITL Callback + Least-Privilege'
                  : 'Automated Least-Privilege'}
              </span>
            </div>
          </div>

          {/* Per-Node Runtime & I/O Contract Table */}
          <div className="bg-white border border-gray-300">
            <div className="px-4 py-2.5 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-[#1a1a1a]" />
                <h3 className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                  Per-Node Runtime &amp; Data Contract Matrix
                </h3>
              </div>
              <span className="text-[10px] font-mono text-gray-500">
                Auto-synced with {nodes.length} active pipeline stage{nodes.length === 1 ? '' : 's'}
              </span>
            </div>

            {specBundle.contracts.length === 0 ? (
              <div className="p-8 text-center text-xs font-serif text-gray-500">
                Add at least one node in the Architecture Canvas to compile backend runtime contracts.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/70 text-[9px] font-sans font-bold uppercase tracking-widest text-gray-500">
                      <th className="py-2.5 px-3">Step / ASL State</th>
                      <th className="py-2.5 px-3">Runtime &amp; Bedrock Model ID</th>
                      <th className="py-2.5 px-3">Timeout &amp; Retry</th>
                      <th className="py-2.5 px-3">Access Scope</th>
                      <th className="py-2.5 px-3">I/O Contract Keys</th>
                      <th className="py-2.5 px-3">On-Failure Route</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {specBundle.contracts.map((c, idx) => (
                      <tr key={c.nodeId} className="hover:bg-[#fafafa] transition-colors">
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-sans font-bold text-[#1a1a1a] text-[11px]">
                            {idx + 1}. {c.nodeName}
                          </div>
                          <div className="font-mono text-[10px] text-gray-500 mt-0.5">
                            {c.stateName}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-sans text-[11px] text-gray-800 font-medium">
                            {c.runtimeTarget}
                          </div>
                          <div className="font-mono text-[9.5px] text-gray-500 mt-0.5 break-all">
                            {c.bedrockModelId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top font-mono text-[10.5px] text-gray-700 whitespace-nowrap">
                          <div>{c.timeoutSeconds >= 3600 ? `${c.timeoutSeconds / 3600}h` : `${c.timeoutSeconds}s`} timeout</div>
                          <div className="text-[9.5px] text-gray-500">
                            {c.maxRetries}x retry ({c.backoffRate}x exp)
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <span
                            className={`inline-block px-2 py-0.5 font-sans text-[9px] font-bold uppercase tracking-wider border ${
                              c.accessScope === 'State Write'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : c.accessScope === 'Approval Lock'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : c.accessScope === 'Read-Only'
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            {c.accessScope}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top font-mono text-[9.5px] text-gray-600">
                          <div>
                            <span className="text-gray-400">IN:</span> {c.inputKeys.join(', ')}
                          </div>
                          <div className="mt-0.5 text-[#1a1a1a]">
                            <span className="text-gray-400">OUT:</span> {c.outputKeys.join(', ')}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top font-mono text-[10px] text-rose-700">
                          {c.onFailureTarget}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Code Export Artifact Viewer */}
          <div className="bg-white border border-[#1a1a1a]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 border-b border-gray-200 bg-[#fafafa]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'infra', label: `LLD Infra Code (${activeCloud.serverlessCompute})`, icon: Terminal },
                    { id: 'openhands', label: 'OpenHands Runtime & SDK', icon: Cpu },
                    { id: 'asl', label: activeCloud.orchestratorSpecLabel, icon: Braces },
                    { id: 'openapi', label: 'OpenAPI 3.1 Contracts', icon: FileJson },
                    { id: 'iam', label: activeCloud.iamServiceLabel, icon: Lock },
                    { id: 'manifest', label: 'Pipeline Manifest', icon: Code2 }
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = specFormat === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      id={`btn-spec-${item.id}`}
                      onClick={() => setSpecFormat(item.id)}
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

              <div className="flex flex-wrap items-center gap-2">
                {onImportNodes && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportManifestFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      id="btn-import-manifest"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      Import Manifest
                    </button>
                  </>
                )}
                <button
                  type="button"
                  id="btn-copy-spec"
                  onClick={handleCopySpec}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer"
                >
                  {copiedSpec ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      {activeSpecArtifact.copyLabel}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  id="btn-download-spec"
                  onClick={handleDownloadSpec}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-sans font-bold uppercase tracking-wider bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Download
                </button>
              </div>
            </div>

            {importFeedback && (
              <div
                className={`px-4 py-2 text-xs font-sans border-b flex items-center justify-between ${
                  importFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                <span>{importFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setImportFeedback(null)}
                  className="text-[10px] uppercase font-bold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {specFormat === 'openhands' && (
              <div
                className="px-4 py-2.5 border-b border-gray-200 bg-[#fdfdfc] flex flex-wrap items-center justify-between gap-3"
                id="openhands-artifact-subbar"
              >
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="OpenHands Export Formats">
                  {(
                    [
                      { id: 'python_sdk', label: 'Python SDK Agent' },
                      { id: 'docker_compose', label: 'Docker Sandbox Compose' },
                      { id: 'github_action', label: 'GitHub Action CLI' }
                    ] as const
                  ).map((sub) => {
                    const isSubActive = openHandsFormat === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        role="tab"
                        id={`btn-openhands-${sub.id}`}
                        aria-selected={isSubActive}
                        onClick={() => setOpenHandsFormat(sub.id)}
                        className={`px-3 py-1 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
                          isSubActive
                            ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                            : 'bg-white text-gray-600 border-gray-300 hover:border-[#1a1a1a] hover:text-[#1a1a1a]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10.5px] font-mono text-gray-500">
                  CodeActAgent · EventStream · {activeCloud.llmService}
                </span>
              </div>
            )}

            <div className="px-4 py-2.5 border-b border-gray-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h4 className="text-xs font-sans font-bold text-[#1a1a1a]">
                  {activeSpecArtifact.title}
                </h4>
                <p className="text-[11px] font-serif text-gray-500">
                  {activeSpecArtifact.subtitle}
                </p>
              </div>
              <span className="font-mono text-[10px] text-gray-400">
                {activeSpecArtifact.filename}
              </span>
            </div>

            <pre className="p-4 bg-[#161616] text-gray-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[420px] overflow-y-auto">
              <code>{activeSpecArtifact.content}</code>
            </pre>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE PAYLOAD DRY-RUN */}
      {activeTab === 'dryrun' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="panel-payload-dry-run">
          {/* Left Pane: Payload Input + Fault Scenario Controls */}
          <div className="lg:col-span-5 space-y-4">
            {/* Sample Payload Buttons */}
            <div className="bg-white border border-gray-300 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                  1. Trigger Event Payload (JSON)
                </span>
                <span
                  className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 border ${
                    parsedPayloadResult.valid
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {parsedPayloadResult.valid ? 'Valid JSON' : 'Syntax Error'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {samplePayloads.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setPayloadText(JSON.stringify(sample.payload, null, 2));
                      setScenario(sample.recommendedScenario);
                      handleResetDryRun();
                    }}
                    className="px-2.5 py-1 text-[10px] font-sans font-semibold bg-[#fafafa] hover:bg-[#1a1a1a] hover:text-white text-gray-700 border border-gray-300 transition cursor-pointer"
                    title={sample.description}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <textarea
                id="input-dryrun-payload"
                rows={11}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                spellCheck={false}
                className="w-full font-mono text-[11px] leading-relaxed p-3 bg-[#161616] text-emerald-300 border border-[#1a1a1a] focus:outline-none resize-y"
              />

              {!parsedPayloadResult.valid && (
                <div className="p-2 bg-rose-50 border border-rose-200 text-[10.5px] font-mono text-rose-800">
                  {parsedPayloadResult.error}
                </div>
              )}

              <p className="text-[10px] font-serif text-gray-500 italic">
                Tip: Remove <code className="font-mono bg-gray-100 px-1">authHeader</code> to test 401 ingress rejection, or edit <code className="font-mono bg-gray-100 px-1">amountUsd</code> above 50000.
              </p>
            </div>

            {/* Fault & Scenario Injection */}
            <div className="bg-white border border-gray-300 p-4 space-y-3">
              <span className="block text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a] border-b border-gray-100 pb-2">
                2. Execution Scenario &amp; Fault Injection
              </span>
              <div className="grid grid-cols-2 gap-2">
                {SCENARIO_OPTIONS.map((opt) => {
                  const selected = scenario === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      id={`btn-scenario-${opt.id}`}
                      onClick={() => {
                        setScenario(opt.id);
                        handleResetDryRun();
                      }}
                      className={`p-2.5 text-left border transition cursor-pointer ${
                        selected
                          ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                          : 'bg-[#fafafa] text-gray-800 border-gray-200 hover:border-[#1a1a1a]'
                      }`}
                    >
                      <div className="text-[10px] font-sans font-bold uppercase tracking-wider">
                        {opt.label}
                      </div>
                      <div
                        className={`text-[10px] font-serif mt-0.5 ${
                          selected ? 'text-gray-300' : 'text-gray-500'
                        }`}
                      >
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Execution Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  id="btn-dryrun-start"
                  disabled={!parsedPayloadResult.valid || nodes.length === 0 || runStatus === 'running'}
                  onClick={handleRunAll}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1a1a1a] text-white text-[10px] font-sans font-bold uppercase tracking-[0.18em] hover:bg-gray-800 transition disabled:opacity-45 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  {runStatus === 'running' ? 'Executing...' : 'Run Pipeline'}
                </button>
                <button
                  type="button"
                  id="btn-dryrun-step"
                  disabled={
                    !parsedPayloadResult.valid ||
                    nodes.length === 0 ||
                    runStatus === 'running' ||
                    runStatus === 'paused_hitl'
                  }
                  onClick={handleStepNext}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white text-[#1a1a1a] border border-[#1a1a1a] text-[10px] font-sans font-bold uppercase tracking-wider hover:bg-gray-100 transition disabled:opacity-45 cursor-pointer"
                >
                  <StepForward className="h-3.5 w-3.5" />
                  Step
                </button>
                <button
                  type="button"
                  id="btn-dryrun-reset"
                  onClick={handleResetDryRun}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-white text-gray-600 border border-gray-300 text-[10px] font-sans font-bold uppercase tracking-wider hover:text-[#1a1a1a] hover:border-[#1a1a1a] transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Right Pane: Live Execution Trace Inspector */}
          <div className="lg:col-span-7 bg-white border border-gray-300 flex flex-col">
            {/* Telemetry Header Bar */}
            <div className="p-4 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Terminal className="h-4 w-4 text-[#1a1a1a]" />
                <div>
                  <h3 className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                    Live Execution Trace Inspector
                  </h3>
                  <p className="text-[10px] font-serif text-gray-500">
                    Active nodes illuminate live on the Architecture Flowchart above.
                  </p>
                </div>
              </div>

              <span
                id="dryrun-status-pill"
                className={`px-2.5 py-1 text-[9.5px] font-mono font-bold uppercase tracking-wider border ${
                  runStatus === 'completed'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : runStatus === 'paused_hitl'
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : runStatus === 'blocked' || runStatus === 'failed'
                        ? 'bg-rose-50 text-rose-800 border-rose-300'
                        : runStatus === 'running'
                          ? 'bg-sky-50 text-sky-800 border-sky-300 animate-pulse'
                          : 'bg-white text-gray-500 border-gray-300'
                }`}
              >
                {runStatus === 'idle' && 'READY'}
                {runStatus === 'running' && 'EXECUTING...'}
                {runStatus === 'paused_hitl' && 'PAUSED · AWAITING HITL'}
                {runStatus === 'completed' && 'COMPLETED (200 OK)'}
                {runStatus === 'blocked' && 'HALTED BY SAFEGUARD'}
                {runStatus === 'failed' && 'FAILED · ROUTED TO DLQ'}
              </span>
            </div>

            {/* Compact Telemetry Metrics */}
            <div className="grid grid-cols-4 divide-x divide-gray-200 border-b border-gray-200 bg-white text-center">
              <div className="py-2.5 px-2">
                <span className="block text-[8.5px] font-sans font-bold uppercase tracking-widest text-gray-400">
                  Hops Run
                </span>
                <span className="font-mono text-xs font-bold text-[#1a1a1a]">
                  {traces.length} / {nodes.length}
                </span>
              </div>
              <div className="py-2.5 px-2">
                <span className="block text-[8.5px] font-sans font-bold uppercase tracking-widest text-gray-400">
                  Elapsed Latency
                </span>
                <span className="font-mono text-xs font-bold text-[#1a1a1a]">
                  {traceTelemetry.totalMs >= 1000
                    ? `${(traceTelemetry.totalMs / 1000).toFixed(2)}s`
                    : `${traceTelemetry.totalMs}ms`}
                </span>
              </div>
              <div className="py-2.5 px-2">
                <span className="block text-[8.5px] font-sans font-bold uppercase tracking-widest text-gray-400">
                  Single-Run Cost
                </span>
                <span className="font-mono text-xs font-bold text-[#1a1a1a]">
                  ${traceTelemetry.totalCost.toFixed(4)}
                </span>
              </div>
              <div className="py-2.5 px-2">
                <span className="block text-[8.5px] font-sans font-bold uppercase tracking-widest text-gray-400">
                  Tokens / Retries
                </span>
                <span className="font-mono text-xs font-bold text-[#1a1a1a]">
                  {traceTelemetry.totalTokens.toLocaleString()} · {traceTelemetry.totalRetries}r
                </span>
              </div>
            </div>

            {/* Live HITL Approval Callback Gate */}
            {runStatus === 'paused_hitl' && pausedHitlIndex !== null && (
              <div
                id="dryrun-hitl-gate-card"
                className="m-4 mb-0 p-4 bg-amber-50 border border-amber-400 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <PauseCircle className="h-5 w-5 text-amber-700 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-[11px] font-sans font-bold uppercase tracking-wider text-amber-900">
                      Step Functions Callback Paused — {nodes[pausedHitlIndex]?.name}
                    </h4>
                    <p className="text-xs font-serif text-amber-900 leading-relaxed">
                      Pipeline state is checkpointed and locked via <code className="font-mono text-[10px] bg-amber-100 px-1">waitForTaskToken</code>. Simulate the reviewer callback below to inspect approval resumption or rollback behavior.
                    </p>
                    <p className="font-mono text-[9.5px] text-amber-800 break-all">
                      taskToken: {traces[pausedHitlIndex]?.hitlTaskToken}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    id="btn-hitl-approve"
                    onClick={() => handleHitlDecision('approved')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 text-white text-[10px] font-sans font-bold uppercase tracking-wider hover:bg-emerald-800 transition cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Resume (SendTaskSuccess)
                  </button>
                  <button
                    type="button"
                    id="btn-hitl-reject"
                    onClick={() => handleHitlDecision('rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-700 text-white text-[10px] font-sans font-bold uppercase tracking-wider hover:bg-rose-800 transition cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject &amp; Rollback (SendTaskFailure)
                  </button>
                </div>
              </div>
            )}

            {/* Trace Timeline List */}
            <div className="p-4 space-y-3 flex-grow max-h-[540px] overflow-y-auto bg-[#fafafa]/40">
              {traces.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed border-gray-300 bg-white p-6">
                  <Play className="h-7 w-7 text-gray-300 mb-2" />
                  <h4 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                    Ready to Simulate Payload Execution
                  </h4>
                  <p className="text-xs font-serif text-gray-500 max-w-md mt-1 leading-relaxed">
                    Edit the trigger JSON on the left, choose a normal or fault-injection scenario, and click <strong>Run Pipeline</strong> or <strong>Step</strong> to trace data contracts, tool calls, retries, and gate decisions hop-by-hop.
                  </p>
                </div>
              ) : (
                traces.map((trace) => {
                  const isExpanded = Boolean(expandedTraceSteps[trace.stepNumber]);
                  return (
                    <div
                      key={`${trace.nodeId}-${trace.stepNumber}`}
                      className={`bg-white border transition ${
                        trace.status === 'blocked' || trace.status === 'failed'
                          ? 'border-rose-300'
                          : trace.status === 'paused'
                            ? 'border-amber-400'
                            : trace.status === 'retried'
                              ? 'border-orange-300'
                              : 'border-gray-200'
                      }`}
                    >
                      {/* Trace Card Header */}
                      <div className="p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 bg-[#1a1a1a] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                              {trace.stepNumber}
                            </span>
                            <span className="font-sans font-bold text-xs text-[#1a1a1a]">
                              {trace.nodeName}
                            </span>
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-gray-100 text-gray-600 border border-gray-200">
                              {trace.nodeType.replace('_', ' ')}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-gray-500">
                              <Clock className="h-3 w-3" />
                              {trace.durationMs}ms
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-mono font-bold uppercase border ${
                                trace.status === 'passed'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : trace.status === 'retried'
                                    ? 'bg-orange-50 text-orange-800 border-orange-200'
                                    : trace.status === 'paused'
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : 'bg-rose-50 text-rose-800 border-rose-300'
                              }`}
                            >
                              {trace.status === 'passed' && <CheckCircle2 className="h-3 w-3" />}
                              {trace.status === 'retried' && <RefreshCw className="h-3 w-3" />}
                              {trace.status === 'paused' && <PauseCircle className="h-3 w-3" />}
                              {(trace.status === 'blocked' || trace.status === 'failed') && (
                                <AlertTriangle className="h-3 w-3" />
                              )}
                              {trace.status}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs font-serif text-gray-700 leading-relaxed">
                          {trace.summary}
                        </p>

                        {/* Branch / Gate / Model metadata chips */}
                        <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-mono text-gray-500">
                          <span className="bg-gray-50 border border-gray-200 px-1.5 py-0.5">
                            model: {trace.modelId}
                          </span>
                          <span className="bg-gray-50 border border-gray-200 px-1.5 py-0.5">
                            tokens: {trace.inputTokens} in / {trace.outputTokens} out
                          </span>
                          <span className="bg-gray-50 border border-gray-200 px-1.5 py-0.5">
                            cost: ${trace.estimatedCostUsd.toFixed(5)}
                          </span>
                          {trace.branchDecision && (
                            <span className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.5 font-bold">
                              route: {trace.branchDecision}
                            </span>
                          )}
                        </div>

                        {/* Validation Gate Assertion Readout */}
                        {trace.gateCheck && (
                          <div
                            className={`p-2 text-[10.5px] font-mono border flex flex-wrap items-center justify-between gap-2 ${
                              trace.gateCheck.passed
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            <span>
                              GATE ASSERTION [{trace.gateCheck.metric}]: observed{' '}
                              <strong>{trace.gateCheck.observed}</strong> vs threshold{' '}
                              <strong>{trace.gateCheck.threshold}</strong>
                            </span>
                            <span className="font-bold uppercase">
                              {trace.gateCheck.passed ? 'PASS' : 'BREACHED'}
                            </span>
                          </div>
                        )}

                        {/* Error Detail Banner */}
                        {trace.errorDetail && (
                          <div className="p-2 bg-rose-50 border border-rose-200 text-[10.5px] font-serif text-rose-900">
                            <strong>Fault Handler:</strong> {trace.errorDetail}
                          </div>
                        )}

                        {/* Tool Calls List */}
                        {trace.toolCalls.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {trace.toolCalls.map((tc, idx) => (
                              <div
                                key={`${tc.tool}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#fafafa] border border-gray-200 text-[10px]"
                              >
                                <div className="flex items-center gap-1.5">
                                  <Wrench className="h-3 w-3 text-gray-500 flex-shrink-0" />
                                  <span className="font-sans font-bold text-[#1a1a1a]">
                                    {tc.tool}
                                  </span>
                                  <span className="font-mono text-gray-400">
                                    {tc.operation}
                                  </span>
                                </div>
                                <span
                                  className={`font-mono text-[9.5px] ${
                                    tc.status === 'failed'
                                      ? 'text-rose-700 font-bold'
                                      : tc.status === 'retried'
                                        ? 'text-orange-700 font-bold'
                                        : 'text-gray-600'
                                  }`}
                                >
                                  {tc.durationMs}ms · {tc.resultSummary}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Expand Input / Output State JSON */}
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => toggleTraceExpand(trace.stepNumber)}
                            className="inline-flex items-center gap-1 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600 hover:text-[#1a1a1a] cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                Hide State Payloads
                              </>
                            ) : (
                              <>
                                <ChevronRight className="h-3.5 w-3.5" />
                                Inspect Input / Output JSON
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Side-by-Side State Snapshot */}
                      {isExpanded && (
                        <div className="grid grid-cols-1 md:grid-cols-2 border-t border-gray-200 divide-y md:divide-y-0 md:divide-x divide-gray-200 bg-[#161616] text-gray-100">
                          <div className="p-3">
                            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                              Input State Snapshot
                            </span>
                            <pre className="font-mono text-[10px] leading-relaxed overflow-x-auto max-h-48 overflow-y-auto text-sky-200">
                              {JSON.stringify(trace.inputSnapshot, null, 2)}
                            </pre>
                          </div>
                          <div className="p-3">
                            <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                              Output State Mutation
                            </span>
                            <pre className="font-mono text-[10px] leading-relaxed overflow-x-auto max-h-48 overflow-y-auto text-emerald-300">
                              {JSON.stringify(trace.outputSnapshot, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MERMAID HLD/LLD & MULTI-CLOUD RFC */}
      {activeTab === 'diagrams' && (
        <ArchitectureDiagramsPanel
          nodes={nodes}
          cloudProvider={cloudProvider}
          onCloudProviderChange={setCloudProvider}
          onApplyRecommendedNodes={onImportNodes}
        />
      )}

      {/* TAB 3: PER-AGENT ENDPOINT SIMULATOR */}
      {activeTab === 'endpoint' && <EndpointSimulatorPanel nodes={nodes} />}
    </section>
  );
}
