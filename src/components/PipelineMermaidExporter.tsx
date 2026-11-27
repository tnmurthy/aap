import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  Image as ImageIcon,
  RotateCcw,
  Workflow,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { AgentNode } from '../types';
import { CLOUD_PROVIDERS, CloudProviderId } from '../utils/cloudProviders';
import {
  downloadMermaidPng,
  downloadMermaidSource,
  downloadMermaidSvg,
  FlowchartDirection,
  generatePipelineFlowchartMermaid
} from '../utils/mermaidImageExporter';
import MermaidDiagram from './MermaidDiagram';

interface PipelineMermaidExporterProps {
  nodes: AgentNode[];
  cloudProvider: CloudProviderId;
}

export default function PipelineMermaidExporter({
  nodes,
  cloudProvider
}: PipelineMermaidExporterProps) {
  const [direction, setDirection] = useState<FlowchartDirection>('LR');
  const [includeModels, setIncludeModels] = useState<boolean>(true);
  const [includeTools, setIncludeTools] = useState<boolean>(true);
  const [includeGuardrailBranches, setIncludeGuardrailBranches] = useState<boolean>(true);
  const [includeCloudContext, setIncludeCloudContext] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'visual' | 'code'>('visual');
  const [zoomPct, setZoomPct] = useState<number>(100);

  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'png' | 'svg' | 'mmd' | 'copy' | 'error';
    message: string;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const activeCloud = CLOUD_PROVIDERS[cloudProvider];

  const mermaidCode = useMemo(
    () =>
      generatePipelineFlowchartMermaid(nodes, cloudProvider, {
        direction,
        includeModels,
        includeTools,
        includeGuardrailBranches,
        includeCloudContext
      }),
    [
      nodes,
      cloudProvider,
      direction,
      includeModels,
      includeTools,
      includeGuardrailBranches,
      includeCloudContext
    ]
  );

  const totalTools = useMemo(
    () => nodes.reduce((sum, n) => sum + (n.tools?.length || 0), 0),
    [nodes]
  );

  const safeguardCount = useMemo(
    () => nodes.filter((n) => n.type === 'validation_gate' || n.type === 'hitl').length,
    [nodes]
  );

  const showTempFeedback = (
    type: 'png' | 'svg' | 'mmd' | 'copy' | 'error',
    message: string
  ) => {
    setFeedback({ type, message });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.message === message ? null : curr));
    }, 2600);
  };

  const fileSlug = `agent-pipeline-flowchart-${cloudProvider}-${direction.toLowerCase()}`;

  const handleDownloadPng = async () => {
    if (!svgRef.current) {
      showTempFeedback('error', 'Switch to Visual Flowchart view to export PNG.');
      return;
    }
    setIsExportingPng(true);
    try {
      const result = await downloadMermaidPng(svgRef.current, `${fileSlug}.png`, {
        scale: 2,
        fallbackCode: mermaidCode
      });
      if (result.ok) {
        showTempFeedback('png', `Downloaded ${fileSlug}.png (2x HD)`);
      } else {
        showTempFeedback('error', result.error || 'Unable to export PNG image.');
      }
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current) {
      showTempFeedback('error', 'Switch to Visual Flowchart view to export SVG.');
      return;
    }
    downloadMermaidSvg(svgRef.current, `${fileSlug}.svg`);
    showTempFeedback('svg', `Downloaded ${fileSlug}.svg`);
  };

  const handleDownloadSource = () => {
    downloadMermaidSource(mermaidCode, `${fileSlug}.mmd`);
    showTempFeedback('mmd', `Downloaded ${fileSlug}.mmd`);
  };

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(mermaidCode);
      showTempFeedback('copy', 'Mermaid.js flowchart syntax copied');
    } catch {
      showTempFeedback('error', 'Clipboard copy is blocked in this frame.');
    }
  };

  return (
    <section
      id="panel-mermaid-flowchart-exporter"
      className="bg-white border border-gray-200 p-6 space-y-5"
    >
      {/* Editorial Header + Primary Image Download Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#1a1a1a] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[10px] font-sans font-bold uppercase tracking-[0.2em] text-gray-500">
            <Workflow className="h-3.5 w-3.5 text-[#1a1a1a] shrink-0" />
            <span>Mermaid.js Flowchart Studio</span>
          </div>
          <h2 className="text-2xl font-serif italic text-[#1a1a1a] leading-tight">
            Architecture Flowchart &amp; Downloadable Diagram Image
          </h2>
          <p className="text-xs font-serif text-gray-600">
            Live Mermaid.js visualization of all {nodes.length} active pipeline stage{nodes.length === 1 ? '' : 's'} on {activeCloud.name}. Export crisp high-DPI PNG or vector SVG images for RFCs, design docs, and slide decks.
          </p>
        </div>

        {/* Download Actions (Single-Line Controls) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            id="btn-export-mermaid-png"
            disabled={nodes.length === 0 || isExportingPng || viewMode !== 'visual'}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.15em] bg-[#1a1a1a] text-white border border-[#1a1a1a] hover:bg-gray-800 transition disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            {feedback?.type === 'png' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                PNG Downloaded
              </>
            ) : (
              <>
                <ImageIcon className="h-3.5 w-3.5" />
                {isExportingPng ? 'Rendering PNG...' : 'Download PNG (2x)'}
              </>
            )}
          </button>

          <button
            type="button"
            id="btn-export-mermaid-svg"
            disabled={nodes.length === 0 || viewMode !== 'visual'}
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-sans font-bold uppercase tracking-[0.15em] bg-white text-[#1a1a1a] border border-[#1a1a1a] hover:bg-[#fafafa] transition disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            {feedback?.type === 'svg' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                SVG Downloaded
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Download SVG
              </>
            )}
          </button>

          <button
            type="button"
            id="btn-export-mermaid-mmd"
            disabled={nodes.length === 0}
            onClick={handleDownloadSource}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-gray-700 border border-gray-300 hover:border-[#1a1a1a] hover:text-[#1a1a1a] transition disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            .mmd
          </button>

          <button
            type="button"
            id="btn-copy-mermaid-flowchart"
            disabled={nodes.length === 0}
            onClick={handleCopySource}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-sans font-bold uppercase tracking-wider bg-white text-gray-700 border border-gray-300 hover:border-[#1a1a1a] hover:text-[#1a1a1a] transition disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            {feedback?.type === 'copy' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Syntax
              </>
            )}
          </button>
        </div>
      </div>

      {/* Controls Toolbar: Orientation, Diagram Detail Layers, View Mode & Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#fdfdfc] border border-gray-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Direction Segmented Control */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap">
              Flow
            </span>
            <div
              className="inline-flex border border-[#1a1a1a] bg-white divide-x divide-[#1a1a1a]"
              role="group"
              aria-label="Flowchart Orientation"
            >
              <button
                type="button"
                id="btn-mermaid-dir-lr"
                aria-pressed={direction === 'LR'}
                onClick={() => setDirection('LR')}
                className={`px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                  direction === 'LR'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-white text-gray-600 hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                }`}
              >
                Horizontal (LR)
              </button>
              <button
                type="button"
                id="btn-mermaid-dir-td"
                aria-pressed={direction === 'TD'}
                onClick={() => setDirection('TD')}
                className={`px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                  direction === 'TD'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-white text-gray-600 hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                }`}
              >
                Vertical (TD)
              </button>
            </div>
          </div>

          {/* Detail Layer Toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: 'models',
                  label: 'Model Tiers',
                  active: includeModels,
                  toggle: () => setIncludeModels((v) => !v)
                },
                {
                  id: 'tools',
                  label: `Tool Plane (${totalTools})`,
                  active: includeTools,
                  toggle: () => setIncludeTools((v) => !v)
                },
                {
                  id: 'guardrails',
                  label: `Guardrail Paths (${safeguardCount})`,
                  active: includeGuardrailBranches,
                  toggle: () => setIncludeGuardrailBranches((v) => !v)
                },
                {
                  id: 'cloud',
                  label: `${activeCloud.shortName} Context`,
                  active: includeCloudContext,
                  toggle: () => setIncludeCloudContext((v) => !v)
                }
              ] as const
            ).map((layer) => (
              <button
                key={layer.id}
                type="button"
                id={`btn-mermaid-layer-${layer.id}`}
                aria-pressed={layer.active}
                onClick={layer.toggle}
                className={`px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  layer.active
                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-[#1a1a1a] hover:text-[#1a1a1a]'
                }`}
              >
                {layer.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Zoom Controls + Visual/Code Switch */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {viewMode === 'visual' && nodes.length > 0 && (
            <div className="inline-flex items-center border border-gray-300 bg-white divide-x divide-gray-200">
              <button
                type="button"
                title="Zoom Out"
                onClick={() => setZoomPct((z) => Math.max(60, z - 15))}
                className="p-1.5 text-gray-600 hover:text-[#1a1a1a] hover:bg-[#fafafa] cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 text-[10px] font-mono tabular-nums font-semibold text-[#1a1a1a] select-none">
                {zoomPct}%
              </span>
              <button
                type="button"
                title="Zoom In"
                onClick={() => setZoomPct((z) => Math.min(160, z + 15))}
                className="p-1.5 text-gray-600 hover:text-[#1a1a1a] hover:bg-[#fafafa] cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              {zoomPct !== 100 && (
                <button
                  type="button"
                  title="Reset Zoom"
                  onClick={() => setZoomPct(100)}
                  className="p-1.5 text-gray-600 hover:text-[#1a1a1a] hover:bg-[#fafafa] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div className="inline-flex border border-[#1a1a1a] bg-white divide-x divide-[#1a1a1a]">
            <button
              type="button"
              id="btn-mermaid-view-visual"
              aria-pressed={viewMode === 'visual'}
              onClick={() => setViewMode('visual')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'visual'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:text-[#1a1a1a]'
              }`}
            >
              <Eye className="h-3 w-3" />
              Visual
            </button>
            <button
              type="button"
              id="btn-mermaid-view-code"
              aria-pressed={viewMode === 'code'}
              onClick={() => setViewMode('code')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'code'
                  ? 'bg-[#1a1a1a] text-white'
                  : 'bg-white text-gray-600 hover:text-[#1a1a1a]'
              }`}
            >
              <Code2 className="h-3 w-3" />
              Source
            </button>
          </div>
        </div>
      </div>

      {/* Transient Export / Status Feedback */}
      {feedback && (
        <div
          className={`px-3.5 py-2 border text-xs font-sans flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[10px] font-bold uppercase tracking-wider underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Diagram Viewport or Empty State */}
      {nodes.length === 0 ? (
        <div className="border border-dashed border-gray-300 bg-[#fafafa] p-10 text-center space-y-2">
          <p className="text-sm font-serif text-gray-700">
            No agent pipeline nodes are currently configured.
          </p>
          <p className="text-xs font-serif text-gray-500">
            Add nodes or load a preset blueprint in the canvas above to generate a downloadable Mermaid.js architecture flowchart.
          </p>
        </div>
      ) : viewMode === 'visual' ? (
        <div className="border border-gray-200 bg-white overflow-x-auto">
          <div
            style={{
              transform: zoomPct === 100 ? undefined : `scale(${zoomPct / 100})`,
              transformOrigin: 'top left',
              width: zoomPct === 100 ? '100%' : `${Math.round(10000 / zoomPct)}%`
            }}
          >
            <MermaidDiagram
              code={mermaidCode}
              className="min-h-[260px] p-5"
              onSvgReady={(svgEl) => {
                svgRef.current = svgEl;
              }}
            />
          </div>
        </div>
      ) : (
        <div className="border border-[#1a1a1a] bg-[#161616] overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between text-[10px] font-mono text-gray-400">
            <span>{fileSlug}.mmd</span>
            <span>{mermaidCode.split('\n').length} lines · Mermaid v12 flowchart</span>
          </div>
          <pre className="p-4 text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[400px] overflow-y-auto">
            <code>{mermaidCode}</code>
          </pre>
        </div>
      )}

      {/* Clean Unboxed Shape & Color Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] font-sans text-gray-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-emerald-100 border border-emerald-600 inline-block" />
            Trigger
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-indigo-100 border border-indigo-600 inline-block" />
            Router (Decision)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-sky-100 border border-sky-600 inline-block" />
            Worker Agent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-rose-100 border border-rose-600 inline-block" />
            Validation Gate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-amber-100 border border-amber-600 inline-block" />
            HITL Gate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-purple-100 border border-purple-600 inline-block" />
            Synthesizer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 bg-slate-100 border border-slate-600 inline-block" />
            Tool / Cloud Infra
          </span>
        </div>

        <div className="font-mono tabular-nums text-[10.5px] text-gray-500">
          {nodes.length} nodes · {totalTools} tools · {activeCloud.shortName} · 2x PNG &amp; Vector SVG ready
        </div>
      </div>
    </section>
  );
}
