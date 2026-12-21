import crypto from "node:crypto";
import { ensureDbInitialized, getDatabaseStatusSync } from "./db";
import { resetLegacyStore } from "./store";

export interface SqlUserRow {
  id: string;
  username: string;
  displayName: string;
  role: "admin" | "clinician" | "coordinator";
  passwordHash: string;
  scopes: string[];
  createdAt: string;
}

export interface SqlTransactionRow {
  txId: string;
  idempotencyKey: string;
  tableName: string;
  operation: string;
  actor: string;
  entityRef: string;
  amountOrCount: number;
  status: "committed" | "rolled_back";
  payloadSummary: string;
  createdAt: string;
}

export interface MongoDocumentRow {
  _id: string;
  collection: string;
  title: string;
  tags: string[];
  data: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RedisCacheEntry {
  key: string;
  value: unknown;
  expiresAt: number | null;
  createdAt: string;
}

export interface CassandraEventRow {
  partitionKey: string;
  bucketDay: string;
  eventId: string;
  eventType: string;
  actor: string;
  payload: Record<string, unknown>;
  writtenAt: string;
}

export interface ElasticDocument {
  id: string;
  source: "postgres" | "mongodb" | "cassandra" | "neo4j" | "fhir";
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
}

export interface Neo4jNode {
  id: string;
  label: string;
  nodeType: "Clinician" | "PatientRef" | "Workflow" | "Facility" | "Document" | "Queue";
  properties: Record<string, string>;
}

export interface Neo4jRelationship {
  id: string;
  fromId: string;
  relType: string;
  toId: string;
  createdAt: string;
}

interface PolyglotEngineState {
  postgres: {
    users: Map<string, SqlUserRow>;
    transactions: SqlTransactionRow[];
    idempotencyKeys: Set<string>;
  };
  mongodb: {
    documents: MongoDocumentRow[];
  };
  redis: {
    cache: Map<string, RedisCacheEntry>;
    hits: number;
    misses: number;
  };
  cassandra: {
    partitions: Map<string, CassandraEventRow[]>;
    totalWrites: number;
  };
  elasticsearch: {
    docs: Map<string, ElasticDocument>;
    invertedIndex: Map<string, Set<string>>;
  };
  neo4j: {
    nodes: Map<string, Neo4jNode>;
    edges: Neo4jRelationship[];
  };
}

const globalForPolyglot = globalThis as unknown as { __medicardPolyglot?: PolyglotEngineState };

function createEmptyPolyglotState(): PolyglotEngineState {
  return {
    postgres: {
      users: new Map(),
      transactions: [],
      idempotencyKeys: new Set(),
    },
    mongodb: {
      documents: [],
    },
    redis: {
      cache: new Map(),
      hits: 0,
      misses: 0,
    },
    cassandra: {
      partitions: new Map(),
      totalWrites: 0,
    },
    elasticsearch: {
      docs: new Map(),
      invertedIndex: new Map(),
    },
    neo4j: {
      nodes: new Map(),
      edges: [],
    },
  };
}

export function getPolyglot(): PolyglotEngineState {
  ensureDbInitialized();
  if (!globalForPolyglot.__medicardPolyglot) {
    globalForPolyglot.__medicardPolyglot = createEmptyPolyglotState();
  }
  return globalForPolyglot.__medicardPolyglot;
}

export function resetAllDataStores(includeUsers = false): void {
  const existingUsers = globalForPolyglot.__medicardPolyglot?.postgres.users;
  const fresh = createEmptyPolyglotState();
  if (!includeUsers && existingUsers) {
    fresh.postgres.users = existingUsers;
  }
  globalForPolyglot.__medicardPolyglot = fresh;
  resetLegacyStore();
}

// --- Security helper: Block MongoDB $ operator injection and prototype keys ---
export function sanitizeDocumentObject(input: unknown, depth = 0): Record<string, unknown> {
  if (depth > 6) {
    throw new Error("Document nesting depth exceeds limit.");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Document payload must be a JSON object.");
  }
  const clean: Record<string, unknown> = {};
  for (const [rawKey, val] of Object.entries(input as Record<string, unknown>)) {
    const key = rawKey.trim();
    if (!key || key.startsWith("$") || key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new Error(`Disallowed field key "${rawKey}".`);
    }
    if (Array.isArray(val)) {
      clean[key] = val.slice(0, 50).map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          return sanitizeDocumentObject(item, depth + 1);
        }
        return typeof item === "string" ? item.slice(0, 500) : item;
      });
    } else if (val && typeof val === "object") {
      clean[key] = sanitizeDocumentObject(val, depth + 1);
    } else if (typeof val === "string") {
      clean[key] = val.slice(0, 2000);
    } else if (typeof val === "number" || typeof val === "boolean" || val === null) {
      clean[key] = val;
    }
  }
  return clean;
}

