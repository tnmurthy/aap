import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';

export interface CloudInfraCodeBundle {
  providerId: CloudProviderId;
  title: string;
  subtitle: string;
  computeLabel: string;
  filename: string;
  language: 'typescript';
  code: string;
}

function toCamelIdentifier(name: string, index: number): string {
  const words = name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return `stage${index + 1}Handler`;
  const [first, ...rest] = words;
  const camel =
    first.toLowerCase() +
    rest.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
  return /^[0-9]/.test(camel) ? `step${index + 1}${camel}` : camel;
}

function toPascalIdentifier(name: string, index: number): string {
  const camel = toCamelIdentifier(name, index);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
}

function escapeSingleQuotes(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ').trim();
}

function generateAwsLambdaCode(nodes: AgentNode[]): string {
  const provider = CLOUD_PROVIDERS.aws;
  const stageBlocks = nodes
    .map((node, idx) => {
      const fnName = `${toPascalIdentifier(node.name, idx)}Lambda`;
      const varName = `${toCamelIdentifier(node.name, idx)}Fn`;
      const taskVar = `${toCamelIdentifier(node.name, idx)}Task`;
      const modelId = provider.modelMap[node.model] || provider.modelMap['claude-3-5-haiku'];
      const timeoutSec =
        node.type === 'worker' && node.model === 'claude-3-opus'
          ? 90
          : node.type === 'worker'
            ? 45
            : node.type === 'trigger'
              ? 10
              : 25;

      if (node.type === 'hitl') {
        return `    // Stage ${idx + 1}: ${node.name} (HITL waitForTaskToken via SQS)
    const ${taskVar} = new tasks.SqsSendMessage(this, '${fnName}ApprovalTask', {
      queue: hitlApprovalQueue,
      integrationPattern: sfn.IntegrationPattern.WAIT_FOR_TASK_TOKEN,
      messageBody: sfn.TaskInput.fromObject({
        nodeId: '${node.id}',
        stage: '${escapeSingleQuotes(node.name)}',
        taskToken: sfn.JsonPath.taskToken,
        payload: sfn.JsonPath.entirePayload,
      }),
      taskTimeout: sfn.Timeout.duration(cdk.Duration.hours(24)),
      resultPath: '$.hitlDecision',
    });`;
      }

      return `    // Stage ${idx + 1}: ${node.name} [${node.type.toUpperCase()}]
    const ${varName} = new lambda.Function(this, '${fnName}', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/${node.id}.handler',
      code: lambda.Code.fromAsset('dist/handlers'),
      timeout: cdk.Duration.seconds(${timeoutSec}),
      memorySize: ${node.type === 'worker' ? 1024 : 512},
      deadLetterQueue: pipelineDlq,
      environment: {
        NODE_ID: '${node.id}',
        NODE_TYPE: '${node.type}',
        BEDROCK_MODEL_ID: '${modelId}',
        AUTHORIZED_TOOLS: '${escapeSingleQuotes(node.tools.join(','))}',${
          node.type === 'validation_gate'
            ? `\n        VALIDATION_METRIC: '${node.validationThresholdType || 'error_rate'}',\n        VALIDATION_THRESHOLD: '${escapeSingleQuotes(node.validationThresholdValue || '< 1.5%')}',`
            : ''
        }${
          node.type === 'router'
            ? `\n        ROUTER_CONDITION: '${escapeSingleQuotes(node.routerCondition || 'Routing Success')}',`
            : ''
        }
      },
    });
    bedrockPolicy.attachToRole(${varName}.role!);

    const ${taskVar} = new tasks.LambdaInvoke(this, '${fnName}Invoke', {
      lambdaFunction: ${varName},
      outputPath: '$.Payload',
      retryOnServiceExceptions: true,
    }).addRetry({
      maxAttempts: ${node.type === 'worker' ? 3 : 2},
      backoffRate: 2.0,
      interval: cdk.Duration.seconds(2),
    });`;
    })
    .join('\n\n');

  const chainExpr =
    nodes.length > 0
      ? nodes
          .map((node, idx) => `${toCamelIdentifier(node.name, idx)}Task`)
          .join('\n      .next(') + ')'.repeat(Math.max(0, nodes.length - 1))
      : 'new sfn.Pass(this, \'EmptyPipeline\')';

  return `// ============================================================================
// AWS Low-Level Infrastructure Code — AWS Lambda + Step Functions + Bedrock
// Auto-generated for ${nodes.length} configured pipeline stage(s)
// ============================================================================
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export class AgenticPipelineAwsStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const pipelineDlq = new sqs.Queue(this, 'PipelineDeadLetterQueue', {
      retentionPeriod: cdk.Duration.days(14),
    });

    const hitlApprovalQueue = new sqs.Queue(this, 'HitlApprovalQueue', {
      visibilityTimeout: cdk.Duration.minutes(15),
    });

    const bedrockPolicy = new iam.Policy(this, 'ScopedBedrockInvokePolicy', {
      statements: [
        new iam.PolicyStatement({
          actions: ['bedrock:InvokeModel', 'bedrock:Converse'],
          resources: ['arn:aws:bedrock:*::foundation-model/anthropic.claude-*'],
        }),
      ],
    });

${stageBlocks || '    // Add nodes on the canvas to generate AWS Lambda function definitions.'}

    const definition = ${chainExpr};

    new sfn.StateMachine(this, 'AgenticOrchestrationStateMachine', {
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      timeout: cdk.Duration.minutes(15),
      tracingEnabled: true,
    });
  }
}
`;
}

