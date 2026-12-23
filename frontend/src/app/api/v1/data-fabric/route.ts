import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getDatabaseHealth } from "@/lib/server/db";
import {
  cassandraWriteBatch,
  cassandraWriteEvent,
  deleteMongoDocument,
  getPolyglotSnapshot,
  insertMongoDocument,
  neo4jTraverse,
  neo4jUpsertRelation,
  Neo4jNode,
  redisDeleteKey,
  redisGet,
  redisInvalidatePrefix,
  redisSet,
  resetAllDataStores,
  runSqlTransaction,
  searchElasticsearch,
} from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  const force = request.nextUrl.searchParams.get("refresh") === "1";
  const adapterHealth = await getDatabaseHealth(force);
  const snapshot = getPolyglotSnapshot();

  return NextResponse.json(
    { ...snapshot, adapterHealth },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  const action = typeof input.action === "string" ? input.action : "";

  try {
    switch (action) {
      case "sql_transaction": {
        const tableName = typeof input.tableName === "string" ? input.tableName : "care_ledger";
        const operation = typeof input.operation === "string" ? input.operation : "COMMIT_RECORD";
        const entityRef = typeof input.entityRef === "string" ? input.entityRef.trim() : "";
        const payloadSummary =
          typeof input.payloadSummary === "string" ? input.payloadSummary.trim() : "";
        const amountOrCount = Number(input.amountOrCount ?? 1);
        const idempotencyKey =
          typeof input.idempotencyKey === "string" && input.idempotencyKey.trim()
            ? input.idempotencyKey.trim()
            : undefined;

        if (!entityRef) {
          return NextResponse.json({ error: "entityRef is required" }, { status: 400 });
        }

        const { tx } = runSqlTransaction(
          {
            idempotencyKey,
            tableName,
            operation,
            actor: auth.user,
            entityRef,
            amountOrCount,
            payloadSummary: payloadSummary || `${operation} on ${entityRef}`,
          },
          () => ({ ok: true })
        );

        cassandraWriteEvent({
          partitionKey: "sql-tx-stream",
          eventType: `SQL_${operation.toUpperCase()}`,
          actor: auth.user,
          payload: { txId: tx.txId, entityRef },
        });

        return NextResponse.json(
          { tx, snapshot: getPolyglotSnapshot() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "mongo_insert": {
        const collection =
          typeof input.collection === "string" ? input.collection : "clinical_notes";
        const title = typeof input.title === "string" ? input.title : "";
        const tags = Array.isArray(input.tags)
          ? input.tags.filter((t): t is string => typeof t === "string")
          : [];
        const doc = insertMongoDocument({
          collection,
          title,
          tags,
          data: input.data ?? {},
          createdBy: auth.user,
        });
        return NextResponse.json(
          { document: doc, snapshot: getPolyglotSnapshot() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "redis_set": {
        const key = typeof input.key === "string" ? input.key : "";
        const ttl = Math.min(3600, Math.max(5, Number(input.ttlSeconds) || 120));
        const entry = redisSet(key, input.value ?? "", ttl);
        return NextResponse.json(
          { entry, snapshot: getPolyglotSnapshot() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "redis_get": {
        const key = typeof input.key === "string" ? input.key : "";
        const result = redisGet(key);
        return NextResponse.json(
          { result, snapshot: getPolyglotSnapshot() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "mongo_delete": {
        const docId = typeof input.id === "string" ? input.id.trim() : "";
        const deleted = deleteMongoDocument(docId);
        return NextResponse.json(
          { deleted, snapshot: getPolyglotSnapshot() },
          { status: deleted ? 200 : 404, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "redis_delete": {
        const key = typeof input.key === "string" ? input.key.trim() : "";
        const deleted = redisDeleteKey(key);
        return NextResponse.json(
          { deleted, snapshot: getPolyglotSnapshot() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "redis_flush": {
        const prefix = typeof input.prefix === "string" ? input.prefix : "";
        const removed = redisInvalidatePrefix(prefix);
        return NextResponse.json(
          { removed, snapshot: getPolyglotSnapshot() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "cassandra_batch": {
        const partitionKey =
          typeof input.partitionKey === "string" && input.partitionKey.trim()
            ? input.partitionKey.trim()
            : "clinical-stream";
        const eventType =
          typeof input.eventType === "string" && input.eventType.trim()
            ? input.eventType.trim()
            : "CARE_CHECKPOINT";
        const count = Math.min(50, Math.max(1, Number(input.count) || 5));
        const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) : "Batch write";
        const batch = Array.from({ length: count }, (_, idx) => ({
          eventType,
          actor: auth.user,
          payload: { seq: idx + 1, note },
        }));
        const written = cassandraWriteBatch(partitionKey, batch);
        return NextResponse.json(
          { writtenCount: written.length, snapshot: getPolyglotSnapshot() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "elasticsearch_search": {
        const queryText = typeof input.query === "string" ? input.query : "";
        const source =
          typeof input.source === "string" &&
          ["all", "postgres", "mongodb", "cassandra", "neo4j", "fhir"].includes(input.source)
            ? (input.source as "all" | "postgres" | "mongodb" | "cassandra" | "neo4j" | "fhir")
            : "all";
        const searchResult = searchElasticsearch(queryText, source);
        return NextResponse.json(
          { searchResult, snapshot: getPolyglotSnapshot() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "neo4j_upsert": {
        const allowedTypes = new Set<Neo4jNode["nodeType"]>([
          "Clinician",
          "PatientRef",
          "Workflow",
          "Facility",
          "Document",
          "Queue",
        ]);
        const fromType = allowedTypes.has(input.fromType as Neo4jNode["nodeType"])
          ? (input.fromType as Neo4jNode["nodeType"])
          : "Clinician";
        const toType = allowedTypes.has(input.toType as Neo4jNode["nodeType"])
          ? (input.toType as Neo4jNode["nodeType"])
          : "Facility";
        const result = neo4jUpsertRelation({
          fromId: typeof input.fromId === "string" ? input.fromId : "",
          fromLabel: typeof input.fromLabel === "string" ? input.fromLabel : "",
          fromType,
          relType: typeof input.relType === "string" ? input.relType : "COORDINATES",
          toId: typeof input.toId === "string" ? input.toId : "",
          toLabel: typeof input.toLabel === "string" ? input.toLabel : "",
          toType,
        });
        return NextResponse.json(
          { graphResult: result, snapshot: getPolyglotSnapshot() },
          { status: 201, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "neo4j_traverse": {
        const startNodeId = typeof input.startNodeId === "string" ? input.startNodeId : "";
        const depth = Math.min(4, Math.max(1, Number(input.maxDepth) || 2));
        const traversal = neo4jTraverse(startNodeId, depth);
        return NextResponse.json(
          { traversal },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "check_health": {
        const adapterHealth = await getDatabaseHealth(true);
        return NextResponse.json(
          { adapterHealth, snapshot: { ...getPolyglotSnapshot(), adapterHealth } },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      case "reset_empty": {
        resetAllDataStores(false);
        return NextResponse.json(
          { reset: true, snapshot: getPolyglotSnapshot() },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      default:
        return NextResponse.json({ error: "unsupported_action" }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed" },
      { status: 400 }
    );
  }
}
