import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { routeClinicalInput } from "@/lib/server/routing";
import {
  extractDocText,
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  readSpreadsheetSummary,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

export interface ProposedWorkspaceAction {
  actionType:
    | "send_email"
    | "create_calendar_event"
    | "create_task"
    | "create_doc"
    | "append_doc"
    | "create_sheet"
    | "append_sheet_row"
    | "create_meet_space";
  summary: string;
  payload: Record<string, unknown>;
}

const TOOLS = [
  {
    type: "function" as const,
    name: "list_gmail_messages",
    description: "List recent Gmail messages from the clinician's inbox with sender, subject, and snippet.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional Gmail search query (e.g., from:clinic or referral).",
        },
        maxResults: {
          type: "integer",
          description: "Maximum messages to return (1 to 10).",
        },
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
        maxResults: {
          type: "integer",
          description: "Maximum events to return (1 to 15).",
        },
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
        taskListId: {
          type: "string",
          description: "Optional TaskList ID; defaults to @default.",
        },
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
        fileType: {
          type: "string",
          description: "Filter by 'doc', 'sheet', or 'all'.",
        },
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
        summary: {
          type: "string",
          description: "Clear human-readable summary of what will be created or sent.",
        },
        to: { type: "string", description: "Recipient email for send_email." },
        subject: { type: "string", description: "Email subject for send_email." },
        body: { type: "string", description: "Email body for send_email." },
        eventSummary: { type: "string", description: "Title for create_calendar_event." },
        startIso: { type: "string", description: "ISO 8601 start timestamp for create_calendar_event." },
        endIso: { type: "string", description: "ISO 8601 end timestamp for create_calendar_event." },
        location: { type: "string", description: "Location for create_calendar_event." },
        createMeetLink: { type: "boolean", description: "Attach Google Meet link to calendar event." },
        taskTitle: { type: "string", description: "Title for create_task." },
        taskNotes: { type: "string", description: "Notes for create_task." },
        docTitle: { type: "string", description: "Title for create_doc or sheet title for create_sheet." },
        docContent: { type: "string", description: "Text content for create_doc or append_doc." },
        documentId: { type: "string", description: "Target documentId for append_doc." },
        spreadsheetId: { type: "string", description: "Target spreadsheetId for append_sheet_row." },
        rowValues: {
          type: "array",
          items: { type: "string" },
          description: "Cell values for append_sheet_row.",
        },
      },
      required: ["actionType", "summary"],
    },
  },
];

const SYSTEM_INSTRUCTION = `You are MediCard AI Coordinator, a clinician operations assistant connected via structured tool calling to Google Workspace (Gmail, Calendar, Tasks, Docs, Sheets, Meet, Drive) and MediCard's deterministic administrative routing tool.

Strict compliance & safety rules:
1. Administrative coordination only: NEVER provide medical diagnoses, prescribe treatments, or infer unstated clinical red flags. Only evaluate routing flags explicitly provided.
2. Live data integrity: Always inspect the clinician's live Workspace tools when asked about emails, schedule, tasks, documents, or spreadsheets. Never fabricate or invent messages, events, or documents.
3. Explicit confirmation for mutations: Whenever the user asks to send an email, schedule a calendar event, create a Meet room, create a task, or write to a Google Doc or Sheet, ALWAYS invoke \`propose_workspace_action\` so the UI displays a confirmation dialog. Never claim a write succeeded until the user confirms it in the modal.
4. Keep responses concise, structured, and factual.`;

const ALLOWED_PROPOSED_ACTIONS = new Set([
  "send_email",
  "create_calendar_event",
  "create_task",
  "create_doc",
  "append_doc",
  "create_sheet",
  "append_sheet_row",
  "create_meet_space",
]);