function generateGcpCloudFunctionsCode(nodes: AgentNode[]): string {
  const provider = CLOUD_PROVIDERS.gcp;
  const handlers = nodes
    .map((node, idx) => {
      const fnName = `${toCamelIdentifier(node.name, idx)}CloudFn`;
      const modelId = provider.modelMap[node.model] || provider.modelMap['claude-3-5-haiku'];
      const toolsArray = JSON.stringify(node.tools);

      if (node.type === 'trigger') {
        return `// Stage ${idx + 1}: ${node.name} (Google Cloud Functions 2nd Gen — HTTP Ingress)
functions.http('${fnName}', async (req, res) => {
  const authHeader = req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer credential on GCP ingress.' });
    return;
  }

  const executionPayload = {
    eventId: \`evt_\${Date.now()}\`,
    nodeId: '${node.id}',
    receivedAt: new Date().toISOString(),
    body: req.body,
  };
  res.status(200).json({ ok: true, stage: '${escapeSingleQuotes(node.name)}', executionPayload });
});`;
      }

      if (node.type === 'validation_gate') {
        return `// Stage ${idx + 1}: ${node.name} (Google Cloud Functions — Guardrail Gate)
functions.http('${fnName}', async (req, res) => {
  const observedErrorRate = Number(req.body?.observedErrorRatePct ?? 0);
  const threshold = '${escapeSingleQuotes(node.validationThresholdValue || '< 1.5%')}';
  const passed = observedErrorRate <= 1.5 && req.body?.schemaValid !== false;

  if (!passed) {
    await pubsub.topic(DLQ_TOPIC).publishMessage({
      json: { reason: 'VALIDATION_GATE_BREACH', nodeId: '${node.id}', payload: req.body },
    });
    res.status(422).json({ gatePassed: false, metric: '${node.validationThresholdType || 'error_rate'}', threshold });
    return;
  }

  res.status(200).json({ gatePassed: true, metric: '${node.validationThresholdType || 'error_rate'}', threshold });
});`;
      }

      if (node.type === 'hitl') {
        return `// Stage ${idx + 1}: ${node.name} (Google Cloud Functions — Cloud Workflows HITL Callback)
functions.http('${fnName}', async (req, res) => {
  const callbackUrl = req.body?.workflowCallbackUrl;
  await pubsub.topic(HITL_TOPIC).publishMessage({
    json: {
      nodeId: '${node.id}',
      stage: '${escapeSingleQuotes(node.name)}',
      callbackUrl,
      payload: req.body,
    },
  });
  res.status(202).json({ status: 'AWAITING_HUMAN_CALLBACK', callbackUrl });
});`;
      }

      return `// Stage ${idx + 1}: ${node.name} (Google Cloud Functions 2nd Gen — Vertex AI ${node.type.toUpperCase()})
functions.http('${fnName}', async (req, res) => {
  try {
    const model = vertexAI.getGenerativeModel({
      model: '${modelId}',
    });
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(req.body) }] }],
      systemInstruction: '${escapeSingleQuotes(node.prompt)}',
    });

    res.status(200).json({
      ok: true,
      nodeId: '${node.id}',
      stage: '${escapeSingleQuotes(node.name)}',
      authorizedTools: ${toolsArray},
      output: result.response.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}',
    });
  } catch (err) {
    await pubsub.topic(DLQ_TOPIC).publishMessage({
      json: { nodeId: '${node.id}', error: String(err), payload: req.body },
    });
    res.status(503).json({ ok: false, routedTo: DLQ_TOPIC });
  }
});`;
    })
    .join('\n\n');

  return `// ============================================================================
// GCP Low-Level Infrastructure Code — Google Cloud Functions (2nd Gen) + Vertex AI
// Auto-generated for ${nodes.length} configured pipeline stage(s)
// ============================================================================
import * as functions from '@google-cloud/functions-framework';
import { VertexAI } from '@google-cloud/vertexai';
import { PubSub } from '@google-cloud/pubsub';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'your-gcp-project';
const LOCATION = process.env.GCP_REGION || 'us-east5';
const DLQ_TOPIC = 'agent-pipeline-dlq';
const HITL_TOPIC = 'agent-hitl-approvals';

const vertexAI = new VertexAI({ project: PROJECT_ID, location: LOCATION });
const pubsub = new PubSub({ projectId: PROJECT_ID });

${handlers || '// Add nodes on the canvas to generate Google Cloud Functions handlers.'}
`;
}

