import { AgentNode, NodeType } from '../types';
import { BEDROCK_MODEL_MAP } from './backendSpecGenerator';

export interface EndpointSamplePayload {
  id: string;
  label: string;
  badge: string;
  payload: Record<string, unknown>;
}

export interface AgentEndpointProfile {
  type: NodeType;
  label: string;
  shortLabel: string;
  method: 'POST';
  endpointPath: string;
  summary: string;
  defaultModel: AgentNode['model'];
  samplePayloads: EndpointSamplePayload[];
}

export interface SimulatedEndpointResponse {
  id: string;
  agentType: NodeType;
  agentLabel: string;
  boundNodeName?: string;
  method: 'POST';
  endpointPath: string;
  httpStatus: number;
  statusText: string;
  latencyMs: number;
  requestId: string;
  headers: Record<string, string>;
  rawBody: Record<string, unknown>;
  rawBodyText: string;
  byteLength: number;
  curlCommand: string;
  timestamp: string;
}

export const AGENT_ENDPOINT_PROFILES: AgentEndpointProfile[] = [
  {
    type: 'trigger',
    label: 'Trigger Event',
    shortLabel: 'Trigger',
    method: 'POST',
    endpointPath: '/v1/agents/trigger/ingest',
    summary: 'Validates bearer/JWT credentials, enforces ingress rate limits, and normalizes raw webhook payloads.',
    defaultModel: 'claude-3-5-haiku',
    samplePayloads: [
      {
        id: 'trigger-valid',
        label: 'Valid Webhook (200)',
        badge: '200 OK',
        payload: {
          headers: {
            authorization: 'Bearer tok_live_aegis_9821',
            'x-idempotency-key': 'idem_90421_a',
            'x-tenant-id': 'acme_finops'
          },
          source: 'stripe.invoice.finalized',
          eventTimestamp: '2026-11-26T20:58:00Z',
          data: {
            invoiceId: 'INV-2026-8420',
            amountUsd: 24800.0,
            currency: 'USD'
          }
        }
      },
      {
        id: 'trigger-unauth',
        label: 'Missing Auth (401)',
        badge: '401 ERR',
        payload: {
          headers: {
            'x-tenant-id': 'acme_finops'
          },
          source: 'public.webhook.callback',
          data: {
            invoiceId: 'INV-2026-8421',
            amountUsd: 1200.0
          }
        }
      },
      {
        id: 'trigger-ratelimit',
        label: 'Rate Limit Burst (429)',
        badge: '429 LIMIT',
        payload: {
          headers: {
            authorization: 'Bearer tok_live_aegis_9821',
            'x-tenant-id': 'acme_finops'
          },
          rateLimitCount: 84,
          source: 'bulk.import.job',
          data: { batchSize: 400 }
        }
      }
    ]
  },
  {
    type: 'router',
    label: 'Intent Router',
    shortLabel: 'Router',
    method: 'POST',
    endpointPath: '/v1/agents/router/classify',
    summary: 'Classifies incoming event payloads and outputs deterministic branch routing metadata for Step Functions Choice states.',
    defaultModel: 'claude-3-5-sonnet',
    samplePayloads: [
      {
        id: 'router-escalation',
        label: 'High-Liability Intent',
        badge: 'ESCALATE',
        payload: {
          eventId: 'evt_88412',
          tenantTier: 'enterprise',
          amountUsd: 82500,
          touchesSecurityBoundary: true,
          summary: 'Cross-border settlement discrepancy detected in Q4 ledger batch.'
        }
      },
      {
        id: 'router-routine',
        label: 'Standard Tier-1 Intent',
        badge: 'FAST PATH',
        payload: {
          eventId: 'evt_88419',
          tenantTier: 'standard',
          amountUsd: 420,
          summary: 'Routine monthly invoice receipt classification.'
        }
      }
    ]
  },
  {
    type: 'worker',
    label: 'Worker Agent',
    shortLabel: 'Worker',
    method: 'POST',
    endpointPath: '/v1/agents/worker/execute',
    summary: 'Runs scoped Bedrock Converse inference paired with sandboxed tool executions (SQL, Code Interpreter, Web Search).',
    defaultModel: 'claude-3-5-haiku',
    samplePayloads: [
      {
        id: 'worker-success',
        label: 'Tool Execution Run (200)',
        badge: '200 OK',
        payload: {
          eventId: 'evt_88412',
          routeLabel: 'INTENSIVE_AUDIT_QUEUE',
          taskObjective: 'Reconcile ledger entries against bank settlement rows and verify tax deltas.',
          requestedTools: ['PostgreSQL DB Sandbox', 'Code Interpreter Execution'],
          parameters: {
            ledgerAccountId: 'acct_4019_us',
            period: '2026-Q4'
          }
        }
      },
      {
        id: 'worker-timeout',
        label: 'Sandbox Timeout (503)',
        badge: '503 RETRY',
        payload: {
          eventId: 'evt_88415',
          routeLabel: 'INTENSIVE_AUDIT_QUEUE',
          taskObjective: 'Run full historical table verification across 12M rows.',
          simulateTimeout: true,
          requestedTools: ['Code Interpreter Execution']
        }
      }
    ]
  },
  {
    type: 'validation_gate',
    label: 'Validation Gate',
    shortLabel: 'Val Gate',
    method: 'POST',
    endpointPath: '/v1/agents/validation-gate/assert',
    summary: 'Evaluates quantitative schema, error-rate, cost, and latency assertions before permitting downstream commits.',
    defaultModel: 'claude-3-5-haiku',
    samplePayloads: [
      {
        id: 'val-pass',
        label: 'Threshold Pass (200)',
        badge: 'PASS',
        payload: {
          eventId: 'evt_88412',
          schemaValid: true,
          observedErrorRatePct: 0.24,
          observedLatencyMs: 680,
          discrepancyDeltaUsd: 0,
          citationCoveragePct: 100
        }
      },
      {
        id: 'val-breach',
        label: 'Threshold Breach (422)',
        badge: '422 BLOCK',
        payload: {
          eventId: 'evt_88499',
          schemaValid: true,
          observedErrorRatePct: 4.9,
          observedLatencyMs: 3120,
          discrepancyDeltaUsd: 1840.5,
          citationCoveragePct: 68
        }
      }
    ]
  },
  {
    type: 'hitl',
    label: 'HITL Gate',
    shortLabel: 'HITL Gate',
    method: 'POST',
    endpointPath: '/v1/agents/hitl/request-approval',
    summary: 'Dispatches an interactive Slack approval card and suspends Step Functions execution via waitForTaskToken.',
    defaultModel: 'claude-3-5-sonnet',
    samplePayloads: [
      {
        id: 'hitl-pending',
        label: 'Request Sign-Off (202)',
        badge: '202 WAIT',
        payload: {
          eventId: 'evt_88412',
          channelId: '#finops-approvals',
          liabilityUsd: 82500,
          proposedMutation: 'COMMIT_LEDGER_ADJUSTMENT',
          riskScore: 0.87,
          reviewerGroup: 'compliance-directors'
        }
      },
      {
        id: 'hitl-callback',
        label: 'Signed Callback (200)',
        badge: '200 SIGNED',
        payload: {
          eventId: 'evt_88412',
          taskToken: 'arn:aws:states:taskToken:hitl_9921_sig',
          callbackDecision: 'APPROVED',
          reviewerId: 'cfo-approver@enterprise.internal',
          auditNote: 'Verified against wire receipt #WR-4402.'
        }
      }
    ]
  },
  {
    type: 'synthesizer',
    label: 'Synthesizer',
    shortLabel: 'Synthesizer',
    method: 'POST',
    endpointPath: '/v1/agents/synthesizer/compile',
    summary: 'Aggregates multi-agent tool findings, validation proofs, and human sign-offs into an immutable JSON report.',
    defaultModel: 'claude-3-5-haiku',
    samplePayloads: [
      {
        id: 'synth-standard',
        label: 'Compile Audit Brief (200)',
        badge: '200 OK',
        payload: {
          eventId: 'evt_88412',
          stageOutputs: [
            { stage: 'router', selectedRoute: 'INTENSIVE_AUDIT_QUEUE' },
            { stage: 'worker', reconciledRows: 14, discrepancyUsd: 0 },
            { stage: 'hitl', approved: true, reviewerId: 'cfo-approver@enterprise.internal' }
          ],
          outputFormat: 'application/json',
          includeCitations: true
        }
      }
    ]
  },
  {
    type: 'output',
    label: 'Output Dispatcher',
    shortLabel: 'Output',
    method: 'POST',
    endpointPath: '/v1/agents/output/dispatch',
    summary: 'Delivers the verified final artifact to downstream webhooks, DynamoDB ledgers, or S3 audit buckets with idempotency.',
    defaultModel: 'claude-3-5-haiku',
    samplePayloads: [
      {
        id: 'out-standard',
        label: 'Dispatch Artifact (200)',
        badge: '200 OK',
        payload: {
          eventId: 'evt_88412',
          idempotencyKey: 'idem_out_88412_v1',
          destination: 's3://enterprise-audit-artifacts/2026-q4/evt_88412.json',
          webhookCallbackUrl: 'https://api.internal.example/v1/reconciliation/complete',
          artifactChecksum: 'sha256:9f84c20b1d7e3a'
        }
      }
    ]
  }
];

