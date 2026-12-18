import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { decodeBase64Url, encryptJson, patientPseudonym } from "@/lib/server/crypto";
import {
  cassandraWriteEvent,
  indexInElasticsearch,
  neo4jUpsertRelation,
  redisInvalidatePrefix,
  runSqlTransaction,
} from "@/lib/server/polyglot";
import { getStore, recordAuditEvent } from "@/lib/server/store";

export const dynamic = "force-dynamic";

const ALLOWED_BUNDLE_TYPES = new Set([
  "document",
  "message",
  "transaction",
  "transaction-response",
  "batch",
  "batch-response",
  "history",
  "searchset",
  "collection",
  "subscription-notification",
]);

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_fhir_bundle" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "invalid_fhir_bundle" }, { status: 400 });
  }

  const bundle = payload as Record<string, unknown>;
  if (
    bundle.resourceType !== "Bundle" ||
    typeof bundle.type !== "string" ||
    !ALLOWED_BUNDLE_TYPES.has(bundle.type) ||
    !Array.isArray(bundle.entry)
  ) {
    return NextResponse.json({ error: "invalid_fhir_bundle" }, { status: 400 });
  }

  const patients: Array<Record<string, unknown>> = [];
  const resourceTypes: string[] = [];
  for (const item of bundle.entry) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return NextResponse.json({ error: "invalid_fhir_bundle" }, { status: 400 });
    }
    const resource = (item as Record<string, unknown>).resource;
    if (resource && typeof resource === "object" && !Array.isArray(resource)) {
      const resObj = resource as Record<string, unknown>;
      if (typeof resObj.resourceType === "string") {
        resourceTypes.push(resObj.resourceType);
      }
      if (resObj.resourceType === "Patient") {
        patients.push(resObj);
      }
    }
  }

  if (patients.length !== 1 || typeof patients[0].id !== "string" || !patients[0].id) {
    return NextResponse.json(
      { error: "bundle_must_contain_exactly_one_patient_with_id" },
      { status: 400 }
    );
  }

  const patientId = patients[0].id;
  const config = getConfig();
  let patientKey: string;
  try {
    patientKey = patientPseudonym(patientId, config.PATIENT_HMAC_KEY);
  } catch {
    return NextResponse.json({ error: "invalid_patient_id" }, { status: 400 });
  }

  const encrypted = encryptJson(
    bundle,
    config.DATA_ENCRYPTION_KEY,
    Buffer.from(patientKey, "utf8")
  );
  const store = getStore();
  const { result: recordId } = runSqlTransaction(
    {
      tableName: "patient_records",
      operation: "INSERT_FHIR_BUNDLE",
      actor: auth.user,
      entityRef: `patient:${patientKey.slice(0, 12)}`,
      amountOrCount: bundle.entry.length,
      payloadSummary: `Encrypted ${bundle.type} bundle (${resourceTypes.join(", ")})`,
    },
    () => {
      const id = store.nextRecordId++;
      store.patientRecords.push({
        id,
        patientKey,
        ciphertext: decodeBase64Url(encrypted.ciphertext),
        nonce: decodeBase64Url(encrypted.nonce),
        createdAt: new Date().toISOString(),
      });
      return id;
    }
  );

  redisInvalidatePrefix(`fhir:${patientKey}`);

  cassandraWriteEvent({
    partitionKey: "fhir-ingest",
    eventType: "FHIR_BUNDLE_STORED",
    actor: auth.user,
    payload: { recordId, patientRef: patientKey.slice(0, 16), bundleType: bundle.type },
  });

  indexInElasticsearch({
    id: `fhir:${recordId}`,
    source: "fhir",
    title: `FHIR Bundle #${recordId} (${bundle.type})`,
    body: `Encrypted FHIR resources: ${resourceTypes.join(" ")} ref=${patientKey.slice(0, 16)}`,
    tags: ["fhir", bundle.type, ...resourceTypes.map((r) => r.toLowerCase())],
  });

  neo4jUpsertRelation({
    fromId: `clinician:${auth.user}`,
    fromLabel: auth.user,
    fromType: "Clinician",
    relType: "STORED_RECORD",
    toId: `patient_ref:${patientKey.slice(0, 12)}`,
    toLabel: `PatientRef ${patientKey.slice(0, 8)}`,
    toType: "PatientRef",
  });

  recordAuditEvent("fhir_bundle_stored", auth.user, {
    record_ref: String(recordId),
    patient_key: patientKey,
  });

  return NextResponse.json(
    { status: "stored", record_id: recordId },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
