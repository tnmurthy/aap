import mermaid from 'mermaid';
import { AgentNode, NodeType } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from './cloudProviders';
import { getEffectivePriority } from './workflowValidator';

export type FlowchartDirection = 'LR' | 'TD';

export interface PipelineMermaidOptions {
  direction: FlowchartDirection;
  includeModels: boolean;
  includeTools: boolean;
  includeGuardrailBranches: boolean;
  includeCloudContext: boolean;
}

const NODE_TYPE_SHORT: Record<NodeType, string> = {
  trigger: 'Trigger',
  router: 'Router',
  worker: 'Worker',
  validation_gate: 'Validation Gate',
  hitl: 'HITL Approval',
  synthesizer: 'Synthesizer',
  output: 'Output'
};

const MODEL_SHORT: Record<AgentNode['model'], string> = {
  'claude-3-5-sonnet': 'Claude 3.5 Sonnet',
  'claude-3-5-haiku': 'Claude 3.5 Haiku',
  'claude-3-opus': 'Claude 3 Opus',
  custom: 'Custom / Cached'
};

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^_+/, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

function escapeLabel(raw: string): string {
  return raw
    .replace(/["`]/g, "'")
    .replace(/[<>]/g, '')
    .replace(/[[\]{}()]/g, '')
    .replace(/\\/g, '/')
    .trim();
}

function formatNodeShape(id: string, type: NodeType, label: string): string {
  switch (type) {
    case 'trigger':
      return `${id}(["${label}"])`;
    case 'router':
      return `${id}{"${label}"}`;
    case 'validation_gate':
    case 'hitl':
      return `${id}{{"${label}"}}`;
    case 'output':
      return `${id}(["${label}"])`;
    case 'synthesizer':
      return `${id}[["${label}"]]`;
    default:
      return `${id}["${label}"]`;
  }
}

function classNameForType(type: NodeType): string {
  switch (type) {
    case 'trigger':
      return 'triggerNode';
    case 'router':
      return 'routerNode';
    case 'worker':
      return 'workerNode';
    case 'validation_gate':
      return 'valGateNode';
    case 'hitl':
      return 'hitlNode';
    case 'synthesizer':
      return 'synthNode';
    case 'output':
      return 'outputNode';
  }
}

/**
 * Generates a pure-SVG-compatible Mermaid.js flowchart (using htmlLabels: false
 * so both SVG and 2x high-DPI PNG image exports work cleanly across all browsers
 * without foreignObject canvas tainting).
 */
export function generatePipelineFlowchartMermaid(
  nodes: AgentNode[],
  cloudProvider: CloudProviderId,
  options: PipelineMermaidOptions
): string {
  const provider = CLOUD_PROVIDERS[cloudProvider];
  const initDirective =
    "%%{init: {'theme': 'base', 'flowchart': {'htmlLabels': false, 'curve': 'basis', 'nodeSpacing': 42, 'rankSpacing': 52, 'padding': 14}, 'themeVariables': {'fontFamily': 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', 'fontSize': '12px', 'lineColor': '#334155', 'primaryBorderColor': '#1a1a1a'}}}%%";

  if (nodes.length === 0) {
    return [
      initDirective,
      `flowchart ${options.direction}`,
      '  Empty["No agent pipeline nodes configured yet"]:::infraNode',
      '  classDef infraNode fill:#f8fafc,stroke:#94a3b8,stroke-width:1.5px,color:#334155;'
    ].join('\n');
  }

  const lines: string[] = [initDirective, `flowchart ${options.direction}`];
  const nodeIds = nodes.map((n, idx) => sanitizeId(`N${idx + 1}_${n.id}`, `N${idx + 1}`));
  const indent = options.includeCloudContext ? '    ' : '  ';

  if (options.includeCloudContext) {
    lines.push(
      `  Client(["Client / Event Source"]) --> Ingress["${escapeLabel(provider.ingressService)}"]:::infraNode`
    );
    lines.push(
      `  subgraph CLOUD["${escapeLabel(`${provider.shortName} · ${provider.orchestratorService} (${provider.serverlessCompute})`)}"]`
    );
  }

  // Declare pipeline stage nodes
  nodes.forEach((node, idx) => {
    const id = nodeIds[idx];
    const stepNum = String(idx + 1).padStart(2, '0');
    const priority = getEffectivePriority(node);
    const title = `${stepNum}. ${escapeLabel(node.name || `Stage ${idx + 1}`)}`;
    const metaParts: string[] = [NODE_TYPE_SHORT[node.type] ?? node.type, priority];
    if (options.includeModels) {
      metaParts.push(MODEL_SHORT[node.model] ?? node.model);
    }

    const labelLines = [title, metaParts.join(' · ')];
    if (node.type === 'validation_gate' && node.validationThresholdValue) {
      labelLines.push(`Rule: ${escapeLabel(node.validationThresholdValue)}`);
    } else if (node.type === 'router' && node.routerCondition) {
      labelLines.push(`Route: ${escapeLabel(node.routerCondition)}`);
    } else if (options.includeTools && node.tools && node.tools.length > 0) {
      labelLines.push(`${node.tools.length} tool${node.tools.length === 1 ? '' : 's'} attached`);
    }

    const combinedLabel = labelLines.join('\\n');
    const shape = formatNodeShape(id, node.type, combinedLabel);
    lines.push(`${indent}${shape}:::${classNameForType(node.type)}`);
  });

  // Connect sequential edges between nodes
  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i];
    const fromId = nodeIds[i];
    const toId = nodeIds[i + 1];

    if (from.type === 'router') {
      const cond = escapeLabel(from.routerCondition || 'Matched Route');
      lines.push(`${indent}${fromId} -->|"${cond}"| ${toId}`);
    } else if (from.type === 'validation_gate') {
      const thresh = escapeLabel(from.validationThresholdValue || 'Pass');
      lines.push(`${indent}${fromId} -->|"Pass (${thresh})"| ${toId}`);
    } else if (from.type === 'hitl') {
      lines.push(`${indent}${fromId} -->|"Approved"| ${toId}`);
    } else {
      lines.push(`${indent}${fromId} --> ${toId}`);
    }
  }

  if (options.includeCloudContext) {
    lines.push('  end');
    lines.push(`  Ingress --> ${nodeIds[0]}`);
    lines.push(
      `  ${nodeIds[nodeIds.length - 1]} --> Delivery(["API Response & Audit Log"]):::outputNode`
    );
  }

  // Optional Sandboxed Tools & LLM Subgraph
  if (options.includeTools) {
    const toolMap = new Map<string, { toolId: string; label: string; callers: string[] }>();
    nodes.forEach((node, idx) => {
      (node.tools || []).forEach((tool) => {
        const key = tool.trim();
        if (!key) return;
        const existing = toolMap.get(key);
        if (existing) {
          existing.callers.push(nodeIds[idx]);
        } else {
          const toolId = sanitizeId(`TOOL_${toolMap.size + 1}_${key.slice(0, 12)}`, `TOOL_${toolMap.size + 1}`);
          toolMap.set(key, {
            toolId,
            label: escapeLabel(key),
            callers: [nodeIds[idx]]
          });
        }
      });
    });

    if (toolMap.size > 0 || options.includeCloudContext) {
      lines.push(
        `  subgraph TOOLING["${escapeLabel(`${provider.shortName} · LLM & Sandboxed Tool Plane`)}"]`
      );
      if (options.includeCloudContext) {
        lines.push(`    LLM_ENGINE[("${escapeLabel(provider.llmService)}")]:::toolNode`);
      }
      toolMap.forEach((entry) => {
        lines.push(`    ${entry.toolId}[("${entry.label}")]:::toolNode`);
      });
      lines.push('  end');

      if (options.includeCloudContext) {
        const llmConsumers = nodes
          .map((n, idx) => ({ n, id: nodeIds[idx] }))
          .filter(({ n }) => n.type === 'router' || n.type === 'worker' || n.type === 'synthesizer');
        llmConsumers.forEach(({ id }) => {
          lines.push(`  ${id} -.->|"Invoke"| LLM_ENGINE`);
        });
      }

      toolMap.forEach((entry) => {
        entry.callers.forEach((callerId) => {
          lines.push(`  ${callerId} -.->|"Tool Call"| ${entry.toolId}`);
        });
      });
    }
  }

  // Optional Guardrail Exception & Resilience Branches
  if (options.includeGuardrailBranches) {
    const valGateIds = nodes
      .map((n, idx) => ({ n, id: nodeIds[idx] }))
      .filter(({ n }) => n.type === 'validation_gate')
      .map(({ id }) => id);

    const hitlIds = nodes
      .map((n, idx) => ({ n, id: nodeIds[idx] }))
      .filter(({ n }) => n.type === 'hitl')
      .map(({ id }) => id);

    const hasBranches = valGateIds.length > 0 || hitlIds.length > 0 || options.includeCloudContext;
    if (hasBranches) {
      lines.push(
        `  subgraph SAFEGUARDS["${escapeLabel(`${provider.shortName} · Resilience & Exception Handling`)}"]`
      );
      if (valGateIds.length > 0) {
        lines.push('    QUARANTINE["Quarantine & Rollback Handler"]:::dlqNode');
      }
      if (hitlIds.length > 0) {
        lines.push(
          `    HITL_QUEUE["${escapeLabel(provider.hitlCallbackMechanism)}"]:::hitlNode`
        );
      }
      lines.push(`    DLQ["${escapeLabel(provider.queueDlqService)}"]:::dlqNode`);
      lines.push('  end');

      valGateIds.forEach((id) => {
        lines.push(`  ${id} -.->|"Threshold Breach"| QUARANTINE`);
      });
      if (valGateIds.length > 0) {
        lines.push('  QUARANTINE -.-> DLQ');
      }

      hitlIds.forEach((id) => {
        lines.push(`  ${id} -.->|"Pause / Escalate"| HITL_QUEUE`);
        lines.push(`  ${id} -.->|"Rejected"| DLQ`);
      });

      if (valGateIds.length === 0 && hitlIds.length === 0) {
        lines.push(`  ${nodeIds[nodeIds.length - 1]} -.->|"Unhandled Error"| DLQ`);
      }
    }
  }

  // Semantic editorial color classes
  lines.push('  classDef triggerNode fill:#ecfdf5,stroke:#059669,stroke-width:1.75px,color:#065f46;');
  lines.push('  classDef routerNode fill:#eef2ff,stroke:#4f46e5,stroke-width:1.75px,color:#312e81;');
  lines.push('  classDef workerNode fill:#f0f9ff,stroke:#0284c7,stroke-width:1.75px,color:#0c4a6e;');
  lines.push('  classDef valGateNode fill:#fff1f2,stroke:#e11d48,stroke-width:2px,color:#881337;');
  lines.push('  classDef hitlNode fill:#fffbeb,stroke:#d97706,stroke-width:2px,color:#78350f;');
  lines.push('  classDef synthNode fill:#faf5ff,stroke:#7c3aed,stroke-width:1.75px,color:#4c1d95;');
  lines.push('  classDef outputNode fill:#1a1a1a,stroke:#1a1a1a,stroke-width:1.75px,color:#ffffff;');
  lines.push('  classDef toolNode fill:#f8fafc,stroke:#475569,stroke-width:1.5px,color:#1e293b;');
  lines.push('  classDef infraNode fill:#fafafa,stroke:#64748b,stroke-width:1.5px,color:#1e293b;');
  lines.push('  classDef dlqNode fill:#fef2f2,stroke:#dc2626,stroke-width:1.5px,stroke-dasharray:4 3,color:#991b1b;');

  return lines.join('\n');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Normalizes a rendered Mermaid SVG element into a self-contained, standalone SVG string
 * with explicit pixel dimensions, xmlns declarations, and a crisp white background.
 */
export function prepareStandaloneSvg(
  svgElement: SVGSVGElement,
  padding = 24
): { svgMarkup: string; width: number; height: number } {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;

  let minX = 0;
  let minY = 0;
  let contentW = 960;
  let contentH = 420;

  const viewBoxAttr = cloned.getAttribute('viewBox');
  if (viewBoxAttr) {
    const parts = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      [minX, minY, contentW, contentH] = parts;
    }
  } else {
    const rect = svgElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      contentW = Math.ceil(rect.width);
      contentH = Math.ceil(rect.height);
    }
  }

  const finalW = Math.max(320, Math.ceil(contentW + padding * 2));
  const finalH = Math.max(180, Math.ceil(contentH + padding * 2));

  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute(
    'viewBox',
    `${minX - padding} ${minY - padding} ${contentW + padding * 2} ${contentH + padding * 2}`
  );
  cloned.setAttribute('width', String(finalW));
  cloned.setAttribute('height', String(finalH));
  cloned.style.maxWidth = 'none';
  cloned.style.width = `${finalW}px`;
  cloned.style.height = `${finalH}px`;
  cloned.style.backgroundColor = '#ffffff';

  // Insert solid white background rect as the very first visual element
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', String(minX - padding));
  bgRect.setAttribute('y', String(minY - padding));
  bgRect.setAttribute('width', String(contentW + padding * 2));
  bgRect.setAttribute('height', String(contentH + padding * 2));
  bgRect.setAttribute('fill', '#ffffff');
  cloned.insertBefore(bgRect, cloned.firstChild);

  const serializer = new XMLSerializer();
  let svgMarkup = serializer.serializeToString(cloned);
  if (!svgMarkup.startsWith('<?xml')) {
    svgMarkup = `<?xml version="1.0" encoding="UTF-8"?>\n${svgMarkup}`;
  }

  return { svgMarkup, width: finalW, height: finalH };
}