function buildCurlCommand(endpointPath: string, payload: Record<string, unknown>): string {
  const compactJson = JSON.stringify(payload, null, 2).replace(/'/g, "'\\''");
  return `curl -i -X POST "https://api.aegis-lattice.internal${endpointPath}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $AEGIS_API_TOKEN" \\\n  -d '${compactJson}'`;
}

export function simulateAgentEndpoint(params: {
  agentType: NodeType;
  payload: Record<string, unknown>;
  boundNode?: AgentNode;
}): SimulatedEndpointResponse {
  const { agentType, payload, boundNode } = params;
  const profile =
    AGENT_ENDPOINT_PROFILES.find((p) => p.type === agentType) ||
    AGENT_ENDPOINT_PROFILES[0];

  const modelKey = boundNode?.model || profile.defaultModel;
  const modelId = BEDROCK_MODEL_MAP[modelKey] || BEDROCK_MODEL_MAP['claude-3-5-haiku'];
  const requestId = `req_sim_${Math.random().toString(36).slice(2, 10)}`;
  const isoNow = new Date().toISOString();
  const timestamp = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  let httpStatus = 200;
  let statusText = 'OK';
  let latencyMs = 240;
  let rawBody: Record<string, unknown> = {};
  const extraHeaders: Record<string, string> = {};

  switch (agentType) {
    case 'trigger': {
      const headersObj =
        payload.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)
          ? (payload.headers as Record<string, unknown>)
          : {};
      const hasAuth = Boolean(headersObj.authorization || payload.authHeader);
      const rateCount = typeof payload.rateLimitCount === 'number' ? payload.rateLimitCount : 1;

      if (!hasAuth) {
        httpStatus = 401;
        statusText = 'Unauthorized';
        latencyMs = 28;
        extraHeaders['www-authenticate'] = 'Bearer realm="aegis-ingress"';
        rawBody = {
          ok: false,
          error: {
            code: 'INGRESS_UNAUTHORIZED',
            message: 'Missing required Bearer token in headers.authorization.',
            node: boundNode?.name || profile.label
          },
          requestId,
          timestamp: isoNow
        };
      } else if (rateCount > 60) {
        httpStatus = 429;
        statusText = 'Too Many Requests';
        latencyMs = 19;
        extraHeaders['retry-after'] = '42';
        extraHeaders['x-ratelimit-limit'] = '60';
        extraHeaders['x-ratelimit-remaining'] = '0';
        rawBody = {
          ok: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: `Ingress throttle limit exceeded (${rateCount}/60 rpm).`,
            retryAfterSeconds: 42
          },
          requestId,
          timestamp: isoNow
        };
      } else {
        httpStatus = 200;
        statusText = 'OK';
        latencyMs = 54;
        extraHeaders['x-ratelimit-limit'] = '60';
        extraHeaders['x-ratelimit-remaining'] = String(Math.max(0, 60 - rateCount));
        rawBody = {
          ok: true,
          eventId: `evt_${requestId.slice(-8)}`,
          stage: boundNode?.name || profile.label,
          authVerification: {
            scheme: 'Bearer/JWT',
            verified: true,
            tenantId: String(headersObj['x-tenant-id'] || payload.tenantId || 'default-tenant')
          },
          normalizedEnvelope: {
            source: String(payload.source || 'webhook.ingress'),
            idempotencyKey: String(headersObj['x-idempotency-key'] || `idem_${requestId.slice(-6)}`),
            receivedAt: isoNow,
            payloadKeys: Object.keys(payload)
          },
          nextTransition: 'Step2_IntentRouter'
        };
      }
      break;
    }

    case 'router': {
      const amount = typeof payload.amountUsd === 'number' ? payload.amountUsd : 0;
      const highRisk =
        amount >= 50000 ||
        Boolean(payload.touchesSecurityBoundary) ||
        String(payload.urgency || '').toLowerCase() === 'critical';
      const condition = boundNode?.routerCondition || 'If Audit Triggered';
      const selectedRoute = highRisk ? 'INTENSIVE_AUDIT_QUEUE' : 'STANDARD_WORKER_POOL';
      latencyMs = modelKey === 'claude-3-5-sonnet' ? 620 : 290;

      rawBody = {
        ok: true,
        stage: boundNode?.name || profile.label,
        modelId,
        routingDecision: {
          conditionEvaluated: condition,
          conditionMatched: highRisk,
          selectedRoute,
          priorityTier: highRisk ? 'P1_CRITICAL' : 'P2_STANDARD',
          confidence: highRisk ? 0.97 : 0.94,
          targetStepFunctionsState: highRisk
            ? 'Step3_IntensiveAuditWorker'
            : 'Step3_FastHaikuWorker'
        },
        usage: {
          inputTokens: 482,
          outputTokens: 118,
          estimatedCostUsd: modelKey === 'claude-3-5-sonnet' ? 0.00322 : 0.00086
        },
        requestId,
        timestamp: isoNow
      };
      break;
    }

    case 'worker': {
      const simulateTimeout = Boolean(payload.simulateTimeout);
      const activeTools =
        boundNode && boundNode.tools.length > 0
          ? boundNode.tools
          : Array.isArray(payload.requestedTools)
            ? payload.requestedTools.map(String)
            : ['PostgreSQL DB Sandbox'];

      if (simulateTimeout) {
        httpStatus = 503;
        statusText = 'Service Unavailable';
        latencyMs = 2480;
        extraHeaders['retry-after'] = '2';
        extraHeaders['x-dlq-fallback'] = 'DeadLetterQueueFallback';
        rawBody = {
          ok: false,
          stage: boundNode?.name || profile.label,
          modelId,
          error: {
            code: 'SANDBOX_TOOL_TIMEOUT',
            retryable: true,
            failedTool: activeTools[0] || 'Code Interpreter Execution',
            message: 'Ephemeral Fargate microVM exceeded 2000ms execution deadline.',
            stepFunctionsAction: 'RETRY_EXPONENTIAL_BACKOFF (maxAttempts=3, backoffRate=2.0)'
          },
          requestId,
          timestamp: isoNow
        };
      } else {
        latencyMs =
          (modelKey === 'claude-3-opus' ? 1920 : modelKey === 'claude-3-5-sonnet' ? 980 : 410) +
          activeTools.length * 290;
        rawBody = {
          ok: true,
          stage: boundNode?.name || profile.label,
          modelId,
          schemaValid: true,
          toolInvocations: activeTools.map((tool, i) => ({
            callId: `toolu_${requestId.slice(-6)}_${i + 1}`,
            toolName: tool,
            sandboxIsolation:
              tool.includes('Code') || tool.includes('PostgreSQL')
                ? 'AWS_ECS_FARGATE_MICROVM'
                : 'BEDROCK_ACTION_GROUP',
            status: 'SUCCESS',
            durationMs: 210 + i * 145
          })),
          structuredOutput: {
            eventId: String(payload.eventId || `evt_${requestId.slice(-6)}`),
            discrepancyCount: 0,
            assertionsPassed: 6,
            confidenceScore: 0.96,
            summary: 'All sandboxed verification checks completed with deterministic JSON output.'
          },
          usage: {
            inputTokens: 1240,
            outputTokens: 390,
            estimatedCostUsd:
              modelKey === 'claude-3-opus'
                ? 0.04785
                : modelKey === 'claude-3-5-sonnet'
                  ? 0.00957
                  : 0.00255
          },
          requestId,
          timestamp: isoNow
        };
      }
      break;
    }

    case 'validation_gate': {
      const thresholdType = boundNode?.validationThresholdType || 'error_rate';
      const thresholdVal = boundNode?.validationThresholdValue || '< 1.5%';
      const errRate =
        typeof payload.observedErrorRatePct === 'number' ? payload.observedErrorRatePct : 0.2;
      const latMs =
        typeof payload.observedLatencyMs === 'number' ? payload.observedLatencyMs : 620;
      const deltaUsd =
        typeof payload.discrepancyDeltaUsd === 'number' ? payload.discrepancyDeltaUsd : 0;
      const schemaValid = payload.schemaValid !== false;

      const violations: string[] = [];
      if (!schemaValid) violations.push('Output payload failed JSON Schema validation.');
      if (errRate > 1.5) violations.push(`Observed error rate ${errRate}% exceeds limit (${thresholdVal}).`);
      if (deltaUsd > 0) violations.push(`Non-zero ledger discrepancy delta detected ($${deltaUsd}).`);
      if (thresholdType === 'latency' && latMs > 1200) {
        violations.push(`Observed latency ${latMs}ms exceeds threshold (${thresholdVal}).`);
      }

      const passed = violations.length === 0;
      latencyMs = 118;

      if (!passed) {
        httpStatus = 422;
        statusText = 'Unprocessable Entity';
        extraHeaders['x-guardrail-verdict'] = 'BLOCKED';
      } else {
        extraHeaders['x-guardrail-verdict'] = 'PASSED';
      }

      rawBody = {
        ok: passed,
        stage: boundNode?.name || profile.label,
        gateVerdict: passed ? 'ALLOW_DOWNSTREAM' : 'QUARANTINE_BLOCK',
        thresholdPolicy: {
          metric: thresholdType,
          rule: thresholdVal
        },
        observedMetrics: {
          schemaValid,
          errorRatePct: errRate,
          latencyMs: latMs,
          discrepancyDeltaUsd: deltaUsd
        },
        violations,
        nextState: passed ? 'Step5_DownstreamExecution' : 'ValidationFailureQuarantine',
        requestId,
        timestamp: isoNow
      };
      break;
    }

    case 'hitl': {
      const callbackDecision =
        typeof payload.callbackDecision === 'string'
          ? payload.callbackDecision.toUpperCase()
          : null;
      const taskToken = String(
        payload.taskToken || `arn:aws:states:us-east-1:taskToken:${requestId}`
      );
      latencyMs = 185;

      if (callbackDecision === 'APPROVED' || callbackDecision === 'REJECTED') {
        const approved = callbackDecision === 'APPROVED';
        httpStatus = 200;
        statusText = 'OK';
        rawBody = {
          ok: true,
          stage: boundNode?.name || profile.label,
          callbackAction: approved ? 'states:SendTaskSuccess' : 'states:SendTaskFailure',
          decision: {
            approved,
            reviewerId: String(payload.reviewerId || 'compliance-officer@enterprise.internal'),
            auditNote: String(payload.auditNote || 'Signed via Slack interactive callback.'),
            signedAt: isoNow
          },
          taskToken,
          nextState: approved ? 'Step6_Synthesizer' : 'HumanRejectionRollback',
          requestId
        };
      } else {
        httpStatus = 202;
        statusText = 'Accepted';
        extraHeaders['x-stepfunctions-wait'] = 'waitForTaskToken';
        rawBody = {
          ok: true,
          stage: boundNode?.name || profile.label,
          approvalStatus: 'PENDING_REVIEW',
          stepFunctionsPattern: 'arn:aws:states:::sqs:sendMessage.waitForTaskToken',
          taskToken,
          notificationDispatch: {
            channel: String(payload.channelId || '#agent-ops-compliance'),
            slackMessageTs: `${Math.floor(Date.now() / 1000)}.004190`,
            reviewerGroup: String(payload.reviewerGroup || 'compliance-directors')
          },
          expiresAt: new Date(Date.now() + 86400 * 1000).toISOString(),
          requestId,
          timestamp: isoNow
        };
      }
      break;
    }

    case 'synthesizer': {
      const stages = Array.isArray(payload.stageOutputs) ? payload.stageOutputs : [];
      latencyMs = modelKey === 'claude-3-5-sonnet' ? 740 : 350;
      rawBody = {
        ok: true,
        stage: boundNode?.name || profile.label,
        modelId,
        artifact: {
          artifactId: `art_${requestId.slice(-8)}`,
          eventId: String(payload.eventId || `evt_${requestId.slice(-6)}`),
          mergedStagesCount: stages.length || 3,
          format: String(payload.outputFormat || 'application/json'),
          checksumSha256: `sha256:${requestId.replace(/[^a-z0-9]/gi, '').slice(0, 16)}e94a`,
          executiveSummary: 'All upstream agent outputs verified, reconciled, and compiled into final structured payload.'
        },
        usage: {
          inputTokens: 890,
          outputTokens: 310,
          estimatedCostUsd: modelKey === 'claude-3-5-sonnet' ? 0.00732 : 0.00195
        },
        requestId,
        timestamp: isoNow
      };
      break;
    }

    case 'output': {
      latencyMs = 95;
      rawBody = {
        ok: true,
        stage: boundNode?.name || profile.label,
        deliveryReceipt: {
          deliveryId: `dlv_${requestId.slice(-8)}`,
          idempotencyKey: String(payload.idempotencyKey || `idem_${requestId.slice(-6)}`),
          destination: String(payload.destination || 's3://enterprise-audit-artifacts/final.json'),
          webhookStatus: 200,
          persisted: true,
          deliveredAt: isoNow
        },
        requestId
      };
      break;
    }
  }

  const rawBodyText = JSON.stringify(rawBody, null, 2);
  const byteLength = new TextEncoder().encode(rawBodyText).length;

  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
    'x-agent-type': agentType,
    'x-bedrock-model-id': modelId,
    'x-execution-ms': String(latencyMs),
    'cache-control': 'no-store',
    ...extraHeaders
  };

  return {
    id: requestId,
    agentType,
    agentLabel: profile.label,
    boundNodeName: boundNode?.name,
    method: profile.method,
    endpointPath: profile.endpointPath,
    httpStatus,
    statusText,
    latencyMs,
    requestId,
    headers,
    rawBody,
    rawBodyText,
    byteLength,
    curlCommand: buildCurlCommand(profile.endpointPath, payload),
    timestamp
  };
}
