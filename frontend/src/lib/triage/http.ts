import { NextResponse, type NextRequest } from "next/server";
import { TriageError } from "./store";

const MAX_BODY_BYTES = 8_000;

export async function readJsonBody(
  request: NextRequest,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body is too large." }, { status: 413 }),
    };
  }
  try {
    return { ok: true, value: raw ? JSON.parse(raw) : {} };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }),
    };
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof TriageError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[triage] unexpected error", error);
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}
