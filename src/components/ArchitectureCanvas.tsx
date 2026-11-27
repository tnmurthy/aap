import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Sliders,
  Shield,
  RefreshCw,
  Cpu,
  Activity,
  UserCheck,
  BadgeInfo,
  ChevronDown,
  ChevronUp,
  Tag,
  CheckSquare,
  ListOrdered,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Undo2,
  ShieldCheck,
  RotateCcw,
  Sparkles,
  Cloud,
  Workflow
} from 'lucide-react';
import { AgentNode, DryRunNodeStatus, NodePriority, NodeType, ReorderStrategy } from '../types';
import PipelineFlowchart from './PipelineFlowchart';
import {
  PRIORITY_META,
  getEffectivePriority,
  reorderNodesByPriority,
  validateAllWorkflows
} from '../utils/workflowValidator';
import { WORKFLOW_PRESETS, WorkflowPreset, clonePresetNodes } from '../data/workflowPresets';
import { CLOUD_PROVIDER_LIST, CloudProviderId } from '../utils/cloudProviders';

export const ARCHITECTURE_STORAGE_KEY = 'aegis_lattice_architecture_nodes_v1';

const VALID_NODE_TYPES: ReadonlySet<string> = new Set([
  'trigger',
  'router',
  'worker',
  'hitl',
  'synthesizer',
  'output',
  'validation_gate'
]);

const VALID_MODELS: ReadonlySet<string> = new Set([
  'claude-3-5-sonnet',
  'claude-3-5-haiku',
  'claude-3-opus',
  'custom'
]);

function isValidAgentNode(item: unknown): item is AgentNode {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.type === 'string' &&
    VALID_NODE_TYPES.has(candidate.type) &&
    typeof candidate.model === 'string' &&
    VALID_MODELS.has(candidate.model) &&
    typeof candidate.description === 'string' &&
    typeof candidate.prompt === 'string' &&
    Array.isArray(candidate.tools) &&
    candidate.tools.every((t) => typeof t === 'string')
  );
}

export function loadSavedArchitectureNodes(): AgentNode[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ARCHITECTURE_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isValidAgentNode)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveArchitectureNodes(nodes: AgentNode[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ARCHITECTURE_STORAGE_KEY, JSON.stringify(nodes));
  } catch {
    // Ignore storage quota or restricted storage errors gracefully
  }
}

