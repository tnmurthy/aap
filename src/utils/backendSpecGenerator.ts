import { AgentNode, NodeRuntimeContract } from '../types';
import { getEffectivePriority } from './workflowValidator';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';

export interface BackendSpecBundle {
  providerId: CloudProviderId;
  contracts: NodeRuntimeContract[];
  stepFunctionsAsl: Record<string, unknown>;
  openApiSpec: Record<string, unknown>;
  iamPolicy: Record<string, unknown>;
  pipelineManifest: Record<string, unknown>;
  summary: {
    totalStates: number;
    uniqueModels: string[];
    uniqueTools: string[];
    iamStatementCount: number;
    hasHitlCallback: boolean;
    hasValidationBranch: boolean;
  };
}

export const BEDROCK_MODEL_MAP: Record<AgentNode['model'], string> = {
  'claude-3-5-sonnet': 'anthropic.claude-3-5-sonnet-20241022-v2:0',
  'claude-3-5-haiku': 'anthropic.claude-3-5-haiku-20241022-v1:0',
  'claude-3-opus': 'anthropic.claude-3-opus-20240229-v1:0',
  'custom': 'custom.prompt-cached-gate-v1'
};

function toPascalStateName(name: string, index: number): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return `Step${index + 1}_${cleaned || 'Stage'}`;
}

function getRuntimeTarget(node: AgentNode, providerId: CloudProviderId): string {
  const provider = CLOUD_PROVIDERS[providerId];
  if (node.type === 'trigger') return provider.ingressService;
  if (node.type === 'hitl') return provider.hitlCallbackMechanism;
  if (node.type === 'validation_gate') {
    if (providerId === 'gcp') return 'Cloud Run Guardrail Function';
    if (providerId === 'azure') return 'Azure Functions Guardrail Activity';
    if (providerId === 'k8s') return 'Temporal Guardrail Activity Pod';
    return 'Deterministic Guardrail Lambda';
  }
  const hasSandbox =
    node.tools.includes('Code Interpreter Execution') ||
    node.tools.includes('PostgreSQL DB Sandbox');
  if (hasSandbox) return `${provider.llmService} + ${provider.sandboxService}`;
  return `${provider.llmService} Runtime`;
}

function getAccessScope(node: AgentNode): NodeRuntimeContract['accessScope'] {
  if (node.type === 'hitl') return 'Approval Lock';
  if (
    node.tools.includes('AWS DynamoDB Writer') ||
    node.tools.includes('Slack Integration Router')
  ) {
    return 'State Write';
  }
  if (
    node.tools.includes('PostgreSQL DB Sandbox') ||
    node.tools.includes('File IO Workspace Reader') ||
    node.tools.includes('Web Search Grounding') ||
    node.tools.includes('Code Interpreter Execution')
  ) {
    return 'Read-Only';
  }
  return 'Stateless';
}

function getTimeoutAndRetries(node: AgentNode): { timeoutSeconds: number; maxRetries: number; backoffRate: number } {
  switch (node.type) {
    case 'trigger':
      return { timeoutSeconds: 10, maxRetries: 1, backoffRate: 1.5 };
    case 'router':
      return { timeoutSeconds: 20, maxRetries: 2, backoffRate: 2.0 };
    case 'worker': {
      const heavy = node.model === 'claude-3-opus' || node.tools.includes('Code Interpreter Execution');
      return { timeoutSeconds: heavy ? 90 : 45, maxRetries: 3, backoffRate: 2.0 };
    }
    case 'validation_gate':
      return { timeoutSeconds: 15, maxRetries: 2, backoffRate: 1.5 };
    case 'hitl':
      return { timeoutSeconds: 86400, maxRetries: 1, backoffRate: 1.0 };
    case 'synthesizer':
    case 'output':
      return { timeoutSeconds: 30, maxRetries: 2, backoffRate: 2.0 };
    default:
      return { timeoutSeconds: 30, maxRetries: 2, backoffRate: 2.0 };
  }
}