// --- 1. PostgreSQL / SQL ACID Transaction Engine ---
export function runSqlTransaction<T>(
  input: {
    idempotencyKey?: string;
    tableName: string;
    operation: string;
    actor: string;
    entityRef: string;
    amountOrCount?: number;
    payloadSummary: string;
  },
  work: () => T
): { tx: SqlTransactionRow; result: T; deduplicated: boolean } {
  const pg = getPolyglot().postgres;
  const idemKey = (input.idempotencyKey || crypto.randomUUID()).trim().slice(0, 128);
  const existing = pg.transactions.find((t) => t.idempotencyKey === idemKey && t.status === "committed");
  if (existing && input.idempotencyKey) {
    throw new Error(`Idempotency conflict: transaction "${idemKey}" already committed.`);
  }

  try {
    const result = work();
    const tx: SqlTransactionRow = {
      txId: `tx_${crypto.randomUUID().slice(0, 12)}`,
      idempotencyKey: idemKey,
      tableName: input.tableName.slice(0, 64),
      operation: input.operation.slice(0, 64),
      actor: input.actor.slice(0, 128),
      entityRef: input.entityRef.slice(0, 128),
      amountOrCount: Number.isFinite(input.amountOrCount) ? Number(input.amountOrCount) : 1,
      status: "committed",
      payloadSummary: input.payloadSummary.slice(0, 280),
      createdAt: new Date().toISOString(),
    };
    pg.idempotencyKeys.add(idemKey);
    pg.transactions.unshift(tx);
    if (pg.transactions.length > 500) pg.transactions.pop();

    indexInElasticsearch({
      id: `pg:${tx.txId}`,
      source: "postgres",
      title: `SQL ${tx.operation}: ${tx.entityRef}`,
      body: `${tx.tableName} ${tx.payloadSummary} actor=${tx.actor}`,
      tags: ["postgres", "sql", tx.tableName, tx.operation],
    });

    return { tx, result, deduplicated: false };
  } catch (err) {
    const failedTx: SqlTransactionRow = {
      txId: `tx_${crypto.randomUUID().slice(0, 12)}`,
      idempotencyKey: idemKey,
      tableName: input.tableName.slice(0, 64),
      operation: input.operation.slice(0, 64),
      actor: input.actor.slice(0, 128),
      entityRef: input.entityRef.slice(0, 128),
      amountOrCount: 0,
      status: "rolled_back",
      payloadSummary: err instanceof Error ? err.message.slice(0, 240) : "Rolled back",
      createdAt: new Date().toISOString(),
    };
    pg.transactions.unshift(failedTx);
    throw err;
  }
}

export function registerSqlUser(user: Omit<SqlUserRow, "id" | "createdAt">): SqlUserRow {
  const pg = getPolyglot().postgres;
  const normalized = user.username.trim().toLowerCase();
  if (pg.users.has(normalized)) {
    throw new Error("Account username already exists.");
  }
  const row: SqlUserRow = {
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    username: normalized,
    displayName: user.displayName.trim().slice(0, 120) || normalized,
    role: user.role,
    passwordHash: user.passwordHash,
    scopes: user.scopes,
    createdAt: new Date().toISOString(),
  };
  pg.users.set(normalized, row);
  return row;
}