export function downloadMermaidSvg(svgElement: SVGSVGElement, filename: string): void {
  const { svgMarkup } = prepareStandaloneSvg(svgElement, 24);
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, filename.endsWith('.svg') ? filename : `${filename}.svg`);
}

export function downloadMermaidSource(code: string, filename: string): void {
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, filename.endsWith('.mmd') ? filename : `${filename}.mmd`);
}

function rasterizeSvgToPngBlob(
  svgMarkup: string,
  width: number,
  height: number,
  scale: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    // Cap maximum canvas dimensions to keep browser memory safe on very wide charts
    const maxDim = 4096;
    const effectiveScale = Math.min(scale, maxDim / Math.max(width, height, 1));
    const canvasW = Math.max(1, Math.round(width * effectiveScale));
    const canvasH = Math.max(1, Math.round(height * effectiveScale));

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.drawImage(img, 0, 0, canvasW, canvasH);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Failed to encode PNG image blob.'));
            }
          },
          'image/png',
          1.0
        );
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Unable to rasterize SVG markup into an image.'));
    };

    img.src = dataUrl;
  });
}

/**
 * Exports a rendered Mermaid SVG element to a crisp high-DPI PNG image.
 * If the SVG uses <foreignObject> HTML labels that cause browser canvas tainting,
 * automatically re-renders a pure-SVG fallback using htmlLabels: false so PNG
 * download succeeds reliably in all browsers.
 */