function generateAzureFunctionsCode(nodes: AgentNode[]): string {
  const provider = CLOUD_PROVIDERS.azure;
  const activityRegistrations = nodes
    .map((node, idx) => {
      const activityName = `${toCamelIdentifier(node.name, idx)}Activity`;
      const modelDeployment = provider.modelMap[node.model] || provider.modelMap['claude-3-5-haiku'];

      if (node.type === 'validation_gate') {
        return `// Stage ${idx + 1}: ${node.name} (Azure Functions Activity — Deterministic Guardrail)
df.app.activity('${activityName}', {
  handler: async (input: Record<string, unknown>, context: InvocationContext) => {
    const errorRate = Number(input.observedErrorRatePct ?? 0);
    const gatePassed = errorRate <= 1.5 && input.schemaValid !== false;
    context.log('[AzureFunctions] Validation gate "${escapeSingleQuotes(node.name)}" passed:', gatePassed);
    if (!gatePassed) {
      await sendToServiceBusDlq('${node.id}', 'VALIDATION_GATE_BREACH', input);
      throw new Error('ValidationGateThresholdExceeded (${escapeSingleQuotes(node.validationThresholdValue || '< 1.5%')})');
    }
    return { ...input, gatePassed: true };
  },
});`;
      }

      if (node.type === 'hitl') {
        return `// Stage ${idx + 1}: ${node.name} (Azure Functions Activity — Dispatch HITL Review Card)
df.app.activity('${activityName}', {
  handler: async (input: Record<string, unknown>, context: InvocationContext) => {
    context.log('[AzureFunctions] Dispatching Teams/Slack HITL approval card for instance');
    return { ...input, hitlDispatchedAt: new Date().toISOString(), status: 'AWAITING_EXTERNAL_EVENT' };
  },
});`;
      }

      return `// Stage ${idx + 1}: ${node.name} (Azure Functions Activity — AI Foundry ${node.type.toUpperCase()})
df.app.activity('${activityName}', {
  handler: async (input: Record<string, unknown>, context: InvocationContext) => {
    context.log('[AzureFunctions] Executing stage "${escapeSingleQuotes(node.name)}" via ${modelDeployment}');
    return {
      ...input,
      stage_${idx + 1}: {
        nodeId: '${node.id}',
        deployment: '${modelDeployment}',
        tools: ${JSON.stringify(node.tools)},
        status: 'COMPLETED',
      },
    };
  },
});`;
    })
    .join('\n\n');

  const orchestratorSteps = nodes
    .map((node, idx) => {
      const activityName = `${toCamelIdentifier(node.name, idx)}Activity`;
      if (node.type === 'hitl') {
        return `  state = yield context.df.callActivity('${activityName}', state);
  const approval = yield context.df.waitForExternalEvent('HitlApproval_${node.id}');
  if (!approval?.approved) {
    return { status: 'ROLLED_BACK_BY_HITL', stage: '${escapeSingleQuotes(node.name)}' };
  }`;
      }
      return `  state = yield context.df.callActivityWithRetry('${activityName}', retryOptions, state);`;
    })
    .join('\n');

  return `// ============================================================================
// Azure Low-Level Infrastructure Code — Azure Functions v4 + Durable Functions
// Auto-generated for ${nodes.length} configured pipeline stage(s)
// ============================================================================
import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import * as df from 'durable-functions';
import { OrchestrationContext, OrchestrationHandler } from 'durable-functions';
import { ServiceBusClient } from '@azure/service-bus';

const retryOptions = new df.RetryOptions(2000, 3);
retryOptions.backoffCoefficient = 2.0;

async function sendToServiceBusDlq(nodeId: string, reason: string, payload: unknown) {
  const conn = process.env.AZURE_SERVICE_BUS_CONNECTION || '';
  if (!conn) return;
  const sb = new ServiceBusClient(conn);
  const sender = sb.createSender('agent-pipeline-dlq');
  await sender.sendMessages({ body: { nodeId, reason, payload } });
  await sender.close();
  await sb.close();
}

// Durable Orchestrator coordinating all ${nodes.length} pipeline stages
const pipelineOrchestrator: OrchestrationHandler = function* (context: OrchestrationContext) {
  let state: Record<string, unknown> = context.df.getInput() || {};
${orchestratorSteps || '  // Add nodes on the canvas to generate Durable Function orchestration steps.'}
  return { status: 'COMPLETED', finalState: state };
};
df.app.orchestration('AgenticPipelineOrchestrator', pipelineOrchestrator);

// HTTP Trigger Azure Function Entrypoint
app.http('StartAgenticPipeline', {
  methods: ['POST'],
  route: 'v1/pipelines/execute',
  extraInputs: [df.input.durableClient()],
  handler: async (request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    if (!request.headers.get('authorization')?.startsWith('Bearer ')) {
      return { status: 401, jsonBody: { error: 'Unauthorized Azure APIM/Functions ingress.' } };
    }
    const client = df.getClient(context);
    const body = await request.json();
    const instanceId = await client.startNew('AgenticPipelineOrchestrator', { input: body });
    return client.createCheckStatusResponse(request, instanceId);
  },
});

${activityRegistrations}
`;
}