export function findSqlUser(username: string): SqlUserRow | undefined {
  return getPolyglot().postgres.users.get(username.trim().toLowerCase());
}

export function countSqlUsers(): number {
  return getPolyglot().postgres.users.size;
}

// --- 2. MongoDB Flexible Document Store ---
export function insertMongoDocument(input: {
  collection: string;
  title: string;
  tags?: string[];
  data: unknown;
  createdBy: string;
}): MongoDocumentRow {
  const cleanData = sanitizeDocumentObject(input.data);
  const cleanCollection = input.collection.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "clinical_notes";
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error("Document title is required.");
  }
  const cleanTags = (input.tags ?? [])
    .map((t) => t.trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 12);

  const now = new Date().toISOString();
  const docRow: MongoDocumentRow = {
    _id: crypto.randomBytes(12).toString("hex"),
    collection: cleanCollection,
    title: cleanTitle,
    tags: cleanTags,
    data: cleanData,
    createdBy: input.createdBy.slice(0, 128),
    createdAt: now,
    updatedAt: now,
  };

  getPolyglot().mongodb.documents.unshift(docRow);
  indexInElasticsearch({
    id: `mongo:${docRow._id}`,
    source: "mongodb",
    title: docRow.title,
    body: `${docRow.collection} ${JSON.stringify(cleanData)}`,
    tags: ["mongodb", docRow.collection, ...cleanTags],
  });

  return docRow;
}

// --- 3. Redis Speed Cache ---
export function redisSet(key: string, value: unknown, ttlSeconds = 120): RedisCacheEntry {
  const cleanKey = key.trim().slice(0, 160);
  if (!cleanKey) throw new Error("Cache key is required.");
  const entry: RedisCacheEntry = {
    key: cleanKey,
    value,
    expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null,
    createdAt: new Date().toISOString(),
  };
  getPolyglot().redis.cache.set(cleanKey, entry);
  return entry;
}

export function redisGet<T = unknown>(key: string): { hit: boolean; value: T | null } {
  const r = getPolyglot().redis;
  const entry = r.cache.get(key.trim());
  if (!entry) {
    r.misses += 1;
    return { hit: false, value: null };
  }
  if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
    r.cache.delete(key.trim());
    r.misses += 1;
    return { hit: false, value: null };
  }
  r.hits += 1;
  return { hit: true, value: entry.value as T };
}

export function redisInvalidatePrefix(prefix: string): number {
  const cache = getPolyglot().redis.cache;
  let removed = 0;
  for (const k of Array.from(cache.keys())) {
    if (k.startsWith(prefix)) {
      cache.delete(k);
      removed++;
    }
  }
  return removed;
}

// --- 4. Cassandra Heavy-Write Partitioned Log ---
export function cassandraWriteEvent(input: {
  partitionKey: string;
  eventType: string;
  actor: string;
  payload: Record<string, unknown>;
  indexForSearch?: boolean;
}): CassandraEventRow {
  const cass = getPolyglot().cassandra;
  const cleanPartition = input.partitionKey.trim().replace(/[^a-zA-Z0-9_:-]/g, "_").slice(0, 64) || "events";
  const now = new Date();
  const row: CassandraEventRow = {
    partitionKey: cleanPartition,
    bucketDay: now.toISOString().slice(0, 10),
    eventId: crypto.randomUUID(),
    eventType: input.eventType.trim().slice(0, 64),
    actor: input.actor.trim().slice(0, 128),
    payload: sanitizeDocumentObject(input.payload),
    writtenAt: now.toISOString(),
  };

  const list = cass.partitions.get(cleanPartition) ?? [];
  list.unshift(row);
  if (list.length > 500) list.pop();
  cass.partitions.set(cleanPartition, list);
  cass.totalWrites += 1;

  if (input.indexForSearch) {
    indexInElasticsearch({
      id: `cass:${row.eventId}`,
      source: "cassandra",
      title: `${row.eventType} [${row.partitionKey}]`,
      body: JSON.stringify(row.payload),
      tags: ["cassandra", row.partitionKey, row.eventType],
    });
  }

  return row;
}

