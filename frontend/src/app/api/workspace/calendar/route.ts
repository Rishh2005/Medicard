import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  workspaceErrorResponse,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

interface CalendarAttendee {
  email?: string;
  responseStatus?: string;
}

interface CalendarEventItem {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: CalendarAttendee[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const rawMax = Number.parseInt(searchParams.get("maxResults") || "25", 10);
  const maxResults = Number.isFinite(rawMax) ? Math.min(50, Math.max(1, rawMax)) : 25;

  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  url.searchParams.set("timeMin", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", String(maxResults));

  const res = await googleFetchJson<{ items?: CalendarEventItem[] }>(url.toString(), token);
  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  const events = (res.data.items ?? []).map((item) => ({
    id: item.id || "",
    summary: item.summary || "(Untitled event)",
    description: item.description || "",
    location: item.location || "",
    htmlLink: item.htmlLink || "",
    hangoutLink: item.hangoutLink || "",
    start: item.start?.dateTime || item.start?.date || "",
    end: item.end?.dateTime || item.end?.date || "",
    attendees: (item.attendees ?? [])
      .filter((a): a is { email: string; responseStatus?: string } => Boolean(a.email))
      .map((a) => ({
        email: a.email,
        responseStatus: a.responseStatus || "needsAction",
      })),
  }));

  return NextResponse.json({ events }, { status: 200, headers: { "Cache-Control": "no-store" } });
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
    summary?: unknown;
    description?: unknown;
    location?: unknown;
    startIso?: unknown;
    endIso?: unknown;
    createMeetLink?: unknown;
    attendees?: unknown;
  };

  const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 200) : "";
  const startIso = typeof input.startIso === "string" ? input.startIso.trim() : "";
  const endIso = typeof input.endIso === "string" ? input.endIso.trim() : "";

  const parsedStart = new Date(startIso);
  const parsedEnd = new Date(endIso);

  if (!summary || Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime()) || parsedEnd <= parsedStart) {
    return NextResponse.json(
      { error: "invalid_input", detail: "Event title and valid start/end timestamps are required." },
      { status: 400 }
    );
  }

  const eventPayload: Record<string, unknown> = {
    summary,
    description: typeof input.description === "string" ? input.description.trim().slice(0, 2000) : "",
    location: typeof input.location === "string" ? input.location.trim().slice(0, 220) : "",
    start: { dateTime: parsedStart.toISOString() },
    end: { dateTime: parsedEnd.toISOString() },
  };

  if (Array.isArray(input.attendees)) {
    const validEmails = input.attendees
      .filter((e): e is string => typeof e === "string")
      .map((e) => e.trim())
      .filter((e) => EMAIL_RE.test(e))
      .slice(0, 12);
    if (validEmails.length > 0) {
      eventPayload.attendees = validEmails.map((email) => ({ email }));
    }
  }

  const wantsMeet = Boolean(input.createMeetLink);
  if (wantsMeet) {
    eventPayload.conferenceData = {
      createRequest: {
        requestId: crypto.randomUUID(),
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  const endpoint = wantsMeet
    ? "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1"
    : "https://www.googleapis.com/calendar/v3/calendars/primary/events";

  const createRes = await googleFetchJson<CalendarEventItem>(endpoint, token, {
    method: "POST",
    body: JSON.stringify(eventPayload),
  });

  if (!createRes.ok) {
    return workspaceErrorResponse(createRes.status, createRes.message);
  }

  return NextResponse.json(
    {
      event: {
        id: createRes.data.id || "",
        summary: createRes.data.summary || summary,
        htmlLink: createRes.data.htmlLink || "",
        hangoutLink: createRes.data.hangoutLink || "",
        start: createRes.data.start?.dateTime || parsedStart.toISOString(),
        end: createRes.data.end?.dateTime || parsedEnd.toISOString(),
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
    eventId?: unknown;
    summary?: unknown;
    location?: unknown;
    description?: unknown;
    startIso?: unknown;
    endIso?: unknown;
  };

  const eventId = typeof input.eventId === "string" ? input.eventId.trim() : "";
  if (!isValidGoogleId(eventId)) {
    return NextResponse.json({ error: "invalid_input", detail: "Valid eventId is required." }, { status: 400 });
  }

  const patchPayload: Record<string, unknown> = {};
  if (typeof input.summary === "string" && input.summary.trim()) {
    patchPayload.summary = input.summary.trim().slice(0, 200);
  }
  if (typeof input.location === "string") {
    patchPayload.location = input.location.trim().slice(0, 220);
  }
  if (typeof input.description === "string") {
    patchPayload.description = input.description.trim().slice(0, 2000);
  }
  if (typeof input.startIso === "string" && typeof input.endIso === "string") {
    const parsedStart = new Date(input.startIso.trim());
    const parsedEnd = new Date(input.endIso.trim());
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime()) || parsedEnd <= parsedStart) {
      return NextResponse.json(
        { error: "invalid_input", detail: "Valid start and end timestamps are required." },
        { status: 400 }
      );
    }
    patchPayload.start = { dateTime: parsedStart.toISOString() };
    patchPayload.end = { dateTime: parsedEnd.toISOString() };
  }

  if (Object.keys(patchPayload).length === 0) {
    return NextResponse.json({ error: "invalid_input", detail: "No update fields provided." }, { status: 400 });
  }

  const patchRes = await googleFetchJson<CalendarEventItem>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify(patchPayload),
    }
  );

  if (!patchRes.ok) {
    return workspaceErrorResponse(patchRes.status, patchRes.message);
  }

  return NextResponse.json({ event: patchRes.data }, { status: 200, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim() || "";
  if (!isValidGoogleId(eventId)) {
    return NextResponse.json({ error: "invalid_input", detail: "Valid eventId is required." }, { status: 400 });
  }

  const delRes = await googleFetchJson(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    { method: "DELETE" }
  );

  if (!delRes.ok) {
    return workspaceErrorResponse(delRes.status, delRes.message);
  }

  return NextResponse.json(
    { deleted: true, eventId },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
