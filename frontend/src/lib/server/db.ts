import net from "node:net";

export type DataBackendName =
  | "postgres"
  | "redis"
  | "cassandra"
  | "elasticsearch"
  | "neo4j"
  | "mongodb";

export type AdapterMode = "live" | "mock";

export type AdapterFallbackReason =
  | "none"
  | "env_unset"
  | "invalid_uri"
  | "driver_missing"
  | "unreachable";

export interface BackendHealthStatus {
  name: DataBackendName;
  label: string;
  envVar: string;
  configured: boolean;
  mode: AdapterMode;
  healthy: boolean;
  target: string;
  driverLoaded: boolean;
  reason: AdapterFallbackReason;
  latencyMs: number;
  lastCheckedAt: string;
}

export interface DatabaseHealthReport {
  status: "ok" | "degraded";
  mode: "live" | "mixed" | "mock";
  checkedAt: string;
  connectedCount: number;
  mockedCount: number;
  backends: Record<DataBackendName, BackendHealthStatus>;
}

export interface DatabaseAdapterDescriptor {
  name: DataBackendName;
  label: string;
  envVar: string;
  mode: AdapterMode;
  client: unknown | null;
  status: BackendHealthStatus;
  checkHealth: (force?: boolean) => Promise<BackendHealthStatus>;
}

interface BackendSpec {
  name: DataBackendName;
  label: string;
  envVar: string;
  defaultPort: number;
  allowedProtocols: string[];
}

const BACKEND_SPECS: readonly BackendSpec[] = [
  {
    name: "postgres",
    label: "PostgreSQL / SQL",
    envVar: "POSTGRES_URL",
    defaultPort: 5432,
    allowedProtocols: ["postgres:", "postgresql:"],
  },
  {
    name: "redis",
    label: "Redis Cache",
    envVar: "REDIS_URL",
    defaultPort: 6379,
    allowedProtocols: ["redis:", "rediss:"],
  },
  {
    name: "cassandra",
    label: "Cassandra",
    envVar: "CASSANDRA_CONTACT_POINTS",
    defaultPort: 9042,
    allowedProtocols: [],
  },
  {
    name: "elasticsearch",
    label: "Elasticsearch",
    envVar: "ELASTICSEARCH_URL",
    defaultPort: 9200,
    allowedProtocols: ["http:", "https:"],
  },
  {
    name: "neo4j",
    label: "Neo4j Graph",
    envVar: "NEO4J_URI",
    defaultPort: 7687,
    allowedProtocols: ["neo4j:", "neo4j+s:", "neo4j+ssc:", "bolt:", "bolt+s:", "bolt+ssc:"],
  },
  {
    name: "mongodb",
    label: "MongoDB",
    envVar: "MONGODB_URI",
    defaultPort: 27017,
    allowedProtocols: ["mongodb:", "mongodb+srv:"],
  },
] as const;

const PROBE_TIMEOUT_MS = 1500;
const HEALTH_CACHE_TTL_MS = 15_000;

interface ParsedEndpoint {
  valid: boolean;
  host: string;
  port: number;
  safeTarget: string;
  protocol: string;
}

function getRawEnv(envVar: string): string {
  const val = process.env[envVar];
  return typeof val === "string" ? val.trim() : "";
}

/**
 * Parses a backend connection URI or host list without ever returning
 * embedded credentials, query parameters, or secrets.
 */