export function cassandraWriteBatch(
  partitionKey: string,
  events: Array<{ eventType: string; actor: string; payload: Record<string, unknown> }>
): CassandraEventRow[] {
  return events.slice(0, 100).map((ev) =>
    cassandraWriteEvent({
      partitionKey,
      eventType: ev.eventType,
      actor: ev.actor,
      payload: ev.payload,
      indexForSearch: false,
    })
  );
}

// --- 5. Elasticsearch Full-Text & Fuzzy Inverted Index ---
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function indexInElasticsearch(input: Omit<ElasticDocument, "createdAt">): ElasticDocument {
  const es = getPolyglot().elasticsearch;
  const doc: ElasticDocument = {
    ...input,
    title: input.title.slice(0, 200),
    body: input.body.slice(0, 4000),
    tags: input.tags.slice(0, 15),
    createdAt: new Date().toISOString(),
  };
  es.docs.set(doc.id, doc);

  const tokens = tokenize(`${doc.title} ${doc.body} ${doc.tags.join(" ")} ${doc.source}`);
  for (const tok of tokens) {
    let bucket = es.invertedIndex.get(tok);
    if (!bucket) {
      bucket = new Set();
      es.invertedIndex.set(tok, bucket);
    }
    bucket.add(doc.id);
  }

  redisInvalidatePrefix("search:");
  return doc;
}

