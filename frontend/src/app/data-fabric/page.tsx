"use client";

import {
  Database,
  FileJson,
  GitFork,
  Layers,
  LockKeyhole,
  RefreshCw,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import { apiRequest } from "@/lib/api";

interface SnapshotCounts {
  postgresUsers: number;
  postgresTransactions: number;
  mongoDocuments: number;
  redisKeys: number;
  redisHits: number;
  redisMisses: number;
  cassandraEvents: number;
  cassandraPartitions: number;
  elasticDocuments: number;
  neo4jNodes: number;
  neo4jEdges: number;
}

interface SqlTx {
  txId: string;
  tableName: string;
  operation: string;
  actor: string;
  entityRef: string;
  status: string;
  payloadSummary: string;
  createdAt: string;
}

interface MongoDoc {
  _id: string;
  collection: string;
  title: string;
  tags: string[];
  data: Record<string, unknown>;
  createdAt: string;
}

interface RedisEntry {
  key: string;
  value: unknown;
  createdAt: string;
}

interface CassandraEvent {
  partitionKey: string;
  eventId: string;
  eventType: string;
  actor: string;
  payload: Record<string, unknown>;
  writtenAt: string;
}

interface NeoNode {
  id: string;
  label: string;
  nodeType: string;
}

interface NeoEdge {
  id: string;
  fromId: string;
  relType: string;
  toId: string;
}

interface AdapterStatusView {
  name: string;
  mode: "live" | "mock";
  configured: boolean;
  reason: "none" | "env_unset" | "invalid_uri" | "driver_missing" | "unreachable";
}

interface PublicUserRow {
  id: string;
  username: string;
  displayName: string;
  role: string;
  accountType?: "doctor" | "hospital" | "patient";
  profile?: {
    city?: string;
    state?: string;
    specialization?: string;
    facilityType?: string;
  };
  createdAt: string;
}

interface PolyglotSnapshot {
  adapterHealth?: {
    mode: "live" | "mixed" | "mock";
    connectedCount: number;
    mockedCount: number;
    backends: Record<string, AdapterStatusView>;
  };
  counts: SnapshotCounts;
  postgresUsers?: PublicUserRow[];
  postgresTransactions: SqlTx[];
  mongoDocuments: MongoDoc[];
  redisKeys: RedisEntry[];
  cassandraEvents: CassandraEvent[];
  neo4jNodes: NeoNode[];
  neo4jEdges: NeoEdge[];
}

function formatAdapterMode(entry?: AdapterStatusView): string {
  if (!entry) return "Mock fallback";
  if (entry.mode === "live") return "Connected (live)";
  if (entry.reason === "env_unset") return "Mock fallback · unset";
  if (entry.reason === "driver_missing") return "Mock fallback · driver missing";
  if (entry.reason === "invalid_uri") return "Mock fallback · invalid URI";
  return "Mock fallback · unreachable";
}

interface SearchHit {
  id: string;
  source: string;
  title: string;
  body: string;
  tags: string[];
  score: number;
}

export default function DataFabricPage() {
  const { clinicalToken, requestConfirm, setGlobalError, accountUser, accountType, firebaseUser } =
    useMediCard();
  const isPatient = accountType === "patient";

  const [snapshot, setSnapshot] = useState<PolyglotSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState("");

  // Elasticsearch + Redis Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSource, setSearchSource] = useState("all");
  const [searchResults, setSearchResults] = useState<{
    hits: SearchHit[];
    cached: boolean;
    tookMs: number;
  } | null>(null);

  // PostgreSQL ACID transaction
  const [pgEntity, setPgEntity] = useState("");
  const [pgOperation, setPgOperation] = useState("COMMIT_ORDER");
  const [pgSummary, setPgSummary] = useState("");
  const [pgIdemKey, setPgIdemKey] = useState("");

  // MongoDB flexible document
  const [mongoCollection, setMongoCollection] = useState("intake_forms");
  const [mongoTitle, setMongoTitle] = useState("");
  const [mongoTags, setMongoTags] = useState("intake, flexible");
  const [mongoJson, setMongoJson] = useState('{\n  "department": "outpatient",\n  "notes": "Custom structured attributes"\n}');

  // Redis speed cache
  const [redisKey, setRedisKey] = useState("");
  const [redisVal, setRedisVal] = useState("");
  const [redisLookupResult, setRedisLookupResult] = useState<string>("");

  // Cassandra heavy write
  const [cassPartition, setCassPartition] = useState("telemetry-stream");
  const [cassEventType, setCassEventType] = useState("CARE_CHECKPOINT");
  const [cassBatchSize, setCassBatchSize] = useState("10");
  const [cassNote, setCassNote] = useState("");

  // Neo4j relationship graph
  const [fromId, setFromId] = useState("");
  const [fromLabel, setFromLabel] = useState("");
  const [fromType, setFromType] = useState("Clinician");
  const [relType, setRelType] = useState("COORDINATES");
  const [toId, setToId] = useState("");
  const [toLabel, setToLabel] = useState("");
  const [toType, setToType] = useState("Facility");
  const [traverseStartId, setTraverseStartId] = useState("");
  const [traverseDepth, setTraverseDepth] = useState("2");
  const [traversalResult, setTraversalResult] = useState<{
    nodes: NeoNode[];
    edges: NeoEdge[];
  } | null>(null);

  const defaultActor =
    accountUser?.username || firebaseUser?.email || "clinician";

  const loadSnapshot = useCallback(async () => {
    if (!clinicalToken || isPatient) return;
    setLoading(true);
    try {
      const data = await apiRequest<PolyglotSnapshot>("/data-fabric?refresh=1", clinicalToken, undefined, "GET");
      setSnapshot(data);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Failed to load data engines.");
    } finally {
      setLoading(false);
    }
  }, [clinicalToken, isPatient, setGlobalError]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  async function runFabricAction(
    actionName: string,
    payload: Record<string, unknown>,
    onSuccess?: (res: Record<string, unknown>) => void
  ) {
    if (!clinicalToken) {
      setGlobalError("Clinical API session token unavailable.");
      return;
    }
    setBusyAction(actionName);
    setGlobalError("");
    try {
      const res = await apiRequest<Record<string, unknown> & { snapshot?: PolyglotSnapshot }>(
        "/data-fabric",
        clinicalToken,
        { action: actionName, ...payload }
      );
      if (res.snapshot) setSnapshot(res.snapshot);
      onSuccess?.(res);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setBusyAction("");
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    void runFabricAction(
      "elasticsearch_search",
      { query: searchQuery, source: searchSource },
      (res) => {
        if (res.searchResult) {
          setSearchResults(
            res.searchResult as { hits: SearchHit[]; cached: boolean; tookMs: number }
          );
        }
      }
    );
  }

  function handlePgSubmit(e: FormEvent) {
    e.preventDefault();
    void runFabricAction(
      "sql_transaction",
      {
        tableName: "care_transactions",
        operation: pgOperation,
        entityRef: pgEntity,
        payloadSummary: pgSummary,
        idempotencyKey: pgIdemKey.trim() || undefined,
      },
      () => {
        setPgEntity("");
        setPgSummary("");
        setPgIdemKey("");
      }
    );
  }

  function handleMongoSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(mongoJson);
      void runFabricAction(
        "mongo_insert",
        {
          collection: mongoCollection,
          title: mongoTitle,
          tags: mongoTags.split(",").map((s) => s.trim()).filter(Boolean),
          data: parsed,
        },
        () => {
          setMongoTitle("");
        }
      );
    } catch {
      setGlobalError("MongoDB document payload must be valid JSON.");
    }
  }

  function handleRedisSet(e: FormEvent) {
    e.preventDefault();
    void runFabricAction(
      "redis_set",
      { key: redisKey, value: redisVal, ttlSeconds: 180 },
      () => {
        setRedisLookupResult(`Cached "${redisKey}" (TTL 180s)`);
      }
    );
  }

  function handleRedisGet() {
    if (!redisKey.trim()) return;
    void runFabricAction("redis_get", { key: redisKey }, (res) => {
      const r = res.result as { hit: boolean; value: unknown } | undefined;
      setRedisLookupResult(
        r?.hit ? `HIT: ${JSON.stringify(r.value)}` : `MISS: Key "${redisKey}" not found or expired`
      );
    });
  }

  function handleCassandraBatch(e: FormEvent) {
    e.preventDefault();
    void runFabricAction(
      "cassandra_batch",
      {
        partitionKey: cassPartition,
        eventType: cassEventType,
        count: Number.parseInt(cassBatchSize, 10) || 10,
        note: cassNote,
      },
      () => {
        setCassNote("");
      }
    );
  }

  function handleNeo4jUpsert(e: FormEvent) {
    e.preventDefault();
    void runFabricAction(
      "neo4j_upsert",
      {
        fromId: fromId.trim() || `clinician:${defaultActor}`,
        fromLabel: fromLabel.trim() || defaultActor,
        fromType,
        relType,
        toId: toId.trim(),
        toLabel: toLabel.trim() || toId.trim(),
        toType,
      },
      () => {
        setToId("");
        setToLabel("");
      }
    );
  }

  function handleNeo4jTraverse() {
    const startId = traverseStartId.trim() || nodes[0]?.id || "";
    if (!startId) return;
    void runFabricAction(
      "neo4j_traverse",
      { startNodeId: startId, maxDepth: Number(traverseDepth) || 2 },
      (res) => {
        if (res.traversal) {
          setTraversalResult(res.traversal as { nodes: NeoNode[]; edges: NeoEdge[] });
        }
      }
    );
  }

  function handleMongoDelete(id: string) {
    void runFabricAction("mongo_delete", { id });
  }

  function handleRedisDelete(key: string) {
    void runFabricAction("redis_delete", { key }, () => {
      setRedisLookupResult(`Deleted key "${key}"`);
    });
  }

  function handleResetEmpty() {
    requestConfirm({
      title: "Empty all databases?",
      description:
        "Clear all PostgreSQL transactions, MongoDB documents, Redis cache keys, Cassandra partitions, Elasticsearch index entries, and Neo4j graph relationships.",
      confirmLabel: "Empty All Stores",
      destructive: true,
      details: [{ label: "Scope", value: "All 6 data & search engines reset to 0" }],
      onConfirm: async () => {
        await runFabricAction("reset_empty", {}, () => {
          setSearchResults(null);
          setTraversalResult(null);
          setRedisLookupResult("");
        });
      },
    });
  }

  const counts = snapshot?.counts;
  const users = snapshot?.postgresUsers ?? [];
  const nodes = snapshot?.neo4jNodes ?? [];
  const edges = snapshot?.neo4jEdges ?? [];

  if (isPatient) {
    return (
      <div className="page-stack">
        <section className="panel access-restricted-panel">
          <div className="icon-tile">
            <LockKeyhole size={18} aria-hidden="true" />
          </div>
          <div>
            <p className="eyebrow">Access restricted</p>
            <h1>Hospital &amp; Doctor Console</h1>
            <p className="muted">
              Data &amp; Search administration is only available to verified Hospital and Doctor accounts. Your personal health survey and emergency card are ready in your Profile and Travel Aid.
            </p>
            <div className="ws-item-actions" style={{ marginTop: 14 }}>
              <Link href="/profile" className="primary-button">
                Open my Profile
              </Link>
              <Link href="/travel-kit" className="secondary-button">
                Open Travel Aid
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">Data &amp; search</p>
          <h1>Data &amp; Search</h1>
          <p className="muted">
            Starts empty by default: PostgreSQL ACID transactions, MongoDB flexible schemas, Redis fast cache, Cassandra heavy-write streams, Elasticsearch search, and Neo4j relationships.
          </p>
        </div>
        <div className="ws-item-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
          >
            <RefreshCw size={13} /> Refresh
          </button>
          <button
            type="button"
            className="text-button danger-text"
            onClick={handleResetEmpty}
            disabled={busyAction === "reset_empty"}
          >
            <Trash2 size={13} /> Empty Databases
          </button>
        </div>
      </div>

      {/* Engine Summary Strip */}
      <div className="engine-summary-strip">
        <div className="engine-stat-pill">
          <b>PostgreSQL / SQL</b>
          <span>{counts?.postgresTransactions ?? 0} tx · {counts?.postgresUsers ?? 0} users</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.postgres)}</small>
        </div>
        <div className="engine-stat-pill">
          <b>MongoDB</b>
          <span>{counts?.mongoDocuments ?? 0} flexible docs</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.mongodb)}</small>
        </div>
        <div className="engine-stat-pill">
          <b>Redis Cache</b>
          <span>{counts?.redisKeys ?? 0} keys ({counts?.redisHits ?? 0} hits)</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.redis)}</small>
        </div>
        <div className="engine-stat-pill">
          <b>Cassandra</b>
          <span>{counts?.cassandraEvents ?? 0} heavy writes</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.cassandra)}</small>
        </div>
        <div className="engine-stat-pill">
          <b>Elasticsearch</b>
          <span>{counts?.elasticDocuments ?? 0} indexed docs</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.elasticsearch)}</small>
        </div>
        <div className="engine-stat-pill">
          <b>Neo4j Graph</b>
          <span>{counts?.neo4jNodes ?? 0} nodes · {counts?.neo4jEdges ?? 0} links</span>
          <small>{formatAdapterMode(snapshot?.adapterHealth?.backends?.neo4j)}</small>
        </div>
      </div>

      {/* Elasticsearch Full-Text Search + Redis Cache */}
      <article className="panel full-span-panel" style={{ marginBottom: 15 }}>
        <div className="panel-heading">
          <div className="icon-tile">
            <Search size={18} />
          </div>
          <div>
            <h3>Elasticsearch Global Search (Redis Accelerated)</h3>
            <p>Full-text inverted index across PostgreSQL, MongoDB, Cassandra, Neo4j, and encrypted FHIR metadata.</p>
          </div>
        </div>

        <form className="inline-form" onSubmit={handleSearch}>
          <input
            placeholder="Search across all stores (e.g., outpatient, workflow, facility, FHIR)…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <select
            className="ws-select"
            style={{ maxWidth: 160 }}
            value={searchSource}
            onChange={(e) => setSearchSource(e.target.value)}
          >
            <option value="all">All Engines</option>
            <option value="postgres">PostgreSQL / SQL</option>
            <option value="mongodb">MongoDB</option>
            <option value="cassandra">Cassandra</option>
            <option value="neo4j">Neo4j Graph</option>
            <option value="fhir">FHIR Index</option>
          </select>
          <button type="submit" className="primary-button" disabled={busyAction === "elasticsearch_search"}>
            <Search size={14} /> Search
          </button>
        </form>

        {searchResults && (
          <div className="mt-form">
            <div className="ws-item-head" style={{ marginBottom: 8 }}>
              <small>
                {searchResults.hits.length} result{searchResults.hits.length === 1 ? "" : "s"} in{" "}
                {searchResults.tookMs} ms
              </small>
              <span className={`tool-pill ${searchResults.cached ? "" : "confirmation_required"}`}>
                <Zap size={11} /> {searchResults.cached ? "Redis Cache Hit" : "Elasticsearch Index Scan"}
              </span>
            </div>
            {searchResults.hits.length === 0 ? (
              <div className="empty-state-box">
                <Search size={16} />
                <p>No indexed documents match that query yet.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {searchResults.hits.map((hit) => (
                  <li key={hit.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{hit.title}</b>
                      <small>{hit.source.toUpperCase()} · score {hit.score}</small>
                    </div>
                    <p>{hit.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </article>

      <div className="workspace-grid">
        {/* PostgreSQL ACID Transactions */}
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile green">
              <Database size={18} />
            </div>
            <div>
              <h3>PostgreSQL / SQL Transactions</h3>
              <p>ACID ledger with strict relational constraints and idempotency keys.</p>
            </div>
          </div>

          <form className="ws-form-card" onSubmit={handlePgSubmit}>
            <input
              required
              placeholder="Entity ref (e.g., referral-204)"
              value={pgEntity}
              onChange={(e) => setPgEntity(e.target.value)}
            />
            <div className="two-field-row">
              <select
                className="ws-select"
                value={pgOperation}
                onChange={(e) => setPgOperation(e.target.value)}
              >
                <option value="COMMIT_ORDER">COMMIT_ORDER</option>
                <option value="SETTLE_REFERRAL">SETTLE_REFERRAL</option>
                <option value="ASSIGN_CLINICIAN">ASSIGN_CLINICIAN</option>
              </select>
              <input
                placeholder="Idempotency key (optional)"
                value={pgIdemKey}
                onChange={(e) => setPgIdemKey(e.target.value)}
              />
            </div>
            <input
              placeholder="Transaction summary"
              value={pgSummary}
              onChange={(e) => setPgSummary(e.target.value)}
            />
            <button type="submit" className="primary-button route-button" disabled={busyAction === "sql_transaction"}>
              Commit ACID Transaction
            </button>
          </form>

          {snapshot && snapshot.postgresTransactions.length === 0 ? (
            <div className="empty-state-box mt-form">
              <Database size={16} />
              <p>PostgreSQL transaction table is empty.</p>
            </div>
          ) : (
            <ul className="ws-list mt-form">
              {(snapshot?.postgresTransactions ?? []).slice(0, 5).map((tx) => (
                <li key={tx.txId} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{tx.operation}: {tx.entityRef}</b>
                    <small>{tx.status}</small>
                  </div>
                  <p>{tx.payloadSummary}</p>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* MongoDB Flexible Document Store */}
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile">
              <FileJson size={18} />
            </div>
            <div>
              <h3>MongoDB Flexible Documents</h3>
              <p>Schema-free JSON intake payloads &amp; notes, sanitized against operator injection.</p>
            </div>
          </div>

          <form className="ws-form-card" onSubmit={handleMongoSubmit}>
            <div className="two-field-row">
              <input
                placeholder="Collection (e.g., intake_forms)"
                value={mongoCollection}
                onChange={(e) => setMongoCollection(e.target.value)}
              />
              <input
                placeholder="Tags (comma-separated)"
                value={mongoTags}
                onChange={(e) => setMongoTags(e.target.value)}
              />
            </div>
            <input
              required
              placeholder="Document title"
              value={mongoTitle}
              onChange={(e) => setMongoTitle(e.target.value)}
            />
            <textarea
              className="ws-textarea"
              value={mongoJson}
              onChange={(e) => setMongoJson(e.target.value)}
            />
            <button type="submit" className="primary-button route-button" disabled={busyAction === "mongo_insert"}>
              Insert Flexible Document
            </button>
          </form>

          {snapshot && snapshot.mongoDocuments.length === 0 ? (
            <div className="empty-state-box mt-form">
              <FileJson size={16} />
              <p>MongoDB collection is empty.</p>
            </div>
          ) : (
            <ul className="ws-list mt-form">
              {(snapshot?.mongoDocuments ?? []).slice(0, 5).map((doc) => (
                <li key={doc._id} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{doc.title}</b>
                    <div className="ws-item-actions" style={{ marginTop: 0 }}>
                      <small>{doc.collection}</small>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => handleMongoDelete(doc._id)}
                        disabled={busyAction === "mongo_delete"}
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                  <p>{JSON.stringify(doc.data)}</p>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* Redis Cache + Cassandra Heavy Writes */}
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile violet">
              <Zap size={18} />
            </div>
            <div>
              <h3>Redis Speed Cache &amp; Cassandra Heavy Writes</h3>
              <p>Sub-millisecond TTL caching in Redis paired with partitioned append-only writes in Cassandra.</p>
            </div>
          </div>

          <form className="ws-form-card" onSubmit={handleRedisSet}>
            <p className="eyebrow">Redis cache</p>
            <div className="inline-form">
              <input
                required
                placeholder="Cache key (e.g., clinic:hours)"
                value={redisKey}
                onChange={(e) => setRedisKey(e.target.value)}
              />
              <input
                placeholder="Value"
                value={redisVal}
                onChange={(e) => setRedisVal(e.target.value)}
              />
            </div>
            <div className="ws-item-actions">
              <button type="submit" className="secondary-button" disabled={busyAction === "redis_set"}>
                Set (TTL 180s)
              </button>
              <button type="button" className="secondary-button" onClick={handleRedisGet}>
                Get Key
              </button>
            </div>
            {redisLookupResult && <small className="executed-badge">{redisLookupResult}</small>}
            {snapshot && snapshot.redisKeys.length > 0 && (
              <ul className="ws-list mt-form">
                {snapshot.redisKeys.slice(0, 5).map((entry) => (
                  <li key={entry.key} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{entry.key}</b>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => handleRedisDelete(entry.key)}
                        disabled={busyAction === "redis_delete"}
                        aria-label={`Delete cache key ${entry.key}`}
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                    <p>{JSON.stringify(entry.value).slice(0, 120)}</p>
                  </li>
                ))}
              </ul>
            )}
          </form>

          <form className="ws-form-card mt-form" onSubmit={handleCassandraBatch}>
            <p className="eyebrow">Cassandra event stream</p>
            <div className="two-field-row">
              <input
                placeholder="Partition key"
                value={cassPartition}
                onChange={(e) => setCassPartition(e.target.value)}
              />
              <input
                type="number"
                min={1}
                max={50}
                placeholder="Batch count"
                value={cassBatchSize}
                onChange={(e) => setCassBatchSize(e.target.value)}
              />
            </div>
            <div className="two-field-row">
              <input
                placeholder="Event type"
                value={cassEventType}
                onChange={(e) => setCassEventType(e.target.value)}
              />
              <input
                placeholder="Batch note"
                value={cassNote}
                onChange={(e) => setCassNote(e.target.value)}
              />
            </div>
            <button type="submit" className="primary-button route-button" disabled={busyAction === "cassandra_batch"}>
              Write Partition Batch
            </button>
          </form>

          {snapshot && snapshot.cassandraEvents.length > 0 && (
            <ul className="ws-list mt-form">
              {snapshot.cassandraEvents.slice(0, 4).map((ev) => (
                <li key={ev.eventId} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{ev.eventType}</b>
                    <small>{ev.partitionKey}</small>
                  </div>
                  <p>{JSON.stringify(ev.payload)}</p>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* Neo4j Property Graph Relationships */}
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile">
              <GitFork size={18} />
            </div>
            <div>
              <h3>Neo4j Care Relationship Graph</h3>
              <p>Connect clinicians, workflows, facilities, and patient pseudonyms via directed relationships.</p>
            </div>
          </div>

          <form className="ws-form-card" onSubmit={handleNeo4jUpsert}>
            <div className="two-field-row">
              <input
                placeholder={`Source ID (default: clinician:${defaultActor})`}
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              />
              <select
                className="ws-select"
                value={fromType}
                onChange={(e) => setFromType(e.target.value)}
              >
                <option value="Clinician">Clinician</option>
                <option value="Workflow">Workflow</option>
                <option value="Facility">Facility</option>
                <option value="PatientRef">PatientRef</option>
                <option value="Document">Document</option>
              </select>
            </div>
            <input
              placeholder="Source display label (optional)"
              value={fromLabel}
              onChange={(e) => setFromLabel(e.target.value)}
            />
            <input
              required
              placeholder="Relationship type (e.g., COORDINATES, ASSIGNED_TO)"
              value={relType}
              onChange={(e) => setRelType(e.target.value)}
            />
            <div className="two-field-row">
              <input
                required
                placeholder="Target ID (e.g., facility:bay-clinic)"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              />
              <select
                className="ws-select"
                value={toType}
                onChange={(e) => setToType(e.target.value)}
              >
                <option value="Facility">Facility</option>
                <option value="Workflow">Workflow</option>
                <option value="PatientRef">PatientRef</option>
                <option value="Clinician">Clinician</option>
                <option value="Document">Document</option>
              </select>
            </div>
            <input
              placeholder="Target display label (e.g., Bay Medical Clinic)"
              value={toLabel}
              onChange={(e) => setToLabel(e.target.value)}
            />
            <button type="submit" className="primary-button route-button" disabled={busyAction === "neo4j_upsert"}>
              Create Relationship Edge
            </button>
          </form>

          {nodes.length === 0 ? (
            <div className="empty-state-box mt-form">
              <Layers size={16} />
              <p>Neo4j graph is empty. Add a relationship or store a clinical record.</p>
            </div>
          ) : (
            <div className="mt-form">
              <div className="graph-canvas-box">
                <svg viewBox="0 0 420 180" width="100%" height="180" aria-label="Neo4j relationship graph">
                  {edges.slice(0, 12).map((edge) => {
                    const fromIdx = nodes.findIndex((n) => n.id === edge.fromId);
                    const toIdx = nodes.findIndex((n) => n.id === edge.toId);
                    if (fromIdx === -1 || toIdx === -1) return null;
                    const angle1 = (fromIdx / Math.max(1, nodes.length)) * Math.PI * 2;
                    const angle2 = (toIdx / Math.max(1, nodes.length)) * Math.PI * 2;
                    const x1 = 210 + Math.cos(angle1) * 125;
                    const y1 = 90 + Math.sin(angle1) * 58;
                    const x2 = 210 + Math.cos(angle2) * 125;
                    const y2 = 90 + Math.sin(angle2) * 58;
                    return (
                      <g key={edge.id}>
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2c638c" strokeWidth="1.5" />
                        <text
                          x={(x1 + x2) / 2}
                          y={(y1 + y2) / 2 - 3}
                          fill="#7cd4ff"
                          fontSize="7.5"
                          textAnchor="middle"
                        >
                          {edge.relType}
                        </text>
                      </g>
                    );
                  })}
                  {nodes.slice(0, 12).map((node, idx) => {
                    const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2;
                    const cx = 210 + Math.cos(angle) * 125;
                    const cy = 90 + Math.sin(angle) * 58;
                    return (
                      <g key={node.id}>
                        <circle cx={cx} cy={cy} r="14" fill="#0d2238" stroke="#38bdf8" strokeWidth="1.5" />
                        <text x={cx} y={cy + 24} fill="#dceaf8" fontSize="8.5" textAnchor="middle">
                          {node.label.slice(0, 18)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="ws-form-card mt-form">
                <p className="eyebrow">Traverse relationships</p>
                <div className="inline-form">
                  <select
                    className="ws-select"
                    value={traverseStartId}
                    onChange={(e) => setTraverseStartId(e.target.value)}
                    aria-label="Start node"
                  >
                    <option value="">Select start node…</option>
                    {nodes.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.label} ({node.id})
                      </option>
                    ))}
                  </select>
                  <select
                    className="ws-select"
                    style={{ maxWidth: 100 }}
                    value={traverseDepth}
                    onChange={(e) => setTraverseDepth(e.target.value)}
                    aria-label="Traversal depth"
                  >
                    <option value="1">Depth 1</option>
                    <option value="2">Depth 2</option>
                    <option value="3">Depth 3</option>
                  </select>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleNeo4jTraverse}
                    disabled={busyAction === "neo4j_traverse"}
                  >
                    Traverse
                  </button>
                </div>
                {traversalResult && (
                  <small className="executed-badge">
                    Found {traversalResult.nodes.length} node{traversalResult.nodes.length === 1 ? "" : "s"} &amp; {traversalResult.edges.length} edge{traversalResult.edges.length === 1 ? "" : "s"}
                  </small>
                )}
              </div>

              <ul className="ws-list mt-form">
                {edges.slice(0, 5).map((edge) => (
                  <li key={edge.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>({edge.fromId}) -[:{edge.relType}]-&gt; ({edge.toId})</b>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </div>

      {/* Registered SQL Accounts (sanitized, no password hashes) */}
      <article className="panel full-span-panel mt-section">
        <div className="panel-heading">
          <div className="icon-tile green">
            <Database size={18} />
          </div>
          <div>
            <h3>Registered SQL Accounts</h3>
            <p>Doctor and Hospital accounts persisted locally with scrypt hashing (password hashes are never exposed).</p>
          </div>
        </div>
        {users.length === 0 ? (
          <div className="empty-state-box">
            <Database size={16} />
            <p>No local SQL accounts registered yet.</p>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Account / Email</th>
                  <th>Portal</th>
                  <th>Specialty / Facility</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td><b>{user.displayName}</b></td>
                    <td>{user.username}</td>
                    <td style={{ textTransform: "capitalize" }}>
                      {user.accountType ||
                        (user.role === "patient"
                          ? "patient"
                          : user.role === "coordinator"
                          ? "hospital"
                          : "doctor")}
                    </td>
                    <td>{user.profile?.specialization || user.profile?.facilityType || "—"}</td>
                    <td>
                      {[user.profile?.city, user.profile?.state].filter(Boolean).join(", ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
}
