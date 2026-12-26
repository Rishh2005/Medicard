import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createRefundRecord,
  createSupportTicketRecord,
  decideRefundRecord,
  listRefundRequests,
  listSupportTickets,
  SupportTicket,
  updateSupportTicketStatus,
} from "@/lib/server/aiPipeline";
import { verifyBearerScope } from "@/lib/server/auth";
import { callPythonJson } from "@/lib/server/pythonBridge";

export const dynamic = "force-dynamic";

interface ReminderRecord {
  id: string;
  title: string;
  dueText: string;
  kind: "medicine" | "appointment" | "water" | "checkup" | "general";
  actor: string;
  completed: boolean;
  createdAt: string;
}

const g = globalThis as unknown as { __mediCardReminders?: ReminderRecord[] };
function getReminders(): ReminderRecord[] {
  if (!g.__mediCardReminders) g.__mediCardReminders = [];
  return g.__mediCardReminders;
}

export async function GET(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  const isStaff = auth.scopes.includes("records:write") || auth.scopes.includes("*");
  const py = await callPythonJson<{
    tickets?: unknown[];
    refunds?: unknown[];
    reminders?: unknown[];
  }>("/api/actions", {
    method: "GET",
    headers: {
      "X-MediCard-Portal": isStaff ? "doctor" : "patient",
      "X-MediCard-Actor": auth.user,
      "X-MediCard-Scopes": auth.scopes.join(","),
    },
  });
  if (py && py.status === 200) {
    return NextResponse.json(py.data, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json(
    {
      tickets: listSupportTickets(),
      refunds: listRefundRequests(),
      reminders: isStaff
        ? getReminders()
        : getReminders().filter((r) => r.actor === auth.user),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  // Allow authenticated patients (records:read) to create their own help tickets,
  // refund requests, and reminders. Keep approval/status changes strictly staff-only!
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const raw = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  // Support BOTH flat { action, ... } AND nested { actionType, payload } formats
  const action =
    typeof raw.action === "string"
      ? raw.action
      : typeof raw.actionType === "string"
      ? raw.actionType
      : "";
  const nested =
    raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
      ? (raw.payload as Record<string, unknown>)
      : {};
  const input: Record<string, unknown> = { ...nested, ...raw };

  const isStaff =
    auth.scopes.includes("records:write") ||
    auth.scopes.includes("records:read:full") ||
    auth.scopes.includes("*");

  const staffOnlyActions = new Set([
    "update_ticket_status",
    "approve_refund",
    "reject_refund",
  ]);
  if (staffOnlyActions.has(action) && !isStaff) {
    return NextResponse.json(
      { error: "Only verified hospital or doctor accounts can perform this action." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Forward to Python SQLite backend if reachable
  const py = await callPythonJson<Record<string, unknown>>("/api/actions", {
    method: "POST",
    body: {
      ...input,
      action,
      actor: auth.user,
      portal: isStaff ? "doctor" : "patient",
    },
    headers: {
      "X-MediCard-Portal": isStaff ? "doctor" : "patient",
      "X-MediCard-Actor": auth.user,
      "X-MediCard-Scopes": auth.scopes.join(","),
    },
    timeoutMs: 4000,
  });
  if (py && py.status < 500) {
    return NextResponse.json(py.data, {
      status: py.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    switch (action) {
      case "create_ticket": {
        const ticket = createSupportTicketRecord({
          subject: typeof input.subject === "string" ? input.subject : "",
          description: typeof input.description === "string" ? input.description : "",
          category: (typeof input.category === "string" ? input.category : "general") as SupportTicket["category"],
          priority: (typeof input.priority === "string" ? input.priority : "medium") as SupportTicket["priority"],
          actor: auth.user,
          idempotencyKey: typeof input.idempotencyKey === "string" ? input.idempotencyKey : undefined,
        });
        return NextResponse.json(
          { ticket, tickets: listSupportTickets() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "update_ticket_status": {
        const ticketId = typeof input.ticketId === "string" ? input.ticketId.trim() : "";
        const status = (typeof input.status === "string" ? input.status.trim() : "open") as SupportTicket["status"];
        const ticket = updateSupportTicketStatus(ticketId, status, auth.user);
        return NextResponse.json(
          { ticket, tickets: listSupportTickets() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "create_refund": {
        const refund = createRefundRecord({
          referenceId: typeof input.referenceId === "string" ? input.referenceId : "PENDING-REF",
          amount: Number(input.amount),
          currency: typeof input.currency === "string" ? input.currency : "INR",
          reason: typeof input.reason === "string" ? input.reason : "Requested via MediCard assistant",
          actor: auth.user,
          idempotencyKey: typeof input.idempotencyKey === "string" ? input.idempotencyKey : undefined,
        });
        return NextResponse.json(
          { refund, refunds: listRefundRequests() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "approve_refund":
      case "reject_refund": {
        const refundId = typeof input.refundId === "string" ? input.refundId.trim() : "";
        const decision = action === "approve_refund" ? "approved" : "rejected";
        const refund = decideRefundRecord(refundId, decision, auth.user, auth.scopes);
        return NextResponse.json(
          { refund, refunds: listRefundRequests() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "create_reminder": {
        const title = typeof input.title === "string" ? input.title.trim().slice(0, 160) : "";
        if (!title) {
          return NextResponse.json({ error: "Reminder title is required." }, { status: 400 });
        }
        const dueText = typeof input.dueText === "string" && input.dueText.trim()
          ? input.dueText.trim().slice(0, 80)
          : "Today";
        const rawKind = typeof input.kind === "string" ? input.kind : "medicine";
        const kind: ReminderRecord["kind"] =
          rawKind === "appointment" || rawKind === "water" || rawKind === "checkup" || rawKind === "general"
            ? rawKind
            : "medicine";
        const reminder: ReminderRecord = {
          id: `REM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          title,
          dueText,
          kind,
          actor: auth.user,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        getReminders().unshift(reminder);
        return NextResponse.json(
          { reminder, reminders: getReminders().filter((r) => r.actor === auth.user) },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "list_reminders": {
        return NextResponse.json(
          { reminders: getReminders().filter((r) => isStaff || r.actor === auth.user) },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      default:
        return NextResponse.json({ error: "unsupported_action" }, { status: 400 });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Action failed";
    const status = /permission|elevated|approval/i.test(msg) ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
