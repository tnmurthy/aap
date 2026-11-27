import React, { useEffect, useId, useRef, useState } from 'react';
import mermaid from 'mermaid';

let mermaidInitialized = false;

function ensureMermaidInitialized() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    themeVariables: {
      primaryColor: '#fdfdfc',
      primaryTextColor: '#1a1a1a',
      primaryBorderColor: '#1a1a1a',
      lineColor: '#374151',
      secondaryColor: '#f8fafc',
      tertiaryColor: '#f3f4f6',
      clusterBkg: '#fafafa',
      clusterBorder: '#cbd5e1',
      fontSize: '12px'
    },
    flowchart: {
      curve: 'basis',
      htmlLabels: true,
      padding: 14
    },
    sequence: {
      diagramMarginX: 16,
      diagramMarginY: 16,
      actorMargin: 36,
      boxMargin: 8,
      messageMargin: 28,
      useMaxWidth: true
    }
  });
  mermaidInitialized = true;
}

interface MermaidDiagramProps {
  code: string;
  className?: string;
}

export default function MermaidDiagram({ code, className = '' }: MermaidDiagramProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    ensureMermaidInitialized();
    setIsRendering(true);
    setRenderError(null);

    const uniqueId = `mmd_${reactId}_${Date.now()}`;

    mermaid
      .render(uniqueId, code)
      .then(({ svg }) => {
        if (cancelled || !containerRef.current) return;
        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, 'text/html');
        const svgEl = doc.body.querySelector('svg');
        if (svgEl) {
          svgEl.style.maxWidth = '100%';
          svgEl.style.height = 'auto';
          const imported = document.importNode(svgEl, true);
          containerRef.current.replaceChildren(imported);
        } else {
          setRenderError('Diagram SVG could not be parsed.');
        }
        setIsRendering(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderError(err?.message || 'Unable to render Mermaid diagram.');
        setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  if (renderError) {
    return (
      <div className={`p-4 bg-rose-50 border border-rose-200 text-xs font-mono text-rose-800 space-y-2 ${className}`}>
        <div className="font-bold uppercase text-[10px]">Mermaid Render Fallback</div>
        <div className="text-[10.5px]">{renderError}</div>
        <pre className="p-3 bg-[#161616] text-gray-200 overflow-x-auto text-[10px]">{code}</pre>
      </div>
    );
  }

  return (
    <div className={`relative overflow-x-auto bg-white p-4 min-h-[220px] ${className}`}>
      {isRendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-[10px] font-mono uppercase tracking-widest text-gray-400">
          Rendering Mermaid SVG...
        </div>
      )}
      <div ref={containerRef} className="flex justify-center min-w-[320px]" />
    </div>
  );
}
