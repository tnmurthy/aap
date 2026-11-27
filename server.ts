import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel, GenerateContentParameters } from "@google/genai";

dotenv.config();

process.env.NODE_ENV = process.env.NODE_ENV || "production";

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 3060;

// Active Gemini models from @google/genai guidance
const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.1-flash-lite";

// In-memory LRU cache for architecture evaluations to conserve API quota on refreshes/preset switches
const EVALUATION_CACHE_TTL_MS = 15 * 60 * 1000;
const EVALUATION_CACHE_MAX_ENTRIES = 50;
const evaluationCache = new Map<string, { report: unknown; cachedAt: number }>();
const inFlightEvaluations = new Map<string, Promise<Record<string, unknown>>>();

function getCachedEvaluation(cacheKey: string): unknown | null {
  const entry = evaluationCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > EVALUATION_CACHE_TTL_MS) {
    evaluationCache.delete(cacheKey);
    return null;
  }
  return entry.report;
}

function setCachedEvaluation(cacheKey: string, report: unknown): void {
  if (evaluationCache.size >= EVALUATION_CACHE_MAX_ENTRIES) {
    const oldestKey = evaluationCache.keys().next().value;
    if (oldestKey) evaluationCache.delete(oldestKey);
  }
  evaluationCache.set(cacheKey, { report, cachedAt: Date.now() });
}

// Lazy initialization of GoogleGenAI to prevent start-up crashes
let aiInstance: GoogleGenAI | null = null;
let initializedApiKey: string | undefined;

function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured. Please add or select an API key in Settings > Secrets.");
    (err as any).httpStatus = 503;
    (err as any).code = "API_KEY_MISSING";
    throw err;
  }
  if (!aiInstance || initializedApiKey !== apiKey) {
    initializedApiKey = apiKey;
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

interface ParsedGeminiError {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

function formatRetryDuration(seconds: number): string {
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const hours = Math.floor(seconds / 3600);
  const mins = Math.ceil((seconds % 3600) / 60);
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

function parseGeminiError(error: any): ParsedGeminiError {
  if (error?.httpStatus === 503 && error?.code === "API_KEY_MISSING") {
    return {
      status: 503,
      code: "API_KEY_MISSING",
      message: error.message,
    };
  }

  const rawMessage: string = typeof error?.message === "string" ? error.message : String(error ?? "Unknown error");
  let numericStatus: number = typeof error?.status === "number" ? error.status : 500;
  let errorStatusText = "";
  let retryAfterSeconds: number | undefined;

  // Try parsing structured JSON payload embedded in SDK ApiError message
  const jsonStart = rawMessage.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      const apiErr = parsed?.error ?? parsed;
      if (typeof apiErr?.code === "number") numericStatus = apiErr.code;
      if (typeof apiErr?.status === "string") errorStatusText = apiErr.status;
      if (Array.isArray(apiErr?.details)) {
        for (const detail of apiErr.details) {
          if (typeof detail?.retryDelay === "string") {
            const match = detail.retryDelay.match(/^(\d+(?:\.\d+)?)s$/);
            if (match) retryAfterSeconds = parseFloat(match[1]);
          }
        }
      }
    } catch {
      // Fallback to string matching below
    }
  }

  if (numericStatus === 429 || errorStatusText === "RESOURCE_EXHAUSTED" || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    const retryNote = retryAfterSeconds
      ? ` Quota resets in approximately ${formatRetryDuration(retryAfterSeconds)}.`
      : "";
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message: `Gemini API rate limit or free-tier quota exceeded.${retryNote} You can select a billing-enabled API key in Settings > Secrets for higher limits.`,
      retryAfterSeconds,
    };
  }

  if (
    numericStatus === 403 ||
    errorStatusText === "PERMISSION_DENIED" ||
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED")
  ) {
    return {
      status: numericStatus === 400 ? 400 : 403,
      code: rawMessage.includes("API_KEY_INVALID") ? "API_KEY_INVALID" : "PERMISSION_DENIED",
      message: "Gemini API key is invalid or lacks permission. Please verify your API key in Settings > Secrets.",
    };
  }

  if (numericStatus === 404 || errorStatusText === "NOT_FOUND" || rawMessage.includes("NOT_FOUND")) {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "The requested Gemini model is unavailable. Please retry in a moment.",
    };
  }

  if (numericStatus === 503 || errorStatusText === "UNAVAILABLE" || rawMessage.includes("UNAVAILABLE")) {
    return {
      status: 503,
      code: "UNAVAILABLE",
      message: "Gemini API is temporarily experiencing high demand (503). Please retry in a few seconds.",
    };
  }

  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500,
    code: errorStatusText || "UPSTREAM_ERROR",
    message: "Gemini API request failed temporarily. Please retry.",
  };
}

