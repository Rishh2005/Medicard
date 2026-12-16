import { NextRequest, NextResponse } from "next/server";
import {
  encodeRfc2822Email,
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  workspaceErrorResponse,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

interface GmailMessageDetail {
  id?: string;
  threadId?: string;
  snippet?: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
  };
}

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const queryText = searchParams.get("q")?.trim() || "";
  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.searchParams.set("maxResults", "10");
  if (queryText) listUrl.searchParams.set("q", queryText.slice(0, 120));

  const listRes = await googleFetchJson<{ messages?: Array<{ id?: string; threadId?: string }> }>(
    listUrl.toString(),
    token
  );
  if (!listRes.ok) {
    return workspaceErrorResponse(listRes.status, listRes.message);
  }

  const ids = (listRes.data.messages ?? [])
    .map((m) => m.id)
    .filter((id): id is string => Boolean(id && isValidGoogleId(id)));

  const details = await Promise.all(
    ids.map((id) =>
      googleFetchJson<GmailMessageDetail>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      )
    )
  );

  const messages = details
    .filter((res): res is { ok: true; data: GmailMessageDetail } => res.ok)
    .map((res) => {
      const headers = res.data.payload?.headers ?? [];
      const headerValue = (name: string) =>
        headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || "";
      return {
        id: res.data.id || "",
        threadId: res.data.threadId || "",
        subject: headerValue("Subject") || "(No subject)",
        from: headerValue("From") || "Unknown sender",
        date: headerValue("Date") || "",
        snippet: res.data.snippet || "",
        unread: (res.data.labelIds ?? []).includes("UNREAD"),
      };
    });

  return NextResponse.json({ messages }, { status: 200, headers: { "Cache-Control": "no-store" } });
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
    to?: unknown;
    subject?: unknown;
    body?: unknown;
  };

  const to = typeof input.to === "string" ? input.to.trim() : "";
  const subject = typeof input.subject === "string" ? input.subject.trim() : "";
  const messageBody = typeof input.body === "string" ? input.body.trim() : "";

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !messageBody) {
    return NextResponse.json(
      { error: "invalid_input", detail: "Valid recipient email, subject, and message body are required." },
      { status: 400 }
    );
  }

  const raw = encodeRfc2822Email({ to, subject, body: messageBody });
  const sendRes = await googleFetchJson<{ id?: string; threadId?: string }>(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    token,
    {
      method: "POST",
      body: JSON.stringify({ raw }),
    }
  );

  if (!sendRes.ok) {
    return workspaceErrorResponse(sendRes.status, sendRes.message);
  }

  return NextResponse.json(
    {
      id: sendRes.data.id || "",
      threadId: sendRes.data.threadId || "",
      to,
      subject,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