function parseBackendEndpoint(spec: BackendSpec, rawValue: string): ParsedEndpoint {
  if (!rawValue) {
    return { valid: false, host: "", port: spec.defaultPort, safeTarget: "in-memory mock", protocol: "" };
  }

  if (spec.name === "cassandra") {
    const first = rawValue
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)[0];
    if (!first) {
      return { valid: false, host: "", port: spec.defaultPort, safeTarget: "invalid", protocol: "" };
    }
    // Accept "host" or "host:port"
    const match = /^(\[[0-9a-fA-F:]+\]|[a-zA-Z0-9._-]+)(?::(\d{1,5}))?$/.exec(first);
    if (!match) {
      return { valid: false, host: "", port: spec.defaultPort, safeTarget: "invalid", protocol: "" };
    }
    const host = match[1].replace(/^\[|\]$/g, "");
    const parsedPort = match[2] ? Number.parseInt(match[2], 10) : spec.defaultPort;
    const port = parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : spec.defaultPort;
    return { valid: true, host, port, safeTarget: `${host}:${port}`, protocol: "cql:" };
  }

  try {
    const parsed = new URL(rawValue);
    if (!spec.allowedProtocols.includes(parsed.protocol)) {
      return { valid: false, host: "", port: spec.defaultPort, safeTarget: "invalid", protocol: "" };
    }
    if (!parsed.hostname) {
      return { valid: false, host: "", port: spec.defaultPort, safeTarget: "invalid", protocol: "" };
    }
    const port = parsed.port ? Number.parseInt(parsed.port, 10) : spec.defaultPort;
    const safePort = Number.isFinite(port) && port >= 1 && port <= 65535 ? port : spec.defaultPort;
    return {
      valid: true,
      host: parsed.hostname,
      port: safePort,
      safeTarget: `${parsed.protocol}//${parsed.hostname}:${safePort}`,
      protocol: parsed.protocol,
    };
  } catch {
    return { valid: false, host: "", port: spec.defaultPort, safeTarget: "invalid", protocol: "" };
  }
}

const ALLOWED_OPTIONAL_DRIVERS = new Set([
  "pg",
  "redis",
  "cassandra-driver",
  "neo4j-driver",
  "mongodb",
]);

/**
 * Runtime-only dynamic import so Next.js/Webpack builds cleanly even when
 * optional database driver packages are not installed in this environment.
 */
async function optionalImport(moduleName: string): Promise<Record<string, unknown> | null> {
  if (!ALLOWED_OPTIONAL_DRIVERS.has(moduleName)) {
    return null;
  }
  try {
    const loader = new Function("m", "return import(m)") as (
      m: string
    ) => Promise<Record<string, unknown>>;
    return await loader(moduleName);
  } catch {
    return null;
  }
}

function tcpProbe(host: string, port: number, timeoutMs = PROBE_TIMEOUT_MS): Promise<{
  ok: boolean;
  latencyMs: number;
}> {
  const start = performance.now();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      const latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)));
      try {
        socket.destroy();
      } catch {
        // Ignore destroy errors
      }
      resolve({ ok, latencyMs });
    };

    const socket = net.createConnection({ host, port });
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function probeElasticsearchHttp(rawUrl: string): Promise<{ ok: boolean; latencyMs: number }> {
  const start = performance.now();
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, latencyMs: 0 };
    }
    const headers: Record<string, string> = {};
    if (parsed.username || parsed.password) {
      const creds = Buffer.from(
        `${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`,
        "utf8"
      ).toString("base64");
      headers.Authorization = `Basic ${creds}`;
      parsed.username = "";
      parsed.password = "";
    }
    const healthUrl = new URL("/_cluster/health", parsed.origin);
    const res = await fetch(healthUrl.toString(), {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: "no-store",
    });
    const latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)));
    return { ok: res.ok, latencyMs };
  } catch {
    const latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)));
    return { ok: false, latencyMs };
  }
}

interface InternalAdapterState {
  spec: BackendSpec;
  client: unknown | null;
  driverLoaded: boolean;
  status: BackendHealthStatus;
  lastProbeAt: number;
}

interface DbRegistry {
  adapters: Record<DataBackendName, InternalAdapterState>;
  initPromise: Promise<DatabaseHealthReport> | null;
  initialized: boolean;
  loggedStartup: boolean;
}

const globalForDb = globalThis as unknown as { __medicardDbRegistry?: DbRegistry };

function createInitialStatus(spec: BackendSpec): BackendHealthStatus {
  const raw = getRawEnv(spec.envVar);
  const parsed = parseBackendEndpoint(spec, raw);
  return {
    name: spec.name,
    label: spec.label,
    envVar: spec.envVar,
    configured: Boolean(raw),
    mode: "mock",
    healthy: true,
    target: parsed.valid ? parsed.safeTarget : "in-memory mock",
    driverLoaded: false,
    reason: raw ? (parsed.valid ? "unreachable" : "invalid_uri") : "env_unset",
    latencyMs: 0,
    lastCheckedAt: new Date().toISOString(),
  };
}

