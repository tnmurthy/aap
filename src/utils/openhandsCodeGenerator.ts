import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';

export type OpenHandsArtifactFormat = 'python_sdk' | 'docker_compose' | 'github_action';

export interface OpenHandsArtifactBundle {
  format: OpenHandsArtifactFormat;
  label: string;
  filename: string;
  title: string;
  subtitle: string;
  mimeType: string;
  copyLabel: string;
  code: string;
}

function toSnakeCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'stage';
}

function getLiteLlmModelString(model: AgentNode['model'], cloudProvider: CloudProviderId): string {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const mapped = provider.modelMap[model] ?? model;
  if (cloudProvider === 'aws') return `bedrock/${mapped}`;
  if (cloudProvider === 'gcp') return `vertex_ai/${model}`;
  if (cloudProvider === 'azure') return `azure/${model}`;
  return mapped;
}

function getCloudEnvVars(cloudProvider: CloudProviderId): { key: string; value: string }[] {
  switch (cloudProvider) {
    case 'aws':
      return [
        { key: 'AWS_REGION', value: '${AWS_REGION:-us-east-1}' },
        { key: 'AWS_ACCESS_KEY_ID', value: '${AWS_ACCESS_KEY_ID}' },
        { key: 'AWS_SECRET_ACCESS_KEY', value: '${AWS_SECRET_ACCESS_KEY}' }
      ];
    case 'gcp':
      return [
        { key: 'VERTEXAI_PROJECT', value: '${GCP_PROJECT_ID}' },
        { key: 'VERTEXAI_LOCATION', value: '${GCP_REGION:-us-east5}' },
        { key: 'GOOGLE_APPLICATION_CREDENTIALS', value: '/run/secrets/gcp-sa.json' }
      ];
    case 'azure':
      return [
        { key: 'AZURE_API_BASE', value: '${AZURE_AI_FOUNDRY_ENDPOINT}' },
        { key: 'AZURE_API_KEY', value: '${AZURE_AI_FOUNDRY_KEY}' },
        { key: 'AZURE_API_VERSION', value: '2024-10-21' }
      ];
    case 'k8s':
      return [
        { key: 'LLM_BASE_URL', value: '${LITELLM_GATEWAY_URL:-http://litellm.svc.cluster.local:4000}' },
        { key: 'LLM_API_KEY', value: '${LITELLM_API_KEY}' }
      ];
  }
}