function getInputOutputKeys(node: AgentNode): { inputKeys: string[]; outputKeys: string[] } {
  switch (node.type) {
    case 'trigger':
      return {
        inputKeys: ['headers.authorization', 'payload', 'requestId'],
        outputKeys: ['eventId', 'authenticated', 'normalizedPayload', 'receivedAt']
      };
    case 'router':
      return {
        inputKeys: ['eventId', 'normalizedPayload'],
        outputKeys: ['routeLabel', 'confidence', 'conditionMatched', 'targetQueue']
      };
    case 'worker':
      return {
        inputKeys: ['eventId', 'routeLabel', 'normalizedPayload'],
        outputKeys: ['findings', 'toolExecutions', 'confidenceScore', 'tokenUsage']
      };
    case 'validation_gate':
      return {
        inputKeys: ['findings', 'confidenceScore', 'metrics'],
        outputKeys: ['gatePassed', 'observedMetric', 'threshold', 'violations']
      };
    case 'hitl':
      return {
        inputKeys: ['findings', 'gatePassed', 'taskToken'],
        outputKeys: ['approved', 'reviewerId', 'decisionNote', 'signedAt']
      };
    case 'synthesizer':
    case 'output':
      return {
        inputKeys: ['findings', 'gatePassed', 'approved'],
        outputKeys: ['finalArtifact', 'auditTrailId', 'status', 'completedAt']
      };
    default:
      return {
        inputKeys: ['payload'],
        outputKeys: ['result']
      };
  }
}

const TOOL_OPENAPI_SCHEMAS: Record<
  string,
  {
    path: string;
    operationId: string;
    summary: string;
    requestSchema: Record<string, unknown>;
    responseSchema: Record<string, unknown>;
  }
