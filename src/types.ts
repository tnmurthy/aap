export type NodeType = 'trigger' | 'router' | 'worker' | 'hitl' | 'synthesizer' | 'output' | 'validation_gate';

export type NodePriority = 'critical' | 'high' | 'medium' | 'low';

export type ReorderStrategy = 'stage_priority' | 'strict_priority';

export type WorkflowValidationSeverity = 'error' | 'warning' | 'pass';

export interface WorkflowValidationIssue {
  id: string;
  severity: WorkflowValidationSeverity;
  category: 'Sequence' | 'Configuration' | 'Governance' | 'Performance';
  title: string;
  detail: string;
  nodeId?: string;
  nodeName?: string;
}

export interface WorkflowValidationReport {
  status: 'valid' | 'warnings' | 'invalid';
  score: number;
  errorCount: number;
  warningCount: number;
  passCount: number;
  needsReorder: boolean;
  issues: WorkflowValidationIssue[];
  issuesByNodeId: Record<string, WorkflowValidationIssue[]>;
}

export interface AgentNode {
  id: string;
  name: string;
  type: NodeType;
  model: 'claude-3-5-sonnet' | 'claude-3-5-haiku' | 'claude-3-opus' | 'custom';
  description: string;
  prompt: string;
  tools: string[];
  priority?: NodePriority;
  pipelineStageTag?: string;
  isCollapsed?: boolean;
  validationThresholdType?: 'error_rate' | 'cost' | 'latency' | 'custom';
  validationThresholdValue?: string;
  routerCondition?: string;
}

export interface MetricSet {
  cost: number;        // Cost per 10k executions in USD
  latency: number;     // Average execution latency in seconds
  reliability: number; // Reliability score (0-100)
  autonomy: number;    // Autonomy score (0-100)
  pro: string;
  con: string;
}

export interface DifferentialComparison {
  monolithic: MetricSet;
  routerWorker: MetricSet;
  autonomousAgent: MetricSet;
  analysisText: string;
}

export interface PitchForm {
  projectTitle: string;
  targetIndustry: string;
  coreProblem: string;
  architectureDescription: string;
  safetyStrategy: string;
  awsScalingPlan: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface EvaluationReport {
  overallScore: number;
  eligibilityVerdict: 'Highly Eligible' | 'Moderately Eligible' | 'Needs Optimization';
  feedback: {
    autonomy: { score: number; text: string };
    toolUse: { score: number; text: string };
    architecture: { score: number; text: string };
    businessValue: { score: number; text: string };
  };
  recommendations: string[];
}

export type DryRunNodeStatus = 'idle' | 'running' | 'passed' | 'retried' | 'paused' | 'blocked' | 'failed';

export type DryRunScenario = 'normal' | 'high_liability' | 'gate_breach' | 'tool_timeout';

export interface NodeRuntimeContract {
  nodeId: string;
  stateName: string;
  nodeName: string;
  type: NodeType;
  bedrockModelId: string;
  runtimeTarget: string;
  timeoutSeconds: number;
  maxRetries: number;
  backoffRate: number;
  accessScope: 'Read-Only' | 'State Write' | 'Approval Lock' | 'Stateless';
  inputKeys: string[];
  outputKeys: string[];
  onFailureTarget: string;
  tools: string[];
}

export interface DryRunToolCall {
  tool: string;
  operation: string;
  durationMs: number;
  status: 'ok' | 'retried' | 'failed';
  resultSummary: string;
}

export interface DryRunStepTrace {
  stepNumber: number;
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  modelId: string;
  status: Exclude<DryRunNodeStatus, 'idle' | 'running'>;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  retries: number;
  summary: string;
  branchDecision?: string;
  gateCheck?: {
    metric: string;
    observed: string;
    threshold: string;
    passed: boolean;
  };
  hitlTaskToken?: string;
  toolCalls: DryRunToolCall[];
  inputSnapshot: Record<string, unknown>;
  outputSnapshot: Record<string, unknown>;
  errorDetail?: string;
  timestamp: string;
}

