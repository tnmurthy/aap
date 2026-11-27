import React, { useState, useMemo, useEffect } from 'react';
import {
  Send,
  Copy,
  Check,
  RotateCcw,
  Terminal,
  Server,
  Clock,
  FileJson,
  Code2,
  ListFilter,
  Sparkles
} from 'lucide-react';
import { AgentNode, NodeType } from '../types';
import {
  AGENT_ENDPOINT_PROFILES,
  SimulatedEndpointResponse,
  simulateAgentEndpoint
} from '../utils/endpointSimulator';

interface EndpointSimulatorPanelProps {
  nodes: AgentNode[];
}

type ResponseViewMode = 'raw' | 'headers' | 'curl';

export default function EndpointSimulatorPanel({ nodes }: EndpointSimulatorPanelProps) {
  const [selectedType, setSelectedType] = useState<NodeType>('trigger');
  const [boundNodeId, setBoundNodeId] = useState<string>('auto');
  const [requestText, setRequestText] = useState<string>(() =>
    JSON.stringify(AGENT_ENDPOINT_PROFILES[0].samplePayloads[0].payload, null, 2)
  );
  const [isSending, setIsSending] = useState<boolean>(false);
  const [activeResponse, setActiveResponse] = useState<SimulatedEndpointResponse | null>(null);
  const [responseHistory, setResponseHistory] = useState<SimulatedEndpointResponse[]>([]);
  const [responseView, setResponseView] = useState<ResponseViewMode>('raw');
  const [copiedKey, setCopiedKey] = useState<'body' | 'curl' | null>(null);

  const activeProfile = useMemo(
    () =>
      AGENT_ENDPOINT_PROFILES.find((p) => p.type === selectedType) ||
      AGENT_ENDPOINT_PROFILES[0],
    [selectedType]
  );

  // Count canvas nodes per agent type
  const nodesByType = useMemo(() => {
    const map: Record<NodeType, AgentNode[]> = {
      trigger: [],
      router: [],
      worker: [],
      validation_gate: [],
      hitl: [],
      synthesizer: [],
      output: []
    };
    nodes.forEach((n) => {
      if (map[n.type]) map[n.type].push(n);
    });
    return map;
  }, [nodes]);

  const matchingCanvasNodes = nodesByType[selectedType] || [];

  const resolvedBoundNode = useMemo(() => {
    if (boundNodeId === 'generic') return undefined;
    if (boundNodeId === 'auto') return matchingCanvasNodes[0];
    return matchingCanvasNodes.find((n) => n.id === boundNodeId) || matchingCanvasNodes[0];
  }, [boundNodeId, matchingCanvasNodes]);

  // Reset payload to default sample whenever agent type changes
  useEffect(() => {
    setBoundNodeId('auto');
    const firstSample = activeProfile.samplePayloads[0];
    if (firstSample) {
      setRequestText(JSON.stringify(firstSample.payload, null, 2));
    }
  }, [activeProfile]);

  const parsedRequest = useMemo(() => {
    try {
      const parsed = JSON.parse(requestText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { valid: false as const, error: 'Request body must be a valid JSON object.' };
      }
      return { valid: true as const, value: parsed as Record<string, unknown> };
    } catch (err: any) {
      return { valid: false as const, error: err?.message || 'Invalid JSON syntax.' };
    }
  }, [requestText]);

  const handleSendRequest = () => {
    if (!parsedRequest.valid || isSending) return;
    setIsSending(true);

    window.setTimeout(() => {
      const response = simulateAgentEndpoint({
        agentType: selectedType,
        payload: parsedRequest.value,
        boundNode: resolvedBoundNode
      });
      setActiveResponse(response);
      setResponseHistory((prev) => [response, ...prev].slice(0, 6));
      setIsSending(false);
    }, 180);
  };

  const handleFormatJson = () => {
    if (!parsedRequest.valid) return;
    setRequestText(JSON.stringify(parsedRequest.value, null, 2));
  };

  const handleCopyText = async (text: string, key: 'body' | 'curl') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const getStatusStyle = (status: number) => {
    if (status >= 200 && status < 300) {
      return status === 202
        ? 'bg-amber-50 text-amber-800 border-amber-300'
        : 'bg-emerald-50 text-emerald-800 border-emerald-300';
    }
    if (status >= 400 && status < 500) {
      return 'bg-rose-50 text-rose-800 border-rose-300';
    }
    return 'bg-red-100 text-red-900 border-red-400';
  };

  return (
    <div className="space-y-5" id="panel-endpoint-simulator">
      {/* Agent Type Selector Bar */}
      <div className="bg-white border border-gray-300 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-[#1a1a1a]" />
            <span className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
              Select Agent Microservice Endpoint
            </span>
          </div>

          {/* Optional Canvas Node Binding */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="select-bound-node"
              className="text-[9.5px] font-sans font-bold uppercase tracking-wider text-gray-400"
            >
              Config Context:
            </label>
            <select
              id="select-bound-node"
              value={boundNodeId}
              onChange={(e) => setBoundNodeId(e.target.value)}
              className="text-[10.5px] font-mono border border-gray-300 bg-[#fdfdfc] px-2 py-1 text-[#1a1a1a] focus:outline-none focus:border-[#1a1a1a]"
            >
              {matchingCanvasNodes.length > 0 ? (
                <>
                  <option value="auto">
                    Auto: {matchingCanvasNodes[0].name} ({matchingCanvasNodes[0].model})
                  </option>
                  {matchingCanvasNodes.slice(1).map((n) => (
                    <option key={n.id} value={n.id}>
                      Canvas: {n.name} ({n.model})
                    </option>
                  ))}
                  <option value="generic">Generic {activeProfile.shortLabel} Defaults</option>
                </>
              ) : (
                <option value="generic">Generic {activeProfile.shortLabel} Defaults</option>
              )}
            </select>
          </div>
        </div>

        {/* 7 Agent Type Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {AGENT_ENDPOINT_PROFILES.map((profile) => {
            const isSelected = profile.type === selectedType;
            const count = nodesByType[profile.type]?.length || 0;
            return (
              <button
                key={profile.type}
                type="button"
                id={`btn-endpoint-type-${profile.type}`}
                onClick={() => setSelectedType(profile.type)}
                className={`p-2.5 text-left border transition cursor-pointer flex flex-col justify-between gap-1 ${
                  isSelected
                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                    : 'bg-[#fafafa] text-gray-800 border-gray-200 hover:border-[#1a1a1a]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-sans font-bold uppercase tracking-wider truncate">
                    {profile.shortLabel}
                  </span>
                  <span
                    className={`font-mono text-[9px] px-1 py-0.2 border ${
                      isSelected
                        ? 'bg-white/15 text-white border-white/25'
                        : count > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-gray-400 border-gray-200'
                    }`}
                    title={`${count} node(s) of this type in active canvas`}
                  >
                    {count}
                  </span>
                </div>
                <span
                  className={`font-mono text-[8.5px] truncate ${
                    isSelected ? 'text-gray-300' : 'text-gray-400'
                  }`}
                >
                  {profile.endpointPath.replace('/v1/agents/', '/')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Endpoint Summary Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="px-2 py-0.5 bg-[#1a1a1a] text-white font-bold text-[9.5px]">
              {activeProfile.method}
            </span>
            <span className="text-[#1a1a1a] font-semibold">
              {activeProfile.endpointPath}
            </span>
          </div>
          <span className="text-[11px] font-serif text-gray-500">
            {activeProfile.summary}
          </span>
        </div>
      </div>

      {/* Main Split: Request Composer (Left) + Raw Response Output (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Request JSON Composer */}
        <div className="lg:col-span-5 bg-white border border-gray-300 p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <span className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                Request JSON Payload
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFormatJson}
                  disabled={!parsedRequest.valid}
                  className="text-[9.5px] font-mono uppercase text-gray-500 hover:text-[#1a1a1a] disabled:opacity-40 cursor-pointer"
                >
                  Format
                </button>
                <span
                  className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 border ${
                    parsedRequest.valid
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {parsedRequest.valid ? 'Valid JSON' : 'Invalid'}
                </span>
              </div>
            </div>

            {/* Sample Payload Presets for Selected Agent Type */}
            <div className="space-y-1.5">
              <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                Sample Payloads for {activeProfile.label}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeProfile.samplePayloads.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    id={`btn-sample-${sample.id}`}
                    onClick={() =>
                      setRequestText(JSON.stringify(sample.payload, null, 2))
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-sans font-semibold bg-[#fafafa] hover:bg-[#1a1a1a] hover:text-white text-gray-700 border border-gray-300 transition cursor-pointer"
                  >
                    <span>{sample.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Editable JSON Body */}
            <textarea
              id="input-endpoint-payload"
              rows={13}
              value={requestText}
              onChange={(e) => setRequestText(e.target.value)}
              spellCheck={false}
              className="w-full font-mono text-[11px] leading-relaxed p-3 bg-[#161616] text-sky-200 border border-[#1a1a1a] focus:outline-none resize-y"
            />

            {!parsedRequest.valid && (
              <div className="p-2 bg-rose-50 border border-rose-200 text-[10.5px] font-mono text-rose-800">
                {parsedRequest.error}
              </div>
            )}
          </div>

          {/* Send & Reset Controls */}
          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              id="btn-send-endpoint-request"
              disabled={!parsedRequest.valid || isSending}
              onClick={handleSendRequest}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1a1a1a] text-white text-[10px] font-sans font-bold uppercase tracking-[0.18em] hover:bg-gray-800 transition disabled:opacity-45 cursor-pointer"
            >
              <Send className={`h-3.5 w-3.5 ${isSending ? 'animate-pulse' : ''}`} />
              {isSending ? 'Dispatching...' : `Trigger ${activeProfile.shortLabel} Endpoint`}
            </button>
            <button
              type="button"
              id="btn-clear-endpoint-output"
              onClick={() => {
                setActiveResponse(null);
                setResponseHistory([]);
              }}
              className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-white text-gray-600 border border-gray-300 text-[10px] font-sans font-bold uppercase tracking-wider hover:text-[#1a1a1a] hover:border-[#1a1a1a] transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Right: Simulated Raw Response Inspector */}
        <div className="lg:col-span-7 bg-white border border-gray-300 flex flex-col">
          {/* Response Header Bar */}
          <div className="p-4 border-b border-gray-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#1a1a1a]" />
              <div>
                <h3 className="text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-[#1a1a1a]">
                  Simulated Raw Response Output
                </h3>
                <p className="text-[10px] font-serif text-gray-500">
                  {activeResponse
                    ? `${activeResponse.method} ${activeResponse.endpointPath}${
                        activeResponse.boundNodeName
                          ? ` · Bound to "${activeResponse.boundNodeName}"`
                          : ''
                      }`
                    : 'Trigger a request on the left to inspect HTTP status, headers, and raw JSON output.'}
                </p>
              </div>
            </div>

            {activeResponse ? (
              <div className="flex items-center gap-2">
                <span
                  id="endpoint-response-status"
                  className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase border ${getStatusStyle(
                    activeResponse.httpStatus
                  )}`}
                >
                  {activeResponse.httpStatus} {activeResponse.statusText}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-gray-600 bg-white border border-gray-200 px-2 py-1">
                  <Clock className="h-3 w-3" />
                  {activeResponse.latencyMs}ms
                </span>
                <span className="font-mono text-[10px] text-gray-500 bg-white border border-gray-200 px-2 py-1">
                  {activeResponse.byteLength} B
                </span>
              </div>
            ) : (
              <span className="px-2.5 py-1 text-[9.5px] font-mono font-bold uppercase bg-white text-gray-400 border border-gray-200">
                AWAITING CALL
              </span>
            )}
          </div>

          {activeResponse ? (
            <div className="flex flex-col flex-grow">
              {/* Sub-view switcher + Copy Buttons */}
              <div className="px-4 py-2 border-b border-gray-200 bg-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'raw', label: 'Raw JSON Body', icon: FileJson },
                      {
                        id: 'headers',
                        label: `Headers (${Object.keys(activeResponse.headers).length})`,
                        icon: ListFilter
                      },
                      { id: 'curl', label: 'cURL Command', icon: Code2 }
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = responseView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setResponseView(tab.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider border transition cursor-pointer ${
                          active
                            ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-[#1a1a1a]'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  id="btn-copy-raw-response"
                  onClick={() =>
                    handleCopyText(
                      responseView === 'curl'
                        ? activeResponse.curlCommand
                        : responseView === 'headers'
                          ? JSON.stringify(activeResponse.headers, null, 2)
                          : activeResponse.rawBodyText,
                      responseView === 'curl' ? 'curl' : 'body'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[9.5px] font-sans font-bold uppercase tracking-wider bg-white text-[#1a1a1a] border border-gray-300 hover:border-[#1a1a1a] transition cursor-pointer"
                >
                  {copiedKey ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy {responseView === 'curl' ? 'cURL' : responseView === 'headers' ? 'Headers' : 'Raw JSON'}
                    </>
                  )}
                </button>
              </div>

              {/* Output Body */}
              {responseView === 'raw' && (
                <pre
                  id="endpoint-raw-response-output"
                  className="flex-grow p-4 bg-[#161616] text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto"
                >
                  <code>{activeResponse.rawBodyText}</code>
                </pre>
              )}

              {responseView === 'headers' && (
                <div className="flex-grow p-4 bg-[#161616] text-gray-100 font-mono text-[11px] overflow-x-auto max-h-[380px] overflow-y-auto space-y-1.5">
                  {Object.entries(activeResponse.headers).map(([k, v]) => (
                    <div key={k} className="flex flex-wrap gap-2 border-b border-white/10 pb-1">
                      <span className="text-sky-300 font-bold min-w-[175px]">{k}:</span>
                      <span className="text-gray-200 break-all">{v}</span>
                    </div>
                  ))}
                </div>
              )}

              {responseView === 'curl' && (
                <pre className="flex-grow p-4 bg-[#161616] text-amber-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto">
                  <code>{activeResponse.curlCommand}</code>
                </pre>
              )}

              {/* Recent Invocations History Strip */}
              {responseHistory.length > 0 && (
                <div className="px-4 py-2.5 border-t border-gray-200 bg-[#fafafa] space-y-1.5">
                  <span className="block text-[9px] font-sans font-bold uppercase tracking-widest text-gray-400">
                    Recent Simulated Calls (Click to Inspect)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {responseHistory.map((item) => {
                      const isCurrent = item.id === activeResponse.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveResponse(item)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 text-[9.5px] font-mono border transition cursor-pointer ${
                            isCurrent
                              ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-[#1a1a1a]'
                          }`}
                        >
                          <span
                            className={`font-bold ${
                              isCurrent
                                ? 'text-white'
                                : item.httpStatus >= 400
                                  ? 'text-rose-700'
                                  : item.httpStatus === 202
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                            }`}
                          >
                            {item.httpStatus}
                          </span>
                          <span>{item.agentType}</span>
                          <span className="opacity-65">{item.latencyMs}ms</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-grow flex flex-col items-center justify-center py-16 px-6 text-center bg-[#fafafa]/40">
              <Sparkles className="h-7 w-7 text-gray-300 mb-2" />
              <h4 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">
                No Endpoint Response Captured Yet
              </h4>
              <p className="text-xs font-serif text-gray-500 max-w-md mt-1 leading-relaxed">
                Pick any agent type above, tweak the sample JSON request payload on the left, and click{' '}
                <strong>Trigger {activeProfile.shortLabel} Endpoint</strong> to inspect the raw HTTP status, response headers, cURL snippet, and JSON body.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
