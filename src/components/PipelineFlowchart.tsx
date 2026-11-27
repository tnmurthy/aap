import React, { useState, useRef, useEffect } from 'react';
import { AgentNode, DryRunNodeStatus, NodeType } from '../types';
import { Activity, Cpu, Sliders, Shield, UserCheck, Tag, HelpCircle, ArrowRight, Layers, Footprints, CheckSquare, GripVertical, AlertTriangle, Clock, Flame, Grid3x3, RotateCcw } from 'lucide-react';
import { PRIORITY_META, getEffectivePriority } from '../utils/workflowValidator';

interface PipelineFlowchartProps {
  nodes: AgentNode[];
  onSelectNode: (id: string) => void;
  onReorderNodes?: (nodes: AgentNode[]) => void;
  dryRunNodeStates?: Record<string, DryRunNodeStatus>;
}

type LayoutMode = 'stage' | 'sequential';

export default function PipelineFlowchart({ nodes, onSelectNode, onReorderNodes, dryRunNodeStates }: PipelineFlowchartProps) {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('stage');
  const [showTooltips, setShowTooltips] = useState<boolean>(true);
  const [highlightBottlenecks, setHighlightBottlenecks] = useState<boolean>(true);
  const [costThreshold, setCostThreshold] = useState<number>(10);
  const [thresholdInput, setThresholdInput] = useState<string>('10.00');
  const [highlightLatencyBottlenecks, setHighlightLatencyBottlenecks] = useState<boolean>(true);
  const [latencyThreshold, setLatencyThreshold] = useState<number>(2.5);
  const [latencyThresholdInput, setLatencyThresholdInput] = useState<string>('2.5');
  const [showHeatMap, setShowHeatMap] = useState<boolean>(true);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [gridSize, setGridSize] = useState<number>(20);
  const [customPositions, setCustomPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredPathIndex, setHoveredPathIndex] = useState<number | null>(null);

  // Drag and drop state
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredInsertIndex, setHoveredInsertIndex] = useState<number | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const nodesSnapshot = useRef<AgentNode[]>([]);
  const positionsSnapshot = useRef<Record<string, { x: number; y: number }>>({});
  const dragPositionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragMovedRef = useRef<boolean>(false);
  const dragModeRef = useRef<'position' | 'reorder'>('position');
  const suppressNextClickRef = useRef<boolean>(false);

  const toolExplanations: Record<string, string> = {
    'Web Search Grounding': 'Enables external real-time web lookups to ground responses with verified factual search results.',
    'PostgreSQL DB Sandbox': 'Provides a secure, isolated database sandbox to query, analyze, and test ledger and relational records safely.',
    'Code Interpreter Execution': 'Allows autonomous background execution of validation scripts in python/JS inside a sandboxed interpreter environment.',
    'AWS DynamoDB Writer': 'Permits high-speed persistent logging and document state-writes directly to secure external enterprise partition keys.',
    'Slack Integration Router': 'Broadcasts structured pipeline summaries, review requests, or validation exception alerts straight to custom Slack channels.',
    'File IO Workspace Reader': 'Provides read-only access to select local file buffers and workbook templates in the immediate sandboxed run execution.'
  };

  const canvasWidth = layoutMode === 'sequential' ? Math.max(920, nodes.length * 185) : 920;
  const canvasHeight = 280;
  const cardWidth = 148;
  const cardHeight = 64;

  const nodeTypesInfo: Record<NodeType, { label: string; bg: string; border: string; text: string; icon: any }> = {
    trigger: { label: 'Trigger', bg: '#ecfdf5', border: '#10b981', text: '#047857', icon: Activity },
    router: { label: 'Router', bg: '#f5f3ff', border: '#8b5cf6', text: '#6d28d9', icon: Cpu },
    worker: { label: 'Worker', bg: '#f0f9ff', border: '#0ea5e9', text: '#0369a1', icon: Sliders },
    validation_gate: { label: 'Val Gate', bg: '#fff1f2', border: '#f43f5e', text: '#9f1239', icon: CheckSquare },
    hitl: { label: 'HITL Gate', bg: '#fffbeb', border: '#f59e0b', text: '#b45309', icon: UserCheck },
    synthesizer: { label: 'Synthesizer', bg: '#faf5ff', border: '#a855f7', text: '#7e22ce', icon: Shield },
    output: { label: 'Output', bg: '#f8fafc', border: '#64748b', text: '#334155', icon: Shield },
  };

  const getColIndex = (type: NodeType): number => {
    switch (type) {
      case 'trigger': return 0;
      case 'router': return 1;
      case 'worker': return 2;
      case 'validation_gate': return 3;
      case 'hitl': return 3;
      case 'synthesizer':
      case 'output':
        return 4;
      default: return 2;
    }
  };

  // Compute relative computational complexity & cost heat map metrics per node
  const nodeHeatMap = React.useMemo(() => {
    type HeatTier = 'low' | 'moderate' | 'high' | 'peak';
    interface NodeHeatData {
      costPer10k: number;
      complexityScore: number;
      rawScore: number;
      intensity: number; // 0..1 relative + absolute blended
      percent: number;
      tier: HeatTier;
      tierLabel: string;
      overlayFill: string;
      overlayOpacity: number;
      borderColor: string;
      accentColor: string;
      badgeBg: string;
      badgeText: string;
      glowColor: string;
    }

    const result: Record<string, NodeHeatData> = {};
    if (nodes.length === 0) return { byId: result, peakNode: null as null | { name: string; data: NodeHeatData } };

    const rawEntries = nodes.map((node) => {
      // Cost per 10k executions contribution
      let modelCost = 1.5;
      if (node.model === 'claude-3-opus') modelCost = 18.5;
      else if (node.model === 'claude-3-5-sonnet') modelCost = 4.8;
      else if (node.model === 'claude-3-5-haiku') modelCost = 0.45;

      const toolsCost = (node.tools || []).reduce((acc, tool) => {
        if (tool === 'Code Interpreter Execution') return acc + 3.0;
        if (tool === 'PostgreSQL DB Sandbox') return acc + 2.5;
        if (tool === 'Web Search Grounding') return acc + 1.25;
        return acc + 0.75;
      }, 0);

      const typeCost =
        node.type === 'hitl'
          ? 12.0
          : node.type === 'validation_gate'
            ? 0.75
            : node.type === 'synthesizer'
              ? 0.5
              : 0;

      const costPer10k = parseFloat((modelCost + toolsCost + typeCost).toFixed(2));

      // Computational complexity score (0-100)
      let modelCompute = 16;
      if (node.model === 'claude-3-opus') modelCompute = 48;
      else if (node.model === 'claude-3-5-sonnet') modelCompute = 26;
      else if (node.model === 'claude-3-5-haiku') modelCompute = 8;

      const toolsCompute = (node.tools || []).reduce((acc, tool) => {
        if (tool === 'Code Interpreter Execution') return acc + 22;
        if (tool === 'PostgreSQL DB Sandbox') return acc + 18;
        if (tool === 'Web Search Grounding') return acc + 12;
        if (tool === 'AWS DynamoDB Writer') return acc + 8;
        if (tool === 'Slack Integration Router') return acc + 6;
        if (tool === 'File IO Workspace Reader') return acc + 5;
        return acc + 6;
      }, 0);

      const structuralCompute =
        node.type === 'hitl'
          ? 18
          : node.type === 'router'
            ? 10
            : node.type === 'synthesizer'
              ? 10
              : node.type === 'validation_gate'
                ? 8
                : node.type === 'worker'
                  ? 6
                  : 2;

      const promptComplexity = Math.min(10, Math.floor((node.prompt?.length || 0) / 40));
      const complexityScore = Math.min(100, modelCompute + toolsCompute + structuralCompute + promptComplexity);

      const rawScore = costPer10k * 2.5 + complexityScore;
      return { node, costPer10k, complexityScore, rawScore };
    });

    const minRaw = Math.min(...rawEntries.map((e) => e.rawScore));
    const maxRaw = Math.max(...rawEntries.map((e) => e.rawScore));

    let peakNode: null | { name: string; data: NodeHeatData } = null;

    rawEntries.forEach(({ node, costPer10k, complexityScore, rawScore }) => {
      const absIntensity = Math.min(1, rawScore / 95);
      const relIntensity = maxRaw === minRaw ? absIntensity : (rawScore - minRaw) / (maxRaw - minRaw);
      const intensity = Math.max(0.08, Math.min(1, relIntensity * 0.65 + absIntensity * 0.35));
      const percent = Math.round(intensity * 100);

      let tier: HeatTier = 'low';
      let tierLabel = 'LOW';
      let overlayFill = '#10b981'; // emerald-500
      let overlayOpacity = 0.09;
      let borderColor = '#10b981';
      let accentColor = '#059669';
      let badgeBg = '#ecfdf5';
      let badgeText = '#047857';
      let glowColor = '#10b981';

      if (intensity >= 0.78) {
        tier = 'peak';
        tierLabel = 'PEAK';
        overlayFill = '#dc2626'; // red-600
        overlayOpacity = 0.18;
        borderColor = '#dc2626';
        accentColor = '#dc2626';
        badgeBg = '#fef2f2';
        badgeText = '#b91c1c';
        glowColor = '#ef4444';
      } else if (intensity >= 0.54) {
        tier = 'high';
        tierLabel = 'HIGH';
        overlayFill = '#f97316'; // orange-500
        overlayOpacity = 0.15;
        borderColor = '#ea580c';
        accentColor = '#ea580c';
        badgeBg = '#fff7ed';
        badgeText = '#c2410c';
        glowColor = '#f97316';
      } else if (intensity >= 0.30) {
        tier = 'moderate';
        tierLabel = 'MOD';
        overlayFill = '#eab308'; // yellow-500
        overlayOpacity = 0.13;
        borderColor = '#ca8a04';
        accentColor = '#ca8a04';
        badgeBg = '#fefce8';
        badgeText = '#a16207';
        glowColor = '#eab308';
      }

      const data: NodeHeatData = {
        costPer10k,
        complexityScore,
        rawScore,
        intensity,
        percent,
        tier,
        tierLabel,
        overlayFill,
        overlayOpacity,
        borderColor,
        accentColor,
        badgeBg,
        badgeText,
        glowColor
      };

      result[node.id] = data;

      if (!peakNode || data.rawScore > peakNode.data.rawScore) {
        peakNode = { name: node.name || 'Unnamed Stage', data };
      }
    });

    return { byId: result, peakNode };
  }, [nodes]);

  const snapCoordinate = React.useCallback(
    (x: number, y: number, shouldSnap: boolean = snapToGrid, step: number = gridSize) => {
      const maxX = Math.max(0, canvasWidth - cardWidth);
      const maxY = Math.max(0, canvasHeight - cardHeight);
      const clampVal = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

      if (!shouldSnap) {
        return {
          x: Math.round(clampVal(x, 0, maxX)),
          y: Math.round(clampVal(y, 0, maxY))
        };
      }

      const maxSnappedX = Math.max(0, Math.floor(maxX / step) * step);
      const maxSnappedY = Math.max(0, Math.floor(maxY / step) * step);
      return {
        x: clampVal(Math.round(x / step) * step, 0, maxSnappedX),
        y: clampVal(Math.round(y / step) * step, 0, maxSnappedY)
      };
    },
    [canvasWidth, canvasHeight, cardWidth, cardHeight, snapToGrid, gridSize]
  );

  // Pre-calculate positions of nodes based on layoutMode, merged with user-dragged customPositions
  const calculatedPositions = React.useMemo(() => {
    const positions: Record<string, { x: number; y: number }> = {};
    if (nodes.length === 0) return positions;

    if (layoutMode === 'stage') {
      const colX = [40, 220, 400, 580, 760];
      // Count nodes per column and key them
      const colNodes: Record<number, AgentNode[]> = { 0: [], 1: [], 2: [], 3: [], 4: [] };
      nodes.forEach((node) => {
        const col = getColIndex(node.type);
        colNodes[col].push(node);
      });

      // Calculate coordinates for each column
      for (let col = 0; col < 5; col++) {
        const list = colNodes[col];
        const count = list.length;
        if (count === 0) continue;

        list.forEach((node, idx) => {
          const x = colX[col];
          // Distribute evenly along height
          const spacingY = canvasHeight / (count + 1);
          const rawY = spacingY * (idx + 1) - cardHeight / 2;
          positions[node.id] = snapToGrid ? snapCoordinate(x, rawY, true, gridSize) : { x, y: rawY };
        });
      }
    } else {
      // Sequential Left-to-Right layout
      const count = nodes.length;
      if (count === 1) {
        const rawX = (canvasWidth - cardWidth) / 2;
        const rawY = (canvasHeight - cardHeight) / 2;
        positions[nodes[0].id] = snapToGrid ? snapCoordinate(rawX, rawY, true, gridSize) : { x: rawX, y: rawY };
      } else {
        const colWidthMultiplier = (canvasWidth - 100 - cardWidth) / (count - 1);
        nodes.forEach((node, idx) => {
          const rawX = 50 + idx * colWidthMultiplier;
          // Alternate height slightly for wave effect to avoid straight lines overlap
          const isEven = idx % 2 === 0;
          const rawY = (canvasHeight / 2) - (cardHeight / 2) + (isEven ? -25 : 25);
          positions[node.id] = snapToGrid ? snapCoordinate(rawX, rawY, true, gridSize) : { x: rawX, y: rawY };
        });
      }
    }

    // Apply persisted user-dragged positions for clean layout retention
    nodes.forEach((node) => {
      if (customPositions[node.id]) {
        const saved = customPositions[node.id];
        positions[node.id] = snapCoordinate(saved.x, saved.y, snapToGrid, gridSize);
      }
    });

    return positions;
  }, [nodes, layoutMode, customPositions, snapToGrid, gridSize, snapCoordinate, canvasWidth]);

  // Live positions merge dragged node coordinates so connectors update smoothly in real time
  const livePositions = React.useMemo(() => {
    if (!draggedNodeId) return calculatedPositions;
    return {
      ...calculatedPositions,
      [draggedNodeId]: dragPosition
    };
  }, [calculatedPositions, draggedNodeId, dragPosition]);

  // Generate connector lines between node sequences
  const flowPaths = React.useMemo(() => {
    const paths: {
      fromId: string;
      toId: string;
      d: string;
      isHighlighted: boolean;
      index: number;
      isDownstreamOfSandbox?: boolean;
      midpoint?: { x: number; y: number };
      transitionLabel?: string;
      fromType?: NodeType;
      linkCost?: number;
      isCostBottleneck?: boolean;
      downstreamLatency?: number;
      downstreamNodeName?: string;
      isLatencyBottleneck?: boolean;
    }[] = [];

    for (let i = 0; i < nodes.length - 1; i++) {
      const fromNode = nodes[i];
      const toNode = nodes[i + 1];
      const fromPos = livePositions[fromNode.id];
      const toPos = livePositions[toNode.id];

      if (!fromPos || !toPos) continue;

      const x_out = fromPos.x + cardWidth;
      const y_out = fromPos.y + cardHeight / 2;
      const x_in = toPos.x;
      const y_in = toPos.y + cardHeight / 2;

      // Render custom Bezier paths
      let dStr = '';
      let cx1 = 0;
      let cy1 = 0;
      let cx2 = 0;
      let cy2 = 0;

      if (x_out <= x_in) {
        cx1 = x_out + (x_in - x_out) / 2;
        cy1 = y_out;
        cx2 = x_in - (x_in - x_out) / 2;
        cy2 = y_in;
        dStr = `M ${x_out} ${y_out} C ${cx1} ${y_out}, ${cx2} ${y_in}, ${x_in} ${y_in}`;
      } else {
        // Direct feedback or non-monotonic sequence, curve looping over
        const dx = Math.abs(x_out - x_in) || 40;
        cx1 = x_out + 50;
        cy1 = y_out - Math.min(dx, 80);
        cx2 = x_in - 50;
        cy2 = y_in + Math.min(dx, 80);
        dStr = `M ${x_out} ${y_out} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x_in} ${y_in}`;
      }

      // Exact Bezier midpoint at t = 0.5
      const mx = 0.125 * x_out + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x_in;
      const my = 0.125 * y_out + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y_in;

      const isHigh = 
        hoveredNodeId === fromNode.id || 
        hoveredNodeId === toNode.id || 
        hoveredPathIndex === i;

      // Check if toNode is a validation_gate and any previous node has sandbox tools enabled
      const isDownstreamOfSandbox = toNode.type === 'validation_gate' && nodes.slice(0, i + 1).some(n => 
        n.tools && (n.tools.includes('Code Interpreter Execution') || n.tools.includes('PostgreSQL DB Sandbox'))
      );

      let transitionLabel = undefined;
      if (fromNode.type === 'validation_gate') {
        const metricType = fromNode.validationThresholdType || 'error_rate';
        const val = fromNode.validationThresholdValue || '< 1.5%';
        if (metricType === 'error_rate') {
          transitionLabel = `If Error ${val}`;
        } else if (metricType === 'cost') {
          transitionLabel = `If Cost ${val}`;
        } else if (metricType === 'latency') {
          transitionLabel = `If Latency ${val}`;
        } else {
          transitionLabel = `If ${val}`;
        }
      } else if (fromNode.type === 'router') {
        transitionLabel = fromNode.routerCondition || 'Routing Success';
      }

      // Calculate simulated Cost per 10k executions
      let modelCostVal = 1.50;
      if (fromNode.model === 'claude-3-opus') modelCostVal = 18.50;
      else if (fromNode.model === 'claude-3-5-sonnet') modelCostVal = 4.80;
      else if (fromNode.model === 'claude-3-5-haiku') modelCostVal = 0.45;

      const toolsCostVal = (fromNode.tools || []).reduce((acc, tool) => {
        if (tool === 'PostgreSQL DB Sandbox') return acc + 2.50;
        if (tool === 'Code Interpreter Execution') return acc + 3.00;
        if (tool === 'Web Search Grounding') return acc + 1.25;
        return acc + 0.75;
      }, 0);

      const targetOverhead = toNode.type === 'hitl' ? 12.00 : toNode.type === 'validation_gate' ? 0.75 : 0;
      const totalLinkCost = parseFloat((modelCostVal + toolsCostVal + targetOverhead).toFixed(2));

      const isCostBottleneck = highlightBottlenecks && totalLinkCost > costThreshold;

      // Calculate simulated downstream node latency contribution (in seconds)
      let downstreamModelLatency = 1.0;
      if (toNode.model === 'claude-3-opus') downstreamModelLatency = 2.8;
      else if (toNode.model === 'claude-3-5-sonnet') downstreamModelLatency = 1.3;
      else if (toNode.model === 'claude-3-5-haiku') downstreamModelLatency = 0.4;

      const downstreamToolsLatency = (toNode.tools || []).reduce((acc, tool) => {
        if (tool === 'Code Interpreter Execution') return acc + 1.4;
        if (tool === 'Web Search Grounding') return acc + 1.1;
        if (tool === 'PostgreSQL DB Sandbox') return acc + 0.7;
        if (tool === 'Slack Integration Router') return acc + 0.35;
        if (tool === 'AWS DynamoDB Writer') return acc + 0.25;
        if (tool === 'File IO Workspace Reader') return acc + 0.2;
        return acc + 0.4;
      }, 0);

      const downstreamTypeLatency =
        toNode.type === 'hitl'
          ? 2.5
          : toNode.type === 'validation_gate'
            ? 0.45
            : toNode.type === 'synthesizer'
              ? 0.3
              : 0;

      const downstreamLatency = parseFloat(
        (downstreamModelLatency + downstreamToolsLatency + downstreamTypeLatency).toFixed(2)
      );
      const isLatencyBottleneck = highlightLatencyBottlenecks && downstreamLatency > latencyThreshold;

      paths.push({
        fromId: fromNode.id,
        toId: toNode.id,
        d: dStr,
        isHighlighted: isHigh,
        index: i,
        isDownstreamOfSandbox,
        midpoint: { x: mx, y: my },
        transitionLabel,
        fromType: fromNode.type,
        linkCost: totalLinkCost,
        isCostBottleneck,
        downstreamLatency,
        downstreamNodeName: toNode.name || `Stage ${i + 2}`,
        isLatencyBottleneck
      });
    }

    return paths;
  }, [
    nodes,
    livePositions,
    hoveredNodeId,
    hoveredPathIndex,
    highlightBottlenecks,
    costThreshold,
    highlightLatencyBottlenecks,
    latencyThreshold
  ]);

  const bottleneckCount = flowPaths.filter((p) => p.isCostBottleneck).length;
  const latencyBottleneckCount = flowPaths.filter((p) => p.isLatencyBottleneck).length;

  const handleThresholdInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setThresholdInput(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setCostThreshold(parsed);
    }
  };

  const handleThresholdBlur = () => {
    const parsed = parseFloat(thresholdInput);
    const safeVal = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setCostThreshold(safeVal);
    setThresholdInput(safeVal.toFixed(2));
  };

  const handleLatencyThresholdInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLatencyThresholdInput(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setLatencyThreshold(parsed);
    }
  };

  const handleLatencyThresholdBlur = () => {
    const parsed = parseFloat(latencyThresholdInput);
    const safeVal = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setLatencyThreshold(safeVal);
    setLatencyThresholdInput(safeVal.toFixed(1));
  };

  const handleToggleSnapToGrid = (enabled: boolean) => {
    setSnapToGrid(enabled);
    if (enabled) {
      setCustomPositions((prev) => {
        const next: Record<string, { x: number; y: number }> = {};
        Object.keys(prev).forEach((id) => {
          const pos = prev[id];
          next[id] = snapCoordinate(pos.x, pos.y, true, gridSize);
        });
        return next;
      });
    }
  };

  const handleGridSizeChange = (newSize: number) => {
    setGridSize(newSize);
    if (snapToGrid) {
      setCustomPositions((prev) => {
        const next: Record<string, { x: number; y: number }> = {};
        Object.keys(prev).forEach((id) => {
          const pos = prev[id];
          next[id] = snapCoordinate(pos.x, pos.y, true, newSize);
        });
        return next;
      });
    }
  };

  const handleSwitchLayoutMode = (mode: LayoutMode) => {
    setLayoutMode(mode);
    setCustomPositions({});
  };

  const handleResetLayout = () => {
    setCustomPositions({});
  };

  const handleDragStart = (e: React.MouseEvent, nodeId: string, mode: 'position' | 'reorder' = 'position') => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;

    const scaleX = canvasWidth / rect.width;
    const scaleY = canvasHeight / rect.height;
    const mouseX = (e.clientX - rect.left) * scaleX;
    const mouseY = (e.clientY - rect.top) * scaleY;

    const originalPos = calculatedPositions[nodeId];
    if (!originalPos) return;

    nodesSnapshot.current = [...nodes];
    positionsSnapshot.current = { ...calculatedPositions };
    dragStartClientRef.current = { x: e.clientX, y: e.clientY };
    dragMovedRef.current = false;
    dragModeRef.current = mode;
    dragPositionRef.current = originalPos;

    setDraggedNodeId(nodeId);
    setDragOffset({ x: mouseX - originalPos.x, y: mouseY - originalPos.y });
    setDragPosition(originalPos);
    setHoveredInsertIndex(null);
  };

  useEffect(() => {
    if (!draggedNodeId) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!draggedNodeId || !svgRef.current) return;
      const dist = Math.hypot(
        e.clientX - dragStartClientRef.current.x,
        e.clientY - dragStartClientRef.current.y
      );
      if (dist > 4) {
        dragMovedRef.current = true;
      }

      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = canvasWidth / rect.width;
      const scaleY = canvasHeight / rect.height;
      const mouseX = (e.clientX - rect.left) * scaleX;
      const mouseY = (e.clientY - rect.top) * scaleY;

      const rawX = mouseX - dragOffset.x;
      const rawY = mouseY - dragOffset.y;
      const nextPos = snapCoordinate(rawX, rawY, snapToGrid, gridSize);

      dragPositionRef.current = nextPos;
      setDragPosition(nextPos);

      // Compute sequence reorder target when dragging via the reorder grip handle
      if (dragModeRef.current === 'reorder') {
        const remaining = nodesSnapshot.current.filter(n => n.id !== draggedNodeId);
        let targetIdx = remaining.length;
        for (let i = 0; i < remaining.length; i++) {
          const otherNode = remaining[i];
          const snapPos = positionsSnapshot.current[otherNode.id];
          if (snapPos) {
            const otherCenterX = snapPos.x + cardWidth / 2;
            const currentDragCenterX = nextPos.x + cardWidth / 2;
            if (currentDragCenterX < otherCenterX) {
              targetIdx = i;
              break;
            }
          }
        }
        setHoveredInsertIndex(targetIdx);
      }
    };

    const handleWindowMouseUp = () => {
      if (draggedNodeId && dragMovedRef.current) {
        suppressNextClickRef.current = true;
        const finalPos = snapCoordinate(
          dragPositionRef.current.x,
          dragPositionRef.current.y,
          snapToGrid,
          gridSize
        );
        setCustomPositions((prev) => ({
          ...prev,
          [draggedNodeId]: finalPos
        }));

        if (dragModeRef.current === 'reorder' && hoveredInsertIndex !== null) {
          const remaining = nodesSnapshot.current.filter(n => n.id !== draggedNodeId);
          const newOrdered = [...remaining];
          const draggedNode = nodesSnapshot.current.find(n => n.id === draggedNodeId);
          if (draggedNode) {
            newOrdered.splice(hoveredInsertIndex, 0, draggedNode);
            if (onReorderNodes) {
              onReorderNodes(newOrdered);
            }
          }
        }
      }

      setDraggedNodeId(null);
      setHoveredInsertIndex(null);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [draggedNodeId, dragOffset, hoveredInsertIndex, onReorderNodes, snapCoordinate, snapToGrid, gridSize, canvasWidth, canvasHeight]);

  const handleNodeClick = (nodeId: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onSelectNode(nodeId);
    // Smooth scroll to the elements
    const element = document.getElementById(`node-card-${nodeId}`) || document.getElementById(`node-card-collapsed-${nodeId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const hasCustomPositions = Object.keys(customPositions).length > 0;

  return (
    <div className="bg-white border border-gray-300 rounded-none p-5 space-y-4 shadow-xs" id="widget-pipeline-flowchart">
      {/* Title Bar & Toggle Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-3.5 gap-3">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-none bg-[#1a1a1a] text-white">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 002-2h-2a2 2 0 00-2 2" />
            </svg>
          </div>
          <div>
            <h3 className="text-xs font-sans font-bold uppercase tracking-[0.15em] text-[#1a1a1a]">Pipeline Flowchart Visualizer</h3>
            <p className="text-[10px] font-serif text-gray-450 italic">Interactive topology map built automatically from your active agent workspace.</p>
          </div>
        </div>

        {/* Toggle & View Mode Controllers */}
        <div className="flex flex-wrap items-center gap-3 self-end sm:self-auto justify-end">
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                id="toggle-snap-to-grid"
                type="checkbox"
                checked={snapToGrid}
                onChange={(e) => handleToggleSnapToGrid(e.target.checked)}
                className="sr-only peer"
              />
              <div className="relative w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-[#1a1a1a]"></div>
              <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 peer-checked:text-black">
                <Grid3x3 className={`w-3 h-3 ${snapToGrid ? 'text-[#1a1a1a]' : 'text-gray-400'}`} />
                <span>Snap to Grid</span>
              </span>
            </label>

            {snapToGrid && (
              <select
                id="select-grid-size"
                value={gridSize}
                onChange={(e) => handleGridSizeChange(Number(e.target.value))}
                aria-label="Snap grid cell size"
                className="rounded-none border border-gray-300 bg-white px-1.5 py-0.5 text-[9.5px] font-mono font-bold text-[#1a1a1a] focus:outline-none focus:border-[#1a1a1a] cursor-pointer"
              >
                <option value={20}>20px</option>
                <option value={40}>40px</option>
              </select>
            )}

            {hasCustomPositions && (
              <button
                type="button"
                id="btn-reset-flowchart-layout"
                onClick={handleResetLayout}
                title="Reset manually positioned nodes back to auto-aligned layout"
                className="inline-flex items-center gap-1 px-2 py-0.5 border border-gray-300 bg-white hover:border-[#1a1a1a] text-[9.5px] font-sans font-bold uppercase tracking-wider text-gray-600 hover:text-[#1a1a1a] transition cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTooltips}
              onChange={(e) => setShowTooltips(e.target.checked)}
              className="sr-only peer"
            />
            <div className="relative w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-[#1a1a1a]"></div>
            <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500 peer-checked:text-black">
              Show Tooltips
            </span>
          </label>

          <div className="flex gap-1 bg-gray-100 p-1 rounded-none border border-gray-200">
            <button
              onClick={() => handleSwitchLayoutMode('stage')}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition-all cursor-pointer ${
                layoutMode === 'stage'
                  ? 'bg-white border border-gray-300 text-black shadow-xs'
                  : 'text-gray-400 hover:text-gray-900 border border-transparent'
              }`}
            >
              <Layers className="h-3 w-3" />
              <span>Logic-Group Map</span>
            </button>
            <button
              onClick={() => handleSwitchLayoutMode('sequential')}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-sans font-bold uppercase tracking-wider transition-all cursor-pointer ${
                layoutMode === 'sequential'
                  ? 'bg-white border border-gray-300 text-black shadow-xs'
                  : 'text-gray-400 hover:text-gray-900 border border-transparent'
              }`}
            >
              <Footprints className="h-3 w-3" />
              <span>Step Chain</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cost & Latency Bottleneck Risk Highlight Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 bg-gray-50/80 border border-gray-200">
        <div className="flex flex-wrap items-center gap-4">
          {/* Cost Bottleneck Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                id="toggle-cost-bottlenecks"
                type="checkbox"
                checked={highlightBottlenecks}
                onChange={(e) => setHighlightBottlenecks(e.target.checked)}
                className="sr-only peer"
              />
              <div className="relative w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-red-600"></div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600 peer-checked:text-red-700">
                <AlertTriangle className={`w-3 h-3 ${highlightBottlenecks ? 'text-red-600' : 'text-gray-400'}`} />
                <span>Cost Risk</span>
              </span>
            </label>

            <div className={`flex items-center gap-1.5 transition-opacity ${highlightBottlenecks ? 'opacity-100' : 'opacity-55'}`}>
              <label
                htmlFor="input-cost-threshold"
                className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500"
              >
                Max
              </label>
              <div className={`flex items-center bg-white border ${highlightBottlenecks ? 'border-red-300 focus-within:border-red-600' : 'border-gray-300 focus-within:border-[#1a1a1a]'} transition-colors`}>
                <span className="px-1.5 text-[10px] font-mono font-bold text-gray-400 select-none">$</span>
                <input
                  id="input-cost-threshold"
                  type="number"
                  min="0"
                  step="0.50"
                  value={thresholdInput}
                  onChange={handleThresholdInputChange}
                  onBlur={handleThresholdBlur}
                  aria-label="Cost per 10k threshold in USD"
                  className="w-14 py-0.5 pr-1 text-[11px] font-mono font-bold text-[#1a1a1a] bg-transparent focus:outline-none"
                />
                <span className="px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider text-gray-400 bg-gray-50 border-l border-gray-200 select-none">
                  / 10K
                </span>
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-gray-300" aria-hidden="true" />

          {/* Latency Glow Bottleneck Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                id="toggle-latency-bottlenecks"
                type="checkbox"
                checked={highlightLatencyBottlenecks}
                onChange={(e) => setHighlightLatencyBottlenecks(e.target.checked)}
                className="sr-only peer"
              />
              <div className="relative w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-orange-500"></div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600 peer-checked:text-orange-700">
                <Clock className={`w-3 h-3 ${highlightLatencyBottlenecks ? 'text-orange-500' : 'text-gray-400'}`} />
                <span>Latency Glow</span>
              </span>
            </label>

            <div className={`flex items-center gap-1.5 transition-opacity ${highlightLatencyBottlenecks ? 'opacity-100' : 'opacity-55'}`}>
              <label
                htmlFor="input-latency-threshold"
                className="text-[10px] font-sans font-bold uppercase tracking-wider text-gray-500"
              >
                Max
              </label>
              <div className={`flex items-center bg-white border ${highlightLatencyBottlenecks ? 'border-orange-300 focus-within:border-orange-500' : 'border-gray-300 focus-within:border-[#1a1a1a]'} transition-colors`}>
                <input
                  id="input-latency-threshold"
                  type="number"
                  min="0"
                  step="0.1"
                  value={latencyThresholdInput}
                  onChange={handleLatencyThresholdInputChange}
                  onBlur={handleLatencyThresholdBlur}
                  aria-label="Downstream node latency threshold in seconds"
                  className="w-12 py-0.5 pl-1.5 pr-1 text-[11px] font-mono font-bold text-[#1a1a1a] bg-transparent focus:outline-none"
                />
                <span className="px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider text-gray-400 bg-gray-50 border-l border-gray-200 select-none">
                  SEC
                </span>
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-gray-300" aria-hidden="true" />

          {/* Compute & Cost Heat Map Toggle */}
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              id="toggle-node-heatmap"
              type="checkbox"
              checked={showHeatMap}
              onChange={(e) => setShowHeatMap(e.target.checked)}
              className="sr-only peer"
            />
            <div className="relative w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-rose-600"></div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider text-gray-600 peer-checked:text-rose-700">
              <Flame className={`w-3 h-3 ${showHeatMap ? 'text-rose-600' : 'text-gray-400'}`} />
              <span>Heat Map</span>
            </span>
          </label>
        </div>

        {nodes.length > 1 && (
          <div className="flex flex-wrap items-center gap-3 text-[10px] font-sans uppercase tracking-wider">
            {highlightBottlenecks && (
              bottleneckCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-bold text-red-700">
                  <span className="w-2 h-2 bg-red-600 inline-block animate-pulse"></span>
                  {bottleneckCount} Cost &gt; ${costThreshold.toFixed(2)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                  <span className="w-2 h-2 bg-emerald-500 inline-block"></span>
                  Cost &le; ${costThreshold.toFixed(2)}
                </span>
              )
            )}
            {highlightLatencyBottlenecks && (
              latencyBottleneckCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-bold text-orange-700">
                  <span className="w-2 h-2 bg-orange-500 inline-block animate-pulse shadow-[0_0_6px_#f97316]"></span>
                  {latencyBottleneckCount} Slow &gt; {latencyThreshold.toFixed(1)}s
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                  <span className="w-2 h-2 bg-emerald-500 inline-block"></span>
                  Latency &le; {latencyThreshold.toFixed(1)}s
                </span>
              )
            )}
            {!highlightBottlenecks && !highlightLatencyBottlenecks && !showHeatMap && (
              <span className="font-semibold text-gray-400">
                Alerts paused
              </span>
            )}
          </div>
        )}
      </div>

      {/* Heat Map Scale Legend Strip */}
      {showHeatMap && nodes.length > 0 && (
        <div
          id="flowchart-heatmap-legend"
          className="flex flex-wrap items-center justify-between gap-3 px-3 py-1.5 bg-white border border-gray-200 text-[9.5px] font-sans"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#1a1a1a]">
              <Flame className="w-3 h-3 text-rose-600" />
              Node Complexity &amp; Cost Heat Map:
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold uppercase tracking-wider">
                <span className="w-2.5 h-2.5 bg-emerald-500/30 border border-emerald-600 inline-block" />
                Low
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-bold uppercase tracking-wider">
                <span className="w-2.5 h-2.5 bg-yellow-400/35 border border-yellow-600 inline-block" />
                Mod
              </span>
              <span className="inline-flex items-center gap-1 text-orange-700 font-bold uppercase tracking-wider">
                <span className="w-2.5 h-2.5 bg-orange-500/35 border border-orange-600 inline-block" />
                High
              </span>
              <span className="inline-flex items-center gap-1 text-red-700 font-bold uppercase tracking-wider">
                <span className="w-2.5 h-2.5 bg-red-600/35 border border-red-600 inline-block" />
                Peak
              </span>
            </div>
          </div>

          {nodeHeatMap.peakNode && (
            <div className="flex items-center gap-1.5 text-[9.5px] font-mono">
              <span className="uppercase font-sans font-bold tracking-wider text-gray-400">Peak Node:</span>
              <span className="font-bold text-red-700">{nodeHeatMap.peakNode.name}</span>
              <span className="text-gray-500">
                (${nodeHeatMap.peakNode.data.costPer10k.toFixed(2)}/10k · {nodeHeatMap.peakNode.data.percent}% load)
              </span>
            </div>
          )}
        </div>
      )}

      {nodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed border-gray-300 rounded-none bg-gray-50/50">
          <HelpCircle className="h-7 w-7 text-gray-300 mb-2" />
          <h4 className="text-xs font-sans font-bold uppercase tracking-wider text-gray-700">No Flow Nodes to Connect</h4>
          <p className="text-[10px] font-serif text-gray-400 max-w-xs mt-1 leading-normal">
            Add triggering events or worker agents above to view real-time architectural connection lines automatically.
          </p>
        </div>
      ) : (
        <div className="relative overflow-x-auto w-full bg-slate-50/40 border border-gray-200 p-1 select-none">
          {/* Scroll instruction for smaller screens */}
          <div className="absolute right-3 top-3 text-[9px] bg-[#1a1a1a]/85 text-white font-sans px-2 py-0.5 pointer-events-none lg:hidden border border-[#1a1a1a] uppercase tracking-wider animate-pulse">
            Swipe to scroll
          </div>

          <div className="relative min-w-[920px] mx-auto" style={{ width: canvasWidth }}>
            <svg 
              ref={svgRef}
              className="mx-auto block overflow-visible"
              width={canvasWidth} 
              height={canvasHeight}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
            >
            <defs>
              <marker
                id="marker-arrow"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#1a1a1a" />
              </marker>
              <marker
                id="marker-arrow-high"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#c2410c" />
              </marker>
              <marker
                id="marker-arrow-bottleneck"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#dc2626" />
              </marker>
              <marker
                id="marker-arrow-latency"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#ea580c" />
              </marker>

              {/* Soft orange outer glow filter for time-critical latency bottlenecks */}
              <filter id="orange-latency-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3.5" result="orangeBlur" />
                <feMerge>
                  <feMergeNode in="orangeBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Thermal glow filter for high-consumption heat map nodes */}
              <filter id="heatmap-node-glow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="4" result="heatBlur" />
                <feMerge>
                  <feMergeNode in="heatBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Grid background behind flow lines (scales dynamically with Snap-to-Grid size) */}
              <pattern id="flow-grid" width={gridSize} height={gridSize} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${gridSize} 0 L 0 0 0 ${gridSize}`}
                  fill="none"
                  stroke={snapToGrid ? '#e5e7eb' : '#f1f1ee'}
                  strokeWidth="1"
                />
                {snapToGrid && (
                  <circle cx="0" cy="0" r="1.15" fill="#cbd5e1" />
                )}
              </pattern>
            </defs>

            {/* Background pattern */}
            <rect width="100%" height="100%" fill="url(#flow-grid)" />

            {/* Stage columns helper text overlay */}
            {layoutMode === 'stage' && (
              <g className="text-[9px] font-sans font-bold uppercase tracking-widest text-gray-300">
                <text x="114" y="24" textAnchor="middle">Ingest</text>
                <text x="294" y="24" textAnchor="middle">Steer</text>
                <text x="474" y="24" textAnchor="middle">Process</text>
                <text x="654" y="24" textAnchor="middle">Review</text>
                <text x="834" y="24" textAnchor="middle">synthesize</text>

                {/* Subdued separators */}
                <line x1="184" y1="15" x2="184" y2={canvasHeight - 15} stroke="#eaeaea" strokeWidth="1" strokeDasharray="2,2" />
                <line x1="364" y1="15" x2="364" y2={canvasHeight - 15} stroke="#eaeaea" strokeWidth="1" strokeDasharray="2,2" />
                <line x1="544" y1="15" x2="544" y2={canvasHeight - 15} stroke="#eaeaea" strokeWidth="1" strokeDasharray="2,2" />
                <line x1="724" y1="15" x2="724" y2={canvasHeight - 15} stroke="#eaeaea" strokeWidth="1" strokeDasharray="2,2" />
              </g>
            )}

            {/* Draw Wires/Connectors first so they stand behind the cards */}
            {flowPaths.map((path) => (
              <g key={`path-${path.index}`}>
                {/* Pulsing orange glow layer for downstream latency bottlenecks */}
                {path.isLatencyBottleneck && (
                  <g className="pointer-events-none">
                    <path
                      d={path.d}
                      fill="none"
                      stroke="#f97316"
                      strokeWidth="8.5"
                      strokeLinecap="round"
                      filter="url(#orange-latency-glow)"
                      opacity="0.55"
                    >
                      <animate
                        attributeName="opacity"
                        values="0.22;0.82;0.22"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="stroke-width"
                        values="5.5;10;5.5"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={path.d}
                      fill="none"
                      stroke="#fb923c"
                      strokeWidth="3.8"
                      strokeLinecap="round"
                      opacity="0.65"
                    >
                      <animate
                        attributeName="opacity"
                        values="0.3;0.9;0.3"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                    </path>
                  </g>
                )}

                {/* Red pulsating halo layer for governance checks or cost bottlenecks */}
                {(path.isDownstreamOfSandbox || (path.isCostBottleneck && !path.isLatencyBottleneck)) && (
                  <path
                    d={path.d}
                    fill="none"
                    stroke={path.isCostBottleneck ? '#dc2626' : '#f43f5e'}
                    strokeWidth={path.isCostBottleneck ? '6' : '5.5'}
                    strokeLinecap="round"
                    className={path.isCostBottleneck ? 'opacity-25 animate-pulse' : 'opacity-40 animate-pulse'}
                    style={{ animationDuration: '1.2s' }}
                  />
                )}

                {/* Thick background interactive line */}
                <path
                  d={path.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="12"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredPathIndex(path.index)}
                  onMouseLeave={() => setHoveredPathIndex(null)}
                >
                  <title>
                    {`Downstream Node (${path.downstreamNodeName}): ${(path.downstreamLatency ?? 0).toFixed(2)}s latency | Link Cost: $${(path.linkCost ?? 0).toFixed(2)} / 10k`}
                  </title>
                </path>
                
                {/* Main Visible Connector Path */}
                <path
                  d={path.d}
                  fill="none"
                  stroke={
                    path.isCostBottleneck
                      ? path.isHighlighted
                        ? '#b91c1c'
                        : '#dc2626'
                      : path.isLatencyBottleneck
                        ? path.isHighlighted
                          ? '#c2410c'
                          : '#ea580c'
                        : path.isHighlighted
                          ? '#c2410c'
                          : path.isDownstreamOfSandbox
                            ? '#e11d48'
                            : '#7f8c8d'
                  }
                  strokeWidth={
                    path.isHighlighted
                      ? '2.8'
                      : path.isCostBottleneck || path.isLatencyBottleneck
                        ? '2.2'
                        : path.isDownstreamOfSandbox
                          ? '1.8'
                          : '1.5'
                  }
                  strokeDasharray={
                    path.isCostBottleneck || path.isLatencyBottleneck || path.isHighlighted || path.isDownstreamOfSandbox
                      ? '0'
                      : '4,3'
                  }
                  markerEnd={`url(#${
                    path.isCostBottleneck
                      ? 'marker-arrow-bottleneck'
                      : path.isLatencyBottleneck
                        ? 'marker-arrow-latency'
                        : path.isHighlighted
                          ? 'marker-arrow-high'
                          : 'marker-arrow'
                  })`}
                  className="transition-all duration-150"
                />

                {/* Pulsing Alert Icon badge centered right on the connector path */}
                {path.isDownstreamOfSandbox && path.midpoint && (
                  <g 
                    transform={`translate(${path.midpoint.x}, ${path.midpoint.y})`}
                    className="cursor-help"
                  >
                    <g className="animate-scale-fade" style={{ transformOrigin: '0px 0px' }}>
                      {/* Ring Pulsing around alert badge */}
                      <circle r="8.5" fill="none" stroke="#f43f5e" strokeWidth="1.5" className="animate-ping animate-duration-1200" opacity="0.7" />
                      {/* Solid Background */}
                      <circle r="7" fill="#fff1f2" stroke="#e11d48" strokeWidth="1.5" />
                      
                      {/* Exclamation point mark */}
                      <rect x="-0.8" y="-3.5" width="1.6" height="3.5" fill="#e11d48" rx="0.3" />
                      <circle cx="0" cy="1.8" r="0.95" fill="#e11d48" />
                    </g>
                    
                    <title>Safety Governance: Validation Gate down-stream of Sandboxed Compute</title>
                  </g>
                )}

                {/* Visual Transition Label Badge starting from Validation Gate or Router */}
                {path.transitionLabel && path.midpoint && (
                  <g 
                    transform={`translate(${path.midpoint.x}, ${path.midpoint.y})`}
                    className="cursor-default select-none animate-scale-fade"
                    style={{ transformOrigin: '0px 0px' }}
                  >
                    {(() => {
                      const isValGate = path.fromType === 'validation_gate';
                      const bg = isValGate ? '#fff1f2' : '#e0e7ff';
                      const stroke = isValGate ? '#fda4af' : '#a5b4fc';
                      const textCol = isValGate ? '#9f1239' : '#312e81';
                      const labelText = path.transitionLabel || '';
                      
                      const pillW = Math.max(60, labelText.length * 5.6 + 10);
                      const pillH = 15;
                      const yOffset = path.isDownstreamOfSandbox ? -24 : -14;
                      
                      return (
                        <g>
                          <rect
                            x={-pillW / 2}
                            y={yOffset - pillH / 2}
                            width={pillW}
                            height={pillH}
                            rx="3"
                            fill={bg}
                            stroke={stroke}
                            strokeWidth="1"
                            className="transition-colors duration-150 shadow-xs"
                          />
                          <text
                            x="0"
                            y={yOffset}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={textCol}
                            className="font-sans font-bold tracking-wider uppercase select-none pointer-events-none"
                            style={{ fontSize: '7.5px' }}
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                )}

                {/* Cost per 10k Throughput Metric Badge */}
                {path.midpoint && (
                  <g 
                    transform={`translate(${path.midpoint.x}, ${path.midpoint.y})`}
                    className="cursor-help select-none animate-scale-fade"
                    style={{ transformOrigin: '0px 0px' }}
                  >
                    {(() => {
                      const cost = path.linkCost || 0;
                      const labelText = `$${cost.toFixed(2)} / 10K`;
                      
                      const isBottleneck = Boolean(path.isCostBottleneck);
                      const isHighCost = cost >= 10.0;
                      const isLowCost = cost < 3.0;
                      
                      let bg = '#f8fafc'; // slate-50
                      let stroke = '#cbd5e1'; // slate-300
                      let textCol = '#475569'; // slate-600
                      let badgeTitle = `Standard Transition Cost: $${cost.toFixed(2)} per 10,000 executions.`;

                      if (isBottleneck) {
                        bg = '#fef2f2'; // red-50
                        stroke = '#dc2626'; // red-600
                        textCol = '#b91c1c'; // red-700
                        badgeTitle = `Architectural Bottleneck Alert: $${cost.toFixed(2)} / 10k exceeds your $${costThreshold.toFixed(2)} threshold.`;
                      } else if (isHighCost) {
                        bg = '#fffbeb'; // amber-50
                        stroke = '#d97706'; // amber-600
                        textCol = '#b45309'; // amber-700
                        badgeTitle = `High Transition Cost WARNING: $${cost.toFixed(2)} per 10,000 executions. Heavy compute model or automated compliance overhead!`;
                      } else if (isLowCost) {
                        bg = '#f0fdf4'; // emerald-50
                        stroke = '#a7f3d0'; // emerald-200
                        textCol = '#15803d'; // emerald-700
                        badgeTitle = `Highly Optimized Transition Cost: $${cost.toFixed(2)} per 10,000 executions. High-efficiency node sequence.`;
                      }

                      const pillW = labelText.length * 5.0 + 8;
                      const pillH = 13;
                      // Place below the line at +13
                      const yOffset = 13;

                      return (
                        <g>
                          <title>{badgeTitle}</title>
                          <rect
                            x={-pillW / 2}
                            y={yOffset - pillH / 2}
                            width={pillW}
                            height={pillH}
                            rx="3"
                            fill={bg}
                            stroke={stroke}
                            strokeWidth={isBottleneck ? '1.25' : '1'}
                            strokeDasharray={!isBottleneck && isHighCost ? '2,1.5' : undefined}
                            className="transition-all duration-150 shadow-xs hover:stroke-[#1a1a1a]"
                          />
                          <text
                            x="0"
                            y={yOffset}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={textCol}
                            className={`font-sans ${isBottleneck || isHighCost ? 'font-extrabold' : 'font-bold'} uppercase select-none pointer-events-none`}
                            style={{ fontSize: '7.2px', letterSpacing: '0.02em' }}
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                )}

                {/* Downstream Latency Bottleneck Micro-Badge */}
                {path.isLatencyBottleneck && path.midpoint && (
                  <g
                    transform={`translate(${path.midpoint.x}, ${path.midpoint.y})`}
                    className="cursor-help select-none animate-scale-fade"
                    style={{ transformOrigin: '0px 0px' }}
                  >
                    {(() => {
                      const latencyVal = path.downstreamLatency ?? 0;
                      const latLabel = `${latencyVal.toFixed(1)}S LAG`;
                      const pillW = latLabel.length * 4.8 + 12;
                      const pillH = 12;
                      const yOffset = 27;

                      return (
                        <g>
                          <title>
                            {`Time-Critical Bottleneck: Downstream node "${path.downstreamNodeName}" contributes ${latencyVal.toFixed(2)}s latency, exceeding your ${latencyThreshold.toFixed(1)}s threshold.`}
                          </title>
                          <rect
                            x={-pillW / 2}
                            y={yOffset - pillH / 2}
                            width={pillW}
                            height={pillH}
                            rx="3"
                            fill="#fff7ed"
                            stroke="#f97316"
                            strokeWidth="1.2"
                            className="transition-all duration-150"
                          />
                          <circle cx={-pillW / 2 + 5} cy={yOffset} r="2" fill="#f97316">
                            <animate
                              attributeName="opacity"
                              values="0.35;1;0.35"
                              dur="1.5s"
                              repeatCount="indefinite"
                            />
                          </circle>
                          <text
                            x="3"
                            y={yOffset}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#c2410c"
                            className="font-sans font-extrabold uppercase select-none pointer-events-none"
                            style={{ fontSize: '6.8px', letterSpacing: '0.03em' }}
                          >
                            {latLabel}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                )}

                {/* Optional loop numbers */}
                <circle
                  cx={path.index % 2 === 0 ? 100 : 200} // Dummy center point or placeholder
                  cy={100}
                  r="0" // keep hidden but structure clean
                />
              </g>
            ))}

            {/* Live Snap-to-Grid Alignment Guides & Snap Preview Frame while dragging */}
            {draggedNodeId && (
              <g className="pointer-events-none">
                {snapToGrid && (
                  <>
                    {/* Horizontal & vertical grid alignment crosshairs */}
                    <line
                      x1="0"
                      y1={dragPosition.y}
                      x2={canvasWidth}
                      y2={dragPosition.y}
                      stroke="#0ea5e9"
                      strokeWidth="1"
                      strokeDasharray="3,3"
                      opacity="0.65"
                    />
                    <line
                      x1={dragPosition.x}
                      y1="0"
                      x2={dragPosition.x}
                      y2={canvasHeight}
                      stroke="#0ea5e9"
                      strokeWidth="1"
                      strokeDasharray="3,3"
                      opacity="0.65"
                    />
                    {/* Snap Target Bounding Outline */}
                    <rect
                      x={dragPosition.x}
                      y={dragPosition.y}
                      width={cardWidth}
                      height={cardHeight}
                      fill="#0ea5e9"
                      fillOpacity="0.06"
                      stroke="#0284c7"
                      strokeWidth="1.5"
                      strokeDasharray="4,3"
                    />
                  </>
                )}
                {/* Live Coordinate & Snap Readout Chip */}
                <g transform={`translate(${dragPosition.x}, ${Math.max(16, dragPosition.y - 6)})`}>
                  <rect
                    x="0"
                    y="-13"
                    width={snapToGrid ? '98' : '74'}
                    height="13"
                    rx="1.5"
                    fill="#1a1a1a"
                  />
                  <text
                    x="5"
                    y="-6.3"
                    dominantBaseline="central"
                    fill="#ffffff"
                    className="font-mono font-bold uppercase"
                    style={{ fontSize: '7.5px' }}
                  >
                    {snapToGrid
                      ? `X:${dragPosition.x} Y:${dragPosition.y} · GRID`
                      : `X:${dragPosition.x} Y:${dragPosition.y}`}
                  </text>
                </g>
              </g>
            )}

            {/* Render Drop Slot Placeholder when reordering via grip handle */}
            {draggedNodeId && dragModeRef.current === 'reorder' && hoveredInsertIndex !== null && (() => {
              const remaining = nodesSnapshot.current.filter(n => n.id !== draggedNodeId);
              let dropSlotX = 0;
              let dropSlotY = 0;
              if (remaining.length === 0) {
                dropSlotX = (canvasWidth - cardWidth) / 2;
                dropSlotY = (canvasHeight - cardHeight) / 2;
              } else if (hoveredInsertIndex < remaining.length) {
                const nextNode = remaining[hoveredInsertIndex];
                const pos = positionsSnapshot.current[nextNode.id] || { x: 0, y: 0 };
                dropSlotX = pos.x - 12;
                dropSlotY = pos.y + 4;
              } else {
                const prevNode = remaining[remaining.length - 1];
                const pos = positionsSnapshot.current[prevNode.id] || { x: 0, y: 0 };
                dropSlotX = pos.x + cardWidth + 12;
                dropSlotY = pos.y + 4;
              }

              return (
                <rect
                  className="stroke-amber-500 fill-amber-500/5 animate-pulse"
                  x={dropSlotX}
                  y={dropSlotY}
                  width={cardWidth}
                  height={cardHeight}
                  rx="2"
                  strokeWidth="2"
                  strokeDasharray="4,4"
                />
              );
            })()}

            {/* Render Nodes Cards */}
            {[...nodes]
              .sort((a, b) => {
                if (a.id === draggedNodeId) return 1;
                if (b.id === draggedNodeId) return -1;
                return 0;
              })
              .map((node) => {
                const sequenceIndex = nodes.findIndex(n => n.id === node.id);
                const pos = livePositions[node.id];
                if (!pos) return null;

                const isHovered = hoveredNodeId === node.id || node.id === draggedNodeId;
                const nodeInfo = nodeTypesInfo[node.type] || nodeTypesInfo.worker;
                const NodeIconSymbol = nodeInfo.icon;
                const heat = showHeatMap ? nodeHeatMap.byId[node.id] : undefined;
                const dryRunStatus = dryRunNodeStates?.[node.id];
                const dryRunVisual =
                  dryRunStatus && dryRunStatus !== 'idle'
                    ? dryRunStatus === 'running'
                      ? { stroke: '#0284c7', bg: '#0284c7', label: 'RUN' }
                      : dryRunStatus === 'passed'
                        ? { stroke: '#059669', bg: '#059669', label: 'PASS' }
                        : dryRunStatus === 'retried'
                          ? { stroke: '#ea580c', bg: '#ea580c', label: 'RETRY' }
                          : dryRunStatus === 'paused'
                            ? { stroke: '#d97706', bg: '#d97706', label: 'HITL' }
                            : { stroke: '#dc2626', bg: '#dc2626', label: dryRunStatus === 'blocked' ? 'BLOCK' : 'DLQ' }
                    : null;

                return (
                  <g
                    key={node.id}
                    id={`flowchart-g-node-${node.id}`}
                    transform={node.id === draggedNodeId ? `translate(${pos.x}, ${pos.y})` : `translate(${pos.y !== undefined ? pos.x : 0}, ${pos.y !== undefined ? pos.y : 0})`}
                    className={`group select-none ${node.id === draggedNodeId ? 'cursor-grabbing filter drop-shadow-md opacity-95' : 'cursor-grab'}`}
                    onMouseDown={(e) => handleDragStart(e, node.id, 'position')}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onClick={() => !draggedNodeId && handleNodeClick(node.id)}
                  >
                  {/* Live Dry-Run Execution Ring & Badge */}
                  {dryRunVisual && (
                    <g className="pointer-events-none">
                      <rect
                        x="-4"
                        y="-4"
                        width={cardWidth + 8}
                        height={cardHeight + 8}
                        fill="none"
                        stroke={dryRunVisual.stroke}
                        strokeWidth={dryRunStatus === 'running' || dryRunStatus === 'paused' ? '2.5' : '1.8'}
                        strokeDasharray={dryRunStatus === 'running' ? '5 3' : undefined}
                      >
                        {(dryRunStatus === 'running' || dryRunStatus === 'paused') && (
                          <animate
                            attributeName="opacity"
                            values="0.35;1;0.35"
                            dur="1.1s"
                            repeatCount="indefinite"
                          />
                        )}
                      </rect>
                      <rect
                        x="0"
                        y="-14"
                        width="34"
                        height="12"
                        fill={dryRunVisual.bg}
                      />
                      <text
                        x="17"
                        y="-8"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="white"
                        className="font-mono font-bold select-none"
                        style={{ fontSize: '7px' }}
                      >
                        {dryRunVisual.label}
                      </text>
                    </g>
                  )}

                  {/* Heat map thermal halo for high/peak consumption nodes */}
                  {heat && (heat.tier === 'peak' || heat.tier === 'high') && (
                    <rect
                      x="-2.5"
                      y="-2.5"
                      width={cardWidth + 5}
                      height={cardHeight + 5}
                      fill="none"
                      stroke={heat.glowColor}
                      strokeWidth={heat.tier === 'peak' ? '3.5' : '2.5'}
                      filter="url(#heatmap-node-glow)"
                      opacity={heat.tier === 'peak' ? '0.6' : '0.4'}
                      className="pointer-events-none"
                    >
                      {heat.tier === 'peak' && (
                        <animate
                          attributeName="opacity"
                          values="0.3;0.75;0.3"
                          dur="1.8s"
                          repeatCount="indefinite"
                        />
                      )}
                    </rect>
                  )}

                  {/* Subtle dropshadow container */}
                  <rect
                    width={cardWidth}
                    height={cardHeight}
                    fill={heat ? heat.accentColor : '#1a1a1a'}
                    x="2"
                    y="2"
                    className={heat ? 'opacity-20 group-hover:opacity-30 transition-opacity' : 'opacity-10 group-hover:opacity-20 transition-opacity'}
                  />

                  {/* Node Background */}
                  <rect
                    width={cardWidth}
                    height={cardHeight}
                    fill="white"
                    stroke={isHovered ? '#1a1a1a' : heat ? heat.borderColor : '#d1d5db'}
                    strokeWidth={isHovered ? '2' : heat && heat.tier === 'peak' ? '2' : heat ? '1.6' : '1.2'}
                    className="transition-all duration-150"
                  />

                  {/* Translucent Heat Map Tint Overlay */}
                  {heat && (
                    <>
                      <rect
                        width={cardWidth}
                        height={cardHeight}
                        fill={heat.overlayFill}
                        opacity={heat.overlayOpacity}
                        className="pointer-events-none transition-all duration-200"
                      />
                      {/* Bottom relative consumption meter track & fill */}
                      <rect
                        x="4"
                        y={cardHeight - 3.5}
                        width={cardWidth - 4}
                        height="3.5"
                        fill="#e2e8f0"
                        opacity="0.7"
                        className="pointer-events-none"
                      />
                      <rect
                        x="4"
                        y={cardHeight - 3.5}
                        width={Math.max(8, (cardWidth - 4) * heat.intensity)}
                        height="3.5"
                        fill={heat.accentColor}
                        className="pointer-events-none transition-all duration-300"
                      />
                    </>
                  )}

                  {/* Left accent strip */}
                  <rect
                    width="4"
                    height={cardHeight}
                    fill={heat ? heat.accentColor : nodeInfo.border}
                  />

                  {/* Grip Vertical Handle */}
                  <g
                    onMouseDown={(e) => handleDragStart(e, node.id, 'reorder')}
                    className="cursor-grab active:cursor-grabbing hover:bg-gray-100 transition-colors"
                    title="Drag handle: Reorder sequence step & align to grid"
                  >
                    {/* Hover area */}
                    <rect x={cardWidth - 42} y="1" width="18" height="14" fill="transparent" />
                    {/* 6-dot matrix */}
                    <circle cx={cardWidth - 36} cy="4" r="1.1" fill="#718096" />
                    <circle cx={cardWidth - 31} cy="4" r="1.1" fill="#718096" />
                    <circle cx={cardWidth - 36} cy="8" r="1.1" fill="#718096" />
                    <circle cx={cardWidth - 31} cy="8" r="1.1" fill="#718096" />
                    <circle cx={cardWidth - 36} cy="12" r="1.1" fill="#718096" />
                    <circle cx={cardWidth - 31} cy="12" r="1.1" fill="#718096" />
                  </g>

                  {/* Sequence step badge (small square top-right) */}
                  <rect
                    x={cardWidth - 20}
                    y="0"
                    width="20"
                    height="16"
                    fill="#1a1a1a"
                  />
                  <text
                    x={cardWidth - 10}
                    y="11"
                    fill="white"
                    textAnchor="middle"
                    className="font-mono text-[9px] font-bold"
                  >
                    {sequenceIndex + 1}
                  </text>

                  {/* Priority Badge (P1-P4) */}
                  {(() => {
                    const prioMeta = PRIORITY_META[getEffectivePriority(node)];
                    return (
                      <g transform={`translate(${cardWidth - 65}, 2)`}>
                        <rect
                          width="20"
                          height="12"
                          rx="1.5"
                          fill={prioMeta.svgBg}
                          stroke={prioMeta.svgStroke}
                          strokeWidth="0.9"
                        />
                        <text
                          x="10"
                          y="6.2"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={prioMeta.svgText}
                          className="font-mono font-bold select-none pointer-events-none"
                          style={{ fontSize: '7.2px' }}
                        >
                          {prioMeta.code}
                        </text>
                      </g>
                    );
                  })()}

                  {/* Mini Node Icon & Title Type */}
                  <g transform="translate(10, 14)">
                    <rect
                      width="14"
                      height="14"
                      fill={nodeInfo.bg}
                      stroke={nodeInfo.border}
                      strokeWidth="0.8"
                    />
                    {/* Tiny representation of icon */}
                    <circle cx="7" cy="7" r="3" fill={nodeInfo.border} className="opacity-75" />
                    
                    <text
                      x="20"
                      y="11"
                      fill={nodeInfo.text}
                      className="font-sans text-[8px] font-bold uppercase tracking-wider"
                    >
                      {nodeInfo.label}
                    </text>
                  </g>

                  {/* Heat Map Load Chip (top-right below step badge, zero overlap) */}
                  {heat && (
                    <g transform={`translate(${cardWidth - 43}, 18)`} className="pointer-events-none">
                      <rect
                        width="38"
                        height="12"
                        rx="1.5"
                        fill={heat.badgeBg}
                        stroke={heat.borderColor}
                        strokeWidth="0.9"
                      />
                      <circle cx="5.5" cy="6" r="2.2" fill={heat.accentColor} />
                      <text
                        x="22.5"
                        y="6.2"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={heat.badgeText}
                        className="font-mono font-extrabold select-none"
                        style={{ fontSize: '6.8px' }}
                      >
                        {`${heat.tierLabel} ${heat.percent}%`}
                      </text>
                    </g>
                  )}

                  {/* Custom Name / Tag */}
                  <text
                    x="10"
                    y="43"
                    fill="#1a1a1a"
                    className="font-sans font-bold text-[10px] uppercase tracking-wide truncate"
                    width={cardWidth - 25}
                  >
                    {node.name.length > 20 ? `${node.name.substring(0, 18)}...` : node.name || `Stage ${sequenceIndex + 1}`}
                  </text>

                  {/* Subtext info: model / tags */}
                  <g transform="translate(10, 55)">
                    {node.pipelineStageTag ? (
                      <g>
                        {/* Little label with tag inline */}
                        <text
                          x="0"
                          y="0"
                          fill="#047857"
                          className="font-sans text-[7.5px] font-bold uppercase tracking-wider text-emerald-850"
                        >
                          🏷️ {node.pipelineStageTag.length > 20 ? `${node.pipelineStageTag.substring(0, 18)}...` : node.pipelineStageTag}
                        </text>
                      </g>
                    ) : node.type === 'validation_gate' && node.validationThresholdValue ? (
                      <text
                        x="0"
                        y="0"
                        fill="#be123c"
                        className="font-sans text-[7.5px] font-bold uppercase tracking-wider text-rose-850"
                      >
                        🎯 {node.validationThresholdType === 'cost' ? 'Cost' : node.validationThresholdType === 'latency' ? 'Latency' : 'Limit'}: {node.validationThresholdValue}
                      </text>
                    ) : (
                      <text
                        x="0"
                        y="0"
                        fill="#718096"
                        className="font-mono text-[8px]"
                      >
                        {node.model.replace('claude-3-5-', '').replace('claude-3-', '')}
                      </text>
                    )}
                  </g>

                  {/* Horizontal mini lights indicating active tools */}
                  {node.tools.length > 0 && (
                    <g transform={`translate(${cardWidth - 28}, 49)`}>
                      {node.tools.slice(0, 3).map((_, toolIdx) => (
                        <circle
                          key={toolIdx}
                          cx={toolIdx * 6}
                          cy="0"
                          r="2.2"
                          fill="#3182ce"
                          className="animate-pulse"
                          style={{ animationDelay: `${toolIdx * 150}ms` }}
                        />
                      ))}
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Absolute overlay tooltips */}
          {showTooltips && !draggedNodeId && nodes.map((node) => {
            if (hoveredNodeId !== node.id) return null;
            const pos = livePositions[node.id];
            if (!pos) return null;

            const heatInfo = showHeatMap ? nodeHeatMap.byId[node.id] : undefined;

            return (
              <div
                key={`tooltip-${node.id}`}
                className="absolute pointer-events-none z-30 bg-white border-2 border-[#1a1a1a] p-3 shadow-md w-64 animate-fade-in text-left text-xs"
                style={{
                  left: `${pos.x + cardWidth / 2 - 120}px`, // centered relative to card
                  top: `${pos.y - 12}px`, // floating 12px above the card
                  transform: 'translateY(-100%)', // shift up exactly by its height
                }}
              >
                {heatInfo && (
                  <div className="mb-2.5 pb-2 border-b border-gray-200">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-sans font-bold uppercase tracking-wider text-[9px] text-gray-500">
                        Compute &amp; Cost Heat
                      </span>
                      <span
                        className="font-mono font-bold text-[9px] px-1.5 py-0.5 border uppercase"
                        style={{
                          backgroundColor: heatInfo.badgeBg,
                          borderColor: heatInfo.borderColor,
                          color: heatInfo.badgeText
                        }}
                      >
                        {heatInfo.tierLabel} · {heatInfo.percent}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono mt-1">
                      <div className="bg-gray-50 border border-gray-200 px-1.5 py-1">
                        <span className="block font-sans text-[8px] uppercase text-gray-400">Est. Cost / 10k</span>
                        <span className="font-bold text-[#1a1a1a]">${heatInfo.costPer10k.toFixed(2)}</span>
                      </div>
                      <div className="bg-gray-50 border border-gray-200 px-1.5 py-1">
                        <span className="block font-sans text-[8px] uppercase text-gray-400">Complexity</span>
                        <span className="font-bold text-[#1a1a1a]">{heatInfo.complexityScore}/100</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 border-b border-gray-200 pb-1.5 mb-1.5">
                  <span className="w-1.5 h-1.5 bg-[#1a1a1a] rounded-none"></span>
                  <span className="font-sans font-bold uppercase tracking-wider text-[9px] text-gray-400">Authorized Workspace Tools</span>
                </div>
                
                {node.tools.length === 0 ? (
                  <div className="font-serif italic text-gray-400 text-[10px] leading-relaxed">
                    No external tools authorized. This node operates strictly on system prompts and internal cached models.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {node.tools.map((tool) => {
                      const explanation = toolExplanations[tool] || 'Executes customized actions within sandboxed container permissions.';
                      return (
                        <div key={tool} className="space-y-0.5">
                          <span className="font-sans font-bold text-[9px] text-[#1a1a1a] uppercase tracking-wide block">■ {tool}</span>
                          <p className="font-serif italic text-[10.5px] leading-snug text-gray-550 pl-2.5 border-l border-gray-200">
                            {explanation}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Sharp decorative triangle pointer at the bottom */}
                <div 
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px] border-t-[#1a1a1a]"
                />
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* Guide explaining how to interact with the flow card */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 border border-gray-200">
        <span className="text-[10px] font-bold text-[#1a1a1a] uppercase tracking-wider font-sans">Protip:</span>
        <span className="text-[10px] font-serif italic text-gray-500">
          Drag any node card to reposition it with Snap to Grid alignment (or drag the 6-dot handle to reorder steps). Click any card to jump to its detailed editor.
        </span>
      </div>
    </div>
  );
}
