import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { decryptJson, patientPseudonym } from "@/lib/server/crypto";
import { maskPatient } from "@/lib/server/masking";
import { cassandraWriteEvent, redisGet, redisSet } from "@/lib/server/polyglot";
import { getStore, recordAuditEvent } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_patient_id" }, { status: 400 });
  }

  const patientId =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).patient_id
      : null;

  if (typeof patientId !== "string" || !patientId || patientId.length > 128) {
    return NextResponse.json({ error: "invalid_patient_id" }, { status: 400 });
  }

  const config = getConfig();
  const patientKey = patientPseudonym(patientId, config.PATIENT_HMAC_KEY);
  const scopeTier = auth.scopes.includes("records:read:full") ? "full" : "masked";
  const cacheKey = `fhir:${patientKey}:${scopeTier}`;

  const cached = redisGet<Array<Record<string, unknown>>>(cacheKey);
  let bundles: Array<Record<string, unknown>>;

  if (cached.hit && cached.value) {
    bundles = cached.value;
  } else {
    const store = getStore();
    const matchingRows = store.patientRecords
      .filter((row) => row.patientKey === patientKey)
      .sort((a, b) => b.id - a.id)
      .slice(0, 50);

    bundles = matchingRows.map((row) =>
      decryptJson<Record<string, unknown>>(
        {
          ciphertext: row.ciphertext.toString("base64url"),
          nonce: row.nonce.toString("base64url"),
        },
        config.DATA_ENCRYPTION_KEY,
        Buffer.from(patientKey, "utf8")
      )
    );

    if (scopeTier === "masked") {
      for (const bundle of bundles) {
        const entries = Array.isArray(bundle.entry) ? bundle.entry : [];
        for (const entry of entries) {
          if (entry && typeof entry === "object" && !Array.isArray(entry)) {
            const entryObj = entry as Record<string, unknown>;
            const resource = entryObj.resource;
            if (
              resource &&
              typeof resource === "object" &&
              !Array.isArray(resource) &&
              (resource as Record<string, unknown>).resourceType === "Patient"
            ) {
              entryObj.resource = maskPatient(resource as Record<string, unknown>);
            }
          }
        }
      }
    }

    redisSet(cacheKey, bundles, 60);
  }

  cassandraWriteEvent({
    partitionKey: "fhir-reads",
    eventType: cached.hit ? "FHIR_LOOKUP_CACHE_HIT" : "FHIR_LOOKUP_DB_READ",
    actor: auth.user,
    payload: { count: bundles.length, patientRef: patientKey.slice(0, 16) },
  });

  recordAuditEvent("fhir_bundle_read", auth.user, {
    record_count: bundles.length,
    patient_key: patientKey,
  });

  return NextResponse.json(
    {
      resourceType: "Bundle",
      type: "collection",
      total: bundles.length,
      entry: bundles.map((item) => ({ resource: item })),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