function isRetryableTransientError(parsed: ParsedGeminiError): boolean {
  if (parsed.status >= 500 && parsed.status < 600 && parsed.code !== "API_KEY_MISSING") {
    return true;
  }
  // Short-term per-minute throttling (retry delay <= 3s) can be retried briefly
  if (parsed.status === 429 && parsed.retryAfterSeconds !== undefined && parsed.retryAfterSeconds <= 3) {
    return true;
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithResilience(
  params: Omit<GenerateContentParameters, "model">
) {
  const ai = getGenAI();
  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const model = modelsToTry[mIdx];
    const maxAttempts = mIdx === 0 ? 3 : 2;
    const hasNextModel = mIdx < modelsToTry.length - 1;

    // Use LOW thinking level on gemini-4-hydrogen to lower latency & overload exposure
    const modelConfig =
      model === PRIMARY_MODEL
        ? {
            ...params.config,
            thinkingConfig: {
              ...(params.config?.thinkingConfig ?? {}),
              thinkingLevel: ThinkingLevel.LOW,
            },
          }
        : params.config;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          config: modelConfig,
          model,
        });
      } catch (err) {
        lastError = err;
        const parsed = parseGeminiError(err);

        // Immediately fail on auth/key issues — retrying won't help
        if (parsed.code === "API_KEY_MISSING" || parsed.code === "API_KEY_INVALID" || parsed.code === "PERMISSION_DENIED") {
          throw err;
        }

        // If quota exhausted or model not found on primary model, switch immediately to fallback model
        if ((parsed.status === 429 || parsed.status === 404) && hasNextModel) {
          console.warn(`[Gemini] ${model} returned ${parsed.status} (${parsed.code}); switching to ${modelsToTry[mIdx + 1]}.`);
          break;
        }

        // Exponential backoff with jitter for transient 5xx or tiny per-second throttles
        if (attempt < maxAttempts - 1 && isRetryableTransientError(parsed)) {
          const baseDelay = 700 * Math.pow(2, attempt);
          const jitter = Math.floor(Math.random() * 250);
          await sleep(baseDelay + jitter);
          continue;
        }

        // If retries on primary model are exhausted due to transient 5xx/503, fail over to secondary active model
        if (hasNextModel && isRetryableTransientError(parsed)) {
          console.warn(`[Gemini] ${model} exhausted retries with ${parsed.status} (${parsed.code}); failing over to ${modelsToTry[mIdx + 1]}.`);
          break;
        }

        throw err;
      }
    }
  }

  throw lastError;
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const trimmed = (rawText || "").trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned || "{}") as T;
}

// 1. Evaluate Architecture Endpoint
app.post("/api/evaluate-architecture", async (req, res) => {
  try {
    const { nodes, forceRefresh } = req.body;

    if (!nodes || !Array.isArray(nodes)) {
      return res.status(400).json({ error: "Invalid architecture nodes definition." });
    }

    const cacheKey = JSON.stringify(nodes);
    if (!forceRefresh) {
      const cached = getCachedEvaluation(cacheKey);
      if (cached) {
        return res.json({ evaluation: cached, cached: true });
      }
    }

    if (!forceRefresh) {
      const pending = inFlightEvaluations.get(cacheKey);
      if (pending) {
        const sharedReport = await pending;
        return res.json({ evaluation: sharedReport, cached: true });
      }
    }

    const evaluationPromise = (async () => {
      const prompt = `You are an expert Solutions Architect and Evaluator for the Anthropic & AWS Agentic AI Accelerator.
Analyze this proposed Agentic AI System Architecture which consists of these configured pipeline nodes:
${JSON.stringify(nodes, null, 2)}

Provide an evaluation report assessing its eligibility for the accelerator program. The program evaluates candidates on:
- Agent Autonomy & Intelligent Tool Loop Depth
- Technical Feasibility & Scalable AWS-like modular architecture
- Business impact / solving actual production barriers
- Robustness (including error handling, latency balance, security, and Human-in-the-loop gates).

Return your response in strict JSON format matching this schema:
{
  "overallScore": number (0-100),
  "eligibilityVerdict": "Highly Eligible" | "Moderately Eligible" | "Needs Optimization",
  "feedback": {
    "autonomy": { "score": number, "text": "string" },
    "toolUse": { "score": number, "text": "string" },
    "architecture": { "score": number, "text": "string" },
    "businessValue": { "score": number, "text": "string" }
  },
  "recommendations": ["string", "string", "string"]
}`;

      const response = await generateWithResilience({
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.NUMBER },
              eligibilityVerdict: { type: Type.STRING },
              feedback: {
                type: Type.OBJECT,
                properties: {
                  autonomy: {
                    type: Type.OBJECT,
                    properties: { score: { type: Type.NUMBER }, text: { type: Type.STRING } },
                    required: ["score", "text"]
                  },
                  toolUse: {
                    type: Type.OBJECT,
                    properties: { score: { type: Type.NUMBER }, text: { type: Type.STRING } },
                    required: ["score", "text"]
                  },
                  architecture: {
                    type: Type.OBJECT,
                    properties: { score: { type: Type.NUMBER }, text: { type: Type.STRING } },
                    required: ["score", "text"]
                  },
                  businessValue: {
                    type: Type.OBJECT,
                    properties: { score: { type: Type.NUMBER }, text: { type: Type.STRING } },
                    required: ["score", "text"]
                  }
                },
                required: ["autonomy", "toolUse", "architecture", "businessValue"]
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["overallScore", "eligibilityVerdict", "feedback", "recommendations"]
          }
        }
      });

      const report = parseJsonResponse<Record<string, unknown>>(response.text);
      setCachedEvaluation(cacheKey, report);
      return report;
    })();

    inFlightEvaluations.set(cacheKey, evaluationPromise);
    try {
      const report = await evaluationPromise;
      res.json({ evaluation: report });
    } finally {
      if (inFlightEvaluations.get(cacheKey) === evaluationPromise) {
        inFlightEvaluations.delete(cacheKey);
      }
    }

  } catch (error: any) {
    const parsed = parseGeminiError(error);
    console.error(`Evaluation API Error [${parsed.status} ${parsed.code}]:`, parsed.message);
    res.status(parsed.status).json({
      error: parsed.message,
      code: parsed.code,
      retryAfterSeconds: parsed.retryAfterSeconds,
    });
  }
});

