# Role-Based Workspace Reordering: Developer & Architect vs. Business & Finance Owner

Reorganizes the application into two dedicated, role-tailored tabs—**Developer & Architect** and **Business & Finance Owner**—synchronized beneath a single **Shared Top Pipeline Bar** so technical teams and finance/business stakeholders operate on the exact same live architecture without cluttering each other's workflows.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All core layout and feature decisions below were confirmed during clarification. Review the proposed tab organization and executive finance toolkit, then click **Proceed** to build or leave feedback to adjust before code changes begin.

- **Confirmed — Workspace Structure**: Two primary role tabs (**Developer & Architect** and **Business & Finance Owner**) anchored beneath a **Shared Top Pipeline Bar** holding preset selection, Cloud Provider selector, live stage count, and Re-Evaluate action.
- **Confirmed — Default Landing Tab**: Opens directly into **Developer & Architect** on initial load.
- **Confirmed — Finance & Business Toolkit**: Includes the **Monthly Volume & Spend Cost Calculator**, **Read-Only Visual Pipeline Summary**, and **Executive One-Click Summary Export** alongside the existing Differential Benchmark, Eligibility Scorecard, and Application Forge.
- **Recommended Default — Governance & Co-Pilot Placement**: Safety Governance & Architect Co-Pilot remain immediately accessible in the **Developer & Architect** tab (where engineers edit prompts and tools), while **Eligibility Scorecard** and **Application Forge** lead the **Business & Finance Owner** tab (with quick cross-links if either persona wants to inspect the other view).

---

## 1. Overview & Core Concept

- **What It Does**: Splits a single long scrolling page into two purpose-built workspaces driven by one shared pipeline state. Changing a workflow preset, editing a stage, or toggling between AWS, GCP, Azure, and Kubernetes updates both engineering specs and financial ROI forecasts in real time.
- **Target Audiences**:
  - **Developer & Architect**: Needs rapid pipeline design, causal priority validation, cloud-specific LLD infrastructure code (AWS Lambda, Google Cloud Functions, Azure Functions, Temporal), Mermaid HLD/LLD diagrams, payload dry runs, and endpoint simulation—without scrolling past executive pitch forms.
  - **Business & Finance Owner**: Needs clear unit economics, monthly/annual budget forecasts at scale, monolith-vs-agentic ROI proof, high-level visual workflow understanding without raw JSON/prompt noise, accelerator eligibility readiness, and a one-click shareable executive brief.
- **Key Value**: Eliminates scroll fatigue and cognitive overload by ordering every panel by role priority and real-world usage flow.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Shared Top Pipeline Control Bar (Always Visible Above Tabs)**:
   - Displays the active pipeline preset dropdown (quick-switch any of the 5 templates), the synchronized **Cloud Provider** selector (AWS / GCP / Azure / K8s), active stage & safeguard summary text (unboxed clean metadata separated by `·`), and the primary **Evaluate Architecture** action button.
   - Directly below sits the sharp two-tab segmented switcher: **01. Developer & Architect** (active by default) and **02. Business & Finance Owner**.

2. **Tab 1 — Developer & Architect (Build → Verify → Compile → Test)**:
   - **Primary Engineering Grid**: Full-width or balanced split pairing the **Architecture Canvas** (node builder, drag-and-drop flowchart, priority validator, presets) with a focused **Engineering Advisor Sidebar** defaulting to **Safety Governance** and **Architect Co-Pilot** (so engineers can fix compliance gaps and ask architecture questions while editing).
   - **Backend Engineering Workbench**: Immediately below the canvas with full access to **Backend Spec & Cloud LLD Infra Code**, **Mermaid HLD/LLD & Cloud RFC**, **Interactive Payload Dry-Run**, and **Endpoint Simulator**.

3. **Tab 2 — Business & Finance Owner (Forecast → Benchmark → Review → Export)**:
   - **Executive Action & KPI Strip**: Top-level headline metrics rendered in tabular monospace numerals—Projected Monthly Spend, Estimated Savings vs. Monolith, Avg Latency, Reliability, and Eligibility Score—paired with the **Export Executive Brief (.md / Print)** one-click action.
   - **Monthly Volume & Spend Cost Calculator**: Interactive volume slider + quick volume tiers (`10k`, `50k`, `100k`, `500k`, `1M` runs/month) that dynamically calculates:
     - Monthly & Annual Agentic Pipeline Spend vs. Monolithic Wrapper Spend
     - Net Monthly & Annual Dollar Savings and Percentage Reduction
     - Per-Stage Cost Breakdown Table showing which model/stage drives the largest share of compute spend (with clear tabular numeric alignment and right-aligned dollar columns)
   - **Read-Only Visual Pipeline Summary**: Displays the interactive read-only flowchart alongside a plain-English stage-by-stage executive summary (Stage Purpose, Assigned Model Tier, Safeguard Coverage, and an "Edit in Architect View" link) without exposing raw prompt inputs or low-level tool checkboxes.
   - **Differential Comparison & Benchmark**: Side-by-side Monolithic vs. Orchestrator-Worker vs. Recursive Auto-Loop comparison placed directly beneath the calculator so financial claims sit adjacent to comparative proof.
   - **Eligibility Scorecard & Application Forge**: Dedicated two-column or tabbed business review section surfacing the AI Eligibility Assessment, Recommendations Roadmap, and Business Case / Accelerator Pitch Generator.

