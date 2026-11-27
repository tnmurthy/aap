import { AgentNode } from '../types';

export type CloudProviderId = 'aws' | 'gcp' | 'azure' | 'k8s';

export interface CloudProviderProfile {
  id: CloudProviderId;
  name: string;
  shortName: string;
  tagline: string;
  serverlessCompute: string;
  ingressService: string;
  orchestratorService: string;
  orchestratorSpecLabel: string;
  orchestratorFilename: string;
  llmService: string;
  sandboxService: string;
  postgresService: string;
  nosqlService: string;
  storageService: string;
  queueDlqService: string;
  hitlCallbackMechanism: string;
  iamServiceLabel: string;
  iamFilename: string;
  modelMap: Record<AgentNode['model'], string>;
}

export const CLOUD_PROVIDERS: Record<CloudProviderId, CloudProviderProfile> = {
  aws: {
    id: 'aws',
    name: 'Amazon Web Services',
    shortName: 'AWS',
    tagline: 'Lambda + Bedrock + Step Functions',
    serverlessCompute: 'AWS Lambda',
    ingressService: 'Amazon API Gateway + AWS Lambda Authorizer',
    orchestratorService: 'AWS Step Functions',
    orchestratorSpecLabel: 'AWS Step Functions (ASL)',
    orchestratorFilename: 'aws-step-functions-asl.json',
    llmService: 'Amazon Bedrock',
    sandboxService: 'AWS ECS Fargate (Firecracker microVM)',
    postgresService: 'Amazon Aurora PostgreSQL (Read-Only)',
    nosqlService: 'Amazon DynamoDB',
    storageService: 'Amazon S3',
    queueDlqService: 'Amazon SQS + DLQ',
    hitlCallbackMechanism: 'Step Functions waitForTaskToken (SQS + Slack)',
    iamServiceLabel: 'AWS IAM Least-Privilege',
    iamFilename: 'aws-iam-least-privilege.json',
    modelMap: {
      'claude-3-5-sonnet': 'anthropic.claude-3-5-sonnet-20241022-v2:0',
      'claude-3-5-haiku': 'anthropic.claude-3-5-haiku-20241022-v1:0',
      'claude-3-opus': 'anthropic.claude-3-opus-20240229-v1:0',
      custom: 'aws.bedrock.custom-prompt-cached-gate'
    }
  },
  gcp: {
    id: 'gcp',
    name: 'Google Cloud Platform',
    shortName: 'GCP',
    tagline: 'Cloud Functions + Vertex AI + Cloud Workflows',
    serverlessCompute: 'Google Cloud Functions (2nd Gen)',
    ingressService: 'GCP API Gateway + Cloud Functions Ingress',
    orchestratorService: 'Google Cloud Workflows',
    orchestratorSpecLabel: 'GCP Cloud Workflows Spec',
    orchestratorFilename: 'gcp-cloud-workflows.json',
    llmService: 'Vertex AI Model Garden',
    sandboxService: 'Cloud Run Jobs (gVisor Sandbox)',
    postgresService: 'Cloud SQL for PostgreSQL (Read Replica)',
    nosqlService: 'Cloud Firestore',
    storageService: 'Cloud Storage (GCS)',
    queueDlqService: 'Cloud Pub/Sub + Dead-Letter Topic',
    hitlCallbackMechanism: 'Cloud Workflows Callback URL (Pub/Sub + Slack)',
    iamServiceLabel: 'GCP IAM Role Bindings',
    iamFilename: 'gcp-iam-bindings.json',
    modelMap: {
      'claude-3-5-sonnet': 'projects/${PROJECT_ID}/locations/us-east5/publishers/anthropic/models/claude-3-5-sonnet-v2@20241022',
      'claude-3-5-haiku': 'projects/${PROJECT_ID}/locations/us-east5/publishers/anthropic/models/claude-3-5-haiku@20241022',
      'claude-3-opus': 'projects/${PROJECT_ID}/locations/us-east5/publishers/anthropic/models/claude-3-opus@20240229',
      custom: 'projects/${PROJECT_ID}/locations/global/publishers/google/models/gemini-4-hydrogen'
    }
  },
  azure: {
    id: 'azure',
    name: 'Microsoft Azure',
    shortName: 'Azure',
    tagline: 'Azure Functions + AI Foundry + Durable Functions',
    serverlessCompute: 'Azure Functions (v4)',
    ingressService: 'Azure API Management (APIM) + Azure Functions',
    orchestratorService: 'Azure Durable Functions',
    orchestratorSpecLabel: 'Azure Durable Orchestration',
    orchestratorFilename: 'azure-durable-workflow.json',
    llmService: 'Azure AI Foundry',
    sandboxService: 'Azure Container Apps Dynamic Sessions',
    postgresService: 'Azure Database for PostgreSQL Flexible Server',
    nosqlService: 'Azure Cosmos DB',
    storageService: 'Azure Blob Storage',
    queueDlqService: 'Azure Service Bus + Dead-Letter Subqueue',
    hitlCallbackMechanism: 'Durable Functions WaitForExternalEvent (Teams/Slack)',
    iamServiceLabel: 'Azure RBAC Role Spec',
    iamFilename: 'azure-rbac-policy.json',
    modelMap: {
      'claude-3-5-sonnet': 'azure-ai-foundry/claude-3-5-sonnet-v2',
      'claude-3-5-haiku': 'azure-ai-foundry/claude-3-5-haiku',
      'claude-3-opus': 'azure-ai-foundry/claude-3-opus',
      custom: 'azure-ai-foundry/custom-guardrail-router'
    }
  },
  k8s: {
    id: 'k8s',
    name: 'Cloud-Agnostic (Kubernetes)',
    shortName: 'K8s / CNCF',
    tagline: 'Temporal Workers + LiteLLM + Kata/gVisor Pods',
    serverlessCompute: 'Kubernetes / Temporal Workers',
    ingressService: 'Envoy Gateway + OIDC JWT Authorizer',
    orchestratorService: 'Temporal.io Workflow Engine',
    orchestratorSpecLabel: 'Temporal Workflow Manifest',
    orchestratorFilename: 'k8s-temporal-workflow.json',
    llmService: 'LiteLLM Gateway / Self-Hosted vLLM',
    sandboxService: 'Kubernetes Ephemeral Pods (Kata / gVisor)',
    postgresService: 'PostgreSQL Read-Only Replica (PgBouncer)',
    nosqlService: 'Cassandra / Redis Enterprise State Store',
    storageService: 'MinIO S3-Compatible Object Storage',
    queueDlqService: 'Apache Kafka DLQ Topic',
    hitlCallbackMechanism: 'Temporal Workflow Signal (Slack Webhook)',
    iamServiceLabel: 'K8s RBAC + SPIFFE Policy',
    iamFilename: 'k8s-rbac-policy.json',
    modelMap: {
      'claude-3-5-sonnet': 'litellm/claude-3-5-sonnet-latest',
      'claude-3-5-haiku': 'litellm/claude-3-5-haiku-latest',
      'claude-3-opus': 'litellm/claude-3-opus-latest',
      custom: 'vllm/internal-policy-classifier-v1'
    }
  }
};

export const CLOUD_PROVIDER_LIST: CloudProviderProfile[] = [
  CLOUD_PROVIDERS.aws,
  CLOUD_PROVIDERS.gcp,
  CLOUD_PROVIDERS.azure,
  CLOUD_PROVIDERS.k8s
];
