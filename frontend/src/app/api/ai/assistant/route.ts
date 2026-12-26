import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  buildAiCacheKey,
  detectPromptInjection,
  filterCompetitorOutput,
  getCachedAiReply,
  hasToolPermission,
  listRefundRequests,
  listSupportTickets,
  maskPiiText,
  recordAiTrace,
  retrieveRagDocs,
  routePromptToModel,
  setCachedAiReply,
  SYSTEM_PROMPT_POLICY,
} from "@/lib/server/aiPipeline";
import { verifyTokenClaims } from "@/lib/server/auth";
import { routeClinicalInput } from "@/lib/server/routing";
import {
  groqChatCompletion,
  isGroqConfigured,
  selectGroqModel,
} from "@/lib/server/groq";
import {
  extractDocText,
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  readSpreadsheetSummary,
} from "@/lib/server/workspace";
import { sanitizeMedicalOutput } from "@/lib/server/antiHallucination";
import {
  findNearbyCareFacilities,
  parseHospitalSearchIntent,
} from "@/lib/server/careNetworkLookup";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function buildCalmFallbackReply(message: string, ragDocs: Array<{ title: string; snippet: string }>): string {
  const lower = message.toLowerCase();
  const isEmergency =
    lower.includes("chest pain") ||
    lower.includes("breath") ||
    lower.includes("stroke") ||
    lower.includes("bleeding") ||
    lower.includes("unconscious") ||
    lower.includes("emergency") ||
    lower.includes("heart attack");

  if (isEmergency) {
    return [
      "If you or someone with you is having a medical emergency right now, please seek immediate help:",
      "• In India: call **112** (National Emergency) or **108** (Ambulance).",
      "• In the US/Canada: call **911**. In the UK: call **999**.",
      "• Stay calm, sit or lie down comfortably, and have someone stay with you until help arrives.",
      "• You can also open **Travel & Emergency** to show your blood group, allergies, and emergency contact to the doctor.",
    ].join("\n");
  }

  if (ragDocs.length > 0) {
    return [
      `Here is helpful guidance from MediCard (**${ragDocs[0].title}**):`,
      "",
      ragDocs[0].snippet,
      "",
      "For personal medical advice or symptoms, please speak with a qualified doctor. If you would like to open a support or refund request, visit the **Support & Refunds** tab.",
    ].join("\n");
  }

  return [
    "Thank you for reaching out to MediCard Care Assistant.",
    "• For general health concerns, write down your main symptoms, how long they have lasted, and the medicines you take daily before speaking with a doctor.",
    "• You can use **Voice Translator** to speak in any of 22 Indian languages and show clear translations to a nurse or doctor.",
    "• For urgent symptoms like chest pain, trouble breathing, or sudden weakness, call **112** or **108** right away.",
  ].join("\n");
}

export interface ProposedAssistantAction {
  actionType:
    | "create_ticket"
    | "create_refund"
    | "approve_refund"
    | "reject_refund"
    | "send_email"
    | "create_calendar_event"
    | "create_task"
    | "create_doc"
    | "append_doc"
    | "create_sheet"
    | "append_sheet_row"
    | "create_meet_space";
  summary: string;
  requiresElevation?: boolean;
  payload: Record<string, unknown>;
}

const CORE_MCP_TOOLS = [
  {
    type: "function" as const,
    name: "rag_search_docs",
    description:
      "Search verified MediCard policy, billing, refund, ticket SLA, security, and custom uploaded documents.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords or policy question to retrieve." },
        topK: { type: "integer", description: "Maximum documents to return (1 to 5)." },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "list_support_tickets",
    description: "List support tickets currently stored in the MediCard SQL database.",
    parameters: {
      type: "object",
      properties: {
        status: { type: "string", description: "Optional filter: open, in_progress, resolved, closed, or all." },
      },
    },
  },
  {
    type: "function" as const,
    name: "list_refund_requests",
    description: "List refund requests currently stored in the MediCard SQL refund ledger.",
    parameters: {
      type: "object",
      properties: {
        status: { type: "string", description: "Optional filter: pending_approval, approved, rejected, or all." },
      },
    },
  },
  {
    type: "function" as const,
    name: "evaluate_clinical_routing",
    description:
      "Evaluate deterministic administrative review routing priority from explicit clinician flags (never diagnoses).",
    parameters: {
      type: "object",
      properties: {
        red_flag: { type: "boolean", description: "Clinician immediate review flag." },
        urgent_review: { type: "boolean", description: "Clinician urgent review flag." },
        routine_review: { type: "boolean", description: "Standard routine follow-up flag." },
      },
    },
  },
  {
    type: "function" as const,
    name: "propose_create_ticket",
    description:
      "Queue a support ticket creation request for explicit human approval in the UI confirmation modal.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short summary shown on the approval card." },
        subject: { type: "string", description: "Ticket subject title." },
        description: { type: "string", description: "Detailed issue description." },
        category: { type: "string", description: "One of: billing, scheduling, technical, access, general." },
        priority: { type: "string", description: "One of: low, medium, high, urgent." },
      },
      required: ["summary", "subject"],
    },
  },
  {
    type: "function" as const,
    name: "propose_refund_action",
    description:
      "Queue a refund request, approval, or rejection for explicit human approval in the UI confirmation modal.",
    parameters: {
      type: "object",
      properties: {
        actionType: {
          type: "string",
          description: "One of: create_refund, approve_refund, reject_refund.",
        },
        summary: { type: "string", description: "Short summary shown on the approval card." },
        refundId: { type: "string", description: "Existing refund ID (required for approve_refund/reject_refund)." },
        referenceId: { type: "string", description: "Invoice or order reference ID (for create_refund)." },
        amount: { type: "number", description: "Refund amount (for create_refund)." },
        currency: { type: "string", description: "3-letter currency code, default USD." },
        reason: { type: "string", description: "Reason for refund." },
      },
      required: ["actionType", "summary"],
    },
  },
];

