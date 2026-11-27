import { AgentNode, DryRunScenario, DryRunStepTrace, DryRunToolCall } from '../types';
import { BEDROCK_MODEL_MAP } from './backendSpecGenerator';

export interface SamplePayloadPreset {
  id: string;
  label: string;
  description: string;
  recommendedScenario: DryRunScenario;
  payload: Record<string, unknown>;
}

export function getSamplePayloadsForPipeline(nodes: AgentNode[]): SamplePayloadPreset[] {
  const joinedNames = nodes.map((n) => `${n.name} ${n.description}`).join(' ').toLowerCase();

  if (joinedNames.includes('openhands') || joinedNames.includes('codeact')) {
    return [
      {
        id: 'openhands-bugfix-pr',
        label: 'GitHub Bugfix Issue #418 (OpenHands)',
        description: 'Reproducible backend idempotency bug eligible for OpenHands sandbox patch & draft PR.',
        recommendedScenario: 'normal',
        payload: {
          requestId: 'req_oh_pr_418',
          authHeader: 'Bearer tok_gh_app_openhands_91e',
          repository: 'acme/logistics-core',
          baseBranch: 'main',
          issueNumber: 418,
          issueTitle: 'Fix retry idempotency key mismatch on hub reroute webhook',
          labels: ['bug', 'openhands-fix'],
          sandboxImage: 'docker.all-hands.dev/all-hands-ai/runtime:0.32-nikolaik',
          maxBudgetUsd: 2.5
        }
      },
      {
        id: 'openhands-security-hitl',
        label: 'Auth Middleware Patch #512 (Maintainer HITL)',
        description: 'Security-sensitive auth change requiring mandatory senior maintainer PR sign-off.',
        recommendedScenario: 'high_liability',
        payload: {
          requestId: 'req_oh_sec_512',
          authHeader: 'Bearer tok_gh_app_openhands_91e',
          repository: 'acme/payments-gateway',
          baseBranch: 'main',
          issueNumber: 512,
          issueTitle: 'Rotate JWT audience check in webhook authorizer middleware',
          labels: ['security', 'openhands-fix'],
          touchedSensitivePaths: ['src/auth/jwtVerifier.ts'],
          priorityFlag: 'HIGH_LIABILITY'
        }
      },
      {
        id: 'openhands-ci-gate-breach',
        label: 'Failing Unit Test Diff (CI Gate Block)',
        description: 'Simulates a generated patch that breaks regression tests to verify CI Validation Gate quarantine.',
        recommendedScenario: 'gate_breach',
        payload: {
          requestId: 'req_oh_ci_err_209',
          authHeader: 'Bearer tok_gh_app_openhands_91e',
          repository: 'acme/logistics-core',
          issueNumber: 209,
          issueTitle: 'Refactor tariff rate cache serializer',
          ciTestsPassed: false,
          failedTests: ['tests/tariffCache.spec.ts:84'],
          diffLinesChanged: 640
        }
      }
    ];
  }

  if (
    joinedNames.includes('waybill') ||
    joinedNames.includes('customs') ||
    joinedNames.includes('tariff')
  ) {
    return [
      {
        id: 'customs-express-entry',
        label: 'Commercial Freight Waybill ($18,400)',
        description: 'Cross-border air waybill with complete HS tariff codes and verified invoice.',
        recommendedScenario: 'normal',
        payload: {
          requestId: 'req_awb_77412',
          authHeader: 'Bearer tok_live_trade_broker_82c',
          airWaybill: 'FX-INTL-8821-4409',
          originCountry: 'DE',
          destinationCountry: 'US',
          declaredValueUsd: 18400,
          hsCodeCandidate: '8471.30.0100',
          shipper: 'Munich Precision Optics GmbH',
          incoterms: 'DDP'
        }
      },
      {
        id: 'customs-controlled-cargo',
        label: 'Regulated Dual-Use Cargo ($92,000)',
        description: 'High-value regulated electronics requiring licensed customs broker HITL sign-off.',
        recommendedScenario: 'high_liability',
        payload: {
          requestId: 'req_awb_99205',
          authHeader: 'Bearer tok_live_trade_broker_82c',
          airWaybill: 'FX-INTL-9910-7741',
          originCountry: 'TW',
          destinationCountry: 'US',
          amountUsd: 92000,
          declaredValueUsd: 92000,
          hsCodeCandidate: '8542.31.0001',
          controlledGoodsFlag: true,
          priorityFlag: 'HIGH_LIABILITY'
        }
      },
      {
        id: 'customs-invoice-mismatch',
        label: 'Invoice Value Discrepancy (Gate Test)',
        description: 'Mismatched commercial invoice total designed to trigger Customs Accuracy Gate quarantine.',
        recommendedScenario: 'gate_breach',
        payload: {
          requestId: 'req_awb_err_401',
          authHeader: 'Bearer tok_live_trade_broker_82c',
          airWaybill: 'FX-INTL-3304-1182',
          originCountry: 'CN',
          destinationCountry: 'GB',
          declaredValueUsd: 41200,
          invoiceLineSumUsd: 36850,
          hsConfidencePct: 68.4
        }
      }
    ];
  }

  if (
    joinedNames.includes('hub scan') ||
    joinedNames.includes('reroute') ||
    joinedNames.includes('courier') ||
    joinedNames.includes('last-mile') ||
    joinedNames.includes('parcel') ||
    joinedNames.includes('warehouse') ||
    joinedNames.includes('distribution')
  ) {
    return [
      {
        id: 'parcel-weather-reroute',
        label: 'Memphis Hub Weather Delay (Express)',
        description: 'Priority Overnight parcel delayed at hub requiring automated alternate flight leg.',
        recommendedScenario: 'normal',
        payload: {
          requestId: 'req_hub_66291',
          authHeader: 'Bearer tok_live_hub_ops_41f',
          trackingNumber: 'FX-7948-2219-8840',
          serviceLevel: 'Priority Overnight',
          hubOrigin: 'MEM-SUPERHUB',
          destinationZip: '10001',
          exceptionCode: 'WX_FLIGHT_HOLD',
          declaredValueUsd: 4800,
          promisedDeliveryUtc: '2026-11-27T15:30:00Z'
        }
      },
      {
        id: 'parcel-cold-chain-hitl',
        label: 'Cold-Chain Pharma Excursion ($68,000)',
        description: 'High-value temperature-sensitive shipment triggering Hub Dispatcher HITL sign-off.',
        recommendedScenario: 'high_liability',
        payload: {
          requestId: 'req_hub_88410',
          authHeader: 'Bearer tok_live_hub_ops_41f',
          trackingNumber: 'FX-9012-5581-3302',
          serviceLevel: 'Custom Critical Cold-Chain',
          hubOrigin: 'IND-EXPRESS-HUB',
          destinationZip: '02114',
          exceptionCode: 'TEMP_EXCURSION_RISK',
          amountUsd: 68000,
          declaredValueUsd: 68000,
          coldChainTempC: 6.4,
          priorityFlag: 'HIGH_LIABILITY'
        }
      },
      {
        id: 'parcel-sla-breach',
        label: 'Missed Cut-Off Window (SLA Gate)',
        description: 'Tests SLA & Reroute Margin Guardrail when alternate legs exceed promised delivery window.',
        recommendedScenario: 'gate_breach',
        payload: {
          requestId: 'req_hub_err_119',
          authHeader: 'Bearer tok_live_hub_ops_41f',
          trackingNumber: 'FX-4410-9921-1044',
          serviceLevel: 'First Overnight',
          hubOrigin: 'EWR-SORT-02',
          exceptionCode: 'LINEHAUL_CAPACITY_FULL',
          recalculatedDelayMinutes: 215
        }
      }
    ];
  }

  if (joinedNames.includes('invoice') || joinedNames.includes('ledger')) {
    return [
      {
        id: 'invoice-standard',
        label: 'Standard Ledger Invoice ($14,250)',
        description: 'Authenticated enterprise invoice within routine reconciliation limits.',
        recommendedScenario: 'normal',
        payload: {
          requestId: 'req_inv_88421',
          authHeader: 'Bearer tok_live_fintech_99a2',
          tenantId: 'acme_treasury_prod',
          invoiceId: 'INV-2026-0419',
          amountUsd: 14250.0,
          currency: 'USD',
          counterparty: 'Northwind Cloud Services',
          lineItems: 12,
          bankStatementRef: 'STMT-Q4-0092'
        }
      },
      {
        id: 'invoice-high-liability',
        label: 'High-Liability Audit ($84,500)',
        description: 'Exceeds $50k threshold—triggers intensive audit route and HITL compliance sign-off.',
        recommendedScenario: 'high_liability',
        payload: {
          requestId: 'req_inv_99104',
          authHeader: 'Bearer tok_live_fintech_99a2',
          tenantId: 'acme_treasury_prod',
          invoiceId: 'INV-2026-0881',
          amountUsd: 84500.0,
          currency: 'USD',
          counterparty: 'Global Clearing House LLC',
          lineItems: 47,
          bankStatementRef: 'STMT-Q4-0118',
          priorityFlag: 'HIGH_LIABILITY'
        }
      },
      {
        id: 'invoice-discrepancy',
        label: 'Ledger Mismatch (Gate Test)',
        description: 'Contains unbalanced tax delta to verify Validation Gate quarantine behavior.',
        recommendedScenario: 'gate_breach',
        payload: {
          requestId: 'req_inv_err_302',
          authHeader: 'Bearer tok_live_fintech_99a2',
          tenantId: 'acme_treasury_prod',
          invoiceId: 'INV-2026-0904',
          amountUsd: 32900.0,
          reportedBankTotal: 31150.0,
          discrepancyDeltaUsd: 1750.0,
          currency: 'USD'
        }
      }
    ];
  }

  if (joinedNames.includes('zendesk') || joinedNames.includes('ticket')) {
    return [
      {
        id: 'ticket-standard',
        label: 'Tier-1 Billing Ticket',
        description: 'Routine SSO/invoice question resolvable via verified KB citations.',
        recommendedScenario: 'normal',
        payload: {
          requestId: 'req_zd_55210',
          authHeader: 'Bearer hmac_sha256_verified',
          ticketId: 'ZD-78412',
          customerTier: 'Enterprise',
          subject: 'How to rotate SAML certificate before expiry',
          urgency: 'normal'
        }
      },
      {
        id: 'ticket-sla-breach',
        label: 'Complex Outage Ticket (SLA Gate)',
        description: 'High latency multi-doc lookup designed to test SLA threshold gate.',
        recommendedScenario: 'gate_breach',
        payload: {
          requestId: 'req_zd_99812',
          authHeader: 'Bearer hmac_sha256_verified',
          ticketId: 'ZD-78901',
          customerTier: 'Enterprise',
          subject: 'Intermittent 504 on EU-West webhook delivery',
          urgency: 'critical'
        }
      }
    ];
  }

  if (joinedNames.includes('github') || joinedNames.includes('pr ') || joinedNames.includes('diff')) {
    return [
      {
        id: 'pr-security-diff',
        label: 'Auth Migration PR Diff',
        description: 'Security-sensitive pull request touching SQL auth middleware.',
        recommendedScenario: 'high_liability',
        payload: {
          requestId: 'req_gh_pr_4412',
          authHeader: 'Bearer gh_jwt_app_signed',
          repository: 'org/core-payments-api',
          pullRequestNumber: 1428,
          changedFiles: ['src/auth/jwtVerifier.ts', 'migrations/042_ledger_locks.sql'],
          linesChanged: 384,
          touchesSecurityBoundary: true
        }
      },
      {
        id: 'pr-tool-timeout',
        label: 'Sandbox Timeout Stress PR',
        description: 'Triggers transient Code Interpreter 503 to inspect exponential backoff retries.',
        recommendedScenario: 'tool_timeout',
        payload: {
          requestId: 'req_gh_pr_4499',
          authHeader: 'Bearer gh_jwt_app_signed',
          repository: 'org/core-payments-api',
          pullRequestNumber: 1431,
          changedFiles: ['src/ledger/reconcile.ts'],
          linesChanged: 620
        }
      }
    ];
  }

  return [
    {
      id: 'generic-standard',
      label: 'Standard API Event',
      description: 'Authenticated JSON payload testing normal end-to-end pipeline execution.',
      recommendedScenario: 'normal',
      payload: {
        requestId: 'req_evt_10492',
        authHeader: 'Bearer tok_live_service_key',
        source: 'api-gateway-v1',
        priority: 'high',
        query: 'Analyze Q4 enterprise infrastructure adoption and cost benchmarks.',
        metadata: { region: 'us-east-1', tenant: 'corp-alpha' }
      }
    },
    {
      id: 'generic-escalation',
      label: 'High-Risk Escalation Payload',
      description: 'Triggers escalation branches and HITL approval pause.',
      recommendedScenario: 'high_liability',
      payload: {
        requestId: 'req_evt_88201',
        authHeader: 'Bearer tok_live_service_key',
        source: 'api-gateway-v1',
        priority: 'critical',
        amountUsd: 120000,
        requiresComplianceSignoff: true,
        query: 'Commit automated schema and ledger reconciliation updates.'
      }
    }
  ];
}

