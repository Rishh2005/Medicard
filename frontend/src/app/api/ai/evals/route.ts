import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  clearAiCache,
  EvalCaseResult,
  getObservabilitySnapshot,
  MCP_TOOL_CATALOG,
  runDeterministicEvalSuite,
  saveEvalRun,
  SYSTEM_PROMPT_POLICY,
} from "@/lib/server/aiPipeline";
import { verifyBearerScope } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  return NextResponse.json(
    {
      ...getObservabilitySnapshot(),
      mcpTools: MCP_TOOL_CATALOG,
      systemPromptPreview: SYSTEM_PROMPT_POLICY,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const { error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  const action = typeof input.action === "string" ? input.action : "run_evals";

  if (action === "clear_cache") {
    const removed = clearAiCache();
    return NextResponse.json(
      { removed, observability: getObservabilitySnapshot() },
      { status: 200 }
    );
  }

  const includeLivePing = Boolean(input.includeLiveModel);
  const suite = runDeterministicEvalSuite();
  const results: EvalCaseResult[] = [...suite.results];
  let liveModelChecked = false;

  if (includeLivePing) {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const start = performance.now();
    if (!apiKey) {
      results.push({
        id: "eval-live-model",
        layer: "8. Live Model",
        name: "Gemini Interactions smoke test",
        passed: false,
        latencyMs: 0,
        detail: "GEMINI_API_KEY not configured on server.",
      });
    } else {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        });
        const ping = await ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          input: "Reply with exact word: READY",
          system_instruction: SYSTEM_PROMPT_POLICY,
          generation_config: { thinking_level: "minimal" },
        });
        const text = (ping.output_text || "").trim();
        const ok = text.length > 0 && /ready/i.test(text);
        liveModelChecked = true;
        results.push({
          id: "eval-live-model",
          layer: "8. Live Model",
          name: "Gemini Interactions smoke test (gemini-3.5-flash-lite)",
          passed: ok,
          latencyMs: Number((performance.now() - start).toFixed(1)),
          detail: ok ? `Model responded: "${text.slice(0, 40)}"` : `Unexpected reply: "${text.slice(0, 60)}"`,
        });
      } catch (err) {
        results.push({
          id: "eval-live-model",
          layer: "8. Live Model",
          name: "Gemini Interactions smoke test (gemini-3.5-flash-lite)",
          passed: false,
          latencyMs: Number((performance.now() - start).toFixed(1)),
          detail: err instanceof Error ? err.message.slice(0, 140) : "Live request failed",
        });
      }
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const runRecord = {
    ranAt: new Date().toISOString(),
    total: results.length,
    passed,
    scorePct: Math.round((passed / results.length) * 100),
    liveModelChecked,
    results,
  };
  saveEvalRun(runRecord);

  return NextResponse.json(
    {
      evalRun: runRecord,
      observability: getObservabilitySnapshot(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