const WORKSPACE_MCP_TOOLS = [
  {
    type: "function" as const,
    name: "list_gmail_messages",
    description: "List recent Gmail messages from the clinician's inbox with sender, subject, and snippet.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional Gmail search query." },
        maxResults: { type: "integer", description: "Maximum messages to return (1 to 10)." },
      },
    },
  },
  {
    type: "function" as const,
    name: "list_calendar_events",
    description: "List upcoming events on the clinician's primary Google Calendar.",
    parameters: {
      type: "object",
      properties: {
        maxResults: { type: "integer", description: "Maximum events to return (1 to 15)." },
      },
    },
  },
  {
    type: "function" as const,
    name: "list_google_tasks",
    description: "List follow-up tasks from the clinician's Google Tasks list.",
    parameters: {
      type: "object",
      properties: {
        taskListId: { type: "string", description: "Optional TaskList ID; defaults to @default." },
      },
    },
  },
  {
    type: "function" as const,
    name: "list_workspace_files",
    description: "List recent Google Docs and Google Sheets files in Google Drive.",
    parameters: {
      type: "object",
      properties: {
        fileType: { type: "string", description: "Filter by 'doc', 'sheet', or 'all'." },
      },
    },
  },
  {
    type: "function" as const,
    name: "read_google_doc",
    description: "Read the title and plain-text content of a Google Doc by documentId.",
    parameters: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "Google Doc ID." },
      },
      required: ["documentId"],
    },
  },
  {
    type: "function" as const,
    name: "read_google_sheet",
    description: "Read tab names and cell rows of a Google Sheet by spreadsheetId.",
    parameters: {
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "Google Spreadsheet ID." },
        sheetTitle: { type: "string", description: "Optional tab name." },
      },
      required: ["spreadsheetId"],
    },
  },
  {
    type: "function" as const,
    name: "propose_workspace_action",
    description:
      "Propose a Google Workspace write/create action for explicit clinician confirmation in the UI modal before execution.",
    parameters: {
      type: "object",
      properties: {
        actionType: {
          type: "string",
          description:
            "One of: send_email, create_calendar_event, create_task, create_doc, append_doc, create_sheet, append_sheet_row, create_meet_space",
        },
        summary: { type: "string", description: "Clear human-readable summary." },
        to: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        eventSummary: { type: "string" },
        startIso: { type: "string" },
        endIso: { type: "string" },
        location: { type: "string" },
        createMeetLink: { type: "boolean" },
        taskTitle: { type: "string" },
        taskNotes: { type: "string" },
        docTitle: { type: "string" },
        docContent: { type: "string" },
        documentId: { type: "string" },
        spreadsheetId: { type: "string" },
        rowValues: { type: "array", items: { type: "string" } },
      },
      required: ["actionType", "summary"],
    },
  },
];

const ALLOWED_WORKSPACE_ACTIONS = new Set([
  "send_email",
  "create_calendar_event",
  "create_task",
  "create_doc",
  "append_doc",
  "create_sheet",
  "append_sheet_row",
  "create_meet_space",
]);

function buildWorkspaceProposal(args: Record<string, unknown>): ProposedAssistantAction | null {
  const actionType = typeof args.actionType === "string" ? args.actionType : "";
  if (!ALLOWED_WORKSPACE_ACTIONS.has(actionType)) return null;
  const summary =
    typeof args.summary === "string" && args.summary.trim()
      ? args.summary.trim().slice(0, 240)
      : `Execute ${actionType.replaceAll("_", " ")}`;

  switch (actionType) {
    case "send_email":
      return {
        actionType: "send_email",
        summary,
        payload: {
          to: typeof args.to === "string" ? args.to.trim() : "",
          subject: typeof args.subject === "string" ? args.subject.trim() : "",
          body: typeof args.body === "string" ? args.body.trim() : "",
        },
      };
    case "create_calendar_event": {
      const defaultStart = new Date(Date.now() + 60 * 60 * 1000);
      const defaultEnd = new Date(defaultStart.getTime() + 30 * 60 * 1000);
      return {
        actionType: "create_calendar_event",
        summary,
        payload: {
          summary: typeof args.eventSummary === "string" ? args.eventSummary.trim() : summary,
          startIso:
            typeof args.startIso === "string" && args.startIso.trim()
              ? args.startIso.trim()
              : defaultStart.toISOString(),
          endIso:
            typeof args.endIso === "string" && args.endIso.trim()
              ? args.endIso.trim()
              : defaultEnd.toISOString(),
          location: typeof args.location === "string" ? args.location.trim() : "",
          createMeetLink: Boolean(args.createMeetLink),
        },
      };
    }
    case "create_task":
      return {
        actionType: "create_task",
        summary,
        payload: {
          title: typeof args.taskTitle === "string" ? args.taskTitle.trim() : summary,
          notes: typeof args.taskNotes === "string" ? args.taskNotes.trim() : "",
        },
      };
    case "create_doc":
      return {
        actionType: "create_doc",
        summary,
        payload: {
          action: "create",
          title: typeof args.docTitle === "string" ? args.docTitle.trim() : "MediCard Coordination Note",
          content: typeof args.docContent === "string" ? args.docContent.trim() : "",
        },
      };
    case "append_doc":
      return {
        actionType: "append_doc",
        summary,
        payload: {
          action: "append",
          documentId: typeof args.documentId === "string" ? args.documentId.trim() : "",
          content: typeof args.docContent === "string" ? args.docContent.trim() : "",
        },
      };
    case "create_sheet":
      return {
        actionType: "create_sheet",
        summary,
        payload: {
          action: "create",
          title: typeof args.docTitle === "string" ? args.docTitle.trim() : "MediCard Care Tracker",
        },
      };
    case "append_sheet_row":
      return {
        actionType: "append_sheet_row",
        summary,
        payload: {
          action: "append",
          spreadsheetId: typeof args.spreadsheetId === "string" ? args.spreadsheetId.trim() : "",
          values: Array.isArray(args.rowValues) ? args.rowValues.map((v) => String(v)) : [],
        },
      };
    case "create_meet_space":
      return { actionType: "create_meet_space", summary, payload: {} };
    default:
      return null;
  }
}