function estimateNodeMetrics(node: AgentNode, retries: number): {
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
} {
  let baseMs = 340;
  let inTok = 420;
  let outTok = 180;
  let per1kIn = 0.0008;
  let per1kOut = 0.004;

  if (node.model === 'claude-3-opus') {
    baseMs = 2450;
    inTok = 1850;
    outTok = 760;
    per1kIn = 0.015;
    per1kOut = 0.075;
  } else if (node.model === 'claude-3-5-sonnet') {
    baseMs = 1120;
    inTok = 1150;
    outTok = 440;
    per1kIn = 0.003;
    per1kOut = 0.015;
  } else if (node.model === 'claude-3-5-haiku') {
    baseMs = 380;
    inTok = 680;
    outTok = 240;
    per1kIn = 0.0008;
    per1kOut = 0.004;
  } else {
    baseMs = 220;
    inTok = 240;
    outTok = 90;
    per1kIn = 0.0004;
    per1kOut = 0.001;
  }

  if (node.type === 'trigger') {
    baseMs = 65;
    inTok = 140;
    outTok = 95;
  } else if (node.type === 'validation_gate') {
    baseMs = 135;
    inTok = 310;
    outTok = 110;
  } else if (node.type === 'hitl') {
    baseMs = 190;
    inTok = 490;
    outTok = 160;
  }

  const toolMs = node.tools.reduce((sum, tool) => {
    if (tool === 'Code Interpreter Execution') return sum + 920;
    if (tool === 'PostgreSQL DB Sandbox') return sum + 410;
    if (tool === 'Web Search Grounding') return sum + 640;
    return sum + 180;
  }, 0);

  const retryPenaltyMs = retries * 650;
  const totalMs = Math.round(baseMs + toolMs + retryPenaltyMs);
  const multiplier = 1 + retries * 0.65;
  const costUsd = parseFloat(
    (((inTok * multiplier) / 1000) * per1kIn + ((outTok * multiplier) / 1000) * per1kOut).toFixed(5)
  );

  return {
    durationMs: totalMs,
    inputTokens: Math.round(inTok * multiplier),
    outputTokens: Math.round(outTok * multiplier),
    costUsd
  };
}