function getRegistry(): DbRegistry {
  if (!globalForDb.__medicardDbRegistry) {
    const adapters = {} as Record<DataBackendName, InternalAdapterState>;
    for (const spec of BACKEND_SPECS) {
      adapters[spec.name] = {
        spec,
        client: null,
        driverLoaded: false,
        status: createInitialStatus(spec),
        lastProbeAt: 0,
      };
    }
    globalForDb.__medicardDbRegistry = {
      adapters,
      initPromise: null,
      initialized: false,
      loggedStartup: false,
    };
  }
  return globalForDb.__medicardDbRegistry;
}

async function probeAdapter(entry: InternalAdapterState, force = false): Promise<BackendHealthStatus> {
  const now = Date.now();
  if (!force && entry.lastProbeAt > 0 && now - entry.lastProbeAt < HEALTH_CACHE_TTL_MS) {
    return entry.status;
  }

  const { spec } = entry;
  const raw = getRawEnv(spec.envVar);
  const checkedAt = new Date().toISOString();

  if (!raw) {
    entry.client = null;
    entry.driverLoaded = false;
    entry.lastProbeAt = now;
    entry.status = {
      name: spec.name,
      label: spec.label,
      envVar: spec.envVar,
      configured: false,
      mode: "mock",
      healthy: true,
      target: "in-memory mock",
      driverLoaded: false,
      reason: "env_unset",
      latencyMs: 0,
      lastCheckedAt: checkedAt,
    };
    return entry.status;
  }

  const endpoint = parseBackendEndpoint(spec, raw);
  if (!endpoint.valid) {
    entry.client = null;
    entry.driverLoaded = false;
    entry.lastProbeAt = now;
    entry.status = {
      name: spec.name,
      label: spec.label,
      envVar: spec.envVar,
      configured: true,
      mode: "mock",
      healthy: true,
      target: "in-memory mock",
      driverLoaded: false,
      reason: "invalid_uri",
      latencyMs: 0,
      lastCheckedAt: checkedAt,
    };
    return entry.status;
  }

  // Attempt real client health check when optional driver is available,
  // with safe TCP/HTTP reachability probe fallback and automatic mock degradation.
  if (spec.name === "elasticsearch") {
    const httpResult = await probeElasticsearchHttp(raw);
    entry.driverLoaded = true; // Uses built-in fetch HTTP client
    entry.client = httpResult.ok ? { baseUrl: endpoint.safeTarget } : null;
    entry.lastProbeAt = now;
    entry.status = {
      name: spec.name,
      label: spec.label,
      envVar: spec.envVar,
      configured: true,
      mode: httpResult.ok ? "live" : "mock",
      healthy: true,
      target: httpResult.ok ? endpoint.safeTarget : `${endpoint.safeTarget} (mock fallback)`,
      driverLoaded: true,
      reason: httpResult.ok ? "none" : "unreachable",
      latencyMs: httpResult.latencyMs,
      lastCheckedAt: checkedAt,
    };
    return entry.status;
  }

  const start = performance.now();
  let driverLoaded = entry.driverLoaded;
  let liveConnected = false;

  if (spec.name === "postgres") {
    const pgMod = await optionalImport("pg");
    if (pgMod && typeof pgMod.Pool === "function") {
      driverLoaded = true;
      try {
        const PoolCtor = pgMod.Pool as new (opts: Record<string, unknown>) => {
          query: (sql: string) => Promise<unknown>;
          end: () => Promise<void>;
        };
        const pool =
          (entry.client as { query: (sql: string) => Promise<unknown>; end: () => Promise<void> } | null) ??
          new PoolCtor({ connectionString: raw, connectionTimeoutMillis: PROBE_TIMEOUT_MS });
        await pool.query("SELECT 1");
        entry.client = pool;
        liveConnected = true;
      } catch {
        entry.client = null;
      }
    }
  } else if (spec.name === "redis") {
    const redisMod = await optionalImport("redis");
    if (redisMod && typeof redisMod.createClient === "function") {
      driverLoaded = true;
      try {
        const createClient = redisMod.createClient as (opts: Record<string, unknown>) => {
          isOpen?: boolean;
          connect: () => Promise<void>;
          ping: () => Promise<string>;
          on: (event: string, listener: () => void) => void;
        };
        const client =
          (entry.client as {
            isOpen?: boolean;
            connect: () => Promise<void>;
            ping: () => Promise<string>;
          } | null) ?? createClient({ url: raw, socket: { connectTimeout: PROBE_TIMEOUT_MS } });
        if (!client.isOpen) {
          if ("on" in client && typeof client.on === "function") {
            client.on("error", () => {});
          }
          await client.connect();
        }
        await client.ping();
        entry.client = client;
        liveConnected = true;
      } catch {
        entry.client = null;
      }
    }
  } else if (spec.name === "cassandra") {
    const cassMod = await optionalImport("cassandra-driver");
    if (cassMod && typeof cassMod.Client === "function") {
      driverLoaded = true;
      try {
        const ClientCtor = cassMod.Client as new (opts: Record<string, unknown>) => {
          connect: () => Promise<void>;
          execute: (query: string) => Promise<unknown>;
        };
        const contactPoints = raw
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        const client =
          (entry.client as {
            connect: () => Promise<void>;
            execute: (query: string) => Promise<unknown>;
          } | null) ??
          new ClientCtor({
            contactPoints,
            localDataCenter: process.env.CASSANDRA_LOCAL_DC || "datacenter1",
            socketOptions: { connectTimeout: PROBE_TIMEOUT_MS },
          });
        await client.connect();
        await client.execute("SELECT now() FROM system.local");
        entry.client = client;
        liveConnected = true;
      } catch {
        entry.client = null;
      }
    }
  } else if (spec.name === "neo4j") {
    const neoMod = await optionalImport("neo4j-driver");
    if (neoMod && typeof neoMod.driver === "function" && neoMod.auth) {
      driverLoaded = true;
      try {
        const neoAuth = neoMod.auth as { basic: (u: string, p: string) => unknown };
        const driverFn = neoMod.driver as (uri: string, authToken?: unknown) => {
          verifyConnectivity: () => Promise<void>;
        };
        const parsed = new URL(raw);
        const authUser = parsed.username || process.env.NEO4J_USER || "neo4j";
        const authPass = parsed.password || process.env.NEO4J_PASSWORD || "";
        const driver =
          (entry.client as { verifyConnectivity: () => Promise<void> } | null) ??
          driverFn(raw, authPass ? neoAuth.basic(authUser, authPass) : undefined);
        await driver.verifyConnectivity();
        entry.client = driver;
        liveConnected = true;
      } catch {
        entry.client = null;
      }
    }
  } else if (spec.name === "mongodb") {
    const mongoMod = await optionalImport("mongodb");
    if (mongoMod && typeof mongoMod.MongoClient === "function") {
      driverLoaded = true;
      try {
        const MongoCtor = mongoMod.MongoClient as new (uri: string, opts: Record<string, unknown>) => {
          connect: () => Promise<void>;
          db: () => { command: (cmd: Record<string, unknown>) => Promise<unknown> };
        };
        const client =
          (entry.client as {
            connect: () => Promise<void>;
            db: () => { command: (cmd: Record<string, unknown>) => Promise<unknown> };
          } | null) ?? new MongoCtor(raw, { serverSelectionTimeoutMS: PROBE_TIMEOUT_MS });
        await client.connect();
        await client.db().command({ ping: 1 });
        entry.client = client;
        liveConnected = true;
      } catch {
        entry.client = null;
      }
    }
  }

  // If the optional driver package isn't installed yet, still perform a bounded TCP probe
  // so logs accurately distinguish unreachable hosts from missing client packages.
  let reason: AdapterFallbackReason = "none";
  let latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)));

  if (!liveConnected) {
    if (!driverLoaded) {
      const tcp = await tcpProbe(endpoint.host, endpoint.port);
      latencyMs = tcp.latencyMs;
      reason = tcp.ok ? "driver_missing" : "unreachable";
    } else {
      reason = "unreachable";
    }
  }

  entry.driverLoaded = driverLoaded;
  entry.lastProbeAt = now;
  entry.status = {
    name: spec.name,
    label: spec.label,
    envVar: spec.envVar,
    configured: true,
    mode: liveConnected ? "live" : "mock",
    healthy: true,
    target: liveConnected ? endpoint.safeTarget : `${endpoint.safeTarget} (mock fallback)`,
    driverLoaded,
    reason,
    latencyMs,
    lastCheckedAt: checkedAt,
  };
  return entry.status;
}

