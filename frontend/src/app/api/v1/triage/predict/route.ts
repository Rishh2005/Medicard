import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, readJsonBody } from "@/lib/triage/http";
import { predictTriage } from "@/lib/triage/store";
import { parseTriageInput } from "@/lib/triage/taxonomy";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;

    const parsed = parseTriageInput(body.value);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const prediction = await predictTriage(parsed.value);
    return NextResponse.json({ prediction });
  } catch (error) {
    return errorResponse(error);
  }
}
