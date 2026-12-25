import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseUser } from "@/lib/supabase/server";
import { errorResponse, readJsonBody } from "@/lib/triage/http";
import { createCareHandoff, listCareHandoffs } from "@/lib/triage/store";
import { parseTriageInput } from "@/lib/triage/taxonomy";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase, user } = await getSupabaseUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to see your care handoffs." }, { status: 401 });
    }
    const handoffs = await listCareHandoffs(user, supabase);
    return NextResponse.json({ handoffs });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await getSupabaseUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to send this triage summary to a care queue." }, { status: 401 });
    }

    const body = await readJsonBody(request);
    if (!body.ok) return body.response;

    const raw = (body.value ?? {}) as Record<string, unknown>;
    const parsed = parseTriageInput(raw.input);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await createCareHandoff({
      user,
      supabase,
      input: parsed.value,
      facilityName: raw.facilityName,
      notes: raw.notes,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