function buildReport(registry: DbRegistry): DatabaseHealthReport {
  const backends = {} as Record<DataBackendName, BackendHealthStatus>;
  let connectedCount = 0;
  let mockedCount = 0;

  for (const spec of BACKEND_SPECS) {
    const status = registry.adapters[spec.name].status;
    backends[spec.name] = status;
    if (status.mode === "live") {
      connectedCount += 1;
    } else {
      mockedCount += 1;
    }
  }

  const mode: DatabaseHealthReport["mode"] =
    connectedCount === 0
      ? "mock"
      : mockedCount === 0
      ? "live"
      : "mixed";

  return {
    status: "ok",
    mode,
    checkedAt: new Date().toISOString(),
    connectedCount,
    mockedCount,
    backends,
  };
}

function logStartupSummary(report: DatabaseHealthReport): void {
  const connected = Object.values(report.backends)
    .filter((b) => b.mode === "live")
    .map((b) => `${b.name}(${b.envVar})`);
  const mocked = Object.values(report.backends)
    .filter((b) => b.mode === "mock")
    .map((b) => `${b.name}:${b.reason}`);

  console.info(
    `[MediCard DB] Ready (mode=${report.mode}) | connected=[${connected.join(", ") || "none"}] | mocked=[${mocked.join(", ")}]`
  );
}

