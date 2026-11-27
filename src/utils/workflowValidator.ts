import {
  AgentNode,
  NodePriority,
  NodeType,
  ReorderStrategy,
  WorkflowValidationIssue,
  WorkflowValidationReport
} from '../types';

export const STAGE_ORDER_RANK: Record<NodeType, number> = {
  trigger: 1,
  router: 2,
  worker: 3,
  validation_gate: 4,
  hitl: 5,
  synthesizer: 6,
  output: 7
};

export const PRIORITY_ORDER_RANK: Record<NodePriority, number> = {
  critical: 1,
  high: 2,
  medium: 3,
  low: 4
};

export const PRIORITY_META: Record<
  NodePriority,
  { code: string; label: string; badgeClass: string; svgBg: string; svgText: string; svgStroke: string }
> = {
  critical: {
    code: 'P1',
    label: 'P1 Critical',
    badgeClass: 'bg-red-50 text-red-800 border-red-300',
    svgBg: '#fef2f2',
    svgText: '#b91c1c',
    svgStroke: '#fca5a5'
  },
  high: {
    code: 'P2',
    label: 'P2 High',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    svgBg: '#fff7ed',
    svgText: '#c2410c',
    svgStroke: '#fdba74'
  },
  medium: {
    code: 'P3',
    label: 'P3 Medium',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-300',
    svgBg: '#f0f9ff',
    svgText: '#0369a1',
    svgStroke: '#7dd3fc'
  },
  low: {
    code: 'P4',
    label: 'P4 Low',
    badgeClass: 'bg-gray-100 text-gray-600 border-gray-300',
    svgBg: '#f8fafc',
    svgText: '#475569',
    svgStroke: '#cbd5e1'
  }
};

export function getDefaultPriorityForNode(node: Pick<AgentNode, 'type' | 'tools'>): NodePriority {
  if (node.type === 'trigger' || node.type === 'router') return 'critical';
  if (
    node.type === 'validation_gate' ||
    node.type === 'hitl' ||
    (node.tools || []).includes('PostgreSQL DB Sandbox') ||
    (node.tools || []).includes('Code Interpreter Execution')
  ) {
    return 'high';
  }
  if (node.type === 'worker') return 'medium';
  return 'low';
}

export function getEffectivePriority(node: AgentNode): NodePriority {
  return node.priority || getDefaultPriorityForNode(node);
}

export function reorderNodesByPriority(
  nodes: AgentNode[],
  strategy: ReorderStrategy = 'stage_priority'
): { reordered: AgentNode[]; movedCount: number; changed: boolean } {
  const indexed = nodes.map((node, originalIndex) => ({
    node: {
      ...node,
      priority: getEffectivePriority(node)
    },
    originalIndex,
    stageRank: STAGE_ORDER_RANK[node.type] ?? 3,
    priorityRank: PRIORITY_ORDER_RANK[getEffectivePriority(node)]
  }));

  indexed.sort((a, b) => {
    if (strategy === 'strict_priority') {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (a.stageRank !== b.stageRank) return a.stageRank - b.stageRank;
      return a.originalIndex - b.originalIndex;
    }

    // Default: causal architectural stage first, then priority (P1 -> P4) within each stage
    if (a.stageRank !== b.stageRank) return a.stageRank - b.stageRank;
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return a.originalIndex - b.originalIndex;
  });

  const reordered = indexed.map((item) => item.node);
  let movedCount = 0;
  for (let i = 0; i < reordered.length; i++) {
    if (reordered[i].id !== nodes[i]?.id) {
      movedCount++;
    }
  }

  return {
    reordered,
    movedCount,
    changed: movedCount > 0
  };
}

function estimateNodeDownstreamLatency(node: AgentNode): number {
  let modelLat = 1.0;
  if (node.model === 'claude-3-opus') modelLat = 2.8;
  else if (node.model === 'claude-3-5-sonnet') modelLat = 1.3;
  else if (node.model === 'claude-3-5-haiku') modelLat = 0.4;

  const toolsLat = (node.tools || []).reduce((acc, tool) => {
    if (tool === 'Code Interpreter Execution') return acc + 1.4;
    if (tool === 'Web Search Grounding') return acc + 1.1;
    if (tool === 'PostgreSQL DB Sandbox') return acc + 0.7;
    if (tool === 'Slack Integration Router') return acc + 0.35;
    if (tool === 'AWS DynamoDB Writer') return acc + 0.25;
    if (tool === 'File IO Workspace Reader') return acc + 0.2;
    return acc + 0.4;
  }, 0);

  const typeLat =
    node.type === 'hitl'
      ? 2.5
      : node.type === 'validation_gate'
        ? 0.45
        : node.type === 'synthesizer'
          ? 0.3
          : 0;

  return parseFloat((modelLat + toolsLat + typeLat).toFixed(2));
}

