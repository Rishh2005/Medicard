import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/triage/http";
import { getModelOverview } from "@/lib/triage/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const model = await getModelOverview();
    return NextResponse.json({ model });
  } catch (error) {
    return errorResponse(error);
  }
}