// 2. Compute Dynamic Metrics for Alternative Paradigms
app.post("/api/compute-differential-metrics", async (req, res) => {
  try {
    const { nodes } = req.body;
    if (!nodes || !Array.isArray(nodes)) {
      return res.status(400).json({ error: "Nodes must be provided." });
    }

    // Base math calculations inspired by nodes
    const workerCount = nodes.filter(n => n.type === 'worker').length;
    const hitlCount = nodes.filter(n => n.type === 'hitl').length;
    const toolCount = nodes.reduce((acc, n) => acc + (n.tools?.length || 0), 0);
    const routerCount = nodes.filter(n => n.type === 'router').length;

    const baseMonolithCost = 35 + (toolCount * 3);
    const baseRouterCost = 15 + (workerCount * 2) + (routerCount * 1.5);
    const baseAutoCost = 75 + (toolCount * 8) - (hitlCount * 5);

    const baseMonolithLat = 4.5 + (toolCount * 0.4);
    const baseRouterLat = 2.2 + (workerCount * 0.3) + (routerCount * 0.2);
    const baseAutoLat = 10.5 + (toolCount * 1.8) - (hitlCount * 1.0);

    const monolithRel = Math.max(55, Math.min(85, 75 - (toolCount * 3)));
    const routerRel = Math.max(75, Math.min(95, 88 + (workerCount * 1.2) - (routerCount * 0.5)));
    const autoRel = Math.max(60, Math.min(98, 70 + (hitlCount * 8) + (toolCount * 1.5)));

    const monolithAut = Math.max(40, Math.min(65, 50 + (toolCount * 2)));
    const routerAut = Math.max(65, Math.min(88, 72 + (workerCount * 3)));
    const autoAut = Math.max(80, Math.min(99, 92 + (toolCount * 2.5) - (hitlCount * 2)));

    const comparison = {
      monolithic: {
        cost: Math.round(baseMonolithCost),
        latency: parseFloat(baseMonolithLat.toFixed(1)),
        reliability: Math.round(monolithRel),
        autonomy: Math.round(monolithAut),
        pro: "Easy to construct; minimal orchestration overhead; ideal for simple unstructured flows.",
        con: "Extreme prompt bloat costs; prone to tool confusion when >3 tools are active; context limits restrict iteration."
      },
      routerWorker: {
        cost: Math.round(baseRouterCost),
        latency: parseFloat(baseRouterLat.toFixed(1)),
        reliability: Math.round(routerRel),
        autonomy: Math.round(routerAut),
        pro: "Highest production predictability; exploits cheap Claude Haiku models for execution; strict prompt boundaries prevent hallucinations.",
        con: "Orchestration state must be managed via centralized router; latency increases if nodes need sequential parsing."
      },
      autonomousAgent: {
        cost: Math.round(baseAutoCost),
        latency: parseFloat(Math.max(1.5, baseAutoLat).toFixed(1)),
        reliability: Math.round(autoRel),
        autonomy: Math.round(autoAut),
        pro: "Handles highly open-ended recursive problem spaces; automatically detects and retries compilation or run errors.",
        con: "Exponential costs from recurrent loops; latency is highly variable depending on retry cycles; requires strict HITL guardrails."
      },
      analysisText: `Based on your configured workspace, your current layout leans towards a specialized pipeline of ${nodes.length} nodes. This is exactly the kind of setup AWS & Anthropic look for. Transitioning from a *Monolithic* approach to a *Router-Worker* structure optimizes cost by up to ${Math.round((1 - baseRouterCost / baseMonolithCost) * 100)}% and latency by ${Math.round((1 - baseRouterLat / baseMonolithLat) * 100)}%, while introducing autonomous tool execution loops drives unprecedented autonomy ratings up into the ${Math.round(autoAut)}% range.`
    };

    res.json({ comparison });

  } catch (error: any) {
    console.error("Metric computation failed:", error);
    res.status(500).json({ error: "Failed to process dynamic metrics comparison." });
  }
});