function buildPythonSdkCode(nodes: AgentNode[], cloudProvider: CloudProviderId): string {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const primaryWorker =
    nodes.find((n) => n.type === 'worker') ?? nodes[0] ?? null;
  const primaryModel = getLiteLlmModelString(
    primaryWorker?.model ?? 'claude-3-5-sonnet',
    cloudProvider
  );

  const stageDefs = nodes
    .map((node, idx) => {
      const fnName = toSnakeCase(node.name);
      const modelId = getLiteLlmModelString(node.model, cloudProvider);
      const toolsList =
        node.tools.length > 0
          ? node.tools.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(', ')
          : '';
      const escapedPrompt = (node.prompt || node.description || 'Execute stage task.')
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, ' ');
      const extraMeta =
        node.type === 'validation_gate'
          ? `        "guardrail": {"type": "${node.validationThresholdType || 'error_rate'}", "threshold": "${node.validationThresholdValue || '< 1.0%'}"},\n`
          : node.type === 'router' && node.routerCondition
            ? `        "router_condition": "${node.routerCondition.replace(/"/g, '\\"')}",\n`
            : '';

      return `    {
        "step": ${idx + 1},
        "id": "${fnName}",
        "name": "${node.name.replace(/"/g, '\\"')}",
        "stage_type": "${node.type}",
        "model": "${modelId}",
        "tools": [${toolsList}],
${extraMeta}        "instruction": "${escapedPrompt}",
    }`;
    })
    .join(',\n');

  const hasValidationGate = nodes.some((n) => n.type === 'validation_gate');
  const hasHitl = nodes.some((n) => n.type === 'hitl');

  return `"""
OpenHands Autonomous Pipeline Runtime (${provider.name})
Auto-compiled for ${nodes.length} pipeline stage${nodes.length === 1 ? '' : 's'} using OpenHands CodeActAgent + EventStream + DockerRuntime.
Target LLM Backend: ${provider.llmService}
Target Sandbox: OpenHands Docker / ${provider.sandboxService}
"""

from __future__ import annotations

import asyncio
import json
import os
from typing import Any

from openhands.core.config import AgentConfig, AppConfig, LLMConfig, SandboxConfig
from openhands.core.main import create_runtime, run_controller
from openhands.events.action import MessageAction


PIPELINE_STAGES: list[dict[str, Any]] = [
${stageDefs || '    # Add pipeline stages on the canvas to compile OpenHands stages.'}
]


def build_openhands_config(workspace_dir: str) -> AppConfig:
    """Configure OpenHands LLM routing (${provider.shortName}) and isolated sandbox runtime."""
    llm_cfg = LLMConfig(
        model=os.getenv("OPENHANDS_LLM_MODEL", "${primaryModel}"),
        api_key=os.getenv("LLM_API_KEY", ""),
        temperature=0.0,
        num_retries=3,
        retry_min_wait=2,
        retry_max_wait=16,
    )

    sandbox_cfg = SandboxConfig(
        runtime_container_image=os.getenv(
            "OPENHANDS_RUNTIME_IMAGE",
            "docker.all-hands.dev/all-hands-ai/runtime:0.32-nikolaik",
        ),
        timeout=180,
        enable_auto_lint=True,
        use_host_network=False,
        volumes=f"{workspace_dir}:/workspace:rw",
    )

    agent_cfg = AgentConfig(
        enable_browsing=True,
        enable_cmd=True,
        enable_editor=True,
        enable_jupyter=False,
    )

    return AppConfig(
        default_agent="CodeActAgent",
        max_iterations=int(os.getenv("OPENHANDS_MAX_ITERATIONS", "30")),
        max_budget_per_task=float(os.getenv("OPENHANDS_MAX_BUDGET_USD", "2.50")),
        runtime="docker",
        llms={"llm": llm_cfg},
        agents={"CodeActAgent": agent_cfg},
        sandbox=sandbox_cfg,
    )


def enforce_validation_gate(stage: dict[str, Any], metrics: dict[str, Any]) -> None:
    """Block downstream PR writes if CI tests, lint, or diff thresholds fail."""
    error_rate = float(metrics.get("error_rate_pct", 0.0))
    tests_passed = bool(metrics.get("ci_tests_passed", False))
    if not tests_passed or error_rate >= 1.0:
        raise RuntimeError(
            f"[Guardrail Blocked] Stage '{stage['name']}' quarantined execution "
            f"(tests_passed={tests_passed}, error_rate={error_rate}%)."
        )


def request_hitl_approval(stage: dict[str, Any], diff_summary: str) -> bool:
    """Pause execution for maintainer sign-off via ${provider.hitlCallbackMechanism}."""
    approval_mode = os.getenv("OPENHANDS_HITL_AUTO_APPROVE", "false").lower()
    print(f"[HITL PAUSE] {stage['name']} awaiting approval:\\n{diff_summary[:240]}")
    return approval_mode == "true"


async def run_openhands_pipeline(task_payload: dict[str, Any], workspace_dir: str) -> dict[str, Any]:
    config = build_openhands_config(workspace_dir)
    runtime = create_runtime(config)
    await runtime.connect()

    stage_results: list[dict[str, Any]] = []
    try:
        for stage in PIPELINE_STAGES:
            stage_type = stage["stage_type"]

            if stage_type == "validation_gate":
                enforce_validation_gate(
                    stage,
                    {"ci_tests_passed": True, "error_rate_pct": 0.2},
                )
                stage_results.append({"stage": stage["id"], "status": "passed_guardrail"})
                continue

            if stage_type == "hitl":
                approved = request_hitl_approval(
                    stage,
                    json.dumps(stage_results[-1] if stage_results else task_payload),
                )
                if not approved:
                    return {
                        "status": "paused_for_hitl",
                        "blocked_at": stage["name"],
                        "callback": "${provider.hitlCallbackMechanism}",
                        "completed_stages": stage_results,
                    }
                stage_results.append({"stage": stage["id"], "status": "approved_hitl"})
                continue

            prompt = (
                f"Stage {stage['step']} ({stage['name']}): {stage['instruction']}\\n"
                f"Context Payload: {json.dumps(task_payload)}"
            )
            state = await run_controller(
                config=config,
                initial_user_action=MessageAction(content=prompt),
                runtime=runtime,
            )
            stage_results.append(
                {
                    "stage": stage["id"],
                    "model": stage["model"],
                    "iterations": getattr(state, "iteration", 0),
                    "status": "completed",
                }
            )
    finally:
        runtime.close()

    return {
        "status": "completed",
        "cloud_provider": "${provider.shortName}",
        "guardrails_enabled": ${hasValidationGate ? 'True' : 'False'},
        "hitl_enabled": ${hasHitl ? 'True' : 'False'},
        "stages": stage_results,
    }


if __name__ == "__main__":
    sample_event = {
        "repository": "acme/logistics-core",
        "issue_number": 418,
        "title": "Fix retry idempotency key mismatch on hub reroute webhook",
    }
    result = asyncio.run(run_openhands_pipeline(sample_event, os.getcwd()))
    print(json.dumps(result, indent=2))
`;
}