export function clearSavedArchitectureNodes(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ARCHITECTURE_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

interface ArchitectureCanvasProps {
  nodes: AgentNode[];
  onAddNode: (type: NodeType) => void;
  onUpdateNode: (id: string, updated: Partial<AgentNode>) => void;
  onRemoveNode: (id: string) => void;
  isEvaluating: boolean;
  onTriggerEvaluate: (overrideNodes?: AgentNode[]) => void;
  onReorderNodes?: (nodes: AgentNode[]) => void;
  onResetToDefault?: () => void;
  dryRunNodeStates?: Record<string, DryRunNodeStatus>;
  cloudProvider?: CloudProviderId;
  onCloudProviderChange?: (provider: CloudProviderId) => void;
  onJumpToFlowchart?: () => void;
}

const nodeTypes: { type: NodeType; label: string; bg: string; icon: any; desc: string }[] = [
  { type: 'trigger', label: 'Trigger Event', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Activity, desc: 'API callback, webhook, user landing' },
  { type: 'router', label: 'Intent Router', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: Cpu, desc: 'Classifies and steers tasks to worker agent' },
  { type: 'worker', label: 'Worker Agent', bg: 'bg-sky-50 text-sky-700 border-sky-200', icon: Sliders, desc: 'Performs targeted specialized task loops' },
  { type: 'validation_gate', label: 'Validation Gate', bg: 'bg-rose-50 text-rose-700 border-rose-200', icon: CheckSquare, desc: 'Enforces quantitative safety and quality thresholds' },
  { type: 'hitl', label: 'HITL Gate', bg: 'bg-amber-50 text-amber-700 border-amber-200', icon: UserCheck, desc: 'Human-in-the-loop review safeguard' },
  { type: 'synthesizer', label: 'Synthesizer', bg: 'bg-purple-50 text-purple-700 border-purple-200', icon: Shield, desc: 'Aggregates multi-agent completions' },
];

const modelOptions = [
  { value: 'claude-3-5-sonnet', label: 'Claude 3.5 Sonnet (Advanced Orchestrator)' },
  { value: 'claude-3-5-haiku', label: 'Claude 3.5 Haiku (Speed & Optimization)' },
  { value: 'claude-3-opus', label: 'Claude 3 Opus (Complex Logic)' },
  { value: 'custom', label: 'Custom Prompt-Cached Gate' }
];

const availableTools = [
  'Web Search Grounding',
  'PostgreSQL DB Sandbox',
  'Code Interpreter Execution',
  'AWS DynamoDB Writer',
  'Slack Integration Router',
  'File IO Workspace Reader'
];

export default function ArchitectureCanvas({
  nodes,
  onAddNode,
  onUpdateNode,
  onRemoveNode,
  isEvaluating,
  onTriggerEvaluate,
  onReorderNodes,
  onResetToDefault,
  dryRunNodeStates,
  cloudProvider = 'aws',
  onCloudProviderChange,
  onJumpToFlowchart
}: ArchitectureCanvasProps) {
  const [reorderStrategy, setReorderStrategy] = useState<ReorderStrategy>('stage_priority');
  const [showValidationPanel, setShowValidationPanel] = useState<boolean>(false);
  const [lastReorderNotice, setLastReorderNotice] = useState<string | null>(null);
  const [previousOrderSnapshot, setPreviousOrderSnapshot] = useState<AgentNode[] | null>(null);
  const hasHydratedStorageRef = useRef<boolean>(false);

  // Hydrate saved architecture from localStorage on mount if not already identical
  useEffect(() => {
    const saved = loadSavedArchitectureNodes();
    if (saved && onReorderNodes) {
      const currentSerialized = JSON.stringify(nodes);
      const savedSerialized = JSON.stringify(saved);
      if (currentSerialized !== savedSerialized) {
        onReorderNodes(saved);
        onTriggerEvaluate(saved);
      }
    }
    hasHydratedStorageRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically persist current node configuration and order to browser localStorage
  useEffect(() => {
    if (!hasHydratedStorageRef.current) return;
    saveArchitectureNodes(nodes);
  }, [nodes]);

  // Keep open tabs synchronized when architecture storage changes
  useEffect(() => {
    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== ARCHITECTURE_STORAGE_KEY || !onReorderNodes) return;
      const synced = loadSavedArchitectureNodes();
      if (synced) {
        onReorderNodes(synced);
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, [onReorderNodes]);

  const handleResetDefaults = () => {
    if (!onResetToDefault) return;
    setPreviousOrderSnapshot([...nodes]);
    clearSavedArchitectureNodes();
    onResetToDefault();
    setLastReorderNotice('Restored default validated architecture blueprint.');
  };

  const validationReport = useMemo(
    () => validateAllWorkflows(nodes, reorderStrategy),
    [nodes, reorderStrategy]
  );

  const handleValidateAndReorder = () => {
    if (nodes.length === 0) {
      setShowValidationPanel(true);
      return;
    }

    const { reordered, movedCount, changed } = reorderNodesByPriority(nodes, reorderStrategy);
    if (changed && onReorderNodes) {
      setPreviousOrderSnapshot([...nodes]);
      onReorderNodes(reordered);
      onTriggerEvaluate(reordered);
      setLastReorderNotice(
        `Validated ${reordered.length} stages & reordered ${movedCount} ${movedCount === 1 ? 'step' : 'steps'} by ${
          reorderStrategy === 'stage_priority' ? 'stage + priority' : 'strict priority (P1 → P4)'
        }.`
      );
    } else {
      onTriggerEvaluate(nodes);
      setLastReorderNotice(
        `Validated all ${nodes.length} workflow stages — execution order already matches ${
          reorderStrategy === 'stage_priority' ? 'stage + priority' : 'strict priority'
        }.`
      );
    }
    setShowValidationPanel(true);
  };

  const handleUndoReorder = () => {
    if (previousOrderSnapshot && onReorderNodes) {
      onReorderNodes(previousOrderSnapshot);
      onTriggerEvaluate(previousOrderSnapshot);
      setPreviousOrderSnapshot(null);
      setLastReorderNotice('Restored previous workflow sequence.');
    }
  };

  const handleLoadPreset = (preset: WorkflowPreset) => {
    if (!onReorderNodes) return;
    setPreviousOrderSnapshot([...nodes]);
    const cloned = clonePresetNodes(preset);
    onReorderNodes(cloned);
    onTriggerEvaluate(cloned);
    setLastReorderNotice(
      `Loaded "${preset.name}" template (${cloned.length} stages). Saved automatically to browser storage.`
    );
    if (preset.id === 'stress-test-bottleneck') {
      setShowValidationPanel(true);
    }
  };

  const activePresetId = useMemo(() => {
    const currentSignature = nodes.map((n) => n.id).join('|');
    const matched = WORKFLOW_PRESETS.find(
      (preset) => preset.nodes.map((n) => n.id).join('|') === currentSignature
    );
    return matched?.id ?? null;
  }, [nodes]);

  const handleJumpToNode = (nodeId: string) => {
    onUpdateNode(nodeId, { isCollapsed: false });
    setTimeout(() => {
      const el = document.getElementById(`node-card-${nodeId}`) || document.getElementById(`node-card-collapsed-${nodeId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
  };

  return (
    <div className="space-y-6" id="architecture-planner-canvas">
      {/* Header section inside widget */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1a1a1a] pb-4">
        <div>
          <h2 className="text-xl font-serif font-medium tracking-tight italic text-gray-900">Agentic Workspace Blueprint</h2>
          <p className="text-xs text-gray-550 font-serif leading-relaxed">Design agentic pipeline segments. Models and tool-loops dynamically adjust metrics.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onCloudProviderChange && (
            <div className="inline-flex items-center gap-1.5 border border-gray-300 bg-[#fafafa] px-2.5 py-1.5">
              <Cloud className="h-3.5 w-3.5 text-[#1a1a1a] flex-shrink-0" />
              <label
                htmlFor="select-cloud-provider-canvas"
                className="text-[9px] font-sans font-bold uppercase tracking-[0.15em] text-gray-500 whitespace-nowrap"
              >
                Cloud Provider
              </label>
              <select
                id="select-cloud-provider-canvas"
                value={cloudProvider}
                onChange={(e) => onCloudProviderChange(e.target.value as CloudProviderId)}
                className="rounded-none bg-transparent text-[10.5px] font-sans font-bold uppercase tracking-wider text-[#1a1a1a] focus:outline-none cursor-pointer pr-1"
              >
                {CLOUD_PROVIDER_LIST.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.shortName} — {provider.serverlessCompute}
                  </option>
                ))}
              </select>
            </div>
          )}
          {onJumpToFlowchart && (
            <button
              type="button"
              onClick={onJumpToFlowchart}
              disabled={nodes.length === 0}
              id="btn-jump-mermaid-flowchart"
              className="inline-flex items-center gap-1.5 rounded-none border border-gray-300 bg-white px-3 py-2 text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-[#1a1a1a] hover:border-[#1a1a1a] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Workflow className="h-3.5 w-3.5" />
              Mermaid Flowchart
            </button>
          )}
          <button
            onClick={handleValidateAndReorder}
            disabled={nodes.length === 0}
            id="btn-validate-reorder-workflow"
            className="inline-flex items-center gap-1.5 rounded-none border border-[#1a1a1a] bg-white px-3.5 py-2 text-[11px] font-sans font-bold uppercase tracking-[0.15em] text-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Validate &amp; Prioritize
          </button>
          <button
            onClick={() => onTriggerEvaluate()}
            disabled={isEvaluating}
            id="btn-trigger-ai-evaluation"
            className="inline-flex items-center gap-2 rounded-none bg-[#1a1a1a] px-4 py-2 text-xs font-sans font-bold uppercase tracking-[0.2em] text-white hover:bg-gray-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isEvaluating ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Recalculating...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                Evaluate Architecture
              </>
            )}
          </button>
        </div>
      </div>

      {/* Workflow Validation & Priority Order Bar */}
      <div className="bg-white border border-gray-300 rounded-none" id="workflow-validation-bar">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#fafafa]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowValidationPanel((prev) => !prev)}
              className="inline-flex items-center gap-2 text-left cursor-pointer group"
            >
              {validationReport.status === 'valid' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : validationReport.status === 'warnings' ? (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              ) : (
                <XCircle className="h-4 w-4 text-red-600" />
              )}
              <span className="text-[10px] font-sans font-bold uppercase tracking-[0.15em] text-[#1a1a1a] group-hover:underline">
                Workflow Validation ({validationReport.score}%)
              </span>
              {showValidationPanel ? (
                <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
              )}
            </button>

            <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-sans font-bold uppercase tracking-wider">
              {validationReport.errorCount > 0 && (
                <span className="px-1.5 py-0.5 bg-red-50 text-red-700 border border-red-200">
                  {validationReport.errorCount} {validationReport.errorCount === 1 ? 'Error' : 'Errors'}
                </span>
              )}
              {validationReport.warningCount > 0 && (
                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200">
                  {validationReport.warningCount} {validationReport.warningCount === 1 ? 'Warning' : 'Warnings'}
                </span>
              )}
              <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200">
                {validationReport.passCount} Passed
              </span>
              {validationReport.needsReorder && (
                <span className="px-1.5 py-0.5 bg-orange-50 text-orange-800 border border-orange-300">
                  Reorder Recommended
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="select-reorder-strategy"
              className="text-[9px] font-sans font-bold uppercase tracking-wider text-gray-400"
            >
              Order Mode
            </label>
            <select
              id="select-reorder-strategy"
              value={reorderStrategy}
              onChange={(e) => setReorderStrategy(e.target.value as ReorderStrategy)}
              className="rounded-none border border-gray-300 bg-white px-2 py-1 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-700 focus:outline-none focus:border-[#1a1a1a]"
            >
              <option value="stage_priority">Stage + Priority (P1→P4)</option>
              <option value="strict_priority">Strict Priority (P1→P4)</option>
            </select>
          </div>
        </div>

        {lastReorderNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-t border-gray-200 bg-emerald-50/60 text-[10px] font-sans text-emerald-900">
            <span className="font-semibold">{lastReorderNotice}</span>
            <div className="flex items-center gap-2">
              {previousOrderSnapshot && (
                <button
                  type="button"
                  onClick={handleUndoReorder}
                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-emerald-300 text-[9px] font-bold uppercase tracking-wider text-emerald-800 hover:border-[#1a1a1a] hover:text-[#1a1a1a] cursor-pointer"
                >
                  <Undo2 className="h-2.5 w-2.5" />
                  Undo Order
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastReorderNotice(null)}
                className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {showValidationPanel && (
          <div className="border-t border-gray-200 p-4 space-y-2.5 bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-gray-400">
                Prioritized Audit Checks ({validationReport.issues.length})
              </span>
              {validationReport.needsReorder && (
                <button
                  type="button"
                  onClick={handleValidateAndReorder}
                  className="text-[9px] font-sans font-bold uppercase tracking-wider px-2.5 py-1 bg-[#1a1a1a] text-white hover:bg-gray-800 cursor-pointer"
                >
                  Fix Sequence Now
                </button>
              )}
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {validationReport.issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`flex items-start justify-between gap-3 p-2.5 border text-left ${
                    issue.severity === 'error'
                      ? 'bg-red-50/60 border-red-200'
                      : issue.severity === 'warning'
                        ? 'bg-amber-50/60 border-amber-200'
                        : 'bg-emerald-50/40 border-emerald-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {issue.severity === 'error' ? (
                      <XCircle className="h-3.5 w-3.5 text-red-600 flex-shrink-0 mt-0.5" />
                    ) : issue.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] font-mono font-bold uppercase px-1 py-0.25 bg-white border border-gray-200 text-gray-500">
                          {issue.category}
                        </span>
                        <span className="text-[11px] font-sans font-bold text-[#1a1a1a]">
                          {issue.title}
                        </span>
                      </div>
                      <p className="text-[11px] font-serif text-gray-600 mt-0.5 leading-snug">
                        {issue.detail}
                      </p>
                    </div>
                  </div>
                  {issue.nodeId && (
                    <button
                      type="button"
                      onClick={() => handleJumpToNode(issue.nodeId!)}
                      className="flex-shrink-0 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-1 bg-white border border-gray-300 hover:border-[#1a1a1a] text-gray-700 hover:text-black cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Popular Workflow Architecture Presets */}
      <div className="bg-white rounded-none p-4 border border-gray-300 space-y-3" id="popular-workflow-presets">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[#1a1a1a]" />
            <span className="text-[10px] font-bold text-[#1a1a1a] uppercase tracking-[0.2em] font-sans">
              Popular Architecture Presets
            </span>
          </div>
          <span className="text-[10px] font-serif italic text-gray-500">
            Click any blueprint to test validation, heat map, and cost/latency bottlenecks live
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {WORKFLOW_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            const isStressTest = preset.id === 'stress-test-bottleneck';
            return (
              <button
                key={preset.id}
                type="button"
                id={`preset-btn-${preset.id}`}
                onClick={() => handleLoadPreset(preset)}
                className={`group flex flex-col justify-between p-3 rounded-none border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                    : isStressTest
                      ? 'bg-amber-50/40 border-amber-300 hover:border-[#1a1a1a] hover:bg-amber-50/80 text-[#1a1a1a]'
                      : 'bg-[#fafafa] border-gray-250 hover:border-[#1a1a1a] hover:bg-white text-[#1a1a1a]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[8.5px] font-mono font-bold uppercase tracking-wider ${
                        isActive ? 'text-gray-300' : isStressTest ? 'text-amber-800' : 'text-gray-400'
                      }`}
                    >
                      {preset.category}
                    </span>
                    {preset.badge && (
                      <span
                        className={`text-[8px] font-sans font-bold uppercase tracking-wider px-1.5 py-0.5 border ${
                          isActive
                            ? 'bg-white/10 border-white/25 text-white'
                            : isStressTest
                              ? 'bg-amber-100 border-amber-300 text-amber-900'
                              : 'bg-white border-gray-200 text-gray-600'
                        }`}
                      >
                        {preset.badge}
                      </span>
                    )}
                  </div>
                  <div className={`text-[11px] font-sans font-bold uppercase tracking-wide leading-tight ${isActive ? 'text-white' : 'text-[#1a1a1a]'}`}>
                    {preset.name}
                  </div>
                  <p className={`text-[10px] font-serif leading-snug line-clamp-2 ${isActive ? 'text-gray-300' : 'text-gray-500'}`}>
                    {preset.summary}
                  </p>
                </div>

                <div className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[9px] font-mono uppercase ${
                  isActive ? 'border-white/15 text-gray-300' : 'border-gray-200 text-gray-500'
                }`}>
                  <span>{preset.nodes.length} steps</span>
                  <span className={`font-sans font-bold tracking-wider ${isActive ? 'text-emerald-400' : 'text-[#1a1a1a] group-hover:underline'}`}>
                    {isActive ? 'Loaded' : 'Load →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Control Actions / Nodes Adding */}
      <div className="bg-[#fafafa]/80 rounded-none p-4 border border-gray-200">
        <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em] mb-3 font-sans">Add Pipeline Node</span>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {nodeTypes.map((nodeInf) => (
            <button
              key={nodeInf.type}
              id={`add-${nodeInf.type}-button`}
              onClick={() => onAddNode(nodeInf.type)}
              className="flex flex-col items-center gap-1.5 p-3 rounded-none border border-dashed bg-white border-gray-300 hover:border-[#1a1a1a] hover:bg-gray-50 transition cursor-pointer text-left w-full h-full justify-between"
            >
              <div className="flex items-center gap-1.5">
                <div className={`p-1.5 rounded-none border ${nodeInf.bg}`}>
                  <nodeInf.icon className="h-3.5 w-3.5" />
                </div>
                <span className="font-sans font-bold text-[11px] uppercase tracking-wider text-gray-800">{nodeInf.label}</span>
              </div>
              <span className="text-[10px] font-serif text-gray-450 text-center leading-snug">{nodeInf.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SVG Pipeline Flowchart */}
      <PipelineFlowchart
        nodes={nodes}
        onSelectNode={() => {}}
        onReorderNodes={onReorderNodes}
        dryRunNodeStates={dryRunNodeStates}
      />

      {/* Visual Sequence of Flows */}
      <div className="relative">
        {nodes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between mb-4 text-xs bg-gray-50 border border-gray-250 p-2.5 gap-2 animate-fade-in">
            <div className="flex items-center gap-2">
              <span className="font-serif italic text-gray-500 font-medium">
                Pipeline Structure ({nodes.length} {nodes.length === 1 ? 'logical step' : 'logical steps'})
              </span>
              <span className="text-[10px] bg-white border border-gray-250 px-1.5 py-0.5 text-gray-400 uppercase font-sans tracking-tight">Non-IT Sandbox Mode</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => nodes.forEach(n => onUpdateNode(n.id, { isCollapsed: true }))}
                className="text-[10px] px-2 py-1 font-sans font-bold uppercase tracking-wider border border-gray-300 bg-white hover:border-[#1a1a1a] hover:bg-gray-50 text-gray-600 hover:text-black transition cursor-pointer"
              >
                Collapse All Steps
              </button>
              <button
                onClick={() => nodes.forEach(n => onUpdateNode(n.id, { isCollapsed: false }))}
                className="text-[10px] px-2 py-1 font-sans font-bold uppercase tracking-wider border border-gray-300 bg-white hover:border-[#1a1a1a] hover:bg-gray-50 text-gray-600 hover:text-black transition cursor-pointer"
              >
                Expand All Steps
              </button>
              {onResetToDefault && (
                <button
                  type="button"
                  id="btn-reset-default-architecture"
                  onClick={handleResetDefaults}
                  title="Clear saved local storage configuration and restore default workflow"
                  className="inline-flex items-center gap-1 text-[10px] px-2 py-1 font-sans font-bold uppercase tracking-wider border border-gray-300 bg-white hover:border-[#1a1a1a] hover:bg-gray-50 text-gray-600 hover:text-black transition cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Defaults
                </button>
              )}
            </div>
          </div>
        )}

        {nodes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 border border-dashed border-gray-300 rounded-none bg-white text-center p-6">
            <Sliders className="h-10 w-10 text-gray-300 stroke-[1.5] mb-3" />
            <h3 className="text-sm font-sans font-bold uppercase tracking-widest text-gray-750">Pipeline is Empty</h3>
            <p className="text-xs font-serif text-gray-400 max-w-sm mt-1">Select one of the node types above to populate your agentic pipeline.</p>
            {onResetToDefault && (
              <button
                type="button"
                onClick={handleResetDefaults}
                className="mt-4 inline-flex items-center gap-1.5 text-[10px] px-3 py-1.5 font-sans font-bold uppercase tracking-wider border border-[#1a1a1a] bg-white hover:bg-[#1a1a1a] text-[#1a1a1a] hover:text-white transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Restore Default Workflow
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {nodes.map((node, index) => {
              const nodeConfig = nodeTypes.find(nt => nt.type === node.type) || nodeTypes[2];
              const NodeIcon = nodeConfig.icon;
              const isCollapsed = !!node.isCollapsed;
              const effectivePriority = getEffectivePriority(node);
              const priorityMeta = PRIORITY_META[effectivePriority];
              const nodeIssues = validationReport.issuesByNodeId[node.id] || [];
              const nodeHasError = nodeIssues.some((i) => i.severity === 'error');
              const nodeHasWarning = !nodeHasError && nodeIssues.some((i) => i.severity === 'warning');

              if (isCollapsed) {
                return (
                  <div 
                    key={node.id} 
                    id={`node-card-collapsed-${node.id}`}
                    className="group relative bg-[#fafafa]/50 hover:bg-[#fafafa] border border-gray-300 rounded-none hover:border-[#1a1a1a] transition-all duration-250 p-4 shadow-none flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                  >
                    {/* Pipeline Step Number */}
                    <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-none bg-[#1a1a1a] text-white font-mono text-[10px] flex items-center justify-center font-bold border border-[#1a1a1a] z-10 select-none group-hover:bg-[#333] transition-colors">
                      {index + 1}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pl-4 flex-grow">
                      <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-none border text-[9px] font-sans font-bold uppercase tracking-wider ${nodeConfig.bg}`}>
                        <NodeIcon className="h-2.5 w-2.5" />
                        {nodeConfig.label}
                      </div>

                      <span className={`px-1.5 py-0.5 rounded-none border text-[9px] font-mono font-bold uppercase tracking-wider ${priorityMeta.badgeClass}`}>
                        {priorityMeta.label}
                      </span>

                      {nodeHasError ? (
                        <span className="px-1.5 py-0.5 border border-red-300 bg-red-50 text-red-700 text-[9px] font-sans font-bold uppercase tracking-wider">
                          Error
                        </span>
                      ) : nodeHasWarning ? (
                        <span className="px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-800 text-[9px] font-sans font-bold uppercase tracking-wider">
                          Warn
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 border border-emerald-200 bg-emerald-50 text-emerald-700 text-[9px] font-sans font-bold uppercase tracking-wider">
                          Valid
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-sans font-bold uppercase tracking-wide text-gray-800">{node.name || `Stage ${index + 1}`}</span>
                        {node.pipelineStageTag && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-250 bg-emerald-50 text-[9px] font-sans font-bold uppercase tracking-wider text-emerald-850 rounded-none animate-fade-in shadow-xs">
                            <Tag className="h-2.5 w-2.5 text-emerald-700" />
                            {node.pipelineStageTag}
                          </span>
                        )}
                        {node.type === 'validation_gate' && node.validationThresholdValue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-rose-250 bg-rose-50 text-[9px] font-sans font-bold uppercase tracking-wider text-rose-850 rounded-none animate-fade-in shadow-xs">
                            🎯 Target: {node.validationThresholdType === 'cost' ? 'Cost' : node.validationThresholdType === 'latency' ? 'Latency' : 'Limit'} {node.validationThresholdValue}
                          </span>
                        )}
                      </div>

                      <div className="text-[10px] font-serif text-gray-450 italic flex items-center gap-2">
                        <span>• model: {modelOptions.find(mo => mo.value === node.model)?.label.split(' (')[0] || node.model}</span>
                        <span>• tools: {node.tools.length > 0 ? `${node.tools.length} active` : 'none'}</span>
                      </div>
                    </div>

                    {/* Actions for Collapsed Node */}
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        onClick={() => onUpdateNode(node.id, { isCollapsed: false })}
                        className="text-[10px] font-sans font-bold uppercase tracking-wider px-2.5 py-1 text-gray-600 hover:text-black bg-white border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer flex items-center gap-1.5"
                        title="Expand Node"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                        <span>Expand</span>
                      </button>
                      <button
                        id={`node-delete-collapsed-${node.id}`}
                        onClick={() => onRemoveNode(node.id)}
                        className="text-gray-400 hover:text-[#1a1a1a] p-1 border border-transparent hover:border-gray-250 hover:bg-white transition"
                        title="Remove Node"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div 
                  key={node.id} 
                  id={`node-card-${node.id}`}
                  className="group relative bg-white border border-gray-300 rounded-none hover:border-[#1a1a1a] transition-all duration-200 p-5 shadow-none"
                >
                  {/* Pipeline Step Number */}
                  <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-none bg-[#1a1a1a] text-white font-mono text-[10px] flex items-center justify-center font-bold border border-[#1a1a1a] z-10 select-none group-hover:bg-[#333] transition-colors">
                    {index + 1}
                  </div>

                  <div className="flex flex-col lg:flex-row gap-5 items-start">
                    {/* Node Type Info & Actions */}
                    <div className="flex-shrink-0 w-full lg:w-48">
                      <div className="flex items-center justify-between lg:justify-start gap-2.5 mb-2">
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-none border text-[10px] font-sans font-bold uppercase tracking-wider ${nodeConfig.bg}`}>
                          <NodeIcon className="h-3 w-3" />
                          {nodeConfig.label}
                        </div>
                        <div className="flex gap-1 items-center lg:hidden">
                          <button
                            onClick={() => onUpdateNode(node.id, { isCollapsed: true })}
                            className="text-gray-400 hover:text-[#1a1a1a] p-1 border border-transparent hover:border-gray-250 hover:bg-white"
                            title="Collapse Node"
                          >
                            <ChevronUp className="h-4 w-4" />
                          </button>
                          <button
                            id={`node-delete-${node.id}`}
                            onClick={() => onRemoveNode(node.id)}
                            className="text-gray-400 hover:text-[#1a1a1a] p-1 rounded-none hover:bg-gray-100 transition"
                            title="Remove Node"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={node.name}
                        onChange={(e) => onUpdateNode(node.id, { name: e.target.value })}
                        className="w-full text-xs font-sans font-bold uppercase tracking-wide text-gray-855 bg-transparent border-b border-transparent focus:border-gray-300 focus:outline-none focus:bg-gray-50 px-1 py-0.5"
                      />

                      <p className="text-[11px] font-serif italic text-gray-450 mt-1 line-clamp-2">{nodeConfig.desc}</p>

                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className={`px-1.5 py-0.5 rounded-none border text-[9px] font-mono font-bold uppercase tracking-wider ${priorityMeta.badgeClass}`}>
                          {priorityMeta.label}
                        </span>
                        {nodeHasError ? (
                          <span className="px-1.5 py-0.5 border border-red-300 bg-red-50 text-red-700 text-[9px] font-sans font-bold uppercase tracking-wider">
                            {nodeIssues.filter((i) => i.severity === 'error').length} Error
                          </span>
                        ) : nodeHasWarning ? (
                          <span className="px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-800 text-[9px] font-sans font-bold uppercase tracking-wider">
                            {nodeIssues.filter((i) => i.severity === 'warning').length} Warn
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 border border-emerald-200 bg-emerald-50 text-emerald-700 text-[9px] font-sans font-bold uppercase tracking-wider">
                            Valid
                          </span>
                        )}
                      </div>

                      {node.pipelineStageTag && (
                        <div className="mt-2 flex items-center gap-1 text-[9px] uppercase tracking-wider font-sans font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 border border-emerald-200 w-fit">
                          <Tag className="h-2.5 w-2.5" />
                          {node.pipelineStageTag}
                        </div>
                      )}

                      <div className="hidden lg:flex flex-col gap-1 mt-3">
                        <button
                          onClick={() => onUpdateNode(node.id, { isCollapsed: true })}
                          className="flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 hover:text-black hover:underline transition cursor-pointer"
                          title="Collapse Stage view"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                          Collapse Stage
                        </button>
                        <button
                          id={`node-delete-lg-${node.id}`}
                          onClick={() => onRemoveNode(node.id)}
                          className="flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-400 hover:text-[#1a1a1a] transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove Node
                        </button>
                      </div>
                    </div>

                    {/* Node Properties Form */}
                    <div className="flex-grow w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left: Model & Pipeline Stage Tag & Action Profile */}
                      <div className="space-y-3_custom space-y-3">
                        {node.type === 'validation_gate' && (
                          <div className="p-3 bg-rose-50/40 border border-rose-200 space-y-2 animate-fade-in rounded-none">
                            <span className="block text-[10px] font-bold text-rose-800 uppercase tracking-widest font-sans">Active Gate Constraints</span>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[9px] font-bold text-rose-700 uppercase tracking-wider mb-1 font-sans">Metric Target</label>
                                <select
                                  value={node.validationThresholdType || 'error_rate'}
                                  onChange={(e) => onUpdateNode(node.id, { validationThresholdType: e.target.value as any })}
                                  className="w-full rounded-none border border-rose-250 py-1 px-1.5 text-[11px] text-rose-900 bg-white focus:outline-none focus:border-rose-750 font-sans"
                                >
                                  <option value="error_rate">Accuracy / Error Limit</option>
                                  <option value="cost">Operating Cost Limit</option>
                                  <option value="latency">Inference Latency Limit</option>
                                  <option value="custom">Custom Assertion Check</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[9px] font-bold text-rose-700 uppercase tracking-wider mb-1 font-sans">Threshold Value</label>
                                <input
                                  type="text"
                                  value={node.validationThresholdValue || ''}
                                  onChange={(e) => onUpdateNode(node.id, { validationThresholdValue: e.target.value })}
                                  placeholder={
                                    node.validationThresholdType === 'cost' ? 'e.g. < $0.15 / 10k' :
                                    node.validationThresholdType === 'latency' ? 'e.g. < 500ms' :
                                    node.validationThresholdType === 'custom' ? 'e.g. score >= 90' :
                                    'e.g. < 2.5%'
                                  }
                                  className="w-full rounded-none border border-rose-250 py-1 px-1.5 text-[11px] text-rose-950 bg-white focus:outline-none focus:border-rose-750 font-sans"
                                />
                              </div>
                            </div>
                            <p className="text-[9px] text-[#8c1d40] font-serif italic">
                              Traffic failing this assertion is auto-routed to retry, fallback, or direct HITL escalation.
                            </p>
                          </div>
                        )}

                        {node.type === 'router' && (
                          <div className="p-3 bg-indigo-50/40 border border-indigo-200 space-y-2 animate-fade-in rounded-none">
                            <span className="block text-[10px] font-bold text-indigo-800 uppercase tracking-widest font-sans">Router Transition Output</span>
                            <div>
                              <label className="block text-[9px] font-bold text-indigo-700 uppercase tracking-wider mb-1 font-sans">Default Routing Condition</label>
                              <input
                                type="text"
                                value={node.routerCondition || ''}
                                onChange={(e) => onUpdateNode(node.id, { routerCondition: e.target.value })}
                                placeholder="e.g. If Match, Routing Success, If Audit Triggered"
                                className="w-full rounded-none border border-indigo-250 py-1 px-1.5 text-[11px] text-indigo-950 bg-white focus:outline-none focus:border-indigo-750 font-sans"
                              />
                            </div>
                            <p className="text-[9px] text-[#283593] font-serif italic">
                              Sets the transition condition label shown on the forward connector wire in the pipeline chart.
                            </p>
                          </div>
                        )}

                        <div>
                          <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1">Pipeline Stage Tag</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-gray-400">
                              <Tag className="h-3 w-3" />
                            </div>
                            <input
                              type="text"
                              value={node.pipelineStageTag || ''}
                              onChange={(e) => onUpdateNode(node.id, { pipelineStageTag: e.target.value })}
                              placeholder="e.g. Ingestion Core, Verification Gate"
                              className="w-full rounded-none border border-gray-300 py-1 pl-8 pr-2.5 text-xs text-gray-750 bg-[#fafafa]/50 focus:outline-none focus:border-[#1a1a1a] font-sans"
                            />
                          </div>
                          <p className="text-[9px] text-[#888] font-serif italic mt-0.5">Optional, business-focused tag for easy presentation to coordinator panels.</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1">Inference Model</label>
                            <select
                              value={node.model}
                              onChange={(e) => onUpdateNode(node.id, { model: e.target.value as any })}
                              className="w-full rounded-none border border-gray-300 py-1 px-2.5 text-xs text-gray-700 bg-white focus:outline-none focus:border-[#1a1a1a] font-sans"
                            >
                              {modelOptions.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1">Execution Priority</label>
                            <select
                              value={effectivePriority}
                              onChange={(e) => onUpdateNode(node.id, { priority: e.target.value as NodePriority })}
                              className="w-full rounded-none border border-gray-300 py-1 px-2.5 text-xs text-gray-700 bg-white focus:outline-none focus:border-[#1a1a1a] font-sans"
                            >
                              <option value="critical">P1 — Critical</option>
                              <option value="high">P2 — High</option>
                              <option value="medium">P3 — Medium</option>
                              <option value="low">P4 — Low</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1">System Instruction Summary</label>
                          <textarea
                            value={node.prompt}
                            onChange={(e) => onUpdateNode(node.id, { prompt: e.target.value })}
                            rows={2}
                            placeholder="e.g. You are an expert SQL generator. Convert user text inputs into read-only SQL queries."
                            className="w-full rounded-none border border-gray-300 py-1.5 px-2.5 text-xs text-gray-700 focus:outline-none focus:border-[#1a1a1a] resize-none font-sans"
                          />
                        </div>
                      </div>

                      {/* Right: Tools Integration */}
                      <div>
                        <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1.5">Authorized Tool Permissions</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {availableTools.map(tool => {
                            const isSelected = node.tools.includes(tool);
                            return (
                              <button
                                key={tool}
                                onClick={() => {
                                  const updatedTools = isSelected 
                                    ? node.tools.filter(t => t !== tool)
                                    : [...node.tools, tool];
                                  onUpdateNode(node.id, { tools: updatedTools });
                                }}
                                className={`flex items-center gap-1.5 p-1.5 rounded-none border text-left transition text-[10px] font-sans font-medium ${
                                  isSelected 
                                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]' 
                                    : 'bg-white text-gray-600 hover:bg-gray-50 border-gray-300'
                                }`}
                              >
                                <span className="truncate">{tool}</span>
                              </button>
                            );
                          })}
                        </div>
                        {node.tools.includes('Code Interpreter Execution') && (
                          <div id={`code-interpreter-helper-${node.id}`} className="mt-3 p-3 bg-gray-50 border border-gray-200 text-gray-700 text-[10px] leading-normal font-sans flex items-start gap-2 shadow-none animate-fade-in text-left">
                            <BadgeInfo className="h-4 w-4 text-[#1a1a1a] flex-shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-bold block uppercase tracking-wider text-[9px] text-[#1a1a1a] mb-1">Zero-Code Verification Active</strong>
                              <span className="font-serif italic text-gray-500 font-medium">
                                This allows the system to run complex validation scripts in a safe sandbox automatically. <strong>You don't need to write any code or understand IT</strong>—helpful checklists and simple breakdowns are handled entirely for you.
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
