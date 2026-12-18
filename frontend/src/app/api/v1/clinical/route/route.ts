import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { cassandraWriteEvent, neo4jUpsertRelation } from "@/lib/server/polyglot";
import { routeClinicalInput } from "@/lib/server/routing";
import { recordAuditEvent } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "clinical:route");
  if (error) return error;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = routeClinicalInput(payload as Record<string, unknown>);
    const requestId = request.headers.get("x-request-id")?.slice(0, 80) || "";

    cassandraWriteEvent({
      partitionKey: "clinical-routing",
      eventType: "REVIEW_ROUTE_EVALUATED",
      actor: auth.user,
      payload: { route: result.route, priority: result.priority },
      indexForSearch: true,
    });

    neo4jUpsertRelation({
      fromId: `clinician:${auth.user}`,
      fromLabel: auth.user,
      fromType: "Clinician",
      relType: "ROUTED_TO",
      toId: `queue:${result.route}`,
      toLabel: result.route.replaceAll("_", " "),
      toType: "Queue",
    });

    recordAuditEvent("clinical_route_requested", auth.user, {
      route: result.route,
      request_id: requestId,
    });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (reason) {
    return NextResponse.json(
      {
        error: "invalid_input",
        detail: reason instanceof Error ? reason.message : "invalid_input",
      },
      { status: 400 }
    );
  }
}