### Visual Identity & Theme

- **Aesthetic Direction**: Preserves the established sharp editorial monochrome architecture already in the application—high-contrast ink on warm paper with hairline structural dividers and single-elevation flat containers.
- **Color Palette & Mood**:
  - *60% Neutral Canvas*: Warm editorial paper (`#fdfdfc`) with clean white (`#ffffff`) working panels.
  - *30% Structural Surfaces*: Crisp 1px hairlines (`border-gray-200`, `border-gray-300`, `border-[#1a1a1a]`) and quiet neutral surface fills (`#fafafa`)—no nested card-within-card elevation stacks.
  - *10% Accent & Semantic Budget*: Deep ink (`#1a1a1a`) for active role tabs and primary CTAs; semantic emerald (`#16A34A`) strictly for verified savings/pass states, amber (`#D97706`) for warnings/guardrail tradeoffs, and crimson (`#DC2626`) for cost overruns or compliance blocks (always paired with explicit text labels).
- **Typography & Hierarchy**: Maintains the existing serif editorial display headlines paired with crisp sans-serif structural controls and strict monospace tabular numerals (`font-mono tabular-nums`) across all currency figures, percentages, latency numbers, and cost tables.
- **Zero-Pill & Single-Line Discipline**: Static metadata in the shared top bar and read-only summary renders as clean unboxed text separated by `·` rather than pill clusters; tab labels and toolbar buttons stay single-line (`whitespace-nowrap shrink-0`).
- **Interactive Feedback & States**: Immediate (<100ms) client-side recalculation when sliding monthly run volume or switching cloud providers; graceful loading skeletons and empty-pipeline prompts when zero stages exist; inline toast/confirmation feedback on Executive Summary copy/download.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Shared Single Source of Truth Above Role Tabs**
  - *Chosen Approach*: Keep pipeline nodes, cloud provider selection, differential comparison, and evaluation report in top-level state, exposed via the Shared Top Pipeline Bar.
  - *Why*: A finance owner can compare AWS vs. GCP vs. Azure or load a different workflow preset directly from the top bar and immediately see updated monthly budgets, then hand off to an architect without losing state.
  - *Alternatives Considered*: Keeping separate state or hiding cloud selection inside the Developer tab—rejected because cloud choice directly affects infrastructure governance and executive reporting.

- **Decision 2: Live Deterministic Financial Modeling Anchored to Differential Metrics**
  - *Chosen Approach*: Drive the Monthly Volume & Spend Cost Calculator from the live `comparison` benchmark (per-10k-run cost for Monolithic vs. Multi-Agent) combined with per-node model weights from active canvas stages and a subtle cloud-provider operational multiplier/callout.
  - *Why*: Guarantees financial numbers stay 100% consistent with the Differential Visualizer and the HLD/LLD Recommended comparison metrics—no contradictory numbers across tabs.
  - *Alternatives Considered*: Hardcoded static ROI estimates—rejected because they would not respond when users swap Claude Opus workers for Haiku or add Validation Gates.

- **Decision 3: Role-Scoped Advisor Defaulting Without Deleting Any Capability**
  - *Chosen Approach*: Parameterize the Advisor widget with role-appropriate tab sets (`['governance', 'chat']` in Developer & Architect; `['advisor', 'form']` in Business & Finance Owner) while keeping all 4 tools intact and synchronized to shared state.
  - *Why*: Eliminates duplicated panels and keeps each role focused on the decisions it owns, with zero loss of existing features.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Workspace & Component Hierarchy

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Application Shell (Shared State: nodes, cloudProvider, evaluation,        │
│ comparison, pitchAnswers, chatHistory, activeRoleTab, monthlyRunVolume)   │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │
         ┌───────────────────────────┴───────────────────────────┐
         ▼                                                       ▼