export function searchElasticsearch(
  queryText: string,
  sourceFilter?: ElasticDocument["source"] | "all"
): { hits: Array<ElasticDocument & { score: number }>; cached: boolean; tookMs: number } {
  const start = performance.now();
  const q = queryText.trim();
  const filter = sourceFilter || "all";
  const cacheKey = `search:${filter}:${q.toLowerCase()}`;
  const cachedHit = redisGet<Array<ElasticDocument & { score: number }>>(cacheKey);
  if (cachedHit.hit && cachedHit.value) {
    return {
      hits: cachedHit.value,
      cached: true,
      tookMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
    };
  }

  const es = getPolyglot().elasticsearch;
  const queryTokens = tokenize(q);
  const scored: Array<ElasticDocument & { score: number }> = [];

  for (const doc of Array.from(es.docs.values())) {
    if (filter !== "all" && doc.source !== filter) continue;
    if (queryTokens.length === 0) {
      scored.push({ ...doc, score: 1 });
      continue;
    }
    const hayTitle = doc.title.toLowerCase();
    const hayBody = doc.body.toLowerCase();
    const hayTags = doc.tags.join(" ").toLowerCase();

    let score = 0;
    for (const qt of queryTokens) {
      if (hayTitle.includes(qt)) score += 4;
      if (hayTags.includes(qt)) score += 3;
      if (hayBody.includes(qt)) score += 1.5;
      // Prefix match fallback
      if (es.invertedIndex.get(qt)?.has(doc.id)) score += 1;
    }
    if (score > 0) {
      scored.push({ ...doc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  const top = scored.slice(0, 40);
  redisSet(cacheKey, top, 45);
  return {
    hits: top,
    cached: false,
    tookMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
  };
}

// --- 6. Neo4j Property Graph Relationship Store ---
export function neo4jUpsertRelation(input: {
  fromId: string;
  fromLabel: string;
  fromType: Neo4jNode["nodeType"];
  relType: string;
  toId: string;
  toLabel: string;
  toType: Neo4jNode["nodeType"];
}): { from: Neo4jNode; to: Neo4jNode; edge: Neo4jRelationship } {
  const g = getPolyglot().neo4j;
  const cleanFromId = input.fromId.trim().slice(0, 128);
  const cleanToId = input.toId.trim().slice(0, 128);
  const cleanRel = input.relType.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 48) || "RELATED_TO";

  if (!cleanFromId || !cleanToId) {
    throw new Error("Both source and target node IDs are required.");
  }

  const fromNode: Neo4jNode = g.nodes.get(cleanFromId) ?? {
    id: cleanFromId,
    label: input.fromLabel.trim().slice(0, 120) || cleanFromId,
    nodeType: input.fromType,
    properties: {},
  };
  g.nodes.set(cleanFromId, fromNode);

  const toNode: Neo4jNode = g.nodes.get(cleanToId) ?? {
    id: cleanToId,
    label: input.toLabel.trim().slice(0, 120) || cleanToId,
    nodeType: input.toType,
    properties: {},
  };
  g.nodes.set(cleanToId, toNode);

  const existingEdge = g.edges.find(
    (e) => e.fromId === cleanFromId && e.toId === cleanToId && e.relType === cleanRel
  );
  const edge: Neo4jRelationship = existingEdge ?? {
    id: `rel_${crypto.randomUUID().slice(0, 10)}`,
    fromId: cleanFromId,
    relType: cleanRel,
    toId: cleanToId,
    createdAt: new Date().toISOString(),
  };
  if (!existingEdge) {
    g.edges.unshift(edge);
    indexInElasticsearch({
      id: `neo4j:${edge.id}`,
      source: "neo4j",
      title: `(${fromNode.label}) -[:${cleanRel}]-> (${toNode.label})`,
      body: `${fromNode.nodeType} ${fromNode.id} ${cleanRel} ${toNode.nodeType} ${toNode.id}`,
      tags: ["neo4j", "graph", cleanRel.toLowerCase(), fromNode.nodeType.toLowerCase(), toNode.nodeType.toLowerCase()],
    });
  }

  return { from: fromNode, to: toNode, edge };
}

export function neo4jTraverse(startNodeId: string, maxDepth = 2) {
  const g = getPolyglot().neo4j;
  const cleanStart = startNodeId.trim();
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: cleanStart, depth: 0 }];
  const nodes: Neo4jNode[] = [];
  const edges: Neo4jRelationship[] = [];

  if (!g.nodes.has(cleanStart)) {
    return { nodes: [], edges: [] };
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    const node = g.nodes.get(current.id);
    if (node) nodes.push(node);

    if (current.depth >= maxDepth) continue;
    for (const edge of g.edges) {
      if (edge.fromId === current.id || edge.toId === current.id) {
        edges.push(edge);
        const nextId = edge.fromId === current.id ? edge.toId : edge.fromId;
        if (!visited.has(nextId)) {
          queue.push({ id: nextId, depth: current.depth + 1 });
        }
      }
    }
  }

  return {
    nodes,
    edges: Array.from(new Map(edges.map((e) => [e.id, e])).values()),
  };
}

export function getPolyglotSnapshot() {
  const state = getPolyglot();
  const cassandraList = Array.from(state.cassandra.partitions.values()).flat();
  const adapterHealth = getDatabaseStatusSync();
  return {
    adapterHealth,
    counts: {
      postgresUsers: state.postgres.users.size,
      postgresTransactions: state.postgres.transactions.length,
      mongoDocuments: state.mongodb.documents.length,
      redisKeys: state.redis.cache.size,
      redisHits: state.redis.hits,
      redisMisses: state.redis.misses,
      cassandraEvents: state.cassandra.totalWrites,
      cassandraPartitions: state.cassandra.partitions.size,
      elasticDocuments: state.elasticsearch.docs.size,
      neo4jNodes: state.neo4j.nodes.size,
      neo4jEdges: state.neo4j.edges.length,
    },
    postgresTransactions: state.postgres.transactions.slice(0, 20),
    mongoDocuments: state.mongodb.documents.slice(0, 20),
    redisKeys: Array.from(state.redis.cache.values()).slice(0, 25),
    cassandraEvents: cassandraList.slice(0, 25),
    neo4jNodes: Array.from(state.neo4j.nodes.values()).slice(0, 30),
    neo4jEdges: state.neo4j.edges.slice(0, 40),
  };
}
