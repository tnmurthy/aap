import { AgentNode } from '../types';

export interface WorkflowPreset {
  id: string;
  name: string;
  category: string;
  summary: string;
  badge?: string;
  nodes: AgentNode[];
}

export const WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'fintech-audit',
    name: 'FinTech Ledger Audit',
    category: 'Finance · Compliance',
    summary: 'Validated multi-agent reconciliation with sandboxed SQL, guardrail gate, and HITL sign-off.',
    badge: '100% Valid',
    nodes: [
      {
        id: 'node-0',
        name: 'Invoice Webhook Ingress',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated enterprise webhook listener enforcing bearer token verification and 60-calls/minute rate limits.',
        prompt: 'Verify credential bearer token in headers and apply a 60-calls/minute rate limit. Validate required invoice fields and return a strictly structured JSON event payload.',
        tools: []
      },
      {
        id: 'node-1',
        name: 'Compliance Intent Routing',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Directs complex financial records to either immediate bookkeeping or intensive validation queues.',
        prompt: 'Evaluate input invoices and classify intent. Must return strictly formatted JSON matching the routing schema to steer high-liability audits to pg_checker and routine queries to bookkeeper.',
        tools: ['Web Search Grounding', 'Slack Integration Router'],
        routerCondition: 'If Audit Triggered'
      },
      {
        id: 'node-2',
        name: 'PostgreSQL DB Auditor',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Double-checks database records against bank statements automatically. Uses background validation scripts to ensure flawless bookkeeping, presenting results in clear, everyday language.',
        prompt: 'Query ledgers database to fetch records for the active transaction and run background code verification scripts. Return structured JSON matching the ledger reconciliation schema with human-readable checklist summaries.',
        tools: ['PostgreSQL DB Sandbox', 'File IO Workspace Reader', 'Code Interpreter Execution']
      },
      {
        id: 'node-val',
        name: 'Ledger & Latency Guardrail',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Enforces automated discrepancy, latency, and schema accuracy thresholds downstream of sandboxed compute.',
        prompt: 'Verify that transaction discrepancy is zero, output JSON schema is valid, and error rate remains below threshold. Return structured pass/fail assertion payload.',
        tools: [],
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 1.5%'
      },
      {
        id: 'node-3',
        name: 'HITL Liability Reviewer',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Requires validation by senior finance compliance manager for ledger errors exceeding $50k threshold.',
        prompt: 'Lock target state and format an interactive JSON audit card payload for the compliance Slack channel. Must return explicit approval or rejection schema upon callback.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'node-4',
        name: 'Audit Report Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Aggregates query outputs, validator notes, and override logs into audit-ready report sheets.',
        prompt: 'Combine SQL ledger tallies with HITL compliance notes. Output cleanly formatted JSON matching the final audit report schema summarizing accounting discrepancies.',
        tools: ['File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'support-triage',
    name: 'Customer Support Triage',
    category: 'CX · Low Cost',
    summary: 'High-throughput Haiku ticket classifier with KB grounding, SLA validation, and response synthesis.',
    badge: 'Fast & Lean',
    nodes: [
      {
        id: 'cs-1',
        name: 'Zendesk Ticket Webhook',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Ingests live support tickets with HMAC signature auth and per-tenant rate throttling.',
        prompt: 'Verify API-key signature header and apply 120-calls/minute rate limit. Return structured JSON ticket envelope with customer tier.',
        tools: []
      },
      {
        id: 'cs-2',
        name: 'Tier-1 Intent Classifier',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Classifies billing, account access, or bug tickets in sub-second Haiku inference.',
        prompt: 'Classify incoming support ticket intent and urgency. Must return strict JSON schema with route label and confidence score.',
        tools: [],
        routerCondition: 'If Tier-1 Resolvable'
      },
      {
        id: 'cs-3',
        name: 'KB Resolution Specialist',
        type: 'worker',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Retrieves verified documentation snippets and drafts step-by-step resolution guides.',
        prompt: 'Search documentation via web grounding to answer customer issue. Return strictly formatted JSON containing cited steps and policy links.',
        tools: ['Web Search Grounding', 'File IO Workspace Reader']
      },
      {
        id: 'cs-4',
        name: 'Hallucination & SLA Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Verifies citation match and latency budget before automated reply dispatch.',
        prompt: 'Assert every claim maps to a verified KB source and latency remains within budget. Return structured JSON pass/fail verdict.',
        tools: [],
        validationThresholdType: 'latency',
        validationThresholdValue: '< 1.2s'
      },
      {
        id: 'cs-5',
        name: 'Customer Reply Composer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Formats empathetic, brand-consistent final response ready for instant delivery.',
        prompt: 'Merge verified troubleshooting steps into a concise customer response. Return structured JSON payload with subject and body fields.',
        tools: []
      }
    ]
  },
  {
    id: 'pr-code-review',
    name: 'Autonomous PR Code Review',
    category: 'DevOps · Heavy Compute',
    summary: 'Opus deep-diff analyzer with sandboxed test execution, security gate, and maintainer approval.',
    badge: 'High Load',
    nodes: [
      {
        id: 'pr-1',
        name: 'GitHub PR Event Trigger',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Listens for pull_request webhook events with JWT app authentication and repo rate limits.',
        prompt: 'Verify GitHub JWT webhook signature header and apply repo-level throttle limit. Return structured JSON diff metadata.',
        tools: []
      },
      {
        id: 'pr-2',
        name: 'Diff Risk & Scope Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Separates trivial doc updates from security-sensitive infrastructure or auth changes.',
        prompt: 'Inspect changed file paths and patch size. Must return structured JSON routing schema flagging high-risk security diffs.',
        tools: ['File IO Workspace Reader'],
        routerCondition: 'If Security / Core Diff'
      },
      {
        id: 'pr-3',
        name: 'Opus Static & Sandbox Tester',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-opus',
        description: 'Runs deep architectural vulnerability analysis and executes automated reproduction scripts in sandbox.',
        prompt: 'Analyze PR diff for race conditions and SQL injection. Run unit verification via Code Interpreter and return strictly formatted JSON findings schema.',
        tools: ['Code Interpreter Execution', 'PostgreSQL DB Sandbox', 'File IO Workspace Reader']
      },
      {
        id: 'pr-4',
        name: 'Security & Cost Policy Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Blocks merges when critical vulnerabilities are detected or review cost spikes.',
        prompt: 'Verify zero critical CVE findings and schema completeness. Return structured JSON pass/block assertion.',
        tools: [],
        validationThresholdType: 'cost',
        validationThresholdValue: '< $25 / 10k'
      },
      {
        id: 'pr-5',
        name: 'Staff Engineer HITL Sign-Off',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Pings on-call maintainer in Slack for explicit approval on production schema migrations.',
        prompt: 'Send interactive JSON review summary card to Slack and await maintainer approval callback. Must return signed decision schema.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'pr-6',
        name: 'PR Comment Synthesizer',
        type: 'synthesizer',
        priority: 'low',
        model: 'claude-3-5-haiku',
        description: 'Compiles inline diff annotations and test outputs into a clean GitHub review thread.',
        prompt: 'Aggregate security findings and approval notes into structured JSON review comments for GitHub.',
        tools: []
      }
    ]
  },
  {
    id: 'rag-research',
    name: 'RAG Market Research Analyst',
    category: 'Research · Grounding',
    summary: 'Multi-source web & SQL retrieval pipeline with citation verification and executive brief output.',
    badge: 'Balanced',
    nodes: [
      {
        id: 'rag-1',
        name: 'Analyst Query Ingress',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated internal API gateway accepting structured market research briefs.',
        prompt: 'Verify bearer token auth and enforce 30-requests/minute user rate limit. Return structured JSON research query object.',
        tools: []
      },
      {
        id: 'rag-2',
        name: 'Query Decomposition Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Splits broad competitive questions into targeted financial and market sub-queries.',
        prompt: 'Decompose user brief into deterministic sub-queries. Must return structured JSON array matching the search plan schema.',
        tools: [],
        routerCondition: 'Multi-Source Retrieval'
      },
      {
        id: 'rag-3',
        name: 'Web & Warehouse Researcher',
        type: 'worker',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Cross-references live public filings via web search with internal historical SQL metrics.',
        prompt: 'Execute web search grounding and read-only SQL lookups. Return strictly formatted JSON evidence table with inline source URLs.',
        tools: ['Web Search Grounding', 'PostgreSQL DB Sandbox']
      },
      {
        id: 'rag-4',
        name: 'Citation Grounding Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Audits every statistic against retrieved tool evidence to prevent hallucinated numbers.',
        prompt: 'Verify 100% citation coverage and numeric consistency against tool outputs. Return structured JSON pass/retry status.',
        tools: [],
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 1.0%'
      },
      {
        id: 'rag-5',
        name: 'Executive Brief Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-sonnet',
        description: 'Produces board-ready investment memo with key takeaways and source appendix.',
        prompt: 'Synthesize verified evidence into an executive memo. Return strictly formatted JSON containing summary, risks, and citations.',
        tools: ['File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'logistics-distribution',
    name: 'Logistics & Distribution',
    category: 'Logistics · FedEx / UPS',
    summary: 'End-to-end carrier hub architecture with multi-stage routing, automated warehouse validation gates, and last-mile HITL.',
    badge: 'Multi-Stage',
    nodes: [
      {
        id: 'log-dist-1',
        name: 'Distribution Hub EDI Ingress',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated FedEx/UPS-style EDI and barcode scan gateway enforcing bearer JWT auth and 600-events/minute throttling.',
        prompt: 'Verify credential bearer token in headers and apply a 600-events/minute rate limit. Validate parcel barcode, hub origin, and service level, returning a strictly structured JSON shipment event payload.',
        tools: []
      },
      {
        id: 'log-dist-2',
        name: 'Regional Hub & Carrier Tier Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Stage-1 multi-tier router separating Express Overnight air freight from regional ground distribution lanes.',
        prompt: 'Classify shipment SLA tier (Air Express, Ground Distribution, Freight) and origin hub zone. Must return strictly formatted JSON matching the stage-1 lane routing schema.',
        tools: [],
        routerCondition: 'Stage 1: Air vs. Ground Hub'
      },
      {
        id: 'log-dist-3',
        name: 'Warehouse Sortation & Bay Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Stage-2 facility router directing parcels to automated conveyor bays, cold-chain vaults, or hazmat inspection docks.',
        prompt: 'Evaluate parcel dimensions, temperature requirements, and warehouse bay load. Must return strictly formatted JSON matching the stage-2 warehouse sortation routing schema.',
        tools: ['PostgreSQL DB Sandbox'],
        routerCondition: 'Stage 2: Sortation Bay Assignment'
      },
      {
        id: 'log-dist-4',
        name: 'Warehouse Fulfillment & Linehaul Planner',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Cross-checks warehouse inventory slots, live weather advisories, and computes optimized dock-to-truck loading sequences.',
        prompt: 'Query warehouse dock capacity in PostgreSQL, verify live corridor weather via web search, and run load-balancing verification via Code Interpreter. Return strictly formatted JSON matching the distribution dispatch plan schema.',
        tools: ['Web Search Grounding', 'PostgreSQL DB Sandbox', 'Code Interpreter Execution']
      },
      {
        id: 'log-dist-5',
        name: 'Automated Warehouse Validation Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Automated warehouse checkpoint enforcing weight/dimension accuracy, inventory lock integrity, and scan-error thresholds before dock release.',
        prompt: 'Verify warehouse barcode scan parity, parcel weight tolerance, and zero inventory lock discrepancies. Return structured JSON pass/quarantine assertion payload.',
        tools: [],
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 0.8%'
      },
      {
        id: 'log-dist-6',
        name: 'Last-Mile Delivery HITL Gate',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Human-in-the-loop dispatch approval for high-value signature releases, rerouted cold-chain vans, or last-mile delivery exceptions.',
        prompt: 'Lock final courier release state and dispatch an interactive JSON approval card to the last-mile operations Slack channel. Must return explicit signed approval or reroute rejection schema.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'log-dist-7',
        name: 'Distribution Manifest & POD Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Persists approved hub-to-doorstep tracking state and emits unified courier manifests plus recipient ETA notifications.',
        prompt: 'Combine warehouse validation logs, multi-stage route assignments, and last-mile HITL sign-off into a strictly formatted JSON distribution manifest and proof-of-delivery record.',
        tools: ['AWS DynamoDB Writer', 'File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'fedex-parcel-exception',
    name: 'Parcel Exception & Reroute',
    category: 'Logistics · Express',
    summary: 'FedEx-style hub scan exception recovery with weather/linehaul rerouting, SLA gate, and dispatcher HITL approval.',
    badge: 'Logistics · Top',
    nodes: [
      {
        id: 'log-ex-1',
        name: 'Hub Scan Event Ingress',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated sorting-hub telemetry webhook verifying bearer JWT headers and enforcing 500-events/minute rate limits.',
        prompt: 'Verify credential bearer token in headers and apply a 500-events/minute rate limit. Validate tracking number, hub code, and scan exception payload, returning strictly structured JSON.',
        tools: []
      },
      {
        id: 'log-ex-2',
        name: 'Exception Severity Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Triages routine address corrections from Priority Overnight, cold-chain pharma, and missed-flight hub delays.',
        prompt: 'Classify parcel scan exception severity and service commitment tier. Must return strictly formatted JSON matching the routing schema to steer Priority Overnight or cold-chain risks to dynamic rerouting.',
        tools: ['Web Search Grounding'],
        routerCondition: 'If Express SLA At Risk'
      },
      {
        id: 'log-ex-3',
        name: 'Dynamic Reroute & Weather Planner',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Checks live airport weather disruptions, regional hub sortation capacity, and computes optimal alternate flight or linehaul legs.',
        prompt: 'Query regional hub capacity in PostgreSQL, verify live weather alerts via web search, and compute minimum-delay alternate linehaul routes via Code Interpreter. Return strictly formatted JSON matching the reroute manifest schema.',
        tools: ['Web Search Grounding', 'PostgreSQL DB Sandbox', 'Code Interpreter Execution']
      },
      {
        id: 'log-ex-4',
        name: 'SLA & Reroute Margin Guardrail',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Verifies recalculated ETA meets promised delivery window and reroute cost stays within express margin threshold.',
        prompt: 'Assert recalculated ETA satisfies service commitment, schema is valid, and latency stays within threshold. Return structured JSON pass/fail assertion payload.',
        tools: [],
        validationThresholdType: 'latency',
        validationThresholdValue: '< 1.5s'
      },
      {
        id: 'log-ex-5',
        name: 'Hub Dispatcher HITL Sign-Off',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Requires regional operations dispatcher approval for charter reroutes, cold-chain excursions, or cargo exceeding $25k.',
        prompt: 'Lock shipment manifest state and dispatch an interactive JSON reroute approval card to the hub operations Slack channel. Must return explicit signed approval or rejection schema.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'log-ex-6',
        name: 'Tracking & Manifest Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Updates live shipment tracking state and produces hub sortation instructions plus proactive customer ETA notices.',
        prompt: 'Merge approved reroute legs with hub sortation barcodes and persist status updates. Return strictly formatted JSON matching the shipment tracking update schema.',
        tools: ['AWS DynamoDB Writer', 'File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'customs-brokerage-clearance',
    name: 'Cross-Border Customs Clearance',
    category: 'Logistics · Trade',
    summary: 'Automated HS tariff classification, commercial invoice audit, sanctions screening, and licensed customs broker sign-off.',
    badge: '100% Valid',
    nodes: [
      {
        id: 'log-cu-1',
        name: 'Air Waybill & EDI Trigger',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Ingests international air waybill and commercial invoice manifests with bearer token auth and 180-calls/minute throttling.',
        prompt: 'Verify credential bearer token and apply 180-calls/minute rate limit. Validate air waybill, origin/destination country codes, and invoice totals, returning structured JSON.',
        tools: []
      },
      {
        id: 'log-cu-2',
        name: 'Trade Lane & Duty Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Steers low-value de minimis parcels to fast-track entry while routing high-duty or regulated goods to deep brokerage review.',
        prompt: 'Evaluate shipment HS category, declared customs value, and destination lane regulations. Must return strictly formatted JSON matching the customs routing schema.',
        tools: [],
        routerCondition: 'If Controlled / High Duty'
      },
      {
        id: 'log-cu-3',
        name: 'HS Tariff & Sanctions Specialist',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Cross-checks Harmonized System (HS) tariff schedules, bilateral duty rates, and denied-party trade watchlists.',
        prompt: 'Query customs tariff tables in PostgreSQL, verify latest trade notices via web search, and inspect commercial invoice line items. Return strictly formatted JSON matching the customs classification schema.',
        tools: ['Web Search Grounding', 'PostgreSQL DB Sandbox', 'File IO Workspace Reader']
      },
      {
        id: 'log-cu-4',
        name: 'Customs Accuracy & Compliance Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Halts filing if HS classification confidence drops, invoice totals mismatch, or restricted-party flags appear.',
        prompt: 'Verify zero sanctions hits, exact invoice line-item reconciliation, and classification error rate below threshold. Return structured JSON pass/quarantine verdict.',
        tools: [],
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 0.5%'
      },
      {
        id: 'log-cu-5',
        name: 'Licensed Broker HITL Review',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Escalates regulated commodities, dual-use electronics, or high-duty shipments to a licensed broker before customs filing.',
        prompt: 'Send interactive JSON customs dossier to Slack for licensed customs broker sign-off. Must return structured approval decision schema with broker license ID.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'log-cu-6',
        name: 'Customs Entry Filing Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Compiles verified EDI customs entry packet, itemized duty invoice, and immutable regulatory audit log.',
        prompt: 'Combine verified HS codes, duty breakdown, and broker approval into a strictly formatted JSON customs entry filing payload.',
        tools: ['File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'last-mile-dispatch-optimizer',
    name: 'Last-Mile Fleet & Claims Triage',
    category: 'Logistics · Last-Mile',
    summary: 'High-volume Haiku courier stop re-sequencing, proof-of-delivery geofence checks, and automated damage claim resolution.',
    badge: 'High Volume',
    nodes: [
      {
        id: 'log-lm-1',
        name: 'Courier Telemetry & POD Ingress',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated API gateway receiving handheld scanner GPS pings, proof-of-delivery metadata, and recipient claim tickets.',
        prompt: 'Verify API-key bearer credential header and enforce 400-calls/minute rate limit. Return structured JSON courier telemetry or delivery claim envelope.',
        tools: []
      },
      {
        id: 'log-lm-2',
        name: 'Dispatch vs. Claim Intent Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Routes live delivery stop delays to fleet re-sequencing and missing/damaged parcel reports to claim verification.',
        prompt: 'Classify event as live route re-optimization or post-delivery claim investigation. Must return strict JSON routing schema with urgency tier.',
        tools: [],
        routerCondition: 'If Delivery Exception / Claim'
      },
      {
        id: 'log-lm-3',
        name: 'Route & POD Geofence Specialist',
        type: 'worker',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Re-optimizes remaining courier stops under traffic windows and cross-verifies GPS geofence coordinates against POD records.',
        prompt: 'Query courier manifest in PostgreSQL and run route sequence or geofence distance verification via Code Interpreter. Return strictly formatted JSON matching the dispatch and POD schema.',
        tools: ['PostgreSQL DB Sandbox', 'Code Interpreter Execution']
      },
      {
        id: 'log-lm-4',
        name: 'Geofence & Margin Cost Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Enforces delivery SLA detour limits and automated micro-claim payout ceilings before committing updates.',
        prompt: 'Verify courier detour minutes, geofence tolerance, and operating cost remain within configured policy bounds. Return structured JSON pass/fail verdict.',
        tools: [],
        validationThresholdType: 'cost',
        validationThresholdValue: '< $8 / 10k'
      },
      {
        id: 'log-lm-5',
        name: 'Courier & Recipient Update Composer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Formats turn-by-turn dispatch sequence updates for handheld scanners and clear ETA/claim resolution alerts for recipients.',
        prompt: 'Aggregate verified stop sequence or claim verdict into structured JSON payloads for courier handheld dispatch and customer notifications.',
        tools: []
      }
    ]
  },
  {
    id: 'openhands-pr-resolver',
    name: 'OpenHands Autonomous PR Resolver',
    category: 'DevOps · Coding Sandbox',
    summary: 'GitHub issue triage routed to an OpenHands Docker coding sandbox (bash, editor, browser) with CI validation gate and maintainer HITL PR sign-off.',
    badge: 'OpenHands',
    nodes: [
      {
        id: 'oh-1',
        name: 'GitHub Issue Webhook',
        type: 'trigger',
        priority: 'critical',
        model: 'claude-3-5-haiku',
        description: 'Authenticated GitHub webhook listener verifying HMAC-SHA256 signatures and filtering openhands-fix issue labels with rate limiting.',
        prompt: 'Verify GitHub webhook bearer and HMAC signature headers, apply 60-calls/minute rate limits, and emit a strict JSON issue payload with repo, branch, and issue body.',
        tools: []
      },
      {
        id: 'oh-2',
        name: 'Complexity & Repo Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Inspects issue scope, affected modules, and blast radius to route safe bugfixes to OpenHands sandbox or escalate architecture changes.',
        prompt: 'Classify repository issue complexity, touched file paths, and risk level. Return strict JSON routing payload steering eligible patches to the OpenHands CodeAct sandbox.',
        tools: ['Web Search Grounding'],
        routerCondition: 'If Autonomous Patch Eligible'
      },
      {
        id: 'oh-3',
        name: 'OpenHands Sandboxed Coding Agent',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Executes OpenHands CodeActAgent inside an isolated Docker microVM with Bash shell, file editor, headless browser, and local test runner.',
        prompt: 'Clone target repository inside the OpenHands Docker sandbox, reproduce the issue via unit tests, apply minimal code edits using the file editor, and run test suites. Return structured JSON diff and test logs.',
        tools: ['Code Interpreter Execution', 'File IO Workspace Reader', 'Web Search Grounding']
      },
      {
        id: 'oh-4',
        name: 'CI Test & Diff Validation Gate',
        type: 'validation_gate',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Blocks downstream PR publication unless unit tests, TypeScript lint, security scan, and diff-size guardrails pass with < 1.0% failure rate.',
        prompt: 'Verify all unit tests pass, zero lint/type errors exist, no secrets or protected config files were modified, and diff stays within threshold. Return structured pass/fail assertion payload.',
        tools: [],
        validationThresholdType: 'error_rate',
        validationThresholdValue: '< 1.0%'
      },
      {
        id: 'oh-5',
        name: 'HITL Maintainer PR Approval',
        type: 'hitl',
        priority: 'high',
        model: 'claude-3-5-sonnet',
        description: 'Opens a draft PR and pauses merge execution for senior maintainer code review and explicit sign-off via Slack or GitHub approval.',
        prompt: 'Lock branch merge state and post an interactive diff review card to Slack and GitHub PR comments. Return explicit maintainer approval or revision schema upon callback.',
        tools: ['Slack Integration Router']
      },
      {
        id: 'oh-6',
        name: 'PR Summary Synthesizer',
        type: 'synthesizer',
        priority: 'medium',
        model: 'claude-3-5-haiku',
        description: 'Compiles root-cause diagnosis, modified files, test verification output, and OpenHands EventStream telemetry into the final PR description.',
        prompt: 'Aggregate verified git diff, CI test output, and maintainer notes into a clean JSON PR summary and release changelog entry.',
        tools: ['File IO Workspace Reader']
      }
    ]
  },
  {
    id: 'stress-test-bottleneck',
    name: 'Audit & Reorder Stress Test',
    category: 'Demo · Fix Issues',
    summary: 'Out-of-order, unguarded Opus pipeline—try "Validate & Prioritize" and Bottleneck Alerts on it!',
    badge: 'Try Validator',
    nodes: [
      {
        id: 'st-1',
        name: 'Final Output Aggregator',
        type: 'synthesizer',
        priority: 'low',
        model: 'claude-3-5-sonnet',
        description: 'Misplaced early synthesizer stage to demonstrate sequence validation catching causal errors.',
        prompt: 'Combine everything into a final report.',
        tools: ['AWS DynamoDB Writer']
      },
      {
        id: 'st-2',
        name: 'Heavy Opus Sandbox Worker',
        type: 'worker',
        priority: 'critical',
        model: 'claude-3-opus',
        description: 'Expensive unguarded sandbox worker running code interpreter and database queries directly.',
        prompt: 'Run arbitrary database checks and execute python scripts to fix anomalies.',
        tools: ['PostgreSQL DB Sandbox', 'Code Interpreter Execution', 'Slack Integration Router']
      },
      {
        id: 'st-3',
        name: 'Late Intent Router',
        type: 'router',
        priority: 'critical',
        model: 'claude-3-5-sonnet',
        description: 'Router mistakenly placed downstream of execution to test automatic priority reordering.',
        prompt: 'Classify incoming requests and pick the right path.',
        tools: ['Web Search Grounding'],
        routerCondition: ''
      },
      {
        id: 'st-4',
        name: 'Unthrottled Public Webhook',
        type: 'trigger',
        priority: 'high',
        model: 'claude-3-5-haiku',
        description: 'Public endpoint placed at the end without auth or rate limits.',
        prompt: 'Receive incoming webhook data and forward it.',
        tools: []
      }
    ]
  }
];

export function clonePresetNodes(preset: WorkflowPreset): AgentNode[] {
  return preset.nodes.map((node) => ({
    ...node,
    tools: [...node.tools]
  }));
}