export function validateAllWorkflows(
  nodes: AgentNode[],
  strategy: ReorderStrategy = 'stage_priority'
): WorkflowValidationReport {
  const issues: WorkflowValidationIssue[] = [];
  const issuesByNodeId: Record<string, WorkflowValidationIssue[]> = {};

  const pushIssue = (issue: WorkflowValidationIssue) => {
    issues.push(issue);
    if (issue.nodeId) {
      if (!issuesByNodeId[issue.nodeId]) {
        issuesByNodeId[issue.nodeId] = [];
      }
      issuesByNodeId[issue.nodeId].push(issue);
    }
  };

  if (nodes.length === 0) {
    pushIssue({
      id: 'empty-pipeline',
      severity: 'error',
      category: 'Configuration',
      title: 'Empty Workflow Pipeline',
      detail: 'Add at least one trigger or worker stage to validate and prioritize execution.'
    });
    return {
      status: 'invalid',
      score: 0,
      errorCount: 1,
      warningCount: 0,
      passCount: 0,
      needsReorder: false,
      issues,
      issuesByNodeId
    };
  }

  // 1. Sequence & Priority Ordering Validation
  const { changed: needsReorder } = reorderNodesByPriority(nodes, strategy);
  let hasCausalViolation = false;
  let hasPriorityMisorder = false;

  for (let i = 0; i < nodes.length - 1; i++) {
    const curr = nodes[i];
    const next = nodes[i + 1];
    const currStage = STAGE_ORDER_RANK[curr.type] ?? 3;
    const nextStage = STAGE_ORDER_RANK[next.type] ?? 3;
    const currPrio = PRIORITY_ORDER_RANK[getEffectivePriority(curr)];
    const nextPrio = PRIORITY_ORDER_RANK[getEffectivePriority(next)];

    if (strategy === 'stage_priority') {
      if (currStage > nextStage) {
        hasCausalViolation = true;
        pushIssue({
          id: `seq-causal-${curr.id}-${next.id}`,
          severity: 'error',
          category: 'Sequence',
          title: `Out-of-Order Stage: "${curr.name}" precedes "${next.name}"`,
          detail: `${curr.type.replace('_', ' ')} should execute after ${next.type.replace('_', ' ')} in canonical workflow order. Reorder by priority to fix automatically.`,
          nodeId: curr.id,
          nodeName: curr.name
        });
      } else if (currStage === nextStage && currPrio > nextPrio) {
        hasPriorityMisorder = true;
        pushIssue({
          id: `seq-prio-${curr.id}-${next.id}`,
          severity: 'warning',
          category: 'Sequence',
          title: `Priority Inversion: "${next.name}" (${PRIORITY_META[getEffectivePriority(next)].code}) follows "${curr.name}" (${PRIORITY_META[getEffectivePriority(curr)].code})`,
          detail: `Higher-priority peer stages should execute earlier within the same workflow phase.`,
          nodeId: next.id,
          nodeName: next.name
        });
      }
    } else if (currPrio > nextPrio) {
      hasPriorityMisorder = true;
      pushIssue({
        id: `seq-strict-prio-${curr.id}-${next.id}`,
        severity: 'warning',
        category: 'Sequence',
        title: `Strict Priority Order Violation at "${next.name}"`,
        detail: `${PRIORITY_META[getEffectivePriority(next)].label} stage is queued behind ${PRIORITY_META[getEffectivePriority(curr)].label} "${curr.name}".`,
        nodeId: next.id,
        nodeName: next.name
      });
    }
  }

  if (!hasCausalViolation && !hasPriorityMisorder) {
    pushIssue({
      id: 'seq-order-pass',
      severity: 'pass',
      category: 'Sequence',
      title: 'Execution & Priority Ordering Verified',
      detail:
        strategy === 'stage_priority'
          ? 'All workflow stages follow valid causal dependencies and descending priority (P1 → P4).'
          : 'All workflow steps are ordered strictly from highest to lowest priority (P1 → P4).'
    });
  }

  // 2. Per-Node Configuration Validation
  let configIssueCount = 0;
  nodes.forEach((node, idx) => {
    const displayName = node.name?.trim() || `Stage ${idx + 1}`;
    const promptText = (node.prompt || '').trim();

    if (!node.name || !node.name.trim()) {
      configIssueCount++;
      pushIssue({
        id: `cfg-name-${node.id}`,
        severity: 'error',
        category: 'Configuration',
        title: `Stage ${idx + 1} Missing Name`,
        detail: 'Assign a clear descriptive name for workflow auditability and handoff tracking.',
        nodeId: node.id,
        nodeName: displayName
      });
    }

    if (promptText.length < 15 || promptText.toLowerCase() === 'instruction details...') {
      configIssueCount++;
      pushIssue({
        id: `cfg-prompt-${node.id}`,
        severity: 'error',
        category: 'Configuration',
        title: `Incomplete Instructions on "${displayName}"`,
        detail: 'System prompt is empty or still uses placeholder text. Define explicit stage behavior and output constraints.',
        nodeId: node.id,
        nodeName: displayName
      });
    }

    if (node.type === 'router' && !(node.routerCondition || '').trim()) {
      configIssueCount++;
      pushIssue({
        id: `cfg-router-${node.id}`,
        severity: 'warning',
        category: 'Configuration',
        title: `Missing Routing Condition on "${displayName}"`,
        detail: 'Specify a deterministic routing condition label so downstream branch transitions remain explicit.',
        nodeId: node.id,
        nodeName: displayName
      });
    }

    if (node.type === 'validation_gate' && !(node.validationThresholdValue || '').trim()) {
      configIssueCount++;
      pushIssue({
        id: `cfg-valgate-${node.id}`,
        severity: 'error',
        category: 'Configuration',
        title: `Missing Quantitative Limit on "${displayName}"`,
        detail: 'Validation gates require an explicit metric threshold (e.g. < 1.5% error or < 500ms latency).',
        nodeId: node.id,
        nodeName: displayName
      });
    }
  });

  if (configIssueCount === 0) {
    pushIssue({
      id: 'cfg-all-pass',
      severity: 'pass',
      category: 'Configuration',
      title: 'All Node Schemas & Parameters Complete',
      detail: `Verified names, prompts, routing conditions, and gate thresholds across all ${nodes.length} steps.`
    });
  }

  // 3. Safety & Governance Validation
  // 3a. Deterministic Tool Schemas
  const toolNodes = nodes.filter((n) => n.tools && n.tools.length > 0);
  const failingSchemaNodes = toolNodes.filter((n) => {
    const p = (n.prompt || '').toLowerCase();
    return !(
      p.includes('json') ||
      p.includes('schema') ||
      p.includes('format') ||
      p.includes('structure') ||
      p.includes('must') ||
      p.includes('only') ||
      p.includes('type') ||
      p.includes('return')
    );
  });

  if (failingSchemaNodes.length > 0) {
    failingSchemaNodes.forEach((n) => {
      pushIssue({
        id: `gov-schema-${n.id}`,
        severity: 'error',
        category: 'Governance',
        title: `Unconstrained Tool Output on "${n.name}"`,
        detail: 'Nodes invoking external tools must specify deterministic JSON/schema formatting rules in their prompt.',
        nodeId: n.id,
        nodeName: n.name
      });
    });
  } else if (toolNodes.length > 0) {
    pushIssue({
      id: 'gov-schema-pass',
      severity: 'pass',
      category: 'Governance',
      title: 'Deterministic Tool Contracts Enforced',
      detail: `All ${toolNodes.length} tool-enabled stages enforce structured output contracts.`
    });
  }

  // 3b. Sandboxed Compute Downstream Guardrail Ordering
  const sandboxIndices = nodes
    .map((n, idx) => ({ n, idx }))
    .filter(({ n }) =>
      (n.tools || []).some((t) => t === 'Code Interpreter Execution' || t === 'PostgreSQL DB Sandbox')
    );

  if (sandboxIndices.length > 0) {
    const unguardedSandbox = sandboxIndices.filter(
      ({ idx }) => !nodes.slice(idx + 1).some((down) => down.type === 'validation_gate' || down.type === 'hitl')
    );

    if (unguardedSandbox.length > 0) {
      unguardedSandbox.forEach(({ n }) => {
        pushIssue({
          id: `gov-sandbox-${n.id}`,
          severity: 'error',
          category: 'Governance',
          title: `Unguarded Sandbox Compute at "${n.name}"`,
          detail: 'Sandboxed DB or Code Interpreter stages must be followed downstream by a Validation Gate or HITL Review.',
          nodeId: n.id,
          nodeName: n.name
        });
      });
    } else {
      pushIssue({
        id: 'gov-sandbox-pass',
        severity: 'pass',
        category: 'Governance',
        title: 'Sandboxed Compute Downstream Guardrails Active',
        detail: 'All sandboxed database and code execution steps are guarded by downstream verification stages.'
      });
    }
  }

  // 3c. Automated Validation Gate Presence
  const hasValGate = nodes.some((n) => n.type === 'validation_gate');
  if (!hasValGate) {
    pushIssue({
      id: 'gov-missing-valgate',
      severity: 'warning',
      category: 'Governance',
      title: 'No Automated Validation Gate Configured',
      detail: 'Add a Validation Gate stage to enforce quantitative error, cost, or latency limits automatically.'
    });
  } else {
    pushIssue({
      id: 'gov-valgate-pass',
      severity: 'pass',
      category: 'Governance',
      title: 'Automated Validation Gate Present',
      detail: 'Pipeline includes programmatic threshold checks to catch drift and runaway executions.'
    });
  }

  // 3d. Trigger Ingress Auth & Throttling
  const triggerNodes = nodes.filter((n) => n.type === 'trigger');
  const unthrottledTriggers = triggerNodes.filter((n) => {
    const text = `${n.prompt || ''} ${n.description || ''}`.toLowerCase();
    return !(
      text.includes('rate') ||
      text.includes('limit') ||
      text.includes('throttle') ||
      text.includes('auth') ||
      text.includes('jwt') ||
      text.includes('token') ||
      text.includes('credential') ||
      text.includes('api-key') ||
      text.includes('header') ||
      text.includes('verify')
    );
  });

  if (unthrottledTriggers.length > 0) {
    unthrottledTriggers.forEach((n) => {
      pushIssue({
        id: `gov-ingress-${n.id}`,
        severity: 'warning',
        category: 'Governance',
        title: `Unthrottled Ingress Trigger "${n.name}"`,
        detail: 'Add bearer token auth or rate-limiting instructions to protect downstream workers from traffic spikes.',
        nodeId: n.id,
        nodeName: n.name
      });
    });
  } else if (triggerNodes.length > 0) {
    pushIssue({
      id: 'gov-ingress-pass',
      severity: 'pass',
      category: 'Governance',
      title: 'Ingress Auth & Rate-Limiting Verified',
      detail: 'All trigger ingress nodes define identity verification or throttling boundaries.'
    });
  }

  // 3e. Write Tools Sovereignty (HITL Check)
  const writeNodes = nodes.filter((n) =>
    (n.tools || []).some((t) => t === 'AWS DynamoDB Writer' || t === 'Slack Integration Router')
  );
  const hasHitl = nodes.some((n) => n.type === 'hitl');
  if (writeNodes.length > 0 && !hasHitl) {
    pushIssue({
      id: 'gov-hitl-missing',
      severity: 'error',
      category: 'Governance',
      title: 'Destructive/External Write Without HITL Safeguard',
      detail: 'Pipeline invokes DynamoDB Writer or Slack Router without a Human-in-the-Loop approval gate.',
      nodeId: writeNodes[0].id,
      nodeName: writeNodes[0].name
    });
  } else if (writeNodes.length > 0) {
    pushIssue({
      id: 'gov-hitl-pass',
      severity: 'pass',
      category: 'Governance',
      title: 'Human-in-the-Loop Write Sovereignty Active',
      detail: 'External messaging and database write permissions are paired with a HITL review stage.'
    });
  }

  // 4. Performance Advisory (High-latency downstream nodes)
  const slowNodes = nodes.filter((n) => estimateNodeDownstreamLatency(n) > 3.5);
  if (slowNodes.length > 0) {
    slowNodes.forEach((n) => {
      const lat = estimateNodeDownstreamLatency(n);
      pushIssue({
        id: `perf-lat-${n.id}`,
        severity: 'warning',
        category: 'Performance',
        title: `High Latency Stage "${n.name}" (~${lat.toFixed(1)}s)`,
        detail: 'Consider asynchronous callbacks, Haiku delegation, or caching if strict real-time SLAs apply.',
        nodeId: n.id,
        nodeName: n.name
      });
    });
  }

  // Sort issues by severity: error -> warning -> pass
  const severityWeight: Record<WorkflowValidationIssue['severity'], number> = {
    error: 0,
    warning: 1,
    pass: 2
  };
  issues.sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const passCount = issues.filter((i) => i.severity === 'pass').length;

  const totalChecks = Math.max(1, errorCount + warningCount + passCount);
  const score = Math.max(
    0,
    Math.min(100, Math.round(((passCount + warningCount * 0.5) / totalChecks) * 100))
  );

  const status: WorkflowValidationReport['status'] =
    errorCount > 0 ? 'invalid' : warningCount > 0 ? 'warnings' : 'valid';

  return {
    status,
    score,
    errorCount,
    warningCount,
    passCount,
    needsReorder,
    issues,
    issuesByNodeId
  };
}