/**
 * Idempotent non-blocking initializer. Safely probes all configured backends
 * in parallel and automatically uses in-memory mocks for any missing or
 * unreachable backend without ever throwing or blocking boot.
 */
export function initDatabaseAdapters(): Promise<DatabaseHealthReport> {
  const registry = getRegistry();
  if (registry.initPromise) {
    return registry.initPromise;
  }

  registry.initPromise = (async () => {
    try {
      await Promise.all(
        BACKEND_SPECS.map((spec) => probeAdapter(registry.adapters[spec.name], false))
      );
    } catch {
      // Never allow backend initialization failures to crash app boot
    }
    registry.initialized = true;
    const report = buildReport(registry);
    if (!registry.loggedStartup) {
      registry.loggedStartup = true;
      logStartupSummary(report);
    }
    return report;
  })();

  return registry.initPromise;
}

/**
 * Safe synchronous trigger used by request handlers and stores to guarantee
 * startup initialization and logging happen once without blocking.
 */
export function ensureDbInitialized(): void {
  const registry = getRegistry();
  if (!registry.initPromise) {
    void initDatabaseAdapters();
  }
}

/**
 * Returns sanitized backend health checks (no URIs, passwords, or secrets).
 */
export async function getDatabaseHealth(force = false): Promise<DatabaseHealthReport> {
  const registry = getRegistry();
  if (!registry.initialized && !force) {
    return initDatabaseAdapters();
  }
  await Promise.all(
    BACKEND_SPECS.map((spec) => probeAdapter(registry.adapters[spec.name], force))
  );
  return buildReport(registry);
}

/**
 * Synchronous snapshot of the latest adapter statuses for fast responses.
 */
export function getDatabaseStatusSync(): DatabaseHealthReport {
  const registry = getRegistry();
  ensureDbInitialized();
  return buildReport(registry);
}

/**
 * Returns a unified adapter descriptor for any supported backend.
 */
export function getDatabaseAdapter(name: DataBackendName): DatabaseAdapterDescriptor {
  const registry = getRegistry();
  ensureDbInitialized();
  const entry = registry.adapters[name];
  return {
    name: entry.spec.name,
    label: entry.spec.label,
    envVar: entry.spec.envVar,
    mode: entry.status.mode,
    client: entry.client,
    status: entry.status,
    checkHealth: (force = false) => probeAdapter(entry, force),
  };
}

/**
 * Non-secret backend configuration summary for diagnostics and logging.
 */
export function getSanitizedBackendConfigs(): Array<{
  name: DataBackendName;
  envVar: string;
  configured: boolean;
  target: string;
}> {
  return BACKEND_SPECS.map((spec) => {
    const raw = getRawEnv(spec.envVar);
    const parsed = parseBackendEndpoint(spec, raw);
    return {
      name: spec.name,
      envVar: spec.envVar,
      configured: Boolean(raw),
      target: parsed.valid ? parsed.safeTarget : "in-memory mock",
    };
  });
}