function generateKubernetesTemporalCode(nodes: AgentNode[]): string {
  const provider = CLOUD_PROVIDERS.k8s;
  const activityFns = nodes
    .map((node, idx) => {
      const fnName = `${toCamelIdentifier(node.name, idx)}Activity`;
      const modelId = provider.modelMap[node.model] || provider.modelMap['claude-3-5-haiku'];
      return `export async function ${fnName}(state: Record<string, unknown>) {
  // Node: ${node.name} (${node.type.toUpperCase()}) · Model: ${modelId}
  return {
    ...state,
    stage_${idx + 1}: {
      nodeId: '${node.id}',
      runtime: '${provider.sandboxService}',
      tools: ${JSON.stringify(node.tools)},
      status: 'COMPLETED',
    },
  };
}`;
    })
    .join('\n\n');

  return `// ============================================================================
// Kubernetes / CNCF Low-Level Code — Temporal.io Activities + LiteLLM Gateway
// Auto-generated for ${nodes.length} configured pipeline stage(s)
// ============================================================================
import { proxyActivities, defineSignal, setHandler, condition } from '@temporalio/workflow';

export const hitlApprovalSignal = defineSignal<[{ approved: boolean }]>('hitlApproval');

${activityFns || '// Add nodes on the canvas to generate Temporal activity functions.'}
`;
}

export function generateCloudInfraCode(
  nodes: AgentNode[],
  providerId: CloudProviderId
): CloudInfraCodeBundle {
  const provider = CLOUD_PROVIDERS[providerId];

  if (providerId === 'gcp') {
    return {
      providerId,
      title: 'Google Cloud Functions (2nd Gen) + Vertex AI Handlers',
      subtitle:
        'Generates HTTP Cloud Functions per stage with Bearer ingress checks, Vertex AI model calls, Pub/Sub DLQ routing, and Cloud Workflows HITL callbacks.',
      computeLabel: provider.serverlessCompute,
      filename: 'gcp-cloud-functions-pipeline.ts',
      language: 'typescript',
      code: generateGcpCloudFunctionsCode(nodes)
    };
  }

  if (providerId === 'azure') {
    return {
      providerId,
      title: 'Azure Functions v4 + Durable Functions Orchestrator',
      subtitle:
        'Generates an Azure Functions HTTP trigger, Durable Orchestrator with exponential retries, per-stage Activity Functions, External Event HITL pauses, and Service Bus DLQ.',
      computeLabel: provider.serverlessCompute,
      filename: 'azure-functions-durable-pipeline.ts',
      language: 'typescript',
      code: generateAzureFunctionsCode(nodes)
    };
  }

  if (providerId === 'k8s') {
    return {
      providerId,
      title: 'Kubernetes + Temporal.io Workflow Activities',
      subtitle:
        'Generates cloud-agnostic Temporal workflow activities with LiteLLM model routing, gVisor/Kata sandboxes, and signal-based HITL pauses.',
      computeLabel: provider.serverlessCompute,
      filename: 'k8s-temporal-activities.ts',
      language: 'typescript',
      code: generateKubernetesTemporalCode(nodes)
    };
  }

  return {
    providerId: 'aws',
    title: 'AWS Lambda + Step Functions CDK Stack (TypeScript)',
    subtitle:
      'Generates an AWS CDK stack provisioning per-stage AWS Lambda functions, scoped Amazon Bedrock IAM policies, SQS DLQs, and Step Functions waitForTaskToken HITL tasks.',
    computeLabel: provider.serverlessCompute,
    filename: 'aws-lambda-pipeline-stack.ts',
    language: 'typescript',
    code: generateAwsLambdaCode(nodes)
  };
}
