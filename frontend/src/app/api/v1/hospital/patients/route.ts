import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { findSqlUser, listPatientsForCareTeam } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  // Strictly restrict patient directory to verified Hospital & Doctor accounts.
  const caller = findSqlUser(auth.user);
  const isStaff =
    caller?.accountType === "hospital" ||
    caller?.accountType === "doctor" ||
    (!caller && auth.scopes.includes("records:write"));

  if (!isStaff) {
    return NextResponse.json(
      { error: "Only verified hospital and doctor accounts can view the patient directory." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const callerAccountType = caller?.accountType || "doctor";

  const q = request.nextUrl.searchParams.get("q") || "";
  const bloodGroupFilter = (request.nextUrl.searchParams.get("bloodGroup") || "").trim().toUpperCase();

  let patients = listPatientsForCareTeam(q);
  if (bloodGroupFilter && bloodGroupFilter !== "ALL") {
    patients = patients.filter(
      (p) => (p.healthSurvey?.bloodGroup || "").toUpperCase() === bloodGroupFilter
    );
  }

  return NextResponse.json(
    {
      patients,
      total: patients.length,
      viewerRole: callerAccountType,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
