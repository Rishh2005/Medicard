import { NextRequest, NextResponse } from "next/server";
import {
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  workspaceErrorResponse,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

interface TaskListItem {
  id?: string;
  title?: string;
}

interface GoogleTaskItem {
  id?: string;
  title?: string;
  notes?: string;
  status?: "needsAction" | "completed";
  due?: string;
  selfLink?: string;
  webViewLink?: string;
}

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const listsRes = await googleFetchJson<{ items?: TaskListItem[] }>(
    "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=10",
    token
  );
  if (!listsRes.ok) {
    return workspaceErrorResponse(listsRes.status, listsRes.message);
  }

  const taskLists = (listsRes.data.items ?? [])
    .filter((item): item is { id: string; title: string } => Boolean(item.id))
    .map((item) => ({ id: item.id, title: item.title || "Tasks" }));

  const { searchParams } = new URL(request.url);
  const requestedListId = searchParams.get("taskListId")?.trim();
  const activeListId =
    requestedListId && isValidGoogleId(requestedListId) ? requestedListId : taskLists[0]?.id || "@default";

  const tasksRes = await googleFetchJson<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(activeListId)}/tasks?showCompleted=true&showHidden=false&maxResults=25`,
    token
  );
  if (!tasksRes.ok) {
    return workspaceErrorResponse(tasksRes.status, tasksRes.message);
  }

  const tasks = (tasksRes.data.items ?? []).map((t) => ({
    id: t.id || "",
    title: t.title || "(Untitled task)",
    notes: t.notes || "",
    status: t.status === "completed" ? "completed" : "needsAction",
    due: t.due || "",
    webViewLink: t.webViewLink || "https://tasks.google.com/",
  }));

  return NextResponse.json(
    { taskLists, activeListId, tasks },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input", detail: "Invalid JSON payload" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as {
    taskListId?: unknown;
    title?: unknown;
    notes?: unknown;
    dueIso?: unknown;
  };

  const taskListId =
    typeof input.taskListId === "string" && isValidGoogleId(input.taskListId.trim())
      ? input.taskListId.trim()
      : "@default";
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 200) : "";

  if (!title) {
    return NextResponse.json({ error: "invalid_input", detail: "Task title is required." }, { status: 400 });
  }

  const taskPayload: Record<string, unknown> = { title };
  if (typeof input.notes === "string" && input.notes.trim()) {
    taskPayload.notes = input.notes.trim().slice(0, 1000);
  }
  if (typeof input.dueIso === "string" && input.dueIso.trim()) {
    const d = new Date(input.dueIso.trim());
    if (!Number.isNaN(d.getTime())) taskPayload.due = d.toISOString();
  }

  const res = await googleFetchJson<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    token,
    {
      method: "POST",
      body: JSON.stringify(taskPayload),
    }
  );

  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  return NextResponse.json(
    {
      task: {
        id: res.data.id || "",
        title: res.data.title || title,
        notes: res.data.notes || "",
        status: res.data.status || "needsAction",
        due: res.data.due || "",
        webViewLink: res.data.webViewLink || "https://tasks.google.com/",
      },
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input", detail: "Invalid JSON payload" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as {
    taskListId?: unknown;
    taskId?: unknown;
    status?: unknown;
  };

  const taskListId =
    typeof input.taskListId === "string" && isValidGoogleId(input.taskListId.trim())
      ? input.taskListId.trim()
      : "@default";
  const taskId = typeof input.taskId === "string" ? input.taskId.trim() : "";
  const status = input.status === "completed" ? "completed" : "needsAction";

  if (!isValidGoogleId(taskId)) {
    return NextResponse.json({ error: "invalid_input", detail: "Valid taskId is required." }, { status: 400 });
  }

  const res = await googleFetchJson<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );

  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  return NextResponse.json(
    { task: res.data },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const taskListIdRaw = searchParams.get("taskListId")?.trim() || "@default";
  const taskListId = isValidGoogleId(taskListIdRaw) ? taskListIdRaw : "@default";
  const taskId = searchParams.get("taskId")?.trim() || "";

  if (!isValidGoogleId(taskId)) {
    return NextResponse.json({ error: "invalid_input", detail: "Valid taskId is required." }, { status: 400 });
  }

  const res = await googleFetchJson(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    token,
    { method: "DELETE" }
  );

  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  return NextResponse.json(
    { deleted: true, taskId },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