export async function downloadMermaidPng(
  svgElement: SVGSVGElement,
  filename: string,
  options?: { scale?: number; fallbackCode?: string }
): Promise<{ ok: boolean; error?: string }> {
  const scale = options?.scale ?? 2;
  const outName = filename.endsWith('.png') ? filename : `${filename}.png`;

  try {
    const { svgMarkup, width, height } = prepareStandaloneSvg(svgElement, 24);
    const blob = await rasterizeSvgToPngBlob(svgMarkup, width, height, scale);
    triggerBlobDownload(blob, outName);
    return { ok: true };
  } catch (firstErr) {
    // Fallback path: if foreignObject tainted the canvas, render a pure-SVG copy with htmlLabels: false
    if (options?.fallbackCode) {
      try {
        const cleanCode = options.fallbackCode
          .replace(/<br\s*\/?>/gi, '\\n')
          .replace(/^%%\{init:[\s\S]*?\}%%\s*/i, '');
        const safeCode = `%%{init: {'flowchart': {'htmlLabels': false}}}%%\n${cleanCode}`;
        const { svg } = await mermaid.render(`mmd_png_export_${Date.now()}`, safeCode);
        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, 'image/svg+xml');
        const parsedSvg = doc.querySelector('svg');
        if (parsedSvg) {
          const { svgMarkup, width, height } = prepareStandaloneSvg(
            parsedSvg as unknown as SVGSVGElement,
            24
          );
          const blob = await rasterizeSvgToPngBlob(svgMarkup, width, height, scale);
          triggerBlobDownload(blob, outName);
          return { ok: true };
        }
      } catch (fallbackErr: any) {
        return {
          ok: false,
          error: fallbackErr?.message || 'Unable to export PNG image. Please try Download SVG.'
        };
      }
    }

    return {
      ok: false,
      error:
        firstErr instanceof Error
          ? firstErr.message
          : 'Unable to export PNG image. Try downloading as SVG.'
    };
  }
}
