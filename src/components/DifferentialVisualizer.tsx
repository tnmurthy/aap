import { CreditCard, Zap, HeartPulse, Sparkles, AlertCircle, TrendingUp, CheckCircle2, XCircle } from 'lucide-react';
import { DifferentialComparison } from '../types';

interface DifferentialVisualizerProps {
  comparison: DifferentialComparison | null;
  isLoading: boolean;
}

export default function DifferentialVisualizer({ comparison, isLoading }: DifferentialVisualizerProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-[#fdfdfc] border border-gray-250 rounded-none text-center">
        <Sparkles className="h-6 w-6 text-gray-500 animate-pulse mb-3" />
        <h3 className="text-xs font-sans font-bold uppercase tracking-widest text-gray-700">Simulating Architectural Topologies</h3>
        <p className="text-xs font-serif text-gray-450 mt-1 max-w-xs leading-relaxed">Modeling relative token caching, latency boundaries, and validation safety ranges.</p>
      </div>
    );
  }

  if (!comparison) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-[#fdfdfc] border border-gray-250 rounded-none text-center">
        <AlertCircle className="h-6 w-6 text-gray-400 mb-3" />
        <h3 className="text-xs font-sans font-bold uppercase tracking-widest text-[#1a1a1a]">Awaiting Solution Evaluation</h3>
        <p className="text-xs font-serif text-gray-455 mt-1 max-w-xs leading-relaxed">Configuring or updating the node pipeline above to simulate side-by-side differential benchmarks.</p>
      </div>
    );
  }

  const { monolithic, routerWorker, autonomousAgent, analysisText } = comparison;

  return (
    <div className="space-y-6" id="differential-visual-panel">
      {/* Header section inside widget */}
      <div className="border-b border-[#1a1a1a] pb-4">
        <h2 className="text-xl font-serif font-medium tracking-tight italic text-gray-900 font-serif">Differential Comparison & Benchmark</h2>
        <p className="text-xs text-gray-500 font-serif leading-relaxed">Every application form needs to answer: *Why is your Agentic layout technically superior?* We model alternatives below.</p>
      </div>

      {/* Summary insights block */}
      <div className="bg-[#fafafa]/80 border-l-2 border-[#1a1a1a] pl-4 py-2.5 rounded-none flex gap-3">
        <p className="text-xs text-slate-700 italic font-serif leading-relaxed">{analysisText}</p>
      </div>

      {/* Side-by-Side Metric Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* Column 1: Monolithic Single Agent */}
        <div id="monolithic-paradigm-card" className="bg-white border border-gray-300 rounded-none p-5 hover:border-[#1a1a1a] transition-all duration-200 shadow-none space-y-4">
          <div className="border-b border-gray-200 pb-3">
            <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider font-sans block">Paradigm A</span>
            <h3 className="text-sm font-sans font-bold uppercase tracking-wider text-gray-800">Monolithic Wrapper</h3>
            <p className="text-[11px] font-serif text-gray-450 italic mt-0.5">Single giant prompt handling all user intents.</p>
          </div>

          <div className="space-y-3.5">
            {/* Cost */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <CreditCard className="h-3.5 w-3.5 text-gray-400" /> Cost (10k Runs)
                </span>
                <span className="font-bold font-mono text-gray-800">${monolithic.cost}</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-amber-600 h-full" style={{ width: `${Math.min(100, (monolithic.cost / 150) * 100)}%` }} />
              </div>
            </div>

            {/* Latency */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Zap className="h-3.5 w-3.5 text-gray-400" /> Avg Latency
                </span>
                <span className="font-bold font-mono text-gray-800">{monolithic.latency}s</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-amber-600 h-full" style={{ width: `${Math.min(100, (monolithic.latency / 20) * 100)}%` }} />
              </div>
            </div>

            {/* Reliability */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <HeartPulse className="h-3.5 w-3.5 text-gray-400" /> Reliability
                </span>
                <span className="font-bold font-mono text-red-600">{monolithic.reliability}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-red-550 h-full" style={{ width: `${monolithic.reliability}%` }} />
              </div>
            </div>

            {/* Autonomy */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Sparkles className="h-3.5 w-3.5 text-gray-400" /> Autonomy
                </span>
                <span className="font-bold font-mono text-gray-650">{monolithic.autonomy}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-gray-400 h-full" style={{ width: `${monolithic.autonomy}%` }} />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-3 space-y-2 text-[11px]">
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-emerald-50 text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{monolithic.pro}</span>
            </div>
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-rose-50 text-rose-800">
              <XCircle className="h-3.5 w-3.5 text-rose-500 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{monolithic.con}</span>
            </div>
          </div>
        </div>

        {/* Column 2: Orchestrator Router-Worker */}
        <div id="router-worker-paradigm-card" className="bg-white border-2 border-[#1a1a1a] rounded-none p-5 shadow-none space-y-4 relative overflow-hidden">
          <div className="absolute right-0 top-0 bg-[#1a1a1a] text-white font-mono text-[8px] uppercase font-bold py-1 px-3 tracking-widest rounded-none">
            Eligible Strategy
          </div>

          <div className="border-b border-gray-200 pb-3">
            <span className="text-[10px] uppercase font-bold text-gray-950 tracking-wider font-sans block">Paradigm B</span>
            <h3 className="text-sm font-sans font-bold uppercase tracking-wider text-gray-900">Orchestrator - Workers</h3>
            <p className="text-[11px] font-serif text-gray-450 italic mt-0.5">Smart routing to specialized sub-agents.</p>
          </div>

          <div className="space-y-3.5">
            {/* Cost */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <CreditCard className="h-3.5 w-3.5 text-gray-400" /> Cost (10k Runs)
                </span>
                <span className="font-bold font-mono text-emerald-700">${routerWorker.cost}</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-[#1a1a1a] h-full" style={{ width: `${Math.min(100, (routerWorker.cost / 150) * 100)}%` }} />
              </div>
            </div>

            {/* Latency */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Zap className="h-3.5 w-3.5 text-gray-400" /> Avg Latency
                </span>
                <span className="font-bold font-mono text-emerald-700">{routerWorker.latency}s</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-[#1a1a1a] h-full" style={{ width: `${Math.min(100, (routerWorker.latency / 20) * 100)}%` }} />
              </div>
            </div>

            {/* Reliability */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <HeartPulse className="h-3.5 w-3.5 text-gray-400" /> Reliability
                </span>
                <span className="font-bold font-mono text-emerald-700">{routerWorker.reliability}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-[#1a1a1a] h-full" style={{ width: `${routerWorker.reliability}%` }} />
              </div>
            </div>

            {/* Autonomy */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Sparkles className="h-3.5 w-3.5 text-gray-400" /> Autonomy
                </span>
                <span className="font-bold font-mono text-emerald-700">{routerWorker.autonomy}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-[#1a1a1a] h-full" style={{ width: `${routerWorker.autonomy}%` }} />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-3 space-y-2 text-[11px]">
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-emerald-50 text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{routerWorker.pro}</span>
            </div>
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-rose-50 text-rose-800">
              <XCircle className="h-3.5 w-3.5 text-rose-500 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{routerWorker.con}</span>
            </div>
          </div>
        </div>

        {/* Column 3: Fully Autonomous Execution Loop */}
        <div id="autonomous-paradigm-card" className="bg-white border border-gray-300 rounded-none p-5 hover:border-[#1a1a1a] transition-all duration-200 shadow-none space-y-4">
          <div className="border-b border-gray-200 pb-3">
            <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider font-sans block">Paradigm C</span>
            <h3 className="text-sm font-sans font-bold uppercase tracking-wider text-gray-800">Recursive Auto-loop</h3>
            <p className="text-[11px] font-serif text-gray-450 italic mt-0.5">Open-ended execution with error retries.</p>
          </div>

          <div className="space-y-3.5">
            {/* Cost */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <CreditCard className="h-3.5 w-3.5 text-gray-400" /> Cost (10k Runs)
                </span>
                <span className="font-bold font-mono text-red-650">${autonomousAgent.cost}</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-red-500 h-full" style={{ width: `${Math.min(100, (autonomousAgent.cost / 150) * 100)}%` }} />
              </div>
            </div>

            {/* Latency */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Zap className="h-3.5 w-3.5 text-gray-400" /> Avg Latency
                </span>
                <span className="font-bold font-mono text-red-650">{autonomousAgent.latency}s</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-red-500 h-full" style={{ width: `${Math.min(100, (autonomousAgent.latency / 20) * 100)}%` }} />
              </div>
            </div>

            {/* Reliability */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <HeartPulse className="h-3.5 w-3.5 text-gray-400" /> Reliability
                </span>
                <span className="font-bold font-mono text-emerald-700">{autonomousAgent.reliability}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-emerald-600 h-full" style={{ width: `${autonomousAgent.reliability}%` }} />
              </div>
            </div>

            {/* Autonomy */}
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1 font-sans">
                <span className="text-gray-500 flex items-center gap-1 font-bold uppercase tracking-wider text-[10px]">
                  <Sparkles className="h-3.5 w-3.5 text-gray-400" /> Autonomy
                </span>
                <span className="font-bold font-mono text-emerald-700">{autonomousAgent.autonomy}%</span>
              </div>
              <div className="w-full bg-gray-150 h-1 rounded-none overflow-hidden">
                <div className="bg-emerald-600 h-full" style={{ width: `${autonomousAgent.autonomy}%` }} />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-3 space-y-2 text-[11px]">
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-emerald-50 text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{autonomousAgent.pro}</span>
            </div>
            <div className="flex items-start gap-1.5 p-1.5 rounded-none bg-rose-50 text-rose-800">
              <XCircle className="h-3.5 w-3.5 text-rose-500 flex-shrink-0 mt-0.5" />
              <span className="font-serif leading-snug">{autonomousAgent.con}</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
