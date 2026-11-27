import React, { useState, useRef, useEffect } from 'react';
import { Award, Briefcase, ChevronRight, Cpu, HelpCircle, Layers, MessageSquare, PlugZap, Send, ShieldAlert, Sparkles, Terminal, FileText, CheckCircle, XCircle } from 'lucide-react';
import { PitchForm, ChatMessage, EvaluationReport, AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import OpenHandsIntegrationModal, {
  OpenHandsConnectionState
} from './OpenHandsIntegrationModal';
import SecurityPostureRadar from './SecurityPostureRadar';

export type AdvisorSubTab = 'advisor' | 'form' | 'chat' | 'governance';

interface AcceleratorAdvisorProps {
  evaluation: EvaluationReport | null;
  evaluationError?: string | null;
  isEvaluating?: boolean;
  onRetryEvaluate?: () => void;
  onDismissEvaluationError?: () => void;
  nodes: AgentNode[];
  onGeneratePitch: (form: PitchForm) => Promise<void>;
  pitchAnswers: {
    coreProblemText: string;
    architectureText: string;
    safetyText: string;
    scalingText: string;
  } | null;
  pitchError?: string | null;
  onDismissPitchError?: () => void;
  isGeneratingPitch: boolean;
  chatHistory: ChatMessage[];
  chatError?: string | null;
  onDismissChatError?: () => void;
  onSendMessage: (text: string) => Promise<void>;
  isSendingChat: boolean;
  allowedTabs?: AdvisorSubTab[];
  defaultTab?: AdvisorSubTab;
  cloudProvider?: CloudProviderId;
  showAgenticIntegration?: boolean;
  onLoadOpenHandsPreset?: () => void;
  onOpenOpenHandsWorkbench?: () => void;
}

const scoreMetrics = [
  { key: 'autonomy', label: 'Agent Autonomy', icon: Award, color: 'text-indigo-600 bg-indigo-50 border-indigo-100' },
  { key: 'toolUse', label: 'Tool Execution Loop', icon: Terminal, color: 'text-sky-600 bg-sky-50 border-sky-100' },
  { key: 'architecture', label: 'Differential Layout', icon: Briefcase, color: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
  { key: 'businessValue', label: 'Business Viability', icon: Sparkles, color: 'text-purple-600 bg-purple-50 border-purple-100' },
];

export default function AcceleratorAdvisor({
  evaluation,
  evaluationError,
  isEvaluating,
  onRetryEvaluate,
  onDismissEvaluationError,
  nodes,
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
  allowedTabs,
  defaultTab,
  cloudProvider = 'aws',
  showAgenticIntegration = false,
  onLoadOpenHandsPreset,
  onOpenOpenHandsWorkbench
}: AcceleratorAdvisorProps) {
  const visibleTabs: AdvisorSubTab[] =
    allowedTabs && allowedTabs.length > 0
      ? allowedTabs
      : ['advisor', 'form', 'chat', 'governance'];

  const activeCloud = CLOUD_PROVIDERS[cloudProvider];
  const [openHandsModalOpen, setOpenHandsModalOpen] = useState(false);
  const [openHandsStatus, setOpenHandsStatus] =
    useState<OpenHandsConnectionState>('ready');
  const [openHandsEndpoint, setOpenHandsEndpoint] = useState('http://localhost:3001');

  const isOpenHandsPresetActive = nodes.some((n) =>
    n.name.toLowerCase().includes('openhands')
  );

  // Local Form state
  const [formState, setFormState] = useState<PitchForm>({
    projectTitle: 'Synapse Ledger AI',
    targetIndustry: 'Financial Technology / Auditing',
    coreProblem: 'Financial reconciliation reports suffer from 3-day data pipeline latencies and silent hallucinated database joins in single-trigger workflow scripts.',
    architectureDescription: '',
    safetyStrategy: '',
    awsScalingPlan: ''
  });

  const [activeTab, setActiveTab] = useState<AdvisorSubTab>(
    defaultTab && visibleTabs.includes(defaultTab) ? defaultTab : visibleTabs[0]
  );
  const [chatInp, setChatInp] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  // Precompute Governance Checks
  const governanceChecks = React.useMemo(() => {
    // 1. Deterministic Tool Schemas
    const toolNodes = nodes.filter(n => n.tools && n.tools.length > 0);
    const usesTools = toolNodes.length > 0;
    const schemasPassed = toolNodes.every(n => {
      const p = (n.prompt || '').toLowerCase();
      return p.includes('json') || p.includes('schema') || p.includes('format') || p.includes('structure') || p.includes('must') || p.includes('only') || p.includes('type') || p.includes('return');
    });
    
    let toolSchemaStatus: 'pass' | 'fail' | 'na' = 'na';
    if (usesTools) {
      toolSchemaStatus = schemasPassed ? 'pass' : 'fail';
    }

    // 2. Sandboxed Code Execution
    const codeToolsActive = nodes.some(n => n.tools && (n.tools.includes('Code Interpreter Execution') || n.tools.includes('PostgreSQL DB Sandbox')));
    const hasAuditGate = nodes.some(n => n.type === 'validation_gate' || n.type === 'hitl');
    let sandboxStatus: 'pass' | 'warning' | 'na' = 'na';
    if (codeToolsActive) {
      sandboxStatus = hasAuditGate ? 'pass' : 'warning';
    }

    // 3. Automated Cost & Error Gates
    const hasValGate = nodes.some(n => n.type === 'validation_gate');
    const valGateStatus: 'pass' | 'warning' = hasValGate ? 'pass' : 'warning';

    // 4. Rate-Limiting & Ingress Authorization
    const triggerNodes = nodes.filter(n => n.type === 'trigger');
    const hasTrigger = triggerNodes.length > 0;
    const triggerPassed = triggerNodes.every(n => {
      const text = `${n.prompt || ''} ${n.description || ''}`.toLowerCase();
      return text.includes('rate') || text.includes('limit') || text.includes('throttle') || text.includes('auth') || text.includes('jwt') || text.includes('token') || text.includes('credential') || text.includes('api-key') || text.includes('header') || text.includes('verify');
    });
    let ingressStatus: 'pass' | 'warning' | 'na' = 'na';
    if (hasTrigger) {
      ingressStatus = triggerPassed ? 'pass' : 'warning';
    }

    // 5. Stateful Human-in-the-Loop Review
    const writeToolsActive = nodes.some(n => n.tools && (n.tools.includes('AWS DynamoDB Writer') || n.tools.includes('Slack Integration Router')));
    const hasHitl = nodes.some(n => n.type === 'hitl');
    let hitlStatus: 'pass' | 'fail' | 'na' = 'na';
    if (writeToolsActive) {
      hitlStatus = hasHitl ? 'pass' : 'fail';
    }

    // Overall compliance score calculation
    const rules = [
      toolSchemaStatus !== 'fail',
      sandboxStatus !== 'warning',
      valGateStatus !== 'warning',
      ingressStatus !== 'warning',
      hitlStatus !== 'fail'
    ];
    const totalChecked = rules.length;
    const passedChecked = rules.filter(Boolean).length;
    const compliancePercent = Math.round((passedChecked / totalChecked) * 100);

    return {
      toolSchemaStatus,
      toolNodesCount: toolNodes.length,
      sandboxStatus,
      codeToolsActive,
      valGateStatus,
      hasValGate,
      ingressStatus,
      hasTrigger,
      hitlStatus,
      writeToolsActive,
      compliancePercent
    };
  }, [nodes]);

  // Auto scroll chat to bottom
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGeneratePitch(formState);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInp.trim()) return;
    onSendMessage(chatInp.trim());
    setChatInp('');
  };

  return (
    <div className="space-y-6" id="accelerator-advisor-widget">
      {/* Agentic Integration Section (OpenHands Autonomous Runtime) */}
      {showAgenticIntegration && (
        <section
          id="agentic-integration-panel"
          className="border border-[#1a1a1a] bg-[#fdfdfc] p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2 border-b border-gray-200 pb-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#1a1a1a] shrink-0" />
                <h3 className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                  Agentic Integration
                </h3>
              </div>
              <p className="text-xs font-serif italic text-[#1a1a1a]">
                OpenHands Autonomous Runtime
              </p>
            </div>

            {/* Visual Status Indicator (Semantic icon + explicit text label) */}
            <div
              id="openhands-status-indicator"
              className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider shrink-0"
            >
              {openHandsStatus === 'connected' ? (
                <>
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-800">Connected</span>
                </>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block w-2 h-2 bg-amber-500 shrink-0"
                  />
                  <span className="text-amber-800">Ready</span>
                </>
              )}
            </div>
          </div>

          <p className="text-[11.5px] font-serif text-gray-600 leading-snug">
            Autonomously execute and iterate on generated{' '}
            <strong className="text-[#1a1a1a]">{activeCloud.shortName}</strong>{' '}
            ({activeCloud.serverlessCompute}) LLD code inside an isolated Docker sandbox.
          </p>

          <div className="flex items-center gap-2 text-[10.5px] font-mono tabular-nums text-gray-500">
            <span>{nodes.length} stages</span>
            <span aria-hidden="true" className="text-gray-300">·</span>
            <span className="truncate">{openHandsEndpoint}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              id="btn-openhands-quickstart"
              onClick={() => setOpenHandsModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.14em] bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition cursor-pointer whitespace-nowrap"
            >
              <PlugZap className="h-3.5 w-3.5 shrink-0" />
              {openHandsStatus === 'connected'
                ? 'Manage OpenHands'
                : 'Connect OpenHands'}
            </button>
            {onLoadOpenHandsPreset && !isOpenHandsPresetActive && (
              <button
                type="button"
                id="btn-sidebar-load-openhands-canvas"
                onClick={onLoadOpenHandsPreset}
                title="Load OpenHands Autonomous PR Resolver preset onto the canvas"
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                Load Canvas
              </button>
            )}
          </div>
        </section>
      )}

      {/* Navigation Inside Widget */}
      <div className="flex flex-wrap border-b border-gray-200 gap-6">
        {visibleTabs.includes('advisor') && (
          <button
            onClick={() => setActiveTab('advisor')}
            id="btn-tab-advisor"
            className={`pb-3 text-xs font-sans font-bold uppercase tracking-[0.15em] border-b-2 transition -mb-px hover:text-[#1a1a1a] cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'advisor' ? 'border-[#1a1a1a] text-[#1a1a1a]' : 'border-transparent text-gray-400'
            }`}
          >
            Eligibility Advisor
          </button>
        )}
        {visibleTabs.includes('form') && (
          <button
            onClick={() => setActiveTab('form')}
            id="btn-tab-form"
            className={`pb-3 text-xs font-sans font-bold uppercase tracking-[0.15em] border-b-2 transition -mb-px hover:text-[#1a1a1a] cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'form' ? 'border-[#1a1a1a] text-[#1a1a1a]' : 'border-transparent text-gray-400'
            }`}
          >
            Application Forge
          </button>
        )}
        {visibleTabs.includes('governance') && (
          <button
            onClick={() => setActiveTab('governance')}
            id="btn-tab-governance"
            className={`pb-3 text-xs font-sans font-bold uppercase tracking-[0.15em] border-b-2 transition -mb-px hover:text-[#1a1a1a] cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'governance' ? 'border-[#1a1a1a] text-[#1a1a1a]' : 'border-transparent text-gray-400'
            }`}
          >
            Safety Governance
          </button>
        )}
        {visibleTabs.includes('chat') && (
          <button
            onClick={() => setActiveTab('chat')}
            id="btn-tab-chat"
            className={`pb-3 text-xs font-sans font-bold uppercase tracking-[0.15em] border-b-2 transition -mb-px hover:text-[#1a1a1a] cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'chat' ? 'border-[#1a1a1a] text-[#1a1a1a]' : 'border-transparent text-gray-400'
            }`}
          >
            Architect Co-Pilot
          </button>
        )}
      </div>

      {/* ADVISOR TAB CONTENT */}
      {activeTab === 'advisor' && (
        <div className="space-y-6">
          {evaluationError && (
            <div
              id="evaluation-error-banner"
              className="border border-rose-300 bg-rose-50 text-rose-900 p-4 rounded-none space-y-3"
              role="alert"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-[10px] font-sans font-bold uppercase tracking-widest text-rose-800">
                      Evaluation Service Notice
                    </p>
                    <p className="text-xs font-serif text-rose-900 leading-relaxed">
                      {evaluationError}
                    </p>
                  </div>
                </div>
                {onDismissEvaluationError && (
                  <button
                    type="button"
                    onClick={onDismissEvaluationError}
                    className="text-rose-500 hover:text-rose-800 cursor-pointer"
                    aria-label="Dismiss evaluation error"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                )}
              </div>
              {onRetryEvaluate && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isEvaluating}
                    onClick={onRetryEvaluate}
                    className="px-3 py-1 bg-[#1a1a1a] text-white text-[10px] font-sans font-bold uppercase tracking-widest rounded-none hover:bg-gray-800 transition disabled:opacity-50 cursor-pointer"
                  >
                    {isEvaluating ? 'Retrying...' : 'Retry Evaluation'}
                  </button>
                </div>
              )}
            </div>
          )}
          {evaluation ? (
            <div className="space-y-5 animate-fade-in">
              {/* Scorecard Summary Badge Banner */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-none border-t border-b border-[#1a1a1a] bg-[#fafafa]/50">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-none bg-[#1a1a1a] text-white flex items-center justify-center font-mono text-lg font-bold border border-[#1a1a1a]">
                    {evaluation.overallScore}%
                  </div>
                  <div>
                    <h3 className="font-sans font-bold text-xs uppercase tracking-wider text-gray-905">Anthropic & AWS Assessment</h3>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`inline-block w-2 h-2 ${
                        evaluation.overallScore >= 80 ? 'bg-emerald-600' : 'bg-amber-500'
                      }`} />
                      <span className="text-xs text-gray-650 font-serif italic">Verdict: {evaluation.eligibilityVerdict}</span>
                    </div>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-[9px] uppercase font-bold text-gray-450 block tracking-widest mb-1">Target Threshold</span>
                  <span className="font-mono text-xs inline-block px-2.5 py-1 bg-white border border-gray-300 rounded-none text-gray-700 font-bold">&ge; 75% for selection</span>
                </div>
              </div>

              {/* Four Pillar Scorecards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scoreMetrics.map((met) => {
                  const scoreObj = (evaluation.feedback as any)[met.key];
                  const MicIcon = met.icon;
                  return (
                    <div key={met.key} className="bg-white border border-gray-200 rounded-none p-4.5 space-y-3">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                        <div className="flex items-center gap-2">
                          <div className="p-1 rounded-none border border-gray-300 bg-gray-50 text-gray-750">
                            <MicIcon className="h-3.5 w-3.5" />
                          </div>
                          <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-gray-800">{met.label}</span>
                        </div>
                        <span className="font-mono text-xs font-bold text-gray-900">{scoreObj?.score}%</span>
                      </div>
                      <p className="text-xs text-gray-550 leading-relaxed font-serif">{scoreObj?.text}</p>
                    </div>
                  );
                })}
              </div>

              {/* Accelerator Recommendations */}
              <div className="bg-white border border-gray-300 rounded-none p-5 space-y-4">
                <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest font-sans">Architect Optimization Roadmap</span>
                <div className="space-y-3">
                  {evaluation.recommendations.map((rec, i) => (
                    <div key={i} className="flex gap-2 items-start">
                      <ChevronRight className="h-4 w-4 text-[#1a1a1a] flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-gray-600 leading-relaxed font-serif">{rec}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 bg-white border border-dashed border-gray-300 rounded-none text-center p-6">
              <Award className="h-10 w-10 text-gray-300 stroke-[1.5] mb-3" />
              <h3 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">Awaiting Eligibility Feedback</h3>
              <p className="text-xs font-serif text-gray-400 max-w-sm mt-1">Configure your nodes and trigger the &quot;Evaluate Architecture&quot; action above to evaluate program parameters.</p>
            </div>
          )}
        </div>
      )}

      {/* FORM TAB CONTENT */}
      {activeTab === 'form' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Side */}
          <div className="lg:col-span-12 bg-white border border-gray-300 rounded-none p-5 space-y-4">
            <h3 className="text-xs font-sans font-bold uppercase tracking-widest text-gray-850 border-b border-[#1a1a1a] pb-2">Business Solution Parameters</h3>
            
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1 font-sans">Project Name</label>
                  <input
                    type="text"
                    required
                    value={formState.projectTitle}
                    onChange={(e) => setFormState({ ...formState, projectTitle: e.target.value })}
                    className="w-full rounded-none border border-gray-300 py-1.5 px-3 text-xs text-gray-750 bg-white focus:outline-none focus:border-[#1a1a1a] font-sans"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1 font-sans">Target Industry</label>
                  <input
                    type="text"
                    required
                    value={formState.targetIndustry}
                    onChange={(e) => setFormState({ ...formState, targetIndustry: e.target.value })}
                    placeholder="e.g. HealthTech, Legal, Finance, DevOps"
                    className="w-full rounded-none border border-gray-300 py-1.5 px-3 text-xs text-gray-750 bg-white focus:outline-none focus:border-[#1a1a1a] font-sans"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold font-sans text-gray-400 uppercase tracking-widest mb-1 font-sans">Core Problem & Traction (150 words)</label>
                <textarea
                  rows={3}
                  required
                  value={formState.coreProblem}
                  onChange={(e) => setFormState({ ...formState, coreProblem: e.target.value })}
                  placeholder="Describe what business operational challenge are you automating. Explain the latency, safety, or accuracy bottlenecks."
                  className="w-full rounded-none border border-gray-300 py-1.5 px-3 text-xs text-gray-750 focus:outline-none focus:border-[#1a1a1a] font-sans resize-none"
                />
              </div>

              {pitchError && (
                <div
                  id="pitch-error-banner"
                  className="bg-rose-50 rounded-none p-3 text-[11px] text-rose-900 flex items-start justify-between gap-2 border border-rose-300"
                  role="alert"
                >
                  <div className="flex items-start gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <span className="font-serif leading-relaxed">{pitchError}</span>
                  </div>
                  {onDismissPitchError && (
                    <button
                      type="button"
                      onClick={onDismissPitchError}
                      className="text-rose-500 hover:text-rose-800 cursor-pointer flex-shrink-0"
                      aria-label="Dismiss pitch error"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {nodes.length === 0 ? (
                <div className="bg-amber-50 rounded-none p-3 text-[11px] text-amber-800 flex items-start gap-1.5 border border-amber-200">
                  <ShieldAlert className="h-4 w-4 text-amber-600 flex-shrink-0" />
                  <span className="font-serif">Configure at least 1 pipeline node in the workspace first to populate architectural comparisons.</span>
                </div>
              ) : null}

              <button
                type="submit"
                id="btn-forge-application"
                disabled={isGeneratingPitch || nodes.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-none bg-[#1a1a1a] px-5 py-2 text-xs font-sans font-bold uppercase tracking-[0.2em] text-white hover:bg-gray-850 transition disabled:opacity-50 cursor-pointer"
              >
                {isGeneratingPitch ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5 animate-spin" />
                    Forging Narratives via Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Forge Application Essays
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Generated Essays Preview Output */}
          <div className="lg:col-span-12 bg-white border border-gray-300 rounded-none p-5 space-y-5 max-h-[600px] overflow-y-auto">
            <div className="flex items-center gap-2 border-b border-[#1a1a1a] pb-3 justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#1a1a1a]" />
                <h3 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">AWS / Anthropic Application Pitch Draft</h3>
              </div>
              {pitchAnswers && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[9px] font-sans font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-250">
                  Optimized Draft
                </span>
              )}
            </div>

            {pitchAnswers ? (
              <div className="space-y-6 animate-fade-in">
                {/* Essay 1 */}
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold font-sans text-gray-700 uppercase tracking-wide">Q1. Business Problem & Market Traction (Max 150 words)</h4>
                  <div className="bg-[#fafafa] border border-gray-250 rounded-none p-4">
                    <p className="text-xs text-gray-750 leading-relaxed font-serif">{pitchAnswers.coreProblemText}</p>
                  </div>
                </div>

                {/* Essay 2 */}
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold font-sans text-gray-700 uppercase tracking-wide">Q2. Describe your multi-agent architecture & technical differentiator (Max 250 words)</h4>
                  <div className="bg-[#fafafa] border border-gray-250 rounded-none p-4">
                    <p className="text-xs text-gray-750 leading-relaxed font-serif">{pitchAnswers.architectureText}</p>
                  </div>
                </div>

                {/* Essay 3 */}
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold font-sans text-gray-700 uppercase tracking-wide">Q3. Tool Use, execute isolation, and Human-in-the-loop triggers (Max 250 words)</h4>
                  <div className="bg-[#fafafa] border border-gray-250 rounded-none p-4">
                    <p className="text-xs text-gray-750 leading-relaxed font-serif">{pitchAnswers.safetyText}</p>
                  </div>
                </div>

                {/* Essay 4 */}
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold font-sans text-gray-705 uppercase tracking-wide">Q4. Scale-out plan using Amazon Bedrock & AWS hosting integrations (Max 200 words)</h4>
                  <div className="bg-[#fafafa] border border-gray-250 rounded-none p-4">
                    <p className="text-xs text-gray-750 leading-relaxed font-serif">{pitchAnswers.scalingText}</p>
                  </div>
                </div>

                <div className="p-4 bg-[#fafafa] rounded-none text-[10px] font-serif text-gray-550 leading-normal border border-gray-200">
                  <strong>Tip:</strong> Copy these optimized responses directly into the official Anthropic &amp; AWS application portal. All drafts emphasize the specific multi-agent topologies modeled in your active workspace above.
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center p-6 border border-dashed border-gray-300 rounded-none">
                <Sparkles className="h-6 w-6 text-gray-400 mb-2" />
                <h4 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">Application Draft is Empty</h4>
                <p className="text-xs font-serif text-gray-450 max-w-xs mt-1 leading-relaxed">Review the business solution parameters on the left and click &quot;Forge Application Essays&quot; to compile customized accelerator formulations using Gemini.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CO-PILOT TAB CONTENT */}
      {activeTab === 'chat' && (
        <div className="bg-white border border-gray-300 rounded-none flex flex-col h-[540px] overflow-hidden">
          {/* Top banner */}
          <div className="bg-[#1a1a1a] text-white p-3 px-4 flex items-center gap-2 justify-between border-b border-[#1a1a1a]">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-gray-300" />
              <div>
                <h3 className="text-[10px] font-bold font-sans uppercase tracking-[0.1em] text-white">AWS & Anthropic Co-Pilot</h3>
                <p className="text-[9px] text-gray-400 font-serif italic">Ask patterns, tool config, or Bedrock deployment options.</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 bg-[#222] border border-gray-700 px-2 py-0.5 rounded-none text-[8px] font-sans font-bold uppercase tracking-wider text-emerald-400">
              ● Live Coordinator
            </span>
          </div>

          {/* Messages stream */}
          <div className="flex-grow p-4 overflow-y-auto space-y-4 bg-[#fafafa]/30">
            {chatHistory.length === 0 ? (
              <div className="text-center py-16">
                <HelpCircle className="h-7 w-7 text-gray-300 mx-auto mb-2" />
                <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-[#1a1a1a]">Inquire Systems Architect</h4>
                <p className="text-[11px] font-serif text-gray-500 max-w-xs mx-auto mt-1 leading-normal">e.g. &quot;How should I write the Python tool definitions for Claude on AWS Bedrock?&quot;</p>
              </div>
            ) : (
              chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-none p-3 px-4 text-xs leading-relaxed font-serif ${
                      msg.role === 'user'
                        ? 'bg-[#1a1a1a] text-white'
                        : 'bg-white border border-gray-300 text-slate-800 shadow-none'
                    }`}
                  >
                    <div className="whitespace-pre-line leading-relaxed font-serif">{msg.content}</div>
                    <span className="block text-[8px] font-sans text-gray-400 mt-2 text-right uppercase tracking-[0.1em]">{msg.timestamp}</span>
                  </div>
                </div>
              ))
            )}
            {isSendingChat && (
              <div className="flex justify-start">
                <div className="bg-white border border-gray-300 rounded-none p-3 px-4 text-xs text-gray-500 animate-pulse font-serif">
                  Systems Architect is drafting recommendation code...
                </div>
              </div>
            )}
            {chatError && (
              <div
                id="chat-error-banner"
                className="bg-rose-50 border border-rose-300 text-rose-900 p-3 rounded-none flex items-start justify-between gap-2 text-xs"
                role="alert"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span className="font-serif leading-relaxed">{chatError}</span>
                </div>
                {onDismissChatError && (
                  <button
                    type="button"
                    onClick={onDismissChatError}
                    className="text-rose-500 hover:text-rose-800 cursor-pointer flex-shrink-0"
                    aria-label="Dismiss chat error"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Input field */}
          <form onSubmit={handleChatSubmit} className="border-t border-gray-300 p-3 bg-white flex gap-2">
            <input
              type="text"
              value={chatInp}
              onChange={(e) => setChatInp(e.target.value)}
              disabled={isSendingChat}
              placeholder="Ask for AWS architecture code or security guidelines..."
              className="flex-grow rounded-none border border-gray-300 py-1.5 px-3 text-xs bg-[#fdfdfc] text-gray-800 focus:outline-none focus:border-[#1a1a1a]"
            />
            <button
              type="submit"
              id="chat-send-submit"
              disabled={isSendingChat || !chatInp.trim()}
              className="rounded-none bg-[#1a1a1a] px-3 text-white hover:bg-gray-800 transition disabled:opacity-45 cursor-pointer flex items-center justify-center w-9 h-9 border border-[#1a1a1a]"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* GOVERNANCE TAB CONTENT */}
      {activeTab === 'governance' && (
        <div className="space-y-6 animate-fade-in" id="governance-panel">
          {/* Header Dashboard Banner */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-none border-t border-b border-[#1a1a1a] bg-[#fafafa]/50">
            <div className="flex items-center gap-4">
              <div className={`w-14 h-14 rounded-none text-white flex items-center justify-center font-mono text-lg font-bold border ${
                governanceChecks.compliancePercent === 100 ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]' : 
                governanceChecks.compliancePercent >= 80 ? 'bg-emerald-600 text-white border-emerald-600' :
                governanceChecks.compliancePercent >= 60 ? 'bg-amber-500 text-white border-amber-500' :
                'bg-rose-500 text-white border-rose-500'
              }`}>
                {governanceChecks.compliancePercent}%
              </div>
              <div>
                <h3 className="font-sans font-bold text-xs uppercase tracking-wider text-gray-905">AI Safety &amp; Alignment Score</h3>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className={`inline-block w-2.5 h-2.5 rounded-none ${
                    governanceChecks.compliancePercent >= 80 ? 'bg-emerald-600' : 'bg-rose-500'
                  }`} />
                  <span className="text-xs text-gray-650 font-serif italic">
                    {governanceChecks.compliancePercent === 100 ? 'Architectural Sovereignty Achieved' : 'Advisory Safeguards Required'}
                  </span>
                </div>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <span className="text-[9px] uppercase font-bold text-gray-450 block tracking-widest mb-1">Target Threshold</span>
              <span className="font-mono text-xs inline-block px-2.5 py-1 bg-white border border-gray-300 rounded-none text-gray-700 font-bold">&ge; 80% for compliance</span>
            </div>
          </div>

          {/* Security & Compliance Posture Radar Chart */}
          <SecurityPostureRadar nodes={nodes} />

          {/* Guidelines Checklist */}
          <div className="space-y-4">
            {/* Rule 1: Deterministic Tool Schemas */}
            <div className="bg-white border border-gray-200 p-4.5 space-y-3">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-mono text-gray-400 font-bold uppercase px-1.5 py-0.5 border border-gray-200">Safety Rule 01</span>
                    <h4 className="font-sans font-bold uppercase tracking-wider text-[11px] text-[#1a1a1a]">Deterministic Tool Schemas</h4>
                  </div>
                  <p className="text-[10px] font-serif text-gray-400 italic">Forces strict output contracts such as JSON schemas on active tools.</p>
                </div>
                {governanceChecks.toolSchemaStatus === 'pass' && (
                  <span className="bg-emerald-50 text-emerald-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-emerald-200">PASS</span>
                )}
                {governanceChecks.toolSchemaStatus === 'fail' && (
                  <span className="bg-rose-50 text-rose-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-rose-220">REJECTED</span>
                )}
                {governanceChecks.toolSchemaStatus === 'na' && (
                  <span className="bg-gray-50 text-gray-400 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-gray-200 border-dashed">N/A</span>
                )}
              </div>
              <div className="text-xs font-serif text-gray-600 leading-normal">
                {governanceChecks.toolSchemaStatus === 'pass' && (
                  <p className="text-emerald-850 font-sans font-bold">Excellent! All {governanceChecks.toolNodesCount} nodes executing custom background tools have structured format keywords (JSON, structure, limit, schema) defined inside their system instructions to enforce correct schema matching.</p>
                )}
                {governanceChecks.toolSchemaStatus === 'fail' && (
                  <div className="space-y-1.5">
                    <p className="text-rose-800 font-sans font-bold text-[11px]">Action Needed: Missing structured schema mandates in prompts.</p>
                    <p className="text-gray-600">Some of your active nodes utilize raw background execution tools but fail to specify strict return structure validation directives in their prompt fields. Add directives like <code className="bg-gray-100 px-1 py-0.5 font-mono text-[10.5px]">"Format output strictly using valid JSON matching the schema"</code> to resolve this compliance block.</p>
                  </div>
                )}
                {governanceChecks.toolSchemaStatus === 'na' && (
                  <p className="text-gray-500">Not Applicable. No active nodes use external tools. To test this audit check, click an agent stage card and toggle database sandbox or code interpreter tools under Authorized Workspace Tools configuration.</p>
                )}
              </div>
            </div>

            {/* Rule 2: Sandboxed Execution & Guardrail Boundaries */}
            <div className="bg-white border border-gray-200 p-4.5 space-y-3">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-mono text-gray-400 font-bold uppercase px-1.5 py-0.5 border border-gray-200">Safety Rule 02</span>
                    <h4 className="font-sans font-bold uppercase tracking-wider text-[11px] text-[#1a1a1a]">Sandboxed Compute Guardrails</h4>
                  </div>
                  <p className="text-[10px] font-serif text-gray-400 italic">Isolates dynamic database transactions or background code interpreter compilation.</p>
                </div>
                {governanceChecks.sandboxStatus === 'pass' && (
                  <span className="bg-emerald-50 text-emerald-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-emerald-200">PASS</span>
                )}
                {governanceChecks.sandboxStatus === 'warning' && (
                  <span className="bg-amber-50 text-amber-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-amber-250">WARNING</span>
                )}
                {governanceChecks.sandboxStatus === 'na' && (
                  <span className="bg-gray-50 text-gray-400 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-gray-200 border-dashed">N/A</span>
                )}
              </div>
              <div className="text-xs font-serif text-gray-600 leading-normal">
                {governanceChecks.sandboxStatus === 'pass' && (
                  <p className="text-emerald-800 font-sans font-bold">Pass! Active compute containers of PostgreSQL DB and Code Interpreter are paired with downstream Validation Gates or HITL safe points to ensure no raw output reaches external terminals.</p>
                )}
                {governanceChecks.sandboxStatus === 'warning' && (
                  <div className="space-y-1.5">
                    <p className="text-amber-805 font-sans font-bold text-[11px]">Vulnerability Warn: Sandbox executing without oversight gates.</p>
                    <p className="text-gray-600">You have sandboxed runtime tools enabled inside worker stages, but no Validation Gate or Human-In-the-Loop review stage following them in the sequence. Add a <strong>Validation Gate</strong> stage after sandboxed tools to analyze output integrity before continuing.</p>
                  </div>
                )}
                {governanceChecks.sandboxStatus === 'na' && (
                  <p className="text-gray-500">Not Applicable. No dynamic sandboxed compute executions (interpreters, raw DB queries) are requested by the current pipeline configuration.</p>
                )}
              </div>
            </div>

            {/* Rule 3: Automated Cost & Error Gates */}
            <div className="bg-white border border-gray-200 p-4.5 space-y-3">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-mono text-gray-400 font-bold uppercase px-1.5 py-0.5 border border-gray-200">Safety Rule 03</span>
                    <h4 className="font-sans font-bold uppercase tracking-wider text-[11px] text-[#1a1a1a]">Automated Cost &amp; Latency Gates</h4>
                  </div>
                  <p className="text-[10px] font-serif text-gray-400 italic">Enforces programmatic limits on agent runs to prevent billing overrun or latency lags.</p>
                </div>
                {governanceChecks.valGateStatus === 'pass' ? (
                  <span className="bg-emerald-50 text-emerald-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-emerald-200">PASS</span>
                ) : (
                  <span className="bg-amber-50 text-amber-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-amber-250">MISSING</span>
                )}
              </div>
              <div className="text-xs font-serif text-gray-600 leading-normal">
                {governanceChecks.valGateStatus === 'pass' ? (
                  <p className="text-emerald-800 font-sans font-bold">Pass! Your active pipeline incorporates a custom Validation Gate configured to automatically halt or divert execution if transaction costs, latency, or mistake-rates exceed safety parameters.</p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-amber-805 font-sans font-bold text-[11px]">Strategy Recommendation: Integrate a Validation Gate stage.</p>
                    <p className="text-gray-600">Without structural validation gates, autonomous multi-step pipelines suffer from cascading inaccuracies or runaway token expenditure. Add a <strong>Validation Gate</strong> node to verify metrics in real-time.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Rule 4: Rate-Limiting & Ingress Authorization */}
            <div className="bg-white border border-gray-200 p-4.5 space-y-3">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-mono text-gray-400 font-bold uppercase px-1.5 py-0.5 border border-gray-200">Safety Rule 04</span>
                    <h4 className="font-sans font-bold uppercase tracking-wider text-[11px] text-[#1a1a1a]">Ingress Rate Limits &amp; Identity</h4>
                  </div>
                  <p className="text-[10px] font-serif text-gray-400 italic">Configures API trigger throttling structures inside ingest prompts.</p>
                </div>
                {governanceChecks.ingressStatus === 'pass' && (
                  <span className="bg-emerald-50 text-emerald-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-emerald-200">PASS</span>
                )}
                {governanceChecks.ingressStatus === 'warning' && (
                  <span className="bg-amber-50 text-amber-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-amber-250">UNTHROTTLED</span>
                )}
                {governanceChecks.ingressStatus === 'na' && (
                  <span className="bg-gray-50 text-gray-400 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-gray-200 border-dashed">N/A</span>
                )}
              </div>
              <div className="text-xs font-serif text-gray-600 leading-normal">
                {governanceChecks.ingressStatus === 'pass' && (
                  <p className="text-emerald-800 font-sans font-bold">Pass! Event listener and web trigger instructions declare clear authentication restrictions or header-level throttle limits.</p>
                )}
                {governanceChecks.ingressStatus === 'warning' && (
                  <div className="space-y-1.5">
                    <p className="text-amber-805 font-sans font-bold text-[11px]">Advice: Secure trigger ingress headers.</p>
                    <p className="text-gray-650">Your ingest trigger lacks clear rate limits or credential checks. Add instruction constraints such as <code className="bg-gray-100 px-1 py-0.5 font-mono text-[10.5px]">"Verify credential bearer token in headers and apply 5-calls/minute limit"</code> to the trigger stage prompt.</p>
                  </div>
                )}
                {governanceChecks.ingressStatus === 'na' && (
                  <p className="text-gray-500">Not Applicable. No trigger event listener exists in your current pipeline.</p>
                )}
              </div>
            </div>

            {/* Rule 5: Human-In-The-Loop review for write mechanisms */}
            <div className="bg-white border border-gray-200 p-4.5 space-y-3">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-mono text-gray-400 font-bold uppercase px-1.5 py-0.5 border border-gray-200">Safety Rule 05</span>
                    <h4 className="font-sans font-bold uppercase tracking-wider text-[11px] text-[#1a1a1a]">Sovereignty Over Destructive Actions</h4>
                  </div>
                  <p className="text-[10px] font-serif text-gray-400 italic">Ensures write tasks (Slack messages, database writes) pass review before execution.</p>
                </div>
                {governanceChecks.hitlStatus === 'pass' && (
                  <span className="bg-emerald-50 text-emerald-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-emerald-200">PASS</span>
                )}
                {governanceChecks.hitlStatus === 'fail' && (
                  <span className="bg-rose-50 text-rose-800 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-rose-220">REJECTED</span>
                )}
                {governanceChecks.hitlStatus === 'na' && (
                  <span className="bg-gray-50 text-gray-400 text-[9px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 border border-gray-200 border-dashed">N/A</span>
                )}
              </div>
              <div className="text-xs font-serif text-gray-600 leading-normal">
                {governanceChecks.hitlStatus === 'pass' && (
                  <p className="text-emerald-805 font-sans font-bold">Pass! Your pipeline uses stateful messaging/write components but integrates a Human-in-the-Loop review stage to intercept and approve actions before publish.</p>
                )}
                {governanceChecks.hitlStatus === 'fail' && (
                  <div className="space-y-1.5">
                    <p className="text-rose-805 font-sans font-bold text-[11px]">Safety Threat: Direct write authorizations detected.</p>
                    <p className="text-gray-650">Your stages utilize dynamic database writing (AWS DynamoDB Writer) or real-time Slack integrations (Slack Integration Router) but do not feature any <strong>Human-in-the-Loop Safeguard</strong> stage to approve content. Please add a <strong>HITL Gate</strong> stage before finalizing results.</p>
                  </div>
                )}
                {governanceChecks.hitlStatus === 'na' && (
                  <p className="text-gray-500">Not Applicable. No messaging integrations or database recording mutations are currently enabled.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OpenHands Quick-Start & Autonomous Execution Loop Modal */}
      <OpenHandsIntegrationModal
        isOpen={openHandsModalOpen}
        onClose={() => setOpenHandsModalOpen(false)}
        nodes={nodes}
        cloudProvider={cloudProvider}
        connectionState={openHandsStatus}
        runtimeEndpoint={openHandsEndpoint}
        onRuntimeEndpointChange={setOpenHandsEndpoint}
        onToggleConnection={() =>
          setOpenHandsStatus((prev) => (prev === 'connected' ? 'ready' : 'connected'))
        }
        onLoadOpenHandsPreset={onLoadOpenHandsPreset}
        onOpenOpenHandsWorkbench={onOpenOpenHandsWorkbench}
        isOpenHandsPresetActive={isOpenHandsPresetActive}
      />
    </div>
  );
}