function simulateToolCalls(
  node: AgentNode,
  scenario: DryRunScenario
): { toolCalls: DryRunToolCall[]; retries: number; fatalFailure: boolean } {
  const toolCalls: DryRunToolCall[] = [];
  let retries = 0;
  let fatalFailure = false;

  node.tools.forEach((tool, idx) => {
    const isTimeoutTarget = scenario === 'tool_timeout' && idx === 0 && node.type === 'worker';
    if (isTimeoutTarget) {
      retries = 2;
      const isOpusHeavy = node.model === 'claude-3-opus' && node.tools.length >= 3;
      if (isOpusHeavy) {
        fatalFailure = true;
        toolCalls.push({
          tool,
          operation: 'sandbox.execute',
          durationMs: 2450,
          status: 'failed',
          resultSummary: '503 Upstream Timeout after 2 exponential backoff retries (routed to SQS DLQ).'
        });
      } else {
        toolCalls.push({
          tool,
          operation: 'sandbox.execute',
          durationMs: 1620,
          status: 'retried',
          resultSummary: 'Attempt 1 timed out (503); succeeded on retry #2 after 600ms backoff.'
        });
      }
      return;
    }

    switch (tool) {
      case 'PostgreSQL DB Sandbox':
        toolCalls.push({
          tool,
          operation: 'rds.executeStatement(READ_ONLY)',
          durationMs: 390,
          status: 'ok',
          resultSummary: 'Returned 14 reconciled ledger rows from read-only replica (0 locks).'
        });
        break;
      case 'Code Interpreter Execution':
        toolCalls.push({
          tool,
          operation: 'fargate.runMicroVm(python3.12)',
          durationMs: 880,
          status: 'ok',
          resultSummary: 'Executed verification script in isolated container (exitCode=0, assertions=6/6).'
        });
        break;
      case 'Web Search Grounding':
        toolCalls.push({
          tool,
          operation: 'search.groundQuery',
          durationMs: 610,
          status: 'ok',
          resultSummary: 'Retrieved 4 verified external citations with domain trust scores >= 0.92.'
        });
        break;
      case 'AWS DynamoDB Writer':
        toolCalls.push({
          tool,
          operation: 'dynamodb.putItem(idempotent)',
          durationMs: 115,
          status: 'ok',
          resultSummary: 'Persisted versioned checkpoint item (1.0 WCU consumed).'
        });
        break;
      case 'Slack Integration Router':
        toolCalls.push({
          tool,
          operation: 'slack.postBlockKitCard',
          durationMs: 210,
          status: 'ok',
          resultSummary: 'Dispatched structured JSON review card to #agent-ops-compliance.'
        });
        break;
      case 'File IO Workspace Reader':
        toolCalls.push({
          tool,
          operation: 's3.getObject(READ_ONLY)',
          durationMs: 145,
          status: 'ok',
          resultSummary: 'Loaded schema reference template (18.4 KB, SHA-256 verified).'
        });
        break;
      default:
        toolCalls.push({
          tool,
          operation: 'tool.invoke',
          durationMs: 200,
          status: 'ok',
          resultSummary: `Completed ${tool} invocation with valid JSON response.`
        });
    }
  });

  return { toolCalls, retries, fatalFailure };
}