┌─────────────────────────────────────────┐   ┌─────────────────────────────┐
│ Shared Top Pipeline Bar                 │   │ Role Tab Switcher           │
│ • Workflow Preset Selector              │   │ [01. Developer & Architect] │
│ • Cloud Provider Selector (AWS/GCP/Az)  │   │ [02. Business & Finance]    │
│ • Live Stage Summary · Evaluate Action  │   └──────────────┬──────────────┘
└─────────────────────────────────────────┘                  │
                                     ┌───────────────────────┴───────────────────────┐
                                     ▼                                               ▼
┌───────────────────────────────────────────────────┐   ┌───────────────────────────────────────────────────┐
│ TAB 1: Developer & Architect (Default)            │   │ TAB 2: Business & Finance Owner                   │
│ ┌─────────────────────────┐ ┌───────────────────┐ │   │ ┌───────────────────────────────────────────────┐ │
│ │ Architecture Canvas     │ │ Engineering Panel │ │   │ │ Executive KPI Strip + One-Click Summary Export│ │
│ │ • Drag/Drop Flowchart   │ │ • Safety Rules    │ │   │ └───────────────────────────────────────────────┘ │
│ │ • Node Config & Tools   │ │ • Architect Chat  │ │   │ ┌───────────────────────────────────────────────┐ │
│ │ • Priority Validation   │ └───────────────────┘ │   │ │ Monthly Volume & Spend Cost Calculator        │ │
│ └─────────────────────────┘                       │   │ │ • Volume Slider & Presets (10k → 1M runs/mo)  │ │
│ ┌───────────────────────────────────────────────┐ │   │ │ • Monthly/Annual Savings + Per-Stage Breakdown│ │
│ │ Backend Engineering Workbench                 │ │   │ └───────────────────────────────────────────────┘ │
│ │ • Backend Spec & Cloud LLD Infra Code (.ts)   │ │   │ ┌───────────────────────────────────────────────┐ │
│ │ • Mermaid HLD/LLD & Cloud RFC (.md)           │ │   │ │ Read-Only Visual Pipeline Summary             │ │
│ │ • Interactive Payload Dry-Run                 │ │   │ │ • Clean Flowchart + Plain-English Stage List  │ │
│ │ • Per-Agent Endpoint Simulator                │ │   │ └───────────────────────────────────────────────┘ │
│ └───────────────────────────────────────────────┘ │   │ ┌───────────────────────────────────────────────┐ │
└───────────────────────────────────────────────────┘   │ │ Differential Comparison & Benchmark           │ │
                                                        │ └───────────────────────────────────────────────┘ │
                                                        │ ┌───────────────────────────────────────────────┐ │
                                                        │ │ Business Readiness & Pitch Forge              │ │
                                                        │ │ • Eligibility Scorecard  • Application Essays │ │
                                                        │ └───────────────────────────────────────────────┘ │
                                                        └───────────────────────────────────────────────────┘
```

### Data Model & Interactive State Mapping

- **Shared Persisted State**:
  - `nodes` (`localStorage`): Pipeline stages, priorities, models, prompts, and attached tools.
  - `cloudProvider` (`localStorage`): Active cloud target (`aws`, `gcp`, `azure`, `k8s`).
  - `activeRoleTab` (in-memory, initialized to `'developer'` per confirmed preference).
  - `monthlyRuns` (in-memory financial slider state, default `100_000` runs/month, range `10_000`–`2_000_000`).
- **Derived Financial & Executive Models (Pure Client Utilities)**:
  - **Spend Calculator Engine**: Combines `comparison` per-10k benchmarks (falling back gracefully to deterministic model-tier pricing if comparison is loading) with per-node model weights (`Haiku`, `Sonnet`, `Opus`, `Custom`) to produce exact monthly/annual totals, monolith comparison deltas, per-1k-run unit cost, and stage-level spend attribution rows.
  - **Executive Summary Compiler**: Generates a clean, well-formatted Markdown Executive Brief (copyable to clipboard and downloadable as `.md`, plus a clean print-to-PDF browser trigger via `window.print()` scoped styling if desired, or direct `.md` + copy brief) capturing active cloud target, monthly volume & budget forecast, ROI savings vs. monolith, safeguard compliance status, eligibility verdict, and any forged application pitch narratives.
- **Interactive Wiring**:
  - Switching presets or cloud provider in the **Shared Top Pipeline Bar** updates `nodes` or `cloudProvider`, triggers fresh differential/evaluation updates, and immediately re-renders both tabs.
  - Moving the monthly volume slider or clicking volume presets recalculates all KPI cards and stage-level cost rows instantaneously with zero network round-trips.
  - Clicking **Edit in Architect View** inside the Read-Only Pipeline Summary switches cleanly to the **Developer & Architect** tab and scrolls to the canvas.
  - Clicking **Copy Executive Brief** or **Download Executive Brief (.md)** outputs a complete stakeholder-ready summary with inline confirmation feedback.
