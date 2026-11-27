import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';
import { generateCloudInfraCode } from './cloudInfraCodeGenerator';
import {
  reorderNodesByPriority,
  validateAllWorkflows
} from './workflowValidator';

export interface ArchitectureComparisonMetrics {
  projectedCostPer10k: number;
  recommendedCostPer10k: number;
  costSavingsPct: number;
  projectedLatencySec: number;
  recommendedLatencySec: number;
  latencyImprovementPct: number;
  projectedScore: number;
  recommendedScore: number;
  projectedNodeCount: number;
  recommendedNodeCount: number;
  improvements: string[];
}

export interface MermaidArchitectureBundle {
  providerId: CloudProviderId;
  projectedNodes: AgentNode[];
  recommendedNodes: AgentNode[];
  metrics: ArchitectureComparisonMetrics;
  projectedHld: string;
  recommendedHld: string;
  projectedLldSequence: string;
  recommendedLldSequence: string;
  recommendedStateDiagram: string;
  rfcMarkdown: string;
}

function sanitizeMermaidId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '_');
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `n_${cleaned}` : cleaned;
}

function escapeMermaidLabel(raw: string): string {
  return raw
    .replace(/&/g, 'and')
    .replace(/"/g, "'")
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/[<>]/g, '')
    .replace(/;/g, ',')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSequenceText(raw: string): string {
  return raw
    .replace(/&/g, 'and')
    .replace(/[:;{}<>#"'`%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeStateText(raw: string): string {
  return raw
    .replace(/&/g, 'and')
    .replace(/[:;{}[\]<>#"'`%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function estimatePipelineCostAndLatency(nodes: AgentNode[]): {
  costPer10k: number;
  latencySec: number;
} {
  if (nodes.length === 0) return { costPer10k: 0, latencySec: 0 };

  let cost = 0;
  let latency = 0;

  nodes.forEach((node) => {
    if (node.model === 'claude-3-opus') {
      cost += 18.5;
      latency += 2.6;
    } else if (node.model === 'claude-3-5-sonnet') {
      cost += 4.8;
      latency += 1.15;
    } else if (node.model === 'claude-3-5-haiku') {
      cost += 0.45;
      latency += 0.38;
    } else {
      cost += 0.35;
      latency += 0.25;
    }

    node.tools.forEach((tool) => {
      if (tool === 'Code Interpreter Execution') {
        cost += 3.0;
        latency += 0.9;
      } else if (tool === 'PostgreSQL DB Sandbox') {
        cost += 2.5;
        latency += 0.45;
      } else if (tool === 'Web Search Grounding') {
        cost += 1.25;
        latency += 0.65;
      } else {
        cost += 0.75;
        latency += 0.2;
      }
    });

    if (node.type === 'hitl') cost += 12.0;
    if (node.type === 'validation_gate') cost += 0.75;
    if (node.type === 'synthesizer') cost += 0.5;
  });

  return {
    costPer10k: parseFloat(cost.toFixed(2)),
    latencySec: parseFloat(latency.toFixed(2))
  };
}

export function synthesizeRecommendedArchitecture(nodes: AgentNode[]): {
  recommendedNodes: AgentNode[];
  improvements: string[];
} {
  const improvements: string[] = [];
  const cloned: AgentNode[] = nodes.map((n) => ({
    ...n,
    tools: [...n.tools]
  }));

  if (cloned.length === 0) {
    return { recommendedNodes: [], improvements: [] };
  }

  const initialValidation = validateAllWorkflows(cloned);

  // 1. Reorder stages into causal order if needed
  let working = cloned;
  if (initialValidation.needsReorder) {
    working = reorderNodesByPriority(working, 'stage_priority').reordered;
    improvements.push(
      'Reordered pipeline stages into causal execution sequence (Trigger -> Router -> Worker -> Guardrails -> Synthesizer).'
    );
  }

  // 2. Ensure authenticated, rate-limited Trigger at ingress
  const triggerIdx = working.findIndex((n) => n.type === 'trigger');
  if (triggerIdx === -1) {
    working.unshift({
      id: 'rec-trigger-ingress',
      name: 'Authenticated API Ingress',
      type: 'trigger',
      priority: 'critical',
      model: 'claude-3-5-haiku',
      description: 'Enforces JWT bearer authentication and per-tenant ingress rate throttling.',
      prompt:
        'Verify bearer token credentials in headers and apply 60-calls/minute rate limit. Return strictly structured JSON event envelope.',
      tools: []
    });
    improvements.push(
      'Added authenticated, rate-limited Trigger ingress node to protect downstream compute.'
    );
  } else {
    const trig = working[triggerIdx];
    const text = `${trig.prompt} ${trig.description}`.toLowerCase();
    const hasGuard =
      text.includes('auth') ||
      text.includes('token') ||
      text.includes('jwt') ||
      text.includes('rate') ||
      text.includes('limit');
    if (!hasGuard) {
      working[triggerIdx] = {
        ...trig,
        prompt: `${trig.prompt.trim()} Verify bearer token credentials in headers and enforce 60-calls/minute rate limit. Return structured JSON.`
      };
      improvements.push(
        `Hardened "${trig.name}" with explicit bearer auth and rate-limiting directives.`
      );
    }
  }

  // 3. Optimize cost/latency bottlenecks (Opus -> Sonnet, Router condition, schema contracts)
  working = working.map((node) => {
    let updated = { ...node };

    if (updated.model === 'claude-3-opus') {
      updated.model = 'claude-3-5-sonnet';
      improvements.push(
        `Downshifted "${updated.name}" from Claude 3 Opus to Claude 3.5 Sonnet to cut cost & latency without sacrificing tool accuracy.`
      );
    }

    if (updated.type === 'router' && !updated.routerCondition?.trim()) {
      updated.routerCondition = 'Intent Confidence >= 0.85';
      improvements.push(
        `Added explicit routing branch condition to "${updated.name}".`
      );
    }

    if (updated.tools.length > 0) {
      const pLower = updated.prompt.toLowerCase();
      const hasSchemaDirective =
        pLower.includes('json') ||
        pLower.includes('schema') ||
        pLower.includes('structure') ||
        pLower.includes('format');
      if (!hasSchemaDirective) {
        updated.prompt = `${updated.prompt.trim()} Return strictly formatted JSON matching the output schema.`;
        improvements.push(
          `Enforced deterministic JSON output schema contract on "${updated.name}".`
        );
      }
    }

    return updated;
  });

  // 4. Inject Validation Gate if missing
  const hasValGate = working.some((n) => n.type === 'validation_gate');
  if (!hasValGate) {
    const lastWorkerIdx = working.reduce(
      (last, n, idx) => (n.type === 'worker' ? idx : last),
      -1
    );
    const insertPos = lastWorkerIdx !== -1 ? lastWorkerIdx + 1 : Math.max(1, working.length - 1);
    working.splice(insertPos, 0, {
      id: 'rec-validation-gate',
      name: 'Schema & Latency Guardrail Gate',
      type: 'validation_gate',
      priority: 'high',
      model: 'claude-3-5-haiku',
      description: 'Validates JSON schema integrity, discrepancy delta, and latency bounds before writes.',
      prompt:
        'Verify schema validity, zero discrepancy delta, and error rate < 1.5%. Return structured JSON pass/fail verdict.',
      tools: [],
      validationThresholdType: 'error_rate',
      validationThresholdValue: '< 1.5%'
    });
    improvements.push(
      'Inserted deterministic Validation Gate downstream of workers to quarantine malformed or high-error outputs.'
    );
  }

  // 5. Inject HITL Gate if destructive/external write tools exist without HITL
  const hasWriteTools = working.some(
    (n) =>
      n.tools.includes('AWS DynamoDB Writer') ||
      n.tools.includes('Slack Integration Router')
  );
  const hasHitl = working.some((n) => n.type === 'hitl');
  if (hasWriteTools && !hasHitl) {
    const synthIdx = working.findIndex(
      (n) => n.type === 'synthesizer' || n.type === 'output'
    );
    const insertPos = synthIdx !== -1 ? synthIdx : working.length;
    working.splice(insertPos, 0, {
      id: 'rec-hitl-gate',
      name: 'Compliance HITL Approval Gate',
      type: 'hitl',
      priority: 'high',
      model: 'claude-3-5-sonnet',
      description: 'Pauses stateful write mutations until an authorized human reviewer approves via callback token.',
      prompt:
        'Lock pending state mutation and send interactive JSON approval card. Await explicit approval or rejection callback schema.',
      tools: ['Slack Integration Router']
    });
    improvements.push(
      'Added asynchronous Human-in-the-Loop (HITL) approval callback gate prior to stateful writes/notifications.'
    );
  }

  // Final pass: guarantee clean stage order
  const postValidation = validateAllWorkflows(working);
  if (postValidation.needsReorder) {
    working = reorderNodesByPriority(working, 'stage_priority').reordered;
  }

  if (improvements.length === 0) {
    improvements.push(
      'Current canvas already satisfies core production guardrails, causal ordering, and balanced model tiering.'
    );
  }

  return { recommendedNodes: working, improvements };
}

function buildHldMermaid(
  nodes: AgentNode[],
  providerId: CloudProviderId,
  mode: 'projected' | 'recommended'
): string {
  const provider = CLOUD_PROVIDERS[providerId];
  const validation = validateAllWorkflows(nodes);
  const lines: string[] = ['flowchart LR'];

  lines.push(
    '  classDef ingress fill:#ecfdf5,stroke:#059669,stroke-width:1.5px,color:#064e3b;'
  );
  lines.push(
    '  classDef agent fill:#f0f9ff,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e;'
  );
  lines.push(
    '  classDef guard fill:#fffbeb,stroke:#d97706,stroke-width:1.5px,color:#78350f;'
  );
  lines.push(
    '  classDef synth fill:#faf5ff,stroke:#7c3aed,stroke-width:1.5px,color:#4c1d95;'
  );
  lines.push(
    '  classDef risk fill:#fff1f2,stroke:#dc2626,stroke-width:2px,color:#881337,stroke-dasharray:4 2;'
  );
  lines.push(
    '  classDef infra fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b;'
  );
  lines.push(
    '  classDef dlq fill:#fef2f2,stroke:#b91c1c,stroke-width:1.5px,color:#7f1d1d;'
  );

  if (nodes.length === 0) {
    lines.push('  Empty["Add pipeline nodes to compile HLD"]:::infra');
    return lines.join('\n');
  }

  const nodeIds = nodes.map((n, idx) => sanitizeMermaidId(`S${idx + 1}_${n.id}`, `S${idx + 1}`));
  const uniqueTools = Array.from(new Set(nodes.flatMap((n) => n.tools)));

  // Subgraph 1: Orchestrated Agent Pipeline
  lines.push(
    `  subgraph ORCH["${escapeMermaidLabel(`${provider.shortName} · ${provider.orchestratorService} (${mode === 'projected' ? 'Projected As-Is' : 'Recommended Target'})`)}"]`
  );
  lines.push('    direction LR');

  nodes.forEach((node, idx) => {
    const id = nodeIds[idx];
    const hasRisk =
      mode === 'projected' &&
      ((validation.issuesByNodeId[node.id]?.some((i) => i.severity === 'error') ?? false) ||
        node.model === 'claude-3-opus');
    const shortModel =
      node.model === 'claude-3-5-sonnet'
        ? 'Sonnet 3.5'
        : node.model === 'claude-3-5-haiku'
          ? 'Haiku 3.5'
          : node.model === 'claude-3-opus'
            ? 'Opus 3 (Heavy)'
            : 'Custom';
    const label = `${idx + 1}. ${escapeMermaidLabel(node.name)}<br/>${escapeMermaidLabel(
      node.type.replace('_', ' ').toUpperCase()
    )} · ${escapeMermaidLabel(shortModel)}`;

    if (node.type === 'router' || node.type === 'validation_gate') {
      lines.push(`    ${id}{"${label}"}`);
    } else if (node.type === 'hitl') {
      lines.push(`    ${id}(["${label}"])`);
    } else {
      lines.push(`    ${id}["${label}"]`);
    }

    const cls = hasRisk
      ? 'risk'
      : node.type === 'trigger'
        ? 'ingress'
        : node.type === 'validation_gate' || node.type === 'hitl'
          ? 'guard'
          : node.type === 'synthesizer' || node.type === 'output'
            ? 'synth'
            : 'agent';
    lines.push(`    class ${id} ${cls};`);
  });

  // Connect sequential edges
  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i];
    const fromId = nodeIds[i];
    const toId = nodeIds[i + 1];
    if (from.type === 'router') {
      const cond = escapeMermaidLabel(from.routerCondition || 'Route Match');
      lines.push(`    ${fromId} -->|"${cond}"| ${toId}`);
    } else if (from.type === 'validation_gate') {
      const thresh = escapeMermaidLabel(from.validationThresholdValue || 'Pass');
      lines.push(`    ${fromId} -->|"PASS (${thresh})"| ${toId}`);
    } else if (from.type === 'hitl') {
      lines.push(`    ${fromId} -->|"Approved"| ${toId}`);
    } else {
      lines.push(`    ${fromId} --> ${toId}`);
    }
  }
  lines.push('  end');

  // External Ingress Entry
  lines.push(
    `  Client(["Client / Event Source"]) --> Ingress["${escapeMermaidLabel(provider.ingressService)}"]:::ingress`
  );
  lines.push(`  Ingress --> ${nodeIds[0]}`);

  // Subgraph 2: Cloud Data & Sandbox Plane
  if (uniqueTools.length > 0) {
    lines.push(
      `  subgraph TOOLS["${escapeMermaidLabel(`${provider.shortName} · LLM & Sandboxed Tool Plane`)}"]`
    );
    lines.push(`    LLM["${escapeMermaidLabel(provider.llmService)}"]:::infra`);

    const toolIdMap: Record<string, string> = {};
    uniqueTools.forEach((tool, tIdx) => {
      const tId = `Tool_${tIdx + 1}`;
      toolIdMap[tool] = tId;
      let cloudService = tool;
      if (tool === 'PostgreSQL DB Sandbox') cloudService = provider.postgresService;
      else if (tool === 'Code Interpreter Execution') cloudService = provider.sandboxService;
      else if (tool === 'AWS DynamoDB Writer') cloudService = provider.nosqlService;
      else if (tool === 'File IO Workspace Reader') cloudService = provider.storageService;
      else if (tool === 'Slack Integration Router') cloudService = 'Slack / Teams Webhook';
      else if (tool === 'Web Search Grounding') cloudService = 'Grounded Search API';

      lines.push(`    ${tId}[("${escapeMermaidLabel(cloudService)}")]:::infra`);
    });
    lines.push('  end');

    // Link tool-using nodes to their cloud services
    nodes.forEach((node, idx) => {
      node.tools.forEach((tool) => {
        const tId = toolIdMap[tool];
        if (tId) {
          lines.push(`  ${nodeIds[idx]} -.-> ${tId}`);
        }
      });
    });
  }

  // Subgraph 3: Resilience / Failure & Quarantine Paths
  const hasValGate = nodes.some((n) => n.type === 'validation_gate');
  const hasHitl = nodes.some((n) => n.type === 'hitl');

  if (mode === 'recommended' || hasValGate || hasHitl) {
    lines.push(`  subgraph RES["${escapeMermaidLabel(`${provider.shortName} · Resilience & Safeguards`)}"]`);
    lines.push(`    DLQ["${escapeMermaidLabel(provider.queueDlqService)}"]:::dlq`);
    if (hasValGate) {
      lines.push('    Quarantine["Validation Quarantine Queue"]:::dlq');
    }
    if (hasHitl) {
      lines.push(
        `    HITL_CB["${escapeMermaidLabel(provider.hitlCallbackMechanism)}"]:::guard`
      );
    }
    lines.push('  end');

    nodes.forEach((node, idx) => {
      if (node.type === 'validation_gate' && hasValGate) {
        lines.push(`  ${nodeIds[idx]} -.->|"Breach"| Quarantine`);
      }
      if (node.type === 'hitl' && hasHitl) {
        lines.push(`  ${nodeIds[idx]} -.->|"Pause/Callback"| HITL_CB`);
      }
      if (node.type === 'worker' && mode === 'recommended') {
        lines.push(`  ${nodeIds[idx]} -.->|"Retry Exhausted"| DLQ`);
      }
    });
  } else if (mode === 'projected') {
    lines.push('  NoGuard["WARNING: No Validation Gate / DLQ Configured"]:::risk');
    lines.push(`  ${nodeIds[nodeIds.length - 1]} -.-> NoGuard`);
  }

  return lines.join('\n');
}

function buildLldSequenceMermaid(
  nodes: AgentNode[],
  providerId: CloudProviderId
): string {
  const provider = CLOUD_PROVIDERS[providerId];
  const lines: string[] = ['sequenceDiagram'];
  lines.push('  autonumber');
  lines.push('  participant Client as External Caller');
  lines.push(`  participant Ingress as ${sanitizeSequenceText(provider.ingressService)}`);
  lines.push(`  participant Orch as ${sanitizeSequenceText(provider.orchestratorService)}`);
  lines.push(`  participant LLM as ${sanitizeSequenceText(provider.llmService)}`);
  lines.push(`  participant Sandbox as ${sanitizeSequenceText(provider.sandboxService)}`);
  lines.push(`  participant DLQ as ${sanitizeSequenceText(provider.queueDlqService)}`);

  if (nodes.length === 0) {
    lines.push('  Client->>Ingress: POST /v1/pipelines/execute');
    return lines.join('\n');
  }

  lines.push('  Client->>Ingress: POST /v1/pipelines/execute (Bearer JWT + JSON)');
  lines.push('  Ingress->>Ingress: Verify Auth and Rate-Limit Quota');
  lines.push('  Ingress->>Orch: Start Execution (eventId, normalizedPayload)');

  nodes.forEach((node) => {
    const modelId = provider.modelMap[node.model] || node.model;
    const shortModel = sanitizeSequenceText(modelId.split('/').pop() || modelId);
    const safeName = sanitizeSequenceText(node.name);

    if (node.type === 'trigger') {
      lines.push(`  Note over Ingress,Orch: Trigger ${safeName} validated`);
      return;
    }

    if (node.type === 'router') {
      const safeCondition = sanitizeSequenceText(node.routerCondition || 'route match');
      lines.push(`  Orch->>LLM: Invoke Router ${safeName} (${shortModel})`);
      lines.push(`  LLM-->>Orch: JSON Route decision (${safeCondition})`);
      return;
    }

    if (node.type === 'worker') {
      lines.push(`  Orch->>LLM: Execute Worker ${safeName} (${shortModel})`);
      if (node.tools.length > 0) {
        const safeTools = sanitizeSequenceText(node.tools.slice(0, 2).join(', '));
        lines.push('  loop Max 3 Retries (2x Exponential Backoff)');
        lines.push(`    LLM->>Sandbox: Run Tools (${safeTools})`);
        lines.push('    alt Tool Success');
        lines.push('      Sandbox-->>LLM: Structured Tool JSON Result');
        lines.push('    else Timeout or 503');
        lines.push('      Orch->>DLQ: Route Failed State to Dead-Letter Queue');
        lines.push('    end');
        lines.push('  end');
      }
      lines.push('  LLM-->>Orch: Schema-Validated Worker Findings JSON');
      return;
    }

    if (node.type === 'validation_gate') {
      const safeThreshold = sanitizeSequenceText(node.validationThresholdValue || 'below 1.5%');
      lines.push(`  Orch->>Orch: Evaluate Gate ${safeName} (${safeThreshold})`);
      lines.push('  alt Threshold Violated');
      lines.push('    Orch->>DLQ: Quarantine Payload and Halt Execution');
      lines.push('    Orch-->>Client: 422 ValidationGateThresholdExceeded');
      lines.push('  else Assertions Passed');
      lines.push('    Note over Orch: Continue to Downstream Stage');
      lines.push('  end');
      return;
    }

    if (node.type === 'hitl') {
      const safeHitl = sanitizeSequenceText(provider.hitlCallbackMechanism);
      lines.push(`  Orch->>DLQ: ${safeHitl} (taskToken)`);
      lines.push('  Note over Orch,DLQ: Execution Paused (Awaiting Human Sign-Off)');
      lines.push('  alt Reviewer Approves');
      lines.push('    DLQ-->>Orch: Callback Approved (Resume Execution)');
      lines.push('  else Reviewer Rejects or Timeout');
      lines.push('    DLQ-->>Orch: Callback Rejected (Rollback State)');
      lines.push('  end');
      return;
    }

    lines.push(`  Orch->>LLM: Synthesize Final Output ${safeName}`);
    lines.push('  LLM-->>Orch: Immutable Audit Artifact JSON');
  });

  lines.push('  Orch-->>Client: 200 OK (executionId, status COMPLETED, artifact)');
  return lines.join('\n');
}

function buildStateDiagramMermaid(
  nodes: AgentNode[],
  providerId: CloudProviderId
): string {
  const provider = CLOUD_PROVIDERS[providerId];
  const lines: string[] = ['stateDiagram-v2'];

  if (nodes.length === 0) {
    lines.push('  [*] --> Idle');
    lines.push('  Idle --> [*]');
    return lines.join('\n');
  }

  const stateIds = nodes.map((n, idx) =>
    sanitizeMermaidId(`Step${idx + 1}_${n.type}`, `Step${idx + 1}`)
  );

  // Declare all state aliases first (canonical stateDiagram-v2 syntax)
  nodes.forEach((node, idx) => {
    const id = stateIds[idx];
    const safeName = sanitizeStateText(node.name);
    lines.push(`  state "${idx + 1}. ${safeName}" as ${id}`);
  });

  lines.push(`  [*] --> ${stateIds[0]}`);
  lines.push(`  note right of ${stateIds[0]}`);
  lines.push(`    ${sanitizeStateText(provider.orchestratorService)} Entry`);
  lines.push('  end note');

  nodes.forEach((node, idx) => {
    const id = stateIds[idx];
    const nextId = stateIds[idx + 1] || 'Completed';

    if (node.type === 'validation_gate') {
      const safeThresh = sanitizeStateText(node.validationThresholdValue || 'OK');
      lines.push(`  ${id} --> ${nextId} : Pass (${safeThresh})`);
      lines.push(`  ${id} --> ValidationQuarantine : Breach`);
    } else if (node.type === 'hitl') {
      lines.push(`  ${id} --> ${nextId} : Reviewer Approved`);
      lines.push(`  ${id} --> HumanRollback : Rejected or Timeout`);
    } else if (node.type === 'worker') {
      lines.push(`  ${id} --> ${id} : Retry (503 or Throttle)`);
      lines.push(`  ${id} --> ${nextId} : Success`);
      lines.push(`  ${id} --> DeadLetterQueue : Max Retries Exceeded`);
    } else {
      lines.push(`  ${id} --> ${nextId}`);
    }
  });

  lines.push('  Completed --> [*]');
  if (nodes.some((n) => n.type === 'validation_gate')) {
    lines.push('  ValidationQuarantine --> [*]');
  }
  if (nodes.some((n) => n.type === 'hitl')) {
    lines.push('  HumanRollback --> [*]');
  }
  if (nodes.some((n) => n.type === 'worker')) {
    lines.push('  DeadLetterQueue --> [*]');
  }

  return lines.join('\n');
}

function buildRfcMarkdown(params: {
  providerId: CloudProviderId;
  metrics: ArchitectureComparisonMetrics;
  projectedHld: string;
  recommendedHld: string;
  recommendedLldSequence: string;
  recommendedStateDiagram: string;
  lldInfraCode: string;
}): string {
  const {
    providerId,
    metrics,
    projectedHld,
    recommendedHld,
    recommendedLldSequence,
    recommendedStateDiagram,
    lldInfraCode
  } = params;
  const provider = CLOUD_PROVIDERS[providerId];
  const dateStr = new Date().toISOString().split('T')[0];

  return `# Architecture Decision Record (RFC): Agentic Pipeline on ${provider.name}

- **Target Cloud:** ${provider.name} (\`${provider.tagline}\`)
- **Date:** ${dateStr}
- **Serverless Compute:** ${provider.serverlessCompute}
- **Orchestrator:** ${provider.orchestratorService}
- **LLM Runtime:** ${provider.llmService}

## 1. Projected (Current) vs. Recommended (Target) Summary

| Metric | Projected (Current) | Recommended (Target) | Delta |
| :--- | :---: | :---: | :---: |
| **Est. Cost / 10k Runs** | $${metrics.projectedCostPer10k.toFixed(2)} | $${metrics.recommendedCostPer10k.toFixed(2)} | ${metrics.costSavingsPct >= 0 ? `-${metrics.costSavingsPct}%` : `+${Math.abs(metrics.costSavingsPct)}%`} |
| **Est. Avg Latency** | ${metrics.projectedLatencySec.toFixed(2)}s | ${metrics.recommendedLatencySec.toFixed(2)}s | ${metrics.latencyImprovementPct >= 0 ? `-${metrics.latencyImprovementPct}%` : `+${Math.abs(metrics.latencyImprovementPct)}%`} |
| **Workflow Validation Score** | ${metrics.projectedScore}% | ${metrics.recommendedScore}% | +${Math.max(0, metrics.recommendedScore - metrics.projectedScore)}% |
| **Pipeline Stages** | ${metrics.projectedNodeCount} | ${metrics.recommendedNodeCount} | ${metrics.recommendedNodeCount - metrics.projectedNodeCount >= 0 ? '+' : ''}${metrics.recommendedNodeCount - metrics.projectedNodeCount} |

### Key Recommended Improvements
${metrics.improvements.map((imp) => `- ${imp}`).join('\n')}

## 2. Cloud Service Mapping (${provider.shortName})

| Architectural Layer | ${provider.shortName} Service |
| :--- | :--- |
| **Serverless Compute** | ${provider.serverlessCompute} |
| **Ingress & Auth** | ${provider.ingressService} |
| **Orchestration** | ${provider.orchestratorService} |
| **Foundation Model Runtime** | ${provider.llmService} |
| **Sandboxed Code Execution** | ${provider.sandboxService} |
| **Relational Sandbox DB** | ${provider.postgresService} |
| **State / NoSQL Store** | ${provider.nosqlService} |
| **Object Storage** | ${provider.storageService} |
| **DLQ & Messaging** | ${provider.queueDlqService} |
| **HITL Callback Pattern** | ${provider.hitlCallbackMechanism} |

## 3. High-Level Design (HLD) — Projected (As-Is)

\`\`\`mermaid
${projectedHld}
\`\`\`

## 4. High-Level Design (HLD) — Recommended (Target)

\`\`\`mermaid
${recommendedHld}
\`\`\`

## 5. Low-Level Design (LLD) — Service Sequence (${provider.shortName})

\`\`\`mermaid
${recommendedLldSequence}
\`\`\`

## 6. Low-Level Design (LLD) — Orchestration State Machine

\`\`\`mermaid
${recommendedStateDiagram}
\`\`\`

## 7. Low-Level Design (LLD) — Infrastructure Code (${provider.serverlessCompute})

\`\`\`typescript
${lldInfraCode}
\`\`\`
`;
}

export function generateMermaidArchitectureBundle(
  nodes: AgentNode[],
  providerId: CloudProviderId
): MermaidArchitectureBundle {
  const { recommendedNodes, improvements } = synthesizeRecommendedArchitecture(nodes);

  const projEst = estimatePipelineCostAndLatency(nodes);
  const recEst = estimatePipelineCostAndLatency(recommendedNodes);
  const projVal = validateAllWorkflows(nodes);
  const recVal = validateAllWorkflows(recommendedNodes);

  const costSavingsPct =
    projEst.costPer10k > 0
      ? Math.round(((projEst.costPer10k - recEst.costPer10k) / projEst.costPer10k) * 100)
      : 0;
  const latencyImprovementPct =
    projEst.latencySec > 0
      ? Math.round(((projEst.latencySec - recEst.latencySec) / projEst.latencySec) * 100)
      : 0;

  const metrics: ArchitectureComparisonMetrics = {
    projectedCostPer10k: projEst.costPer10k,
    recommendedCostPer10k: recEst.costPer10k,
    costSavingsPct,
    projectedLatencySec: projEst.latencySec,
    recommendedLatencySec: recEst.latencySec,
    latencyImprovementPct,
    projectedScore: projVal.score,
    recommendedScore: recVal.score,
    projectedNodeCount: nodes.length,
    recommendedNodeCount: recommendedNodes.length,
    improvements
  };

  const projectedHld = buildHldMermaid(nodes, providerId, 'projected');
  const recommendedHld = buildHldMermaid(recommendedNodes, providerId, 'recommended');
  const projectedLldSequence = buildLldSequenceMermaid(nodes, providerId);
  const recommendedLldSequence = buildLldSequenceMermaid(recommendedNodes, providerId);
  const recommendedStateDiagram = buildStateDiagramMermaid(recommendedNodes, providerId);
  const lldInfraCode = generateCloudInfraCode(nodes, providerId).code;

  const rfcMarkdown = buildRfcMarkdown({
    providerId,
    metrics,
    projectedHld,
    recommendedHld,
    recommendedLldSequence,
    recommendedStateDiagram,
    lldInfraCode
  });

  return {
    providerId,
    projectedNodes: nodes,
    recommendedNodes,
    metrics,
    projectedHld,
    recommendedHld,
    projectedLldSequence,
    recommendedLldSequence,
    recommendedStateDiagram,
    rfcMarkdown
  };
}