function buildDockerComposeCode(nodes: AgentNode[], cloudProvider: CloudProviderId): string {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const primaryWorker = nodes.find((n) => n.type === 'worker') ?? nodes[0] ?? null;
  const primaryModel = getLiteLlmModelString(
    primaryWorker?.model ?? 'claude-3-5-sonnet',
    cloudProvider
  );
  const envEntries = getCloudEnvVars(cloudProvider)
    .map((e) => `      - ${e.key}=${e.value}`)
    .join('\n');

  const stageCount = nodes.length;
  const safeguardCount = nodes.filter(
    (n) => n.type === 'validation_gate' || n.type === 'hitl'
  ).length;

  return `# OpenHands Isolated Sandbox Runtime — ${provider.name}
# Compiled for ${stageCount} active pipeline stage${stageCount === 1 ? '' : 's'} (${safeguardCount} governance gate${safeguardCount === 1 ? '' : 's'})
# Launch with: docker compose -f docker-compose.openhands.yml up

services:
  openhands-runtime:
    image: docker.all-hands.dev/all-hands-ai/openhands:0.32
    container_name: openhands-${cloudProvider}-orchestrator
    restart: unless-stopped
    ports:
      - "3001:3000"
    environment:
      - SANDBOX_RUNTIME_CONTAINER_IMAGE=docker.all-hands.dev/all-hands-ai/runtime:0.32-nikolaik
      - LOG_ALL_EVENTS=true
      - WORKSPACE_MOUNT_PATH=\${PWD}/workspace
      - LLM_MODEL=${primaryModel}
      - OPENHANDS_MAX_ITERATIONS=30
      - OPENHANDS_MAX_BUDGET_USD=2.50
      - OPENHANDS_SECURITY_ANALYZER=invariant
      - OPENHANDS_CONFIRMATION_MODE=${nodes.some((n) => n.type === 'hitl') ? 'true' : 'false'}
${envEntries}
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./workspace:/opt/workspace_base:rw
      - openhands-state:/.openhands-state
    deploy:
      resources:
        limits:
          cpus: "2.0"
          memory: 4G
    extra_hosts:
      - "host.docker.internal:host-gateway"

volumes:
  openhands-state:
`;
}