export function executeDryRunStep(params: {
  node: AgentNode;
  stepNumber: number;
  currentState: Record<string, unknown>;
  scenario: DryRunScenario;
  hitlDecision?: 'approved' | 'rejected';
}): { trace: DryRunStepTrace; nextState: Record<string, unknown> } {
  const { node, stepNumber, currentState, scenario, hitlDecision } = params;
  const timestamp = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const modelId = BEDROCK_MODEL_MAP[node.model] || BEDROCK_MODEL_MAP['claude-3-5-haiku'];
  const inputSnapshot = JSON.parse(JSON.stringify(currentState)) as Record<string, unknown>;

  // 1. Trigger Node
  if (node.type === 'trigger') {
    const promptLower = `${node.prompt} ${node.description}`.toLowerCase();
    const enforcesAuth =
      promptLower.includes('auth') ||
      promptLower.includes('token') ||
      promptLower.includes('jwt') ||
      promptLower.includes('api-key') ||
      promptLower.includes('verify');
    const enforcesRateLimit =
      promptLower.includes('rate') || promptLower.includes('limit') || promptLower.includes('throttle');

    const hasAuthHeader = Boolean(currentState.authHeader);
    const metrics = estimateNodeMetrics(node, 0);

    if (enforcesAuth && !hasAuthHeader) {
      const outputSnapshot = {
        ...inputSnapshot,
        ingressStatus: 'REJECTED_401',
        error: 'Missing authHeader bearer token required by trigger contract.'
      };
      return {
        trace: {
          stepNumber,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: node.type,
          modelId,
          status: 'blocked',
          durationMs: metrics.durationMs,
          inputTokens: metrics.inputTokens,
          outputTokens: metrics.outputTokens,
          estimatedCostUsd: metrics.costUsd,
          retries: 0,
          summary: 'Ingress authorizer rejected request (401 Unauthorized: missing authHeader).',
          toolCalls: [],
          inputSnapshot,
          outputSnapshot,
          errorDetail: 'Add an "authHeader": "Bearer ..." field to the trigger JSON payload to pass ingress auth.',
          timestamp
        },
        nextState: outputSnapshot
      };
    }

    const outputSnapshot = {
      ...inputSnapshot,
      eventId: `evt_${Date.now().toString(36)}`,
      authenticated: enforcesAuth ? 'VERIFIED_JWT' : 'UNAUTHENTICATED_WARN',
      rateLimitGuard: enforcesRateLimit ? 'WITHIN_QUOTA (1/60 rpm)' : 'UNTHROTTLED_WARN',
      receivedAt: new Date().toISOString()
    };

    return {
      trace: {
        stepNumber,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        modelId,
        status: 'passed',
        durationMs: metrics.durationMs,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        estimatedCostUsd: metrics.costUsd,
        retries: 0,
        summary: enforcesAuth
          ? 'Verified ingress bearer credentials, rate-limit quota, and normalized JSON event envelope.'
          : 'Accepted webhook payload (warning: trigger prompt does not mandate auth/rate-limit headers).',
        toolCalls: [],
        inputSnapshot,
        outputSnapshot,
        timestamp
      },
      nextState: outputSnapshot
    };
  }

  // 2. Router Node
  if (node.type === 'router') {
    const { toolCalls, retries } = simulateToolCalls(node, scenario);
    const metrics = estimateNodeMetrics(node, retries);
    const conditionLabel = node.routerCondition || 'Default Routing Path';
    const isHighLiability =
      scenario === 'high_liability' ||
      (typeof currentState.amountUsd === 'number' && currentState.amountUsd >= 50000) ||
      Boolean(currentState.touchesSecurityBoundary) ||
      Boolean(currentState.requiresComplianceSignoff);

    const routeLabel = isHighLiability ? 'INTENSIVE_AUDIT_QUEUE' : 'STANDARD_WORKER_POOL';
    const outputSnapshot = {
      ...inputSnapshot,
      routing: {
        condition: conditionLabel,
        routeMatched: true,
        selectedRoute: routeLabel,
        confidence: isHighLiability ? 0.97 : 0.94
      }
    };

    return {
      trace: {
        stepNumber,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        modelId,
        status: retries > 0 ? 'retried' : 'passed',
        durationMs: metrics.durationMs,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        estimatedCostUsd: metrics.costUsd,
        retries,
        summary: `Classified intent (${isHighLiability ? 'High-Liability' : 'Standard'}) and dispatched to ${routeLabel}.`,
        branchDecision: `${conditionLabel} -> ${routeLabel}`,
        toolCalls,
        inputSnapshot,
        outputSnapshot,
        timestamp
      },
      nextState: outputSnapshot
    };
  }

  // 3. Worker Node
  if (node.type === 'worker') {
    const { toolCalls, retries, fatalFailure } = simulateToolCalls(node, scenario);
    const metrics = estimateNodeMetrics(node, retries);

    if (fatalFailure) {
      const outputSnapshot = {
        ...inputSnapshot,
        workerError: {
          nodeId: node.id,
          code: 'UPSTREAM_SANDBOX_TIMEOUT',
          retriesAttempted: retries,
          routedTo: 'DeadLetterQueueFallback'
        }
      };
      return {
        trace: {
          stepNumber,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: node.type,
          modelId,
          status: 'failed',
          durationMs: metrics.durationMs,
          inputTokens: metrics.inputTokens,
          outputTokens: metrics.outputTokens,
          estimatedCostUsd: metrics.costUsd,
          retries,
          summary: `Worker exhausted retry budget (${retries} attempts) on sandboxed tool timeout; routed to SQS DLQ.`,
          toolCalls,
          inputSnapshot,
          outputSnapshot,
          errorDetail: 'Step Functions Catch block caught States.TaskFailed and persisted payload to DeadLetterQueueFallback.',
          timestamp
        },
        nextState: outputSnapshot
      };
    }

    const discrepancyDetected =
      scenario === 'gate_breach' ||
      (typeof currentState.discrepancyDeltaUsd === 'number' && currentState.discrepancyDeltaUsd > 0);

    const outputSnapshot = {
      ...inputSnapshot,
      workerOutput: {
        producer: node.name,
        schemaValid: true,
        discrepancyRatePct: discrepancyDetected ? 5.3 : 0.12,
        latencySec: parseFloat((metrics.durationMs / 1000).toFixed(2)),
        confidenceScore: discrepancyDetected ? 0.64 : 0.96,
        toolCountExecuted: toolCalls.length
      }
    };

    return {
      trace: {
        stepNumber,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        modelId,
        status: retries > 0 ? 'retried' : 'passed',
        durationMs: metrics.durationMs,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        estimatedCostUsd: metrics.costUsd,
        retries,
        summary:
          retries > 0
            ? `Recovered after ${retries} exponential backoff retries; executed ${toolCalls.length} tool(s) and returned structured JSON.`
            : `Executed ${toolCalls.length} authorized tool(s) and produced schema-compliant worker findings.`,
        toolCalls,
        inputSnapshot,
        outputSnapshot,
        timestamp
      },
      nextState: outputSnapshot
    };
  }

  // 4. Validation Gate Node
  if (node.type === 'validation_gate') {
    const metrics = estimateNodeMetrics(node, 0);
    const thresholdType = node.validationThresholdType || 'error_rate';
    const thresholdVal = node.validationThresholdValue || '< 1.5%';
    const workerOut = (currentState.workerOutput as Record<string, unknown> | undefined) || {};
    const observedErrorRate =
      typeof workerOut.discrepancyRatePct === 'number'
        ? workerOut.discrepancyRatePct
        : scenario === 'gate_breach'
          ? 4.8
          : 0.18;

    const breached = scenario === 'gate_breach' || observedErrorRate > 1.5;

    const observedDisplay =
      thresholdType === 'latency'
        ? breached
          ? '2.84s'
          : '0.78s'
        : thresholdType === 'cost'
          ? breached
            ? '$38.40 / 10k'
            : '$14.20 / 10k'
          : `${observedErrorRate}%`;

    const outputSnapshot = {
      ...inputSnapshot,
      validationResult: {
        gateNode: node.name,
        metric: thresholdType,
        observed: observedDisplay,
        threshold: thresholdVal,
        gatePassed: !breached,
        action: breached ? 'ROUTE_TO_QUARANTINE' : 'ALLOW_DOWNSTREAM'
      }
    };

    return {
      trace: {
        stepNumber,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        modelId,
        status: breached ? 'blocked' : 'passed',
        durationMs: metrics.durationMs,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        estimatedCostUsd: metrics.costUsd,
        retries: 0,
        summary: breached
          ? `Blocked execution: observed ${thresholdType} (${observedDisplay}) violated threshold (${thresholdVal}).`
          : `All deterministic guardrail assertions passed (${observedDisplay} satisfies ${thresholdVal}).`,
        gateCheck: {
          metric: thresholdType,
          observed: observedDisplay,
          threshold: thresholdVal,
          passed: !breached
        },
        branchDecision: breached ? 'ValidationFailureQuarantine (HALT)' : 'Continue to Next Stage',
        toolCalls: [],
        inputSnapshot,
        outputSnapshot,
        errorDetail: breached
          ? 'Execution halted safely before downstream writes/notifications; payload archived to ValidationFailureQuarantine.'
          : undefined,
        timestamp
      },
      nextState: outputSnapshot
    };
  }

  // 5. HITL Gate Node
  if (node.type === 'hitl') {
    const { toolCalls } = simulateToolCalls(node, scenario);
    const metrics = estimateNodeMetrics(node, 0);
    const taskToken = `arn:aws:states:taskToken:${node.id}_${stepNumber}_sig`;

    if (!hitlDecision) {
      const outputSnapshot = {
        ...inputSnapshot,
        hitlState: {
          status: 'AWAITING_HUMAN_CALLBACK',
          taskToken,
          heartbeatSeconds: 3600
        }
      };
      return {
        trace: {
          stepNumber,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: node.type,
          modelId,
          status: 'paused',
          durationMs: metrics.durationMs,
          inputTokens: metrics.inputTokens,
          outputTokens: metrics.outputTokens,
          estimatedCostUsd: metrics.costUsd,
          retries: 0,
          summary: 'Execution paused via Step Functions waitForTaskToken — awaiting reviewer decision.',
          hitlTaskToken: taskToken,
          toolCalls,
          inputSnapshot,
          outputSnapshot,
          timestamp
        },
        nextState: outputSnapshot
      };
    }

    const approved = hitlDecision === 'approved';
    const outputSnapshot = {
      ...inputSnapshot,
      hitlDecision: {
        approved,
        reviewerId: 'staff-reviewer@enterprise.internal',
        taskToken,
        signedAt: new Date().toISOString()
      }
    };

    return {
      trace: {
        stepNumber,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        modelId,
        status: approved ? 'passed' : 'blocked',
        durationMs: metrics.durationMs,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        estimatedCostUsd: metrics.costUsd,
        retries: 0,
        summary: approved
          ? 'Reviewer invoked SendTaskSuccess — approval recorded and pipeline resumed.'
          : 'Reviewer invoked SendTaskFailure — mutation aborted and rolled back safely.',
        branchDecision: approved ? 'Approved -> Continue' : 'Rejected -> HumanRejectionRollback',
        hitlTaskToken: taskToken,
        toolCalls,
        inputSnapshot,
        outputSnapshot,
        errorDetail: approved ? undefined : 'Human reviewer rejected the proposed state commit.',
        timestamp
      },
      nextState: outputSnapshot
    };
  }

  // 6. Synthesizer / Output Node
  const { toolCalls, retries } = simulateToolCalls(node, scenario);
  const metrics = estimateNodeMetrics(node, retries);
  const outputSnapshot = {
    ...inputSnapshot,
    finalArtifact: {
      synthesizedBy: node.name,
      auditTrailId: `aud_${Date.now().toString(36)}`,
      status: 'COMPLETED',
      deliverableReady: true,
      completedAt: new Date().toISOString()
    }
  };

  return {
    trace: {
      stepNumber,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      modelId,
      status: 'passed',
      durationMs: metrics.durationMs,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      estimatedCostUsd: metrics.costUsd,
      retries,
      summary: 'Synthesized verified multi-agent outputs into final structured production payload.',
      toolCalls,
      inputSnapshot,
      outputSnapshot,
      timestamp
    },
    nextState: outputSnapshot
  };
}
