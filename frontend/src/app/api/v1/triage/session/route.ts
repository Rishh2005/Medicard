import { NextResponse } from "next/server";
import { getTriageSession } from "@/lib/triage/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getTriageSession();
  return NextResponse.json(session);
}