> = {
  'Web Search Grounding': {
    path: '/tools/web-search',
    operationId: 'executeWebSearchGrounding',
    summary: 'Execute grounded web lookup with citation verification',
    requestSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string', maxLength: 256 },
        maxResults: { type: 'integer', minimum: 1, maximum: 10, default: 5 },
        recencyDays: { type: 'integer', minimum: 1, maximum: 365 }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['citations', 'retrievedAt'],
      properties: {
        citations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              url: { type: 'string', format: 'uri' },
              snippet: { type: 'string' }
            }
          }
        },
        retrievedAt: { type: 'string', format: 'date-time' }
      }
    }
  },
  'PostgreSQL DB Sandbox': {
    path: '/tools/postgres-sandbox/query',
    operationId: 'queryPostgresSandbox',
    summary: 'Run parameterized read-only SQL query inside isolated DB replica',
    requestSchema: {
      type: 'object',
      required: ['statement', 'parameters'],
      properties: {
        statement: { type: 'string', description: 'Read-only SELECT query' },
        parameters: { type: 'array', items: { type: 'string' } },
        rowLimit: { type: 'integer', minimum: 1, maximum: 500, default: 100 }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['rowCount', 'rows', 'executionMs'],
      properties: {
        rowCount: { type: 'integer' },
        rows: { type: 'array', items: { type: 'object' } },
        executionMs: { type: 'number' }
      }
    }
  },
  'Code Interpreter Execution': {
    path: '/tools/code-interpreter/run',
    operationId: 'runSandboxedCodeInterpreter',
    summary: 'Execute verification script inside ephemeral ECS Fargate Firecracker microVM',
    requestSchema: {
      type: 'object',
      required: ['runtime', 'sourceCode'],
      properties: {
        runtime: { type: 'string', enum: ['python3.12', 'node22'] },
        sourceCode: { type: 'string' },
        timeoutSeconds: { type: 'integer', minimum: 1, maximum: 60, default: 15 }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['exitCode', 'stdout', 'artifacts'],
      properties: {
        exitCode: { type: 'integer' },
        stdout: { type: 'string' },
        stderr: { type: 'string' },
        artifacts: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  'AWS DynamoDB Writer': {
    path: '/tools/dynamodb/put-item',
    operationId: 'writeDynamoDbState',
    summary: 'Persist versioned state mutation to Amazon DynamoDB with idempotency key',
    requestSchema: {
      type: 'object',
      required: ['partitionKey', 'idempotencyKey', 'item'],
      properties: {
        partitionKey: { type: 'string' },
        sortKey: { type: 'string' },
        idempotencyKey: { type: 'string', format: 'uuid' },
        item: { type: 'object' }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['written', 'consumedCapacityUnits'],
      properties: {
        written: { type: 'boolean' },
        consumedCapacityUnits: { type: 'number' }
      }
    }
  },
  'Slack Integration Router': {
    path: '/tools/slack/dispatch',
    operationId: 'dispatchSlackNotification',
    summary: 'Post structured Block Kit card or HITL approval callback to Slack channel',
    requestSchema: {
      type: 'object',
      required: ['channelId', 'summary', 'severity'],
      properties: {
        channelId: { type: 'string' },
        summary: { type: 'string' },
        severity: { type: 'string', enum: ['info', 'warning', 'approval_required'] },
        taskToken: { type: 'string' }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['messageTs', 'delivered'],
      properties: {
        messageTs: { type: 'string' },
        delivered: { type: 'boolean' }
      }
    }
  },
  'File IO Workspace Reader': {
    path: '/tools/workspace/read-file',
    operationId: 'readWorkspaceFile',
    summary: 'Read immutable document or schema artifact from scoped S3/EFS volume',
    requestSchema: {
      type: 'object',
      required: ['objectKey'],
      properties: {
        objectKey: { type: 'string' },
        maxBytes: { type: 'integer', default: 1048576 }
      }
    },
    responseSchema: {
      type: 'object',
      required: ['contentType', 'sha256', 'contentPreview'],
      properties: {
        contentType: { type: 'string' },
        sha256: { type: 'string' },
        contentPreview: { type: 'string' }
      }
    }
  }
};

export function generateBackendSpec(
  nodes: AgentNode[],
  providerId: CloudProviderId = 'aws'
): BackendSpecBundle {
  const provider = CLOUD_PROVIDERS[providerId];
  const contracts: NodeRuntimeContract[] = nodes.map((node, index) => {
    const stateName = toPascalStateName(node.name, index);
    const { timeoutSeconds, maxRetries, backoffRate } = getTimeoutAndRetries(node);
    const { inputKeys, outputKeys } = getInputOutputKeys(node);
    const onFailureTarget =
      node.type === 'validation_gate'
        ? 'ValidationFailureQuarantine'
        : node.type === 'hitl'
          ? 'HumanRejectionRollback'
          : 'DeadLetterQueueFallback';

    return {
      nodeId: node.id,
      stateName,
      nodeName: node.name,
      type: node.type,
      bedrockModelId: provider.modelMap[node.model] || provider.modelMap['claude-3-5-haiku'],
      runtimeTarget: getRuntimeTarget(node, providerId),
      timeoutSeconds,
      maxRetries,
      backoffRate,
      accessScope: getAccessScope(node),
      inputKeys,
      outputKeys,
      onFailureTarget,
      tools: [...node.tools]
    };
  });

  // 1. AWS Step Functions ASL Definition
  const states: Record<string, unknown> = {};
  const hasHitlCallback = nodes.some((n) => n.type === 'hitl');
  const hasValidationBranch = nodes.some((n) => n.type === 'validation_gate');

  contracts.forEach((contract, idx) => {
    const node = nodes[idx];
    const nextContract = contracts[idx + 1];
    const nextStateName = nextContract ? nextContract.stateName : undefined;

    if (node.type === 'hitl') {
      const decisionStateName = `${contract.stateName}_Decision`;
      states[contract.stateName] = {
        Type: 'Task',
        Comment: `${node.name}: Pauses execution until reviewer signs off via callback token.`,
        Resource: 'arn:aws:states:::sqs:sendMessage.waitForTaskToken',
        TimeoutSeconds: contract.timeoutSeconds,
        HeartbeatSeconds: 3600,
        Parameters: {
          QueueUrl: '${HITLApprovalQueueUrl}',
          MessageBody: {
            nodeId: node.id,
            stage: node.name,
            'taskToken.$': '$$.Task.Token',
            'payload.$': '$'
          }
        },
        ResultPath: '$.hitlDecision',
        Catch: [
          {
            ErrorEquals: ['States.Timeout'],
            ResultPath: '$.errorInfo',
            Next: 'HumanRejectionRollback'
          }
        ],
        Next: decisionStateName
      };

      states[decisionStateName] = {
        Type: 'Choice',
        Choices: [
          {
            Variable: '$.hitlDecision.approved',
            BooleanEquals: true,
            Next: nextStateName || 'PipelineCompleted'
          }
        ],
        Default: 'HumanRejectionRollback'
      };
      return;
    }

    if (node.type === 'validation_gate') {
      const checkStateName = `${contract.stateName}_Branch`;
      states[contract.stateName] = {
        Type: 'Task',
        Comment: `${node.name}: Enforces ${node.validationThresholdType || 'error_rate'} threshold (${node.validationThresholdValue || '< 1.5%'}).`,
        Resource: 'arn:aws:states:::lambda:invoke',
        TimeoutSeconds: contract.timeoutSeconds,
        Parameters: {
          FunctionName: '${ValidationGateLambdaArn}',
          Payload: {
            nodeId: node.id,
            thresholdType: node.validationThresholdType || 'error_rate',
            thresholdValue: node.validationThresholdValue || '< 1.5%',
            'state.$': '$'
          }
        },
        ResultSelector: {
          'gatePassed.$': '$.Payload.gatePassed',
          'observedMetric.$': '$.Payload.observedMetric',
          'violations.$': '$.Payload.violations'
        },
        ResultPath: '$.validationResult',
        Retry: [
          {
            ErrorEquals: ['Lambda.ServiceException', 'Lambda.TooManyRequestsException'],
            IntervalSeconds: 2,
            MaxAttempts: contract.maxRetries,
            BackoffRate: contract.backoffRate
          }
        ],
        Catch: [
          {
            ErrorEquals: ['States.ALL'],
            ResultPath: '$.errorInfo',
            Next: 'ValidationFailureQuarantine'
          }
        ],
        Next: checkStateName
      };

      states[checkStateName] = {
        Type: 'Choice',
        Choices: [
          {
            Variable: '$.validationResult.gatePassed',
            BooleanEquals: true,
            Next: nextStateName || 'PipelineCompleted'
          }
        ],
        Default: 'ValidationFailureQuarantine'
      };
      return;
    }

    const baseTask: Record<string, unknown> = {
      Type: 'Task',
      Comment: `${node.name} [${node.type.toUpperCase()} · ${getEffectivePriority(node).toUpperCase()}]`,
      Resource:
        node.type === 'trigger'
          ? 'arn:aws:states:::lambda:invoke'
          : 'arn:aws:states:::bedrock:invokeModel',
      TimeoutSeconds: contract.timeoutSeconds,
      Parameters:
        node.type === 'trigger'
          ? {
              FunctionName: '${IngressValidatorLambdaArn}',
              Payload: {
                nodeId: node.id,
                'event.$': '$'
              }
            }
          : {
              ModelId: contract.bedrockModelId,
              Body: {
                anthropic_version: 'bedrock-2023-05-31',
                max_tokens: node.model === 'claude-3-opus' ? 4096 : 2048,
                system: node.prompt,
                tools: node.tools,
                'input.$': '$'
              }
            },
      ResultPath: `$.stages.${node.id}`,
      Retry: [
        {
          ErrorEquals: ['Bedrock.ThrottlingException', 'States.TaskFailed', 'States.Timeout'],
          IntervalSeconds: 2,
          MaxAttempts: contract.maxRetries,
          BackoffRate: contract.backoffRate
        }
      ],
      Catch: [
        {
          ErrorEquals: ['States.ALL'],
          ResultPath: '$.errorInfo',
          Next: 'DeadLetterQueueFallback'
        }
      ]
    };

    if (node.type === 'router' && nextStateName) {
      const branchName = `${contract.stateName}_RouteChoice`;
      baseTask.Next = branchName;
      states[contract.stateName] = baseTask;
      states[branchName] = {
        Type: 'Choice',
        Comment: `Branch condition: ${node.routerCondition || 'Routing Success'}`,
        Choices: [
          {
            Variable: `$.stages.${node.id}.routeMatched`,
            BooleanEquals: true,
            Next: nextStateName
          }
        ],
        Default: nextStateName
      };
      return;
    }

    if (nextStateName) {
      baseTask.Next = nextStateName;
    } else {
      baseTask.End = true;
    }

    states[contract.stateName] = baseTask;
  });

  if (contracts.length > 0 && (hasHitlCallback || hasValidationBranch)) {
    const lastNode = nodes[nodes.length - 1];
    if (lastNode && (lastNode.type === 'hitl' || lastNode.type === 'validation_gate')) {
      states['PipelineCompleted'] = {
        Type: 'Succeed',
        Comment: 'All pipeline stages and safeguards completed successfully.'
      };
    }
  }

  if (hasValidationBranch) {
    states['ValidationFailureQuarantine'] = {
      Type: 'Task',
      Comment: 'Quarantines payloads failing automated guardrail thresholds for offline inspection.',
      Resource: 'arn:aws:states:::sqs:sendMessage',
      Parameters: {
        QueueUrl: '${ValidationQuarantineQueueUrl}',
        'MessageBody.$': '$'
      },
      Next: 'FailValidationBlocked'
    };
    states['FailValidationBlocked'] = {
      Type: 'Fail',
      Error: 'ValidationGateThresholdExceeded',
      Cause: 'Output violated deterministic validation gate threshold.'
    };
  }

  if (hasHitlCallback) {
    states['HumanRejectionRollback'] = {
      Type: 'Task',
      Comment: 'Logs human rejection or approval timeout and releases state locks.',
      Resource: 'arn:aws:states:::sns:publish',
      Parameters: {
        TopicArn: '${ComplianceAuditTopicArn}',
        'Message.$': '$'
      },
      Next: 'FailHumanRejected'
    };
    states['FailHumanRejected'] = {
      Type: 'Fail',
      Error: 'HumanApprovalRejectedOrTimedOut',
      Cause: 'Compliance reviewer rejected mutation or task token expired.'
    };
  }

  states['DeadLetterQueueFallback'] = {
    Type: 'Task',
    Comment: 'Routes unrecoverable tool or model failures to SQS Dead-Letter Queue.',
    Resource: 'arn:aws:states:::sqs:sendMessage',
    Parameters: {
      QueueUrl: '${PipelineDeadLetterQueueUrl}',
      'MessageBody.$': '$'
    },
    Next: 'FailUnrecoverable'
  };
  states['FailUnrecoverable'] = {
    Type: 'Fail',
    Error: 'PipelineExecutionFailed',
    Cause: 'Exceeded retry budget; payload persisted to DLQ.'
  };

  const stepFunctionsAsl: Record<string, unknown> =
    providerId === 'aws'
      ? {
          Comment: `Auto-compiled AWS Step Functions State Machine (${nodes.length} configured pipeline nodes)`,
          StartAt: contracts[0]?.stateName || 'DeadLetterQueueFallback',
          States: states
        }
      : providerId === 'gcp'
        ? {
            workflowEngine: 'Google Cloud Workflows',
            description: `Auto-compiled GCP Cloud Workflows definition (${nodes.length} configured pipeline nodes)`,
            main: {
              params: ['event'],
              steps: contracts.map((c, idx) => ({
                [c.stateName]:
                  nodes[idx].type === 'hitl'
                    ? {
                        call: 'events.await_callback',
                        args: {
                          callback: '${hitl_callback}',
                          timeout: c.timeoutSeconds
                        },
                        result: 'hitlDecision'
                      }
                    : {
                        try: {
                          call: 'http.post',
                          args: {
                            url: `https://us-east5-aiplatform.googleapis.com/v1/${c.bedrockModelId}:rawPredict`,
                            auth: { type: 'OAuth2' },
                            body: {
                              stage: c.nodeName,
                              tools: c.tools,
                              input: '${event}'
                            }
                          },
                          result: `stage_${idx + 1}`
                        },
                        retry: {
                          predicate: '${http.default_retry_predicate}',
                          max_retries: c.maxRetries,
                          backoff: {
                            initial_delay: 2,
                            max_delay: 30,
                            multiplier: c.backoffRate
                          }
                        },
                        except: {
                          as: 'e',
                          steps: [
                            {
                              publishToPubSubDlq: {
                                call: 'googleapis.pubsub.v1.projects.topics.publish',
                                args: {
                                  topic: 'projects/${PROJECT_ID}/topics/agent-pipeline-dlq',
                                  body: { messages: [{ data: '${base64.encode(json.encode(e))}' }] }
                                }
                              }
                            }
                          ]
                        }
                      }
              }))
            }
          }
        : providerId === 'azure'
          ? {
              workflowEngine: 'Azure Durable Functions Orchestration',
              description: `Auto-compiled Azure Durable Functions + AI Foundry workflow (${nodes.length} nodes)`,
              orchestrator: 'AgenticPipelineOrchestrator',
              retryOptions: {
                firstRetryIntervalInMilliseconds: 2000,
                backoffCoefficient: 2.0,
                maxNumberOfAttempts: 3
              },
              activities: contracts.map((c, idx) => ({
                step: idx + 1,
                activityName: c.stateName,
                type: nodes[idx].type === 'hitl' ? 'WaitForExternalEvent' : 'CallActivityWithRetry',
                modelDeployment: c.bedrockModelId,
                runtime: c.runtimeTarget,
                timeoutSeconds: c.timeoutSeconds,
                onFailureQueue: `servicebus://${c.onFailureTarget.toLowerCase()}`,
                tools: c.tools
              }))
            }
          : {
              workflowEngine: 'Temporal.io + Kubernetes CNCF',
              taskQueue: 'agentic-pipeline-workers',
              description: `Auto-compiled Temporal Workflow specification (${nodes.length} nodes)`,
              workflowActivities: contracts.map((c, idx) => ({
                sequence: idx + 1,
                activityId: c.stateName,
                kind: nodes[idx].type === 'hitl' ? 'AwaitWorkflowSignal' : 'ExecuteActivity',
                modelEndpoint: c.bedrockModelId,
                sandboxRuntime: c.runtimeTarget,
                startToCloseTimeout: `${c.timeoutSeconds}s`,
                retryPolicy: {
                  maximumAttempts: c.maxRetries,
                  backoffCoefficient: c.backoffRate,
                  initialInterval: '2s'
                },
                dlqKafkaTopic: `agent.${c.onFailureTarget.toLowerCase()}`,
                tools: c.tools
              }))
            };

  // 2. OpenAPI 3.1 Tool & Ingress Contracts
  const uniqueTools = Array.from(new Set(nodes.flatMap((n) => n.tools)));
  const triggerNode = nodes.find((n) => n.type === 'trigger');
  const openApiPaths: Record<string, unknown> = {
    '/v1/pipelines/execute': {
      post: {
        operationId: 'executeAgenticPipeline',
        summary: triggerNode ? triggerNode.name : 'Start Agentic Pipeline Execution',
        description: triggerNode
          ? triggerNode.description
          : 'Starts an asynchronous or synchronous agentic pipeline run.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['requestId', 'payload'],
                properties: {
                  requestId: { type: 'string', format: 'uuid' },
                  idempotencyKey: { type: 'string' },
                  payload: { type: 'object', additionalProperties: true }
                }
              }
            }
          }
        },
        responses: {
          '200': {
            description: 'Pipeline execution result or callback tracking handle',
            headers: {
              'X-RateLimit-Remaining': { schema: { type: 'integer' } }
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['executionId', 'status'],
                  properties: {
                    executionId: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['COMPLETED', 'AWAITING_HITL', 'BLOCKED_BY_GATE', 'FAILED']
                    },
                    result: { type: 'object' }
                  }
                }
              }
            }
          },
          '401': { description: 'Missing or invalid bearer credential' },
          '429': { description: 'Ingress rate limit exceeded' }
        }
      }
    }
  };

  uniqueTools.forEach((toolName) => {
    const schemaDef = TOOL_OPENAPI_SCHEMAS[toolName];
    if (!schemaDef) return;
    openApiPaths[schemaDef.path] = {
      post: {
        operationId: schemaDef.operationId,
        summary: schemaDef.summary,
        tags: ['Bedrock Action Group Tools'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: schemaDef.requestSchema
            }
          }
        },
        responses: {
          '200': {
            description: `Structured output contract for ${toolName}`,
            content: {
              'application/json': {
                schema: schemaDef.responseSchema
              }
            }
          }
        }
      }
    };
  });

  const openApiSpec = {
    openapi: '3.1.0',
    info: {
      title: 'Aegis-Lattice Agentic Pipeline Backend API',
      version: '1.0.0',
      description: `Compiled ingress and Bedrock Action Group tool contracts for ${nodes.length} pipeline nodes.`
    },
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    paths: openApiPaths
  };

  // 3. Least-Privilege Cloud IAM / RBAC Policy
  const uniqueModels = Array.from(
    new Set(
      nodes
        .filter((n) => n.model !== 'custom')
        .map((n) => provider.modelMap[n.model])
    )
  );

  const iamStatements: Record<string, unknown>[] = [];
  let iamPolicy: Record<string, unknown>;

  if (providerId === 'gcp') {
    const bindings: Record<string, unknown>[] = [
      {
        role: 'roles/aiplatform.user',
        members: ['serviceAccount:agent-orchestrator@${PROJECT_ID}.iam.gserviceaccount.com'],
        condition: {
          title: 'ScopedVertexModels',
          expression: `resource.name.startsWith("projects/\${PROJECT_ID}/locations/us-east5")`
        }
      },
      {
        role: 'roles/pubsub.publisher',
        members: ['serviceAccount:agent-orchestrator@${PROJECT_ID}.iam.gserviceaccount.com'],
        targetResource: 'projects/${PROJECT_ID}/topics/agent-pipeline-dlq'
      }
    ];
    if (uniqueTools.includes('PostgreSQL DB Sandbox')) {
      bindings.push({
        role: 'roles/cloudsql.client',
        members: ['serviceAccount:agent-sandbox-worker@${PROJECT_ID}.iam.gserviceaccount.com'],
        scope: 'read-only-replica'
      });
    }
    if (uniqueTools.includes('Code Interpreter Execution')) {
      bindings.push({
        role: 'roles/run.invoker',
        members: ['serviceAccount:agent-orchestrator@${PROJECT_ID}.iam.gserviceaccount.com'],
        targetResource: 'Cloud Run gVisor Sandbox Job'
      });
    }
    if (uniqueTools.includes('AWS DynamoDB Writer')) {
      bindings.push({
        role: 'roles/datastore.user',
        members: ['serviceAccount:agent-orchestrator@${PROJECT_ID}.iam.gserviceaccount.com'],
        targetResource: 'Cloud Firestore State Collection'
      });
    }
    if (uniqueTools.includes('File IO Workspace Reader')) {
      bindings.push({
        role: 'roles/storage.objectViewer',
        members: ['serviceAccount:agent-sandbox-worker@${PROJECT_ID}.iam.gserviceaccount.com']
      });
    }
    iamStatements.push(...bindings);
    iamPolicy = {
      cloud: 'Google Cloud Platform',
      iamVersion: 3,
      bindings
    };
  } else if (providerId === 'azure') {
    const actions = [
      'Microsoft.CognitiveServices/accounts/deployments/invoke/action',
      'Microsoft.ServiceBus/namespaces/queues/send/action'
    ];
    if (uniqueTools.includes('Code Interpreter Execution')) {
      actions.push('Microsoft.App/sessionPools/sessions/execute/action');
    }
    if (uniqueTools.includes('PostgreSQL DB Sandbox')) {
      actions.push('Microsoft.DBforPostgreSQL/flexibleServers/read');
    }
    if (uniqueTools.includes('AWS DynamoDB Writer')) {
      actions.push('Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers/items/write');
    }
    if (uniqueTools.includes('File IO Workspace Reader')) {
      actions.push('Microsoft.Storage/storageAccounts/blobServices/containers/blobs/read');
    }
    const roleAssignments = actions.map((action) => ({
      action,
      scope: '/subscriptions/${AZURE_SUBSCRIPTION_ID}/resourceGroups/${RG_NAME}'
    }));
    iamStatements.push(...roleAssignments);
    iamPolicy = {
      cloud: 'Microsoft Azure',
      Name: 'AegisAgenticPipelineLeastPrivilegeRole',
      IsCustom: true,
      AssignableScopes: ['/subscriptions/${AZURE_SUBSCRIPTION_ID}/resourceGroups/${RG_NAME}'],
      Actions: actions,
      NotActions: ['Microsoft.Authorization/*/Delete']
    };
  } else if (providerId === 'k8s') {
    const rules: Record<string, unknown>[] = [
      { apiGroups: [''], resources: ['secrets'], resourceNames: ['litellm-gateway-token'], verbs: ['get'] },
      { apiGroups: ['batch'], resources: ['jobs'], verbs: ['create', 'get', 'watch', 'delete'] }
    ];
    if (uniqueTools.includes('File IO Workspace Reader')) {
      rules.push({ apiGroups: [''], resources: ['configmaps'], verbs: ['get', 'list'] });
    }
    iamStatements.push(...rules);
    iamPolicy = {
      apiVersion: 'rbac.authorization.k8s.io/v1',
      kind: 'Role',
      metadata: {
        name: 'aegis-agent-orchestrator-role',
        namespace: 'agentic-prod'
      },
      rules
    };
  } else {
    if (uniqueModels.length > 0) {
      iamStatements.push({
        Sid: 'AllowScopedBedrockInference',
        Effect: 'Allow',
        Action: ['bedrock:InvokeModel', 'bedrock:Converse'],
        Resource: uniqueModels.map((m) => `arn:aws:bedrock:\${AWS::Region}::foundation-model/${m}`)
      });
    }

    iamStatements.push({
      Sid: 'AllowStepFunctionsAuditAndDLQ',
      Effect: 'Allow',
      Action: ['sqs:SendMessage', 'logs:CreateLogStream', 'logs:PutLogEvents'],
      Resource: ['${PipelineDeadLetterQueueArn}', '${PipelineLogGroupArn}']
    });

    if (uniqueTools.includes('PostgreSQL DB Sandbox')) {
      iamStatements.push({
        Sid: 'AllowReadOnlyPostgresSandbox',
        Effect: 'Allow',
        Action: ['rds-data:ExecuteStatement'],
        Resource: '${ReadOnlyLedgerClusterArn}',
        Condition: {
          Bool: { 'aws:SecureTransport': 'true' }
        }
      });
    }

    if (uniqueTools.includes('Code Interpreter Execution')) {
      iamStatements.push({
        Sid: 'AllowEphemeralFargateSandboxTasks',
        Effect: 'Allow',
        Action: ['ecs:RunTask', 'ecs:DescribeTasks', 'ecs:StopTask'],
        Resource: '${CodeInterpreterTaskDefinitionArn}'
      });
    }

    if (uniqueTools.includes('AWS DynamoDB Writer')) {
      iamStatements.push({
        Sid: 'AllowScopedDynamoDbStateWrites',
        Effect: 'Allow',
        Action: ['dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:GetItem'],
        Resource: '${PipelineStateTableArn}'
      });
    }

    if (uniqueTools.includes('File IO Workspace Reader')) {
      iamStatements.push({
        Sid: 'AllowReadOnlyWorkspaceBucket',
        Effect: 'Allow',
        Action: ['s3:GetObject'],
        Resource: '${WorkspaceArtifactsBucketArn}/*'
      });
    }

    if (hasHitlCallback || uniqueTools.includes('Slack Integration Router')) {
      iamStatements.push({
        Sid: 'AllowHITLCallbackAndNotifications',
        Effect: 'Allow',
        Action: ['sqs:SendMessage', 'states:SendTaskSuccess', 'states:SendTaskFailure', 'secretsmanager:GetSecretValue'],
        Resource: ['${HITLApprovalQueueArn}', '${SlackBotTokenSecretArn}']
      });
    }

    iamPolicy = {
      Version: '2012-10-17',
      Statement: iamStatements
    };
  }

  // 4. Portable Pipeline Manifest JSON (Export / Import compatible)
  const pipelineManifest = {
    schemaVersion: '1.1.0',
    targetCloud: provider.name,
    cloudProviderId: providerId,
    generator: 'Aegis-Lattice Multi-Cloud Backend Spec Compiler',
    exportedAt: new Date().toISOString(),
    pipelineSummary: {
      nodeCount: nodes.length,
      orchestrator: provider.orchestratorService,
      llmRuntime: provider.llmService,
      models: uniqueModels,
      tools: uniqueTools,
      hasValidationGate: hasValidationBranch,
      hasHitlSafeguard: hasHitlCallback
    },
    runtimeContracts: contracts,
    nodes
  };

  return {
    providerId,
    contracts,
    stepFunctionsAsl,
    openApiSpec,
    iamPolicy,
    pipelineManifest,
    summary: {
      totalStates: Object.keys(states).length,
      uniqueModels,
      uniqueTools,
      iamStatementCount: iamStatements.length,
      hasHitlCallback,
      hasValidationBranch
    }
  };
}