// 3. Generate Optimized Pitch Responses for the Accelerator Form
app.post("/api/generate-pitch", async (req, res) => {
  try {
    const { form, nodes } = req.body;

    if (!form || !Array.isArray(nodes)) {
      return res.status(400).json({ error: "Pitch form details and architecture nodes are required." });
    }

    const systemInstruction = `You are a premier startup incubator partner and AWS/Anthropic Solution Architect.
Help this startup formulate outstanding, highly expert responses to the Anthropic & AWS Agentic AI Accelerator Application questions.
The startup is designing a system for the ${form.targetIndustry} industry, named "${form.projectTitle || "Agent System"}".
Their active architecture contains the following pipeline segments: ${JSON.stringify(nodes, null, 2)}.`;

    const promptText = `Please structure professional responses for the application form based on this problem description: "${form.coreProblem}".
Make sure the responses match an elite engineer's tone: using precise cloud, LLM, and agentic terminology (e.g. prompt caching, state managers, orchestration, sandboxing, HITL).

Return exactly a JSON object with these key properties:
{
  "coreProblemText": "narrative of 150 words describing problem and business case",
  "architectureText": "detailed narrative of 250 words explaining why this multi-agent layout is superior to monolithic models, explaining how it runs on Amazon Bedrock",
  "safetyText": "detailed plan of 250 words detailing agent tool sandboxing, secure runtime executions, and how the human-in-the-loop (HITL) system ensures safety",
  "scalingText": "narrative of 200 words on AWS scaling, using Bedrock, ECS, DynamoDB, or Step Functions to support million-scale queries"
}`;

    const response = await generateWithResilience({
      contents: promptText,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            coreProblemText: { type: Type.STRING },
            architectureText: { type: Type.STRING },
            safetyText: { type: Type.STRING },
            scalingText: { type: Type.STRING }
          },
          required: ["coreProblemText", "architectureText", "safetyText", "scalingText"]
        }
      }
    });

    const responsesText = parseJsonResponse<Record<string, string>>(response.text);
    res.json({ responses: responsesText });

  } catch (error: any) {
    const parsed = parseGeminiError(error);
    console.error(`Pitch Generation Error [${parsed.status} ${parsed.code}]:`, parsed.message);
    res.status(parsed.status).json({
      error: parsed.message,
      code: parsed.code,
      retryAfterSeconds: parsed.retryAfterSeconds,
    });
  }
});

// 4. Interactive Architecture Chatbot
app.post("/api/chat-advisor", async (req, res) => {
  try {
    const { messages, nodes } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Messages array required." });
    }

    const userMessage = messages[messages.length - 1]?.content || "";
    const formattedHistory = messages
      .slice(0, -1)
      .map((m: any) => `${m.role === "user" ? "Founder" : "Architect"}: ${m.content}`)
      .join("\n");

    const contextPrompt = `You are the Lead Systems Architect and Accelerator Advisor for the Anthropic & AWS Agentic AI Accelerator.
The founder is building an agentic application with these configured visual pipeline nodes to compare alternatives:
${JSON.stringify(nodes, null, 2)}

Provide helpful, technical, and concrete advice on how they can build a "differential architecture", maximize eligibility, utilize Claude 3.5 Sonnet / Haiku tools on Amazon Bedrock, sandbox code execution safely, and structure robust human-in-the-loop triggers. Keep it practical, professional, and full of design patterns. Utilize Markdown in your response.

Conversation history:
${formattedHistory}

Founder: ${userMessage}
Architect:`;

    const response = await generateWithResilience({
      contents: contextPrompt,
    });

    res.json({ response: response.text });

  } catch (error: any) {
    const parsed = parseGeminiError(error);
    console.error(`Advisor Chat Error [${parsed.status} ${parsed.code}]:`, parsed.message);
    res.status(parsed.status).json({
      error: parsed.message,
      code: parsed.code,
      retryAfterSeconds: parsed.retryAfterSeconds,
    });
  }
});

// Serve static elements and mount Vite App
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Lattice] Fullstack service initialized on http://localhost:${PORT}`);
  });
}

startServer();
