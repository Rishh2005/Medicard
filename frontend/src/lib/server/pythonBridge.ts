/**
 * Optional bridge from Next.js API routes to the Python chatbot backend
 * (backend/chatbot_server.py). Controlled via PYTHON_BACKEND_URL
 * (defaults to http://127.0.0.1:8090).
 *
 * Verifies the remote /health identity (`service === "medicard-python-chatbot"`)
 * before forwarding so it can never accidentally collide with an unrelated local
 * service. Returns `null` cleanly if the Python server is not running.
 */

const PYTHON_BASE_URL = (process.env.PYTHON_BACKEND_URL || "http://127.0.0.1:8090")
  .trim()
  .replace(/\/+$/, "");

let verifiedUntil = 0;
let downUntil = 0;

export function getPythonBackendUrl(): string {
  return PYTHON_BASE_URL;
}

const LOCAL_PYTHON_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[?::1\]?)(:|\/|$)/i;

async function ensureMediCardPythonReady(): Promise<boolean> {
  if (!PYTHON_BASE_URL) return false;
  if (process.env.VERCEL === "1" && LOCAL_PYTHON_RE.test(PYTHON_BASE_URL)) {
    return false;
  }
  const now = Date.now();
  if (now < verifiedUntil) return true;
  if (now < downUntil) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch(`${PYTHON_BASE_URL}/health`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      downUntil = now + 15000;
      return false;
    }
    const data = (await res.json()) as { service?: string };
    if (data?.service === "medicard-python-chatbot") {
      verifiedUntil = now + 20000;
      return true;
    }
    downUntil = now + 30000;
    return false;
  } catch {
    downUntil = now + 15000;
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function callPythonJson<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<{ status: number; data: T } | null> {
  if (!(await ensureMediCardPythonReady())) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 2800);
  try {
    const res = await fetch(`${PYTHON_BASE_URL}${path}`, {
      method: options.method || "GET",
      headers: {
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await res.text();
    const data = text ? (JSON.parse(text) as T) : ({} as T);
    return { status: res.status, data };
  } catch {
    verifiedUntil = 0;
    downUntil = Date.now() + 15000;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function callPythonFormData<T = Record<string, unknown>>(
  path: string,
  formData: FormData,
  timeoutMs = 12000
): Promise<{ status: number; data: T } | null> {
  if (!(await ensureMediCardPythonReady())) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${PYTHON_BASE_URL}${path}`, {
      method: "POST",
      body: formData,
      signal: controller.signal,
      cache: "no-store",
    });
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } catch {
    verifiedUntil = 0;
    downUntil = Date.now() + 15000;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
