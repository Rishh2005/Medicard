import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseUser } from "@/lib/supabase/server";
import { errorResponse, readJsonBody } from "@/lib/triage/http";
import { submitFeedback } from "@/lib/triage/store";
import { isTriageLabel, parseTriageInput } from "@/lib/triage/taxonomy";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await getSupabaseUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in with a clinician account to submit a correction." }, { status: 401 });
    }

    const body = await readJsonBody(request);
    if (!body.ok) return body.response;

    const raw = (body.value ?? {}) as Record<string, unknown>;
    const parsed = parseTriageInput(raw.input);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    if (!isTriageLabel(raw.label)) {
      return NextResponse.json({ error: "Choose one of the four disposition labels." }, { status: 400 });
    }

    const result = await submitFeedback({ user, supabase, input: parsed.value, label: raw.label });
    return NextResponse.json({ retrained: result.retrained, model: result.model });
  } catch (error) {
    return errorResponse(error);
  }
}
