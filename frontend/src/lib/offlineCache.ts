import type { CareWorkflowRecord, WorkspaceLinkRecord } from "./firebase";

const WORKFLOWS_CACHE_KEY = "medicard:offline-workflows:v1";
const LINKS_CACHE_KEY = "medicard:offline-links:v1";
const QUEUE_KEY = "medicard:offline-queue:v1";

export type OfflineQueuedAction =
  | {
      id: string;
      type: "create_workflow";
      ownerId: string;
      createdAt: number;
      payload: {
        title: string;
        priority: "routine" | "urgent" | "immediate";
        route: "routine_review_queue" | "urgent_clinician_review" | "immediate_clinician_review";
        facilityName?: string;
        facilityAddress?: string;
        notes?: string;
      };
    }
  | {
      id: string;
      type: "update_workflow_status";
      ownerId: string;
      createdAt: number;
      workflowId: string;
      nextStatus: "in_progress" | "completed";
    }
  | {
      id: string;
      type: "delete_workflow";
      ownerId: string;
      createdAt: number;
      workflowId: string;
    };

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveOfflineSnapshot(
  uid: string,
  workflows: CareWorkflowRecord[],
  links: WorkspaceLinkRecord[]
): void {
  safeWrite(WORKFLOWS_CACHE_KEY, { uid, items: workflows, updatedAt: Date.now() });
  safeWrite(LINKS_CACHE_KEY, { uid, items: links, updatedAt: Date.now() });
}

export function loadOfflineWorkflows(uid: string): CareWorkflowRecord[] {
  const cached = safeRead<{ uid: string; items: CareWorkflowRecord[] } | null>(
    WORKFLOWS_CACHE_KEY,
    null
  );
  return cached && cached.uid === uid && Array.isArray(cached.items) ? cached.items : [];
}

export function loadOfflineLinks(uid: string): WorkspaceLinkRecord[] {
  const cached = safeRead<{ uid: string; items: WorkspaceLinkRecord[] } | null>(
    LINKS_CACHE_KEY,
    null
  );
  return cached && cached.uid === uid && Array.isArray(cached.items) ? cached.items : [];
}

export function getOfflineQueue(): OfflineQueuedAction[] {
  const items = safeRead<OfflineQueuedAction[]>(QUEUE_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function enqueueOfflineAction(action: OfflineQueuedAction): OfflineQueuedAction[] {
  const next = [...getOfflineQueue(), action];
  safeWrite(QUEUE_KEY, next);
  return next;
}

export function setOfflineQueue(items: OfflineQueuedAction[]): void {
  safeWrite(QUEUE_KEY, items);
}

export function clearOfflineWorkspaceCache(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(WORKFLOWS_CACHE_KEY);
    window.localStorage.removeItem(LINKS_CACHE_KEY);
    window.localStorage.removeItem(QUEUE_KEY);
  } catch {
    // Ignore storage failures
  }
}