function buildPendingActionPayload(args: Record<string, unknown>): ProposedWorkspaceAction | null {
  const actionType = typeof args.actionType === "string" ? args.actionType : "";
  if (!ALLOWED_PROPOSED_ACTIONS.has(actionType)) return null;
  const summary =
    typeof args.summary === "string" && args.summary.trim()
      ? args.summary.trim().slice(0, 240)
      : `Execute ${actionType.replaceAll("_", " ")}`;

  switch (actionType) {
    case "send_email":
      return {
        actionType,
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
        actionType,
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
        actionType,
        summary,
        payload: {
          title: typeof args.taskTitle === "string" ? args.taskTitle.trim() : summary,
          notes: typeof args.taskNotes === "string" ? args.taskNotes.trim() : "",
        },
      };
    case "create_doc":
      return {
        actionType,
        summary,
        payload: {
          action: "create",
          title: typeof args.docTitle === "string" ? args.docTitle.trim() : "MediCard Coordination Note",
          content: typeof args.docContent === "string" ? args.docContent.trim() : "",
        },
      };
    case "append_doc":
      return {
        actionType,
        summary,
        payload: {
          action: "append",
          documentId: typeof args.documentId === "string" ? args.documentId.trim() : "",
          content: typeof args.docContent === "string" ? args.docContent.trim() : "",
        },
      };
    case "create_sheet":
      return {
        actionType,
        summary,
        payload: {
          action: "create",
          title: typeof args.docTitle === "string" ? args.docTitle.trim() : "MediCard Care Tracker",
        },
      };
    case "append_sheet_row":
      return {
        actionType,
        summary,
        payload: {
          action: "append",
          spreadsheetId: typeof args.spreadsheetId === "string" ? args.spreadsheetId.trim() : "",
          values: Array.isArray(args.rowValues) ? args.rowValues.map((v) => String(v)) : [],
        },
      };
    case "create_meet_space":
      return {
        actionType,
        summary,
        payload: {},
      };
    default:
      return null;
  }
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "gemini_not_configured", detail: "GEMINI_API_KEY is not configured in the server environment." },
      { status: 500 }
    );
  }

  const workspaceToken = extractGoogleBearer(request);
  if (!workspaceToken) {
    return NextResponse.json(
      { error: "workspace_auth_expired", detail: "Google Workspace authorization is required." },
      { status: 401 }
    );
  }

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
  };
  const message = typeof inputObj.message === "string" ? inputObj.message.trim().slice(0, 4000) : "";
  if (!message) {
    return NextResponse.json({ error: "invalid_input", detail: "Prompt message is required." }, { status: 400 });
  }

  const previousInteractionId =
    typeof inputObj.previousInteractionId === "string" && inputObj.previousInteractionId.trim()
      ? inputObj.previousInteractionId.trim().slice(0, 200)
      : undefined;

  const contextHint =
    inputObj.context && typeof inputObj.context === "object" && !Array.isArray(inputObj.context)
      ? `\n\nActive workspace context (non-PHI metadata): ${JSON.stringify(inputObj.context).slice(0, 1200)}`
      : "";

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const executedTools: Array<{ name: string; status: "ok" | "error" | "confirmation_required" }> = [];
  const pendingActions: ProposedWorkspaceAction[] = [];
  let workspaceAuthExpired = false;

  const userPrompt = `${message}${contextHint}`;

  try {
    let interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: userPrompt,
      ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
      system_instruction: SYSTEM_INSTRUCTION,
      tools: TOOLS,
    });

    for (let round = 0; round < 4; round++) {
      const steps = interaction.steps ?? [];
      const calls = steps.filter(
        (step): step is Extract<typeof step, { type: "function_call" }> => step.type === "function_call"
      );

      if (calls.length === 0) break;

      const resultSteps = await Promise.all(
        calls.map(async (call) => {
          const args = (call.arguments && typeof call.arguments === "object" ? call.arguments : {}) as Record<
            string,
            unknown
          >;
          let output: Record<string, unknown> = { error: `Unknown tool ${call.name}` };

          try {
            if (call.name === "list_gmail_messages") {
              const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
              const max = Math.min(10, Math.max(1, Number(args.maxResults) || 6));
              url.searchParams.set("maxResults", String(max));
              if (typeof args.query === "string" && args.query.trim()) {
                url.searchParams.set("q", args.query.trim().slice(0, 120));
              }
              const listRes = await googleFetchJson<{ messages?: Array<{ id?: string }> }>(
                url.toString(),
                workspaceToken
              );
              if (!listRes.ok) {
                if (listRes.status === 401) workspaceAuthExpired = true;
                executedTools.push({ name: call.name, status: "error" });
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
                      workspaceToken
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
                      subject: getHdr("Subject"),
                      from: getHdr("From"),
                      date: getHdr("Date"),
                      snippet: d.data.snippet,
                    };
                  });
                executedTools.push({ name: call.name, status: "ok" });
                output = { messages };
              }
            } else if (call.name === "list_calendar_events") {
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
              }>(url.toString(), workspaceToken);
              if (!calRes.ok) {
                if (calRes.status === 401) workspaceAuthExpired = true;
                executedTools.push({ name: call.name, status: "error" });
                output = { error: calRes.message };
              } else {
                executedTools.push({ name: call.name, status: "ok" });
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
            } else if (call.name === "list_google_tasks") {
              const listId =
                typeof args.taskListId === "string" && isValidGoogleId(args.taskListId.trim())
                  ? args.taskListId.trim()
                  : "@default";
              const taskRes = await googleFetchJson<{
                items?: Array<{ id?: string; title?: string; status?: string; due?: string }>;
              }>(
                `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?maxResults=15`,
                workspaceToken
              );
              if (!taskRes.ok) {
                if (taskRes.status === 401) workspaceAuthExpired = true;
                executedTools.push({ name: call.name, status: "error" });
                output = { error: taskRes.message };
              } else {
                executedTools.push({ name: call.name, status: "ok" });
                output = { tasks: taskRes.data.items ?? [] };
              }
            } else if (call.name === "list_workspace_files") {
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
              const driveRes = await googleFetchJson<{ files?: unknown[] }>(url.toString(), workspaceToken);
              if (!driveRes.ok) {
                if (driveRes.status === 401) workspaceAuthExpired = true;
                executedTools.push({ name: call.name, status: "error" });
                output = { error: driveRes.message };
              } else {
                executedTools.push({ name: call.name, status: "ok" });
                output = { files: driveRes.data.files ?? [] };
              }
            } else if (call.name === "read_google_doc") {
              const documentId = typeof args.documentId === "string" ? args.documentId.trim() : "";
              if (!isValidGoogleId(documentId)) {
                executedTools.push({ name: call.name, status: "error" });
                output = { error: "Invalid documentId" };
              } else {
                const docRes = await googleFetchJson<{
                  documentId?: string;
                  title?: string;
                  body?: Parameters<typeof extractDocText>[0]["body"];
                }>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`, workspaceToken);
                if (!docRes.ok) {
                  if (docRes.status === 401) workspaceAuthExpired = true;
                  executedTools.push({ name: call.name, status: "error" });
                  output = { error: docRes.message };
                } else {
                  executedTools.push({ name: call.name, status: "ok" });
                  output = {
                    documentId,
                    title: docRes.data.title,
                    content: extractDocText(docRes.data).slice(0, 6000),
                  };
                }
              }
            } else if (call.name === "read_google_sheet") {
              const spreadsheetId = typeof args.spreadsheetId === "string" ? args.spreadsheetId.trim() : "";
              const sheetTitle = typeof args.sheetTitle === "string" ? args.sheetTitle.trim() : undefined;
              const sumRes = await readSpreadsheetSummary(workspaceToken, spreadsheetId, sheetTitle);
              if (!sumRes.ok) {
                if (sumRes.status === 401) workspaceAuthExpired = true;
                executedTools.push({ name: call.name, status: "error" });
                output = { error: sumRes.message };
              } else {
                executedTools.push({ name: call.name, status: "ok" });
                output = sumRes.data;
              }
            } else if (call.name === "evaluate_clinical_routing") {
              const routed = routeClinicalInput({
                red_flag: Boolean(args.red_flag),
                urgent_review: Boolean(args.urgent_review),
                routine_review: args.routine_review === undefined ? true : Boolean(args.routine_review),
              });
              executedTools.push({ name: call.name, status: "ok" });
              output = routed as unknown as Record<string, unknown>;
            } else if (call.name === "propose_workspace_action") {
              const proposal = buildPendingActionPayload(args);
              if (!proposal) {
                executedTools.push({ name: call.name, status: "error" });
                output = { error: "Unsupported Workspace action requested." };
              } else {
                pendingActions.push(proposal);
                executedTools.push({ name: call.name, status: "confirmation_required" });
                output = {
                  requires_confirmation: true,
                  message: `Proposed '${proposal.actionType}' queued for explicit user confirmation in the UI.`,
                };
              }
            }
          } catch (toolError) {
            executedTools.push({ name: call.name, status: "error" });
            output = { error: toolError instanceof Error ? toolError.message : "Tool execution failed" };
          }

          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        })
      );

      interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        previous_interaction_id: interaction.id,
        input: resultSteps,
        system_instruction: SYSTEM_INSTRUCTION,
        tools: TOOLS,
      });
    }

    let replyText = interaction.output_text || "";
    if (!replyText && interaction.steps) {
      for (const step of interaction.steps) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const part of step.content) {
            if (part.type === "text" && part.text) {
              replyText += part.text;
            }
          }
        }
      }
    }

    return NextResponse.json(
      {
        reply: replyText.trim() || "Completed tool execution.",
        interactionId: interaction.id,
        toolsUsed: executedTools,
        pendingActions,
        workspaceAuthExpired,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const errText = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        error: "gemini_request_failed",
        detail: errText,
      },
      { status: 502 }
    );
  }
}