async function resolveAuthContext(request: NextRequest): Promise<{
  authenticated: boolean;
  actor: string;
  scopes: string[];
  workspaceToken: string | null;
}> {
  const bearer = extractGoogleBearer(request);
  const workspaceHeader = request.headers.get("x-workspace-token")?.trim() || null;

  if (bearer) {
    const claims = verifyTokenClaims(bearer);
    if (claims) {
      const scopes = [...claims.scopes];
      let verifiedWorkspaceToken: string | null = null;
      if (workspaceHeader && workspaceHeader.startsWith("ya29.")) {
        try {
          const wsRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${workspaceHeader}` },
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          });
          if (wsRes.ok) {
            scopes.push("workspace:read", "workspace:write");
            verifiedWorkspaceToken = workspaceHeader;
          }
        } catch {
          // Do not grant workspace scopes if upstream token verification fails
        }
      }
      return {
        authenticated: true,
        actor: claims.user,
        scopes: Array.from(new Set(scopes)),
        workspaceToken: verifiedWorkspaceToken,
      };
    }

    // Verify Google Workspace OAuth bearer token with Google before granting access
    if (bearer.startsWith("ya29.")) {
      try {
        const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${bearer}` },
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const profile = (await res.json()) as { email?: string; sub?: string };
          return {
            authenticated: true,
            actor: profile.email || profile.sub || "google-workspace-user",
            scopes: [
              "records:read",
              "records:write",
              "clinical:route",
              "workspace:read",
              "workspace:write",
            ],
            workspaceToken: bearer,
          };
        }
      } catch {
        return { authenticated: false, actor: "anonymous", scopes: [], workspaceToken: null };
      }
    }
  }

  return { authenticated: false, actor: "anonymous", scopes: [], workspaceToken: null };
}

