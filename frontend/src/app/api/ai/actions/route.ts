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

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  return NextResponse.json(
    {
      tickets: listSupportTickets(),
      refunds: listRefundRequests(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  const action = typeof input.action === "string" ? input.action : "";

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
          referenceId: typeof input.referenceId === "string" ? input.referenceId : "",
          amount: Number(input.amount),
          currency: typeof input.currency === "string" ? input.currency : "USD",
          reason: typeof input.reason === "string" ? input.reason : "",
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

      default:
        return NextResponse.json({ error: "unsupported_action" }, { status: 400 });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Action failed";
    const status = /permission|elevated|approval/i.test(msg) ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