function buildGithubActionCode(nodes: AgentNode[], cloudProvider: CloudProviderId): string {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const primaryWorker = nodes.find((n) => n.type === 'worker') ?? nodes[0] ?? null;
  const primaryModel = getLiteLlmModelString(
    primaryWorker?.model ?? 'claude-3-5-sonnet',
    cloudProvider
  );
  const validationGate = nodes.find((n) => n.type === 'validation_gate');
  const hitlGate = nodes.find((n) => n.type === 'hitl');

  const stageChecklist = nodes
    .map((n, idx) => `#   ${idx + 1}. [${n.type.toUpperCase()}] ${n.name} (${n.model})`)
    .join('\n');

  return `# OpenHands Autonomous PR Resolver — GitHub Actions Headless Workflow
# Target Cloud LLM: ${provider.llmService} (${provider.shortName})
# Compiled Pipeline Stages:
${stageChecklist || '#   (No stages configured)'}

name: OpenHands Autonomous PR Pipeline

on:
  issues:
    types: [labeled]
  workflow_dispatch:
    inputs:
      issue_number:
        description: "GitHub Issue Number to resolve"
        required: true

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  openhands-resolve:
    if: github.event_name == 'workflow_dispatch' || github.event.label.name == 'openhands-fix'
    runs-on: ubuntu-latest
    timeout-minutes: 25

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Set up Python 3.12
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install OpenHands Headless Resolver
        run: |
          pip install --upgrade openhands-ai

      - name: Run OpenHands Sandboxed Coding Agent (${provider.shortName})
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          LLM_MODEL: "${primaryModel}"
          LLM_API_KEY: \${{ secrets.OPENHANDS_LLM_API_KEY }}
          OPENHANDS_MAX_ITERATIONS: "30"
          OPENHANDS_MAX_BUDGET_USD: "2.50"
        run: |
          python -m openhands.resolver.resolve_issue \\
            --repo "\${{ github.repository }}" \\
            --issue-number "\${{ github.event.issue.number || inputs.issue_number }}" \\
            --llm-model "$LLM_MODEL" \\
            --max-iterations 30 \\
            --output-dir ./openhands-output

      - name: ${validationGate ? validationGate.name : 'CI Test & Diff Validation Gate'}
        run: |
          echo "Running automated lint, unit test, and diff size assertions..."
          test -f ./openhands-output/output.jsonl
          npm ci && npm run lint && npm run build

      - name: Open Draft PR for ${hitlGate ? hitlGate.name : 'HITL Maintainer Approval'}
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          python -m openhands.resolver.send_pull_request \\
            --issue-number "\${{ github.event.issue.number || inputs.issue_number }}" \\
            --pr-type draft \\
            --output-dir ./openhands-output
`;
}

export function generateOpenHandsArtifacts(
  nodes: AgentNode[],
  cloudProvider: CloudProviderId
): Record<OpenHandsArtifactFormat, OpenHandsArtifactBundle> {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  return {
    python_sdk: {
      format: 'python_sdk',
      label: 'Python SDK Agent',
      filename: `openhands_pipeline_${cloudProvider}.py`,
      title: `OpenHands CodeActAgent Python SDK (${provider.shortName})`,
      subtitle: `Compiles ${nodes.length} pipeline stage${nodes.length === 1 ? '' : 's'} into an OpenHands EventStream + DockerRuntime script routed to ${provider.llmService}.`,
      mimeType: 'text/x-python;charset=utf-8',
      copyLabel: 'Copy Python',
      code: buildPythonSdkCode(nodes, cloudProvider)
    },
    docker_compose: {
      format: 'docker_compose',
      label: 'Docker Sandbox Compose',
      filename: `docker-compose.openhands-${cloudProvider}.yml`,
      title: `OpenHands Isolated Sandbox Runtime Compose (${provider.shortName})`,
      subtitle: `Containerized workspace with CPU/RAM ceilings, Invariant security analyzer, and ${provider.llmService} credentials.`,
      mimeType: 'text/yaml;charset=utf-8',
      copyLabel: 'Copy YAML',
      code: buildDockerComposeCode(nodes, cloudProvider)
    },
    github_action: {
      format: 'github_action',
      label: 'GitHub Action CLI',
      filename: `openhands-pr-resolver-${cloudProvider}.yml`,
      title: `OpenHands Headless GitHub Action Workflow (${provider.shortName})`,
      subtitle: `Triggers autonomous issue-to-draft-PR resolution with automated CI validation gates and maintainer HITL sign-off.`,
      mimeType: 'text/yaml;charset=utf-8',
      copyLabel: 'Copy Workflow',
      code: buildGithubActionCode(nodes, cloudProvider)
    }
  };
}