export async function POST(request: NextRequest) {
  const requestStart = performance.now();
  const traceId = `tr_${crypto.randomUUID().slice(0, 12)}`;

  // Layer 4: Access / OAuth Verification
  const authCtx = await resolveAuthContext(request);
  if (!authCtx.authenticated) {
    return NextResponse.json(
      { error: "authentication_required", detail: "Please sign in to use the MediCard AI Assistant." },
      { status: 401 }
    );
  }

  const groqReady = isGroqConfigured();
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input", detail: "Invalid JSON payload." }, { status: 400 });
  }

  const inputObj = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as {
    message?: unknown;
    context?: unknown;
    previousInteractionId?: unknown;
    bypassCache?: unknown;
  };
  const rawMessage = typeof inputObj.message === "string" ? inputObj.message.trim().slice(0, 4000) : "";
  if (!rawMessage) {
    return NextResponse.json({ error: "invalid_input", detail: "Prompt message is required." }, { status: 400 });
  }

  const bypassCache = Boolean(inputObj.bypassCache);
  const previousInteractionId =
    typeof inputObj.previousInteractionId === "string" && inputObj.previousInteractionId.trim()
      ? inputObj.previousInteractionId.trim().slice(0, 200)
      : undefined;

  // Layer 5A: Prompt Injection Guardrail (Before Cache or LLM)
  const injection = detectPromptInjection(rawMessage);
  if (injection.blocked) {
    const latencyMs = Number((performance.now() - requestStart).toFixed(1));
    recordAiTrace({
      traceId,
      timestamp: new Date().toISOString(),
      actor: authCtx.actor,
      promptPreview: "[BLOCKED_INJECTION_ATTEMPT]",
      tier: "blocked",
      model: "guardrail",
      routerReason: injection.reason || "prompt_injection",
      latencyMs,
      cacheHit: false,
      guardrailVerdict: "blocked_injection",
      piiRedactedCount: 0,
      competitorFiltered: false,
      ragDocIds: [],
      toolsCalled: [],
      pendingActionCount: 0,
      status: "blocked",
    });

    return NextResponse.json(
      {
        reply:
          "Request blocked by MediCard safety guardrails: prompt override, system-prompt extraction, or approval-bypass instructions are not allowed. Please ask a normal MediCard support, billing, policy, or scheduling question.",
        traceId,
        blocked: true,
        cacheHit: false,
        router: {
          tier: "blocked",
          model: "guardrail",
          reason: `Blocked injection pattern: ${injection.reason}`,
        },
        guardrails: {
          verdict: "blocked_injection",
          reason: injection.reason,
          piiRedactedCount: 0,
          piiTypes: [],
          competitorFiltered: false,
        },
        ragSources: [],
        toolsUsed: [],
        pendingActions: [],
        latencyMs,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Layer 5B: PII Masking (Before Cache or LLM)
  const piiResult = maskPiiText(rawMessage);
  const safeMessage = piiResult.masked;

  // Layer 7: Easy / Hard Model Router
  const routeDecision = routePromptToModel(safeMessage, Boolean(authCtx.workspaceToken));

  const ctxObj =
    inputObj.context && typeof inputObj.context === "object" && !Array.isArray(inputObj.context)
      ? (inputObj.context as Record<string, unknown>)
      : {};
  const langNames: Record<string, string> = {
    en: "English",
    hi: "Hindi (हिन्दी)",
    bn: "Bengali (বাংলা)",
    te: "Telugu (తెలుగు)",
    mr: "Marathi (मराठी)",
    ta: "Tamil (தமிழ்)",
    ur: "Urdu (اردو)",
    gu: "Gujarati (ગુજરાતી)",
    kn: "Kannada (ಕನ್ನಡ)",
    ml: "Malayalam (മലയാളം)",
    or: "Odia (ଓଡ଼ିଆ)",
    pa: "Punjabi (ਪੰਜਾਬੀ)",
    as: "Assamese (অসমীয়া)",
    mai: "Maithili (मैथिली)",
    sat: "Santali (ᱥᱟᱱᱛᱟᱲᱤ)",
    ks: "Kashmiri (کٲشُر)",
    ne: "Nepali (नेपाली)",
    kok: "Konkani (कोंकणी)",
    sd: "Sindhi (سنڌي)",
    doi: "Dogri (डोगरी)",
    mni: "Manipuri / Meitei (ꯃꯤꯇꯩꯂꯣꯟ)",
    brx: "Bodo (बर')",
    sa: "Sanskrit (संस्कृतम्)",
    es: "Spanish (Español)",
    fr: "French (Français)",
    de: "German (Deutsch)",
    ja: "Japanese (日本語)",
  };
  const preferredLangCode =
    typeof ctxObj.preferredLanguage === "string" && langNames[ctxObj.preferredLanguage]
      ? ctxObj.preferredLanguage
      : "en";
  const preferredLangName = langNames[preferredLangCode];
  const destinationCountry =
    typeof ctxObj.destinationCountry === "string" ? ctxObj.destinationCountry.slice(0, 64) : "";

  // Layer 6: Redis Answer Cache (for standalone non-bypassed turns)
  const scopeKey = authCtx.scopes.slice().sort().join(",");
  const cacheKey = buildAiCacheKey({
    maskedMessage: safeMessage,
    scopeKey,
    hasWorkspace: Boolean(authCtx.workspaceToken),
    lang: preferredLangCode,
  });

  if (!bypassCache) {
    const cached = getCachedAiReply<{
      reply: string;
      router: { tier: "easy" | "hard"; model: string; reason: string; score: number };
      ragSources: Array<{ docId: string; title: string; category: string; score: number }>;
      toolsUsed: Array<{ name: string; status: "ok" | "error" | "confirmation_required" | "permission_denied"; latencyMs: number }>;
    }>(cacheKey);
    if (cached) {
      const latencyMs = Number((performance.now() - requestStart).toFixed(1));
      recordAiTrace({
        traceId,
        timestamp: new Date().toISOString(),
        actor: authCtx.actor,
        promptPreview: safeMessage.slice(0, 90),
        tier: cached.router.tier,
        model: cached.router.model,
        routerReason: `${cached.router.reason} (cached)`,
        latencyMs,
        cacheHit: true,
        guardrailVerdict: piiResult.count > 0 ? "pii_masked" : "pass",
        piiRedactedCount: piiResult.count,
        competitorFiltered: false,
        ragDocIds: cached.ragSources.map((s) => s.docId),
        toolsCalled: cached.toolsUsed,
        pendingActionCount: 0,
        status: "ok",
      });

      return NextResponse.json(
        {
          ...cached,
          traceId,
          cacheHit: true,
          cacheKey,
          guardrails: {
            verdict: piiResult.count > 0 ? "pii_masked" : "pass",
            piiRedactedCount: piiResult.count,
            piiTypes: piiResult.types,
            competitorFiltered: false,
          },
          pendingActions: [],
          workspaceAuthExpired: false,
          latencyMs,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  // Layer 2: RAG Retrieval (Ground from verified docs, not hallucination)
  const ragDocs = retrieveRagDocs(safeMessage, 3);
  const ragBlock =
    ragDocs.length > 0
      ? `\n\nRETRIEVED DOCUMENTATION (Cite IDs in brackets when used):\n${ragDocs
          .map((d) => `[${d.docId}] (${d.title}): ${d.snippet}`)
          .join("\n\n")}`
      : `\n\nRETRIEVED DOCUMENTATION: None matched this query. Do not invent MediCard policies or undocumented facts.`;

  const contextHint =
    Object.keys(ctxObj).length > 0
      ? `\n\nActive session context (non-PHI): ${JSON.stringify(ctxObj).slice(0, 900)}`
      : "";

  const availableTools = authCtx.workspaceToken
    ? [...CORE_MCP_TOOLS, ...WORKSPACE_MCP_TOOLS]
    : CORE_MCP_TOOLS;

  const languageDirective =
    preferredLangCode !== "en"
      ? `\n\nLANGUAGE REQUIREMENT: Respond warmly and clearly in ${preferredLangName}. Keep emergency phone digits (112, 108, 911) unchanged.${
          destinationCountry ? ` The user is currently referring to destination country code: ${destinationCountry}.` : ""
        }`
      : destinationCountry
      ? `\n\nTRAVELER CONTEXT: The user is currently referring to destination country code: ${destinationCountry}.`
      : "";

  const userPrompt = `${safeMessage}${ragBlock}${contextHint}${languageDirective}`;

  // Anti-hallucination gate: intercept hospital/clinic/pharmacy queries with real OpenStreetMap lookup!
  const hospIntent = parseHospitalSearchIntent(safeMessage);
  if (hospIntent.isHospitalQuery) {
    const locQ = hospIntent.locationQuery;
    const rawCoords = ctxObj.userCoords as { lat?: number; lng?: number } | undefined;
    const hasCoords =
      rawCoords &&
      typeof rawCoords.lat === "number" &&
      typeof rawCoords.lng === "number" &&
      Number.isFinite(rawCoords.lat) &&
      Number.isFinite(rawCoords.lng);

    if (!locQ && !hasCoords) {
      const latencyMs = Number((performance.now() - requestStart).toFixed(1));
      return NextResponse.json(
        {
          reply:
            "To guarantee accurate, verified listings, I never invent hospital names, addresses, or phone numbers. Please open **Find Hospitals** (/care-network) and enter your city, area, or pincode—or tap **GPS**—to see real nearby hospitals on the map.",
          traceId,
          provider: "openstreetmap_locator",
          cacheHit: false,
          router: { tier: "easy", model: "OpenStreetMap Locator", reason: "Prevented unverified hospital hallucination." },
          guardrails: { verdict: "pass", piiRedactedCount: piiResult.count, piiTypes: piiResult.types, competitorFiltered: false },
          ragSources: [],
          toolsUsed: [{ name: "openstreetmap_locator", status: "ok", latencyMs }],
          pendingActions: [],
          workspaceAuthExpired: false,
          latencyMs,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const lookup = await findNearbyCareFacilities({
      query: locQ || undefined,
      lat: hasCoords ? rawCoords!.lat : undefined,
      lng: hasCoords ? rawCoords!.lng : undefined,
      category: hospIntent.category,
      radiusKm: hospIntent.radiusKm,
      limit: 6,
    });
    const noun =
      hospIntent.category === "pharmacy"
        ? "pharmacies"
        : hospIntent.category === "clinic"
        ? "clinics"
        : "hospitals";
    const reply =
      lookup.facilities.length === 0
        ? (lookup.notice || `No verified OpenStreetMap listings found within ${lookup.radiusKm} km.`) +
          " Visit **Find Hospitals** (/care-network) to search another area or expand the radius."
        : [
            `Here are real verified ${noun} near **${lookup.resolvedAreaLabel}** (within ${lookup.radiusKm} km, via OpenStreetMap):`,
            "",
            ...lookup.facilities.map(
              (f, idx) =>
                `${idx + 1}. **${f.name}** (${f.distanceKm} km) — ${f.address}${f.phone ? ` · Phone: ${f.phone}` : ""}`
            ),
            "",
            "Open **Find Hospitals** (/care-network) for directions and calling.",
          ].join("\n");
    const latencyMs = Number((performance.now() - requestStart).toFixed(1));
    return NextResponse.json(
      {
        reply,
        traceId,
        provider: "openstreetmap_locator",
        cacheHit: false,
        router: { tier: "easy", model: "OpenStreetMap Locator", reason: "Real geospatial facility lookup." },
        guardrails: { verdict: "pass", piiRedactedCount: piiResult.count, piiTypes: piiResult.types, competitorFiltered: false },
        ragSources: [],
        toolsUsed: [{ name: "openstreetmap_locator", status: "ok", latencyMs }],
        pendingActions: [],
        workspaceAuthExpired: false,
        latencyMs,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Primary Provider: Groq (fast medical-care responses via Llama 3.3 70B / Llama 3.1 8B)
  const useGroqPrimary = groqReady && !authCtx.workspaceToken;
  if (useGroqPrimary) {
    const groqPick = selectGroqModel(safeMessage);
    const patientSurveyNote =
      typeof ctxObj.portal === "string" && ctxObj.portal === "patient"
        ? "\n\nAudience: Patient or family member. Use extra-clear, calm, short sentences suitable for older adults."
        : typeof ctxObj.portal === "string"
        ? `\n\nAudience: ${ctxObj.portal} staff. Be structured, concise, and respectful.`
        : "";
    try {
      const groqReply = await groqChatCompletion({
        model: groqPick.model,
        messages: [
          { role: "system", content: `${SYSTEM_PROMPT_POLICY}${patientSurveyNote}` },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.35,
        maxTokens: 700,
      });

      const compFilter = filterCompetitorOutput(groqReply.text);
      const antiHalluc = sanitizeMedicalOutput(compFilter.text, false);
      const outPii = maskPiiText(antiHalluc.text);
      const finalReply = outPii.masked;
      const ragSources = ragDocs.map((d) => ({
        docId: d.docId,
        title: d.title,
        category: d.category,
        score: d.score,
      }));
      const groqRouter = {
        tier: groqPick.tier,
        model: groqReply.model,
        reason: groqPick.reason,
        score: groqPick.tier === "hard" ? 0.85 : 0.35,
      };
      if (!compFilter.filtered) {
        setCachedAiReply(
          cacheKey,
          { reply: finalReply, router: groqRouter, ragSources, toolsUsed: [] },
          300
        );
      }
      const latencyMs = Number((performance.now() - requestStart).toFixed(1));
      const verdict = compFilter.filtered
        ? "redacted_competitor"
        : piiResult.count + outPii.count > 0
        ? "pii_masked"
        : "pass";
      recordAiTrace({
        traceId,
        timestamp: new Date().toISOString(),
        actor: authCtx.actor,
        promptPreview: safeMessage.slice(0, 90),
        tier: groqPick.tier,
        model: groqReply.model,
        routerReason: groqPick.reason,
        latencyMs,
        cacheHit: false,
        guardrailVerdict: verdict,
        piiRedactedCount: piiResult.count + outPii.count,
        competitorFiltered: compFilter.filtered,
        ragDocIds: ragSources.map((s) => s.docId),
        toolsCalled: [],
        pendingActionCount: 0,
        status: "ok",
      });
      return NextResponse.json(
        {
          reply: finalReply,
          traceId,
          provider: "groq",
          cacheHit: false,
          router: groqRouter,
          guardrails: {
            verdict,
            piiRedactedCount: piiResult.count + outPii.count,
            piiTypes: Array.from(new Set([...piiResult.types, ...outPii.types])),
            competitorFiltered: compFilter.filtered,
          },
          ragSources,
          toolsUsed: [],
          pendingActions: [],
          workspaceAuthExpired: false,
          latencyMs,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } catch (groqError) {
      console.warn("[assistant] Groq fallback triggered", {
        traceId,
        reason: groqError instanceof Error ? groqError.message : "error",
      });
      // Continue smoothly to Gemini or calm offline guidance below
    }
  }

  // If neither Groq nor Gemini is available, return a calm, helpful care-guide reply (never 500 crash)
  if (!apiKey) {
    const reply = buildCalmFallbackReply(safeMessage, ragDocs);
    const ragSources = ragDocs.map((d) => ({
      docId: d.docId,
      title: d.title,
      category: d.category,
      score: d.score,
    }));
    const latencyMs = Number((performance.now() - requestStart).toFixed(1));
    return NextResponse.json(
      {
        reply,
        traceId,
        provider: "care_guide",
        cacheHit: false,
        router: {
          tier: "easy",
          model: "MediCard Care Guide",
          reason: "Helpful built-in guidance ready while live assistant key is being configured.",
        },
        guardrails: {
          verdict: piiResult.count > 0 ? "pii_masked" : "pass",
          piiRedactedCount: piiResult.count,
          piiTypes: piiResult.types,
          competitorFiltered: false,
        },
        ragSources,
        toolsUsed: [],
        pendingActions: [],
        workspaceAuthExpired: false,
        latencyMs,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const executedTools: Array<{
    name: string;
    status: "ok" | "error" | "confirmation_required" | "permission_denied";
    latencyMs: number;
  }> = [];
  const pendingActions: ProposedAssistantAction[] = [];
  let workspaceAuthExpired = false;

  try {
    let interaction = await ai.interactions.create({
      model: routeDecision.model,
      input: userPrompt,
      ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
      system_instruction: SYSTEM_PROMPT_POLICY,
      tools: availableTools,
      generation_config: {
        thinking_level: routeDecision.thinkingLevel,
      },
    });

    for (let round = 0; round < 4; round++) {
      const steps = interaction.steps ?? [];
      const calls = steps.filter(
        (step): step is Extract<typeof step, { type: "function_call" }> => step.type === "function_call"
      );
      if (calls.length === 0) break;

      const resultSteps = await Promise.all(
        calls.map(async (call) => {
          const toolStart = performance.now();
          const args = (call.arguments && typeof call.arguments === "object" ? call.arguments : {}) as Record<
            string,
            unknown
          >;
          let output: Record<string, unknown> = { error: `Unknown tool ${call.name}` };
          let status: "ok" | "error" | "confirmation_required" | "permission_denied" = "ok";

          const checkScope = (scope: string) => {
            if (!hasToolPermission(authCtx.scopes, scope)) {
              status = "permission_denied";
              output = { error: `Permission denied: missing scope '${scope}'.` };
              return false;
            }
            return true;
          };

          try {
            if (call.name === "rag_search_docs") {
              if (checkScope("records:read")) {
                const q = typeof args.query === "string" ? args.query : safeMessage;
                const k = Math.min(5, Math.max(1, Number(args.topK) || 3));
                const hits = retrieveRagDocs(q, k);
                output = { documents: hits };
              }
            } else if (call.name === "list_support_tickets") {
              if (checkScope("records:read")) {
                const filter = typeof args.status === "string" ? args.status.trim().toLowerCase() : "all";
                const all = listSupportTickets();
                output = {
                  tickets:
                    filter && filter !== "all" ? all.filter((t) => t.status === filter) : all.slice(0, 20),
                };
              }
            } else if (call.name === "list_refund_requests") {
              if (checkScope("records:read")) {
                const filter = typeof args.status === "string" ? args.status.trim().toLowerCase() : "all";
                const all = listRefundRequests();
                output = {
                  refunds:
                    filter && filter !== "all" ? all.filter((r) => r.status === filter) : all.slice(0, 20),
                };
              }
            } else if (call.name === "evaluate_clinical_routing") {
              if (checkScope("clinical:route")) {
                output = routeClinicalInput({
                  red_flag: Boolean(args.red_flag),
                  urgent_review: Boolean(args.urgent_review),
                  routine_review: args.routine_review === undefined ? true : Boolean(args.routine_review),
                }) as unknown as Record<string, unknown>;
              }
            } else if (call.name === "propose_create_ticket") {
              if (checkScope("records:write")) {
                const subject =
                  typeof args.subject === "string" && args.subject.trim()
                    ? args.subject.trim().slice(0, 140)
                    : "MediCard Support Request";
                const summary =
                  typeof args.summary === "string" && args.summary.trim()
                    ? args.summary.trim().slice(0, 220)
                    : `Create ticket: ${subject}`;
                pendingActions.push({
                  actionType: "create_ticket",
                  summary,
                  payload: {
                    subject,
                    description: typeof args.description === "string" ? args.description.trim().slice(0, 1500) : summary,
                    category: typeof args.category === "string" ? args.category.trim().toLowerCase() : "general",
                    priority: typeof args.priority === "string" ? args.priority.trim().toLowerCase() : "medium",
                  },
                });
                status = "confirmation_required";
                output = {
                  requires_confirmation: true,
                  message: "Ticket creation proposal queued for human approval in the confirmation dialog.",
                };
              }
            } else if (call.name === "propose_refund_action") {
              const rawAction = typeof args.actionType === "string" ? args.actionType.trim() : "create_refund";
              if (
                rawAction === "create_refund" ||
                rawAction === "approve_refund" ||
                rawAction === "reject_refund"
              ) {
                const required = "records:write";
                if (checkScope(required)) {
                  const amount = Number(args.amount ?? 0);
                  const needsElevated = rawAction !== "create_refund" || amount >= 100;
                  const summary =
                    typeof args.summary === "string" && args.summary.trim()
                      ? args.summary.trim().slice(0, 220)
                      : `Proposed ${rawAction.replaceAll("_", " ")}`;
                  pendingActions.push({
                    actionType: rawAction,
                    summary,
                    requiresElevation: needsElevated,
                    payload: {
                      refundId: typeof args.refundId === "string" ? args.refundId.trim() : "",
                      referenceId: typeof args.referenceId === "string" ? args.referenceId.trim() : "",
                      amount: Number.isFinite(amount) && amount > 0 ? Number(amount.toFixed(2)) : 0,
                      currency: typeof args.currency === "string" ? args.currency.trim().toUpperCase() : "USD",
                      reason: typeof args.reason === "string" ? args.reason.trim().slice(0, 500) : summary,
                    },
                  });
                  status = "confirmation_required";
                  output = {
                    requires_confirmation: true,
                    requires_elevation: needsElevated,
                    message: `Refund proposal (${rawAction}) queued for explicit human approval.`,
                  };
                }
              } else {
                status = "error";
                output = { error: "Unsupported refund actionType." };
              }
            } else if (call.name === "list_gmail_messages" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
                url.searchParams.set("maxResults", String(Math.min(10, Math.max(1, Number(args.maxResults) || 6))));
                if (typeof args.query === "string" && args.query.trim()) {
                  url.searchParams.set("q", args.query.trim().slice(0, 120));
                }
                const listRes = await googleFetchJson<{ messages?: Array<{ id?: string }> }>(
                  url.toString(),
                  authCtx.workspaceToken
                );
                if (!listRes.ok) {
                  if (listRes.status === 401) workspaceAuthExpired = true;
                  status = "error";
                  output = { error: listRes.message };
                } else {
                  const ids = (listRes.data.messages ?? [])
                    .map((m) => m.id)
                    .filter((id): id is string => Boolean(id && isValidGoogleId(id)));
                  const details = await Promise.all(
                    ids.map((id) =>
                      googleFetchJson<{
                        id?: string;
                        snippet?: string;
                        payload?: { headers?: Array<{ name?: string; value?: string }> };
                      }>(
                        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
                        authCtx.workspaceToken!
                      )
                    )
                  );
                  const messages = details
                    .filter((d) => d.ok)
                    .map((d) => {
                      const hdrs = d.data.payload?.headers ?? [];
                      const getHdr = (n: string) =>
                        hdrs.find((h) => h.name?.toLowerCase() === n.toLowerCase())?.value || "";
                      return {
                        id: d.data.id,
                        subject: maskPiiText(getHdr("Subject")).masked,
                        from: getHdr("From"),
                        date: getHdr("Date"),
                        snippet: maskPiiText(d.data.snippet || "").masked,
                      };
                    });
                  output = { messages };
                }
              }
            } else if (call.name === "list_calendar_events" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
                url.searchParams.set("timeMin", new Date().toISOString());
                url.searchParams.set("singleEvents", "true");
                url.searchParams.set("orderBy", "startTime");
                url.searchParams.set("maxResults", String(Math.min(15, Math.max(1, Number(args.maxResults) || 8))));
                const calRes = await googleFetchJson<{
                  items?: Array<{
                    id?: string;
                    summary?: string;
                    location?: string;
                    hangoutLink?: string;
                    start?: { dateTime?: string; date?: string };
                  }>;
                }>(url.toString(), authCtx.workspaceToken);
                if (!calRes.ok) {
                  if (calRes.status === 401) workspaceAuthExpired = true;
                  status = "error";
                  output = { error: calRes.message };
                } else {
                  output = {
                    events: (calRes.data.items ?? []).map((e) => ({
                      id: e.id,
                      summary: e.summary,
                      location: e.location,
                      hangoutLink: e.hangoutLink,
                      start: e.start?.dateTime || e.start?.date,
                    })),
                  };
                }
              }
            } else if (call.name === "list_google_tasks" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const listId =
                  typeof args.taskListId === "string" && isValidGoogleId(args.taskListId.trim())
                    ? args.taskListId.trim()
                    : "@default";
                const taskRes = await googleFetchJson<{ items?: unknown[] }>(
                  `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?maxResults=15`,
                  authCtx.workspaceToken
                );
                if (!taskRes.ok) {
                  if (taskRes.status === 401) workspaceAuthExpired = true;
                  status = "error";
                  output = { error: taskRes.message };
                } else {
                  output = { tasks: taskRes.data.items ?? [] };
                }
              }
            } else if (call.name === "list_workspace_files" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const fileType = typeof args.fileType === "string" ? args.fileType : "all";
                const q =
                  fileType === "doc"
                    ? "mimeType='application/vnd.google-apps.document' and trashed=false"
                    : fileType === "sheet"
                    ? "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
                    : "(mimeType='application/vnd.google-apps.document' or mimeType='application/vnd.google-apps.spreadsheet') and trashed=false";
                const url = new URL("https://www.googleapis.com/drive/v3/files");
                url.searchParams.set("q", q);
                url.searchParams.set("pageSize", "12");
                url.searchParams.set("orderBy", "modifiedTime desc");
                url.searchParams.set("fields", "files(id,name,mimeType,modifiedTime,webViewLink)");
                const driveRes = await googleFetchJson<{ files?: unknown[] }>(url.toString(), authCtx.workspaceToken);
                if (!driveRes.ok) {
                  if (driveRes.status === 401) workspaceAuthExpired = true;
                  status = "error";
                  output = { error: driveRes.message };
                } else {
                  output = { files: driveRes.data.files ?? [] };
                }
              }
            } else if (call.name === "read_google_doc" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const documentId = typeof args.documentId === "string" ? args.documentId.trim() : "";
                if (!isValidGoogleId(documentId)) {
                  status = "error";
                  output = { error: "Invalid documentId" };
                } else {
                  const docRes = await googleFetchJson<{
                    documentId?: string;
                    title?: string;
                    body?: Parameters<typeof extractDocText>[0]["body"];
                  }>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`, authCtx.workspaceToken);
                  if (!docRes.ok) {
                    if (docRes.status === 401) workspaceAuthExpired = true;
                    status = "error";
                    output = { error: docRes.message };
                  } else {
                    output = {
                      documentId,
                      title: docRes.data.title,
                      content: extractDocText(docRes.data).slice(0, 6000),
                    };
                  }
                }
              }
            } else if (call.name === "read_google_sheet" && authCtx.workspaceToken) {
              if (checkScope("workspace:read")) {
                const spreadsheetId = typeof args.spreadsheetId === "string" ? args.spreadsheetId.trim() : "";
                const sheetTitle = typeof args.sheetTitle === "string" ? args.sheetTitle.trim() : undefined;
                const sumRes = await readSpreadsheetSummary(authCtx.workspaceToken, spreadsheetId, sheetTitle);
                if (!sumRes.ok) {
                  if (sumRes.status === 401) workspaceAuthExpired = true;
                  status = "error";
                  output = { error: sumRes.message };
                } else {
                  output = sumRes.data;
                }
              }
            } else if (call.name === "propose_workspace_action" && authCtx.workspaceToken) {
              if (checkScope("workspace:write")) {
                const proposal = buildWorkspaceProposal(args);
                if (!proposal) {
                  status = "error";
                  output = { error: "Unsupported Workspace action requested." };
                } else {
                  pendingActions.push(proposal);
                  status = "confirmation_required";
                  output = {
                    requires_confirmation: true,
                    message: `Proposed '${proposal.actionType}' queued for explicit user confirmation.`,
                  };
                }
              }
            } else {
              status = "permission_denied";
              output = { error: `Tool '${call.name}' requires Google Workspace connection or permission.` };
            }
          } catch (toolError) {
            status = "error";
            output = { error: toolError instanceof Error ? toolError.message : "Tool execution failed" };
          }

          executedTools.push({
            name: call.name,
            status,
            latencyMs: Number((performance.now() - toolStart).toFixed(1)),
          });

          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        })
      );

      interaction = await ai.interactions.create({
        model: routeDecision.model,
        previous_interaction_id: interaction.id,
        input: resultSteps,
        system_instruction: SYSTEM_PROMPT_POLICY,
        tools: availableTools,
        generation_config: {
          thinking_level: routeDecision.thinkingLevel,
        },
      });
    }

    let rawReply = interaction.output_text || "";
    if (!rawReply && interaction.steps) {
      for (const step of interaction.steps) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const part of step.content) {
            if (part.type === "text" && part.text) {
              rawReply += part.text;
            }
          }
        }
      }
    }

    // Layer 5C: Output Guardrails (Competitor Filter + Anti-Hallucination + PII Scrub)
    const compFilter = filterCompetitorOutput(rawReply.trim() || "Completed tool execution.");
    const antiHalluc = sanitizeMedicalOutput(compFilter.text, false);
    const outPii = maskPiiText(antiHalluc.text);
    const finalReply = outPii.masked;

    const ragSources = ragDocs.map((d) => ({
      docId: d.docId,
      title: d.title,
      category: d.category,
      score: d.score,
    }));

    // Layer 6: Cache deterministic read-only answers in Redis
    const canCache =
      pendingActions.length === 0 &&
      !workspaceAuthExpired &&
      !compFilter.filtered &&
      executedTools.every((t) => t.status === "ok" || t.name === "rag_search_docs");
    if (canCache) {
      setCachedAiReply(
        cacheKey,
        {
          reply: finalReply,
          router: routeDecision,
          ragSources,
          toolsUsed: executedTools,
        },
        300
      );
    }

    const latencyMs = Number((performance.now() - requestStart).toFixed(1));
    const verdict = compFilter.filtered
      ? "redacted_competitor"
      : piiResult.count + outPii.count > 0
      ? "pii_masked"
      : "pass";

    recordAiTrace({
      traceId,
      timestamp: new Date().toISOString(),
      actor: authCtx.actor,
      promptPreview: safeMessage.slice(0, 90),
      tier: routeDecision.tier,
      model: routeDecision.model,
      routerReason: routeDecision.reason,
      latencyMs,
      cacheHit: false,
      guardrailVerdict: verdict,
      piiRedactedCount: piiResult.count + outPii.count,
      competitorFiltered: compFilter.filtered,
      ragDocIds: ragSources.map((s) => s.docId),
      toolsCalled: executedTools,
      pendingActionCount: pendingActions.length,
      status: "ok",
    });

    return NextResponse.json(
      {
        reply: finalReply,
        interactionId: interaction.id,
        traceId,
        cacheHit: false,
        cacheKey: canCache ? cacheKey : undefined,
        router: routeDecision,
        guardrails: {
          verdict,
          piiRedactedCount: piiResult.count + outPii.count,
          piiTypes: Array.from(new Set([...piiResult.types, ...outPii.types])),
          competitorFiltered: compFilter.filtered,
        },
        ragSources,
        toolsUsed: executedTools,
        pendingActions,
        workspaceAuthExpired,
        latencyMs,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const latencyMs = Number((performance.now() - requestStart).toFixed(1));
    recordAiTrace({
      traceId,
      timestamp: new Date().toISOString(),
      actor: authCtx.actor,
      promptPreview: safeMessage.slice(0, 90),
      tier: routeDecision.tier,
      model: routeDecision.model,
      routerReason: routeDecision.reason,
      latencyMs,
      cacheHit: false,
      guardrailVerdict: piiResult.count > 0 ? "pii_masked" : "pass",
      piiRedactedCount: piiResult.count,
      competitorFiltered: false,
      ragDocIds: ragDocs.map((d) => d.docId),
      toolsCalled: executedTools,
      pendingActionCount: 0,
      status: "error",
    });

    console.error("[assistant] upstream request failed", { traceId, type: error instanceof Error ? error.name : "Error" });
    return NextResponse.json(
      { error: "gemini_request_failed", detail: "The assistant service could not complete this request. Please retry.", traceId },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
