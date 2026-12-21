import { NextRequest, NextResponse } from "next/server";
import {
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  readSpreadsheetSummary,
  workspaceErrorResponse,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const spreadsheetId = searchParams.get("spreadsheetId")?.trim() || "";
  const sheetTitle = searchParams.get("sheet")?.trim() || undefined;

  if (spreadsheetId) {
    const summary = await readSpreadsheetSummary(token, spreadsheetId, sheetTitle);
    if (!summary.ok) {
      return workspaceErrorResponse(summary.status, summary.message);
    }
    return NextResponse.json({ spreadsheet: summary.data }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  const listUrl = new URL("https://www.googleapis.com/drive/v3/files");
  listUrl.searchParams.set("q", "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  listUrl.searchParams.set("pageSize", "12");
  listUrl.searchParams.set("orderBy", "modifiedTime desc");
  listUrl.searchParams.set("fields", "files(id,name,modifiedTime,webViewLink)");

  const listRes = await googleFetchJson<{
    files?: Array<{ id?: string; name?: string; modifiedTime?: string; webViewLink?: string }>;
  }>(listUrl.toString(), token);

  if (!listRes.ok) {
    return workspaceErrorResponse(listRes.status, listRes.message);
  }

  return NextResponse.json(
    { files: listRes.data.files ?? [] },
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
    action?: unknown;
    title?: unknown;
    headers?: unknown;
    spreadsheetId?: unknown;
    sheetTitle?: unknown;
    values?: unknown;
  };

  if (input.action === "create") {
    const title = typeof input.title === "string" ? input.title.trim().slice(0, 160) : "";
    if (!title) {
      return NextResponse.json({ error: "invalid_input", detail: "Spreadsheet title is required." }, { status: 400 });
    }

    const createRes = await googleFetchJson<{
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      properties?: { title?: string };
      sheets?: Array<{ properties?: { title?: string } }>;
    }>("https://sheets.googleapis.com/v4/spreadsheets", token, {
      method: "POST",
      body: JSON.stringify({
        properties: { title },
      }),
    });

    if (!createRes.ok) {
      return workspaceErrorResponse(createRes.status, createRes.message);
    }

    const spreadsheetId = createRes.data.spreadsheetId || "";
    const firstTab = createRes.data.sheets?.[0]?.properties?.title;
    const headerRow = Array.isArray(input.headers)
      ? input.headers.filter((v): v is string => typeof v === "string").slice(0, 12)
      : ["Timestamp", "Workflow", "Priority", "Facility", "Notes"];

    if (spreadsheetId && firstTab && headerRow.length > 0) {
      const range = `'${firstTab.replace(/'/g, "''")}'!A1`;
      await googleFetchJson(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW`,
        token,
        {
          method: "POST",
          body: JSON.stringify({ values: [headerRow] }),
        }
      );
    }

    return NextResponse.json(
      {
        spreadsheetId,
        title: createRes.data.properties?.title || title,
        spreadsheetUrl:
          createRes.data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  }

  const spreadsheetId = typeof input.spreadsheetId === "string" ? input.spreadsheetId.trim() : "";
  if (!isValidGoogleId(spreadsheetId)) {
    return NextResponse.json({ error: "invalid_input", detail: "Valid spreadsheetId is required." }, { status: 400 });
  }

  const rowValues = Array.isArray(input.values)
    ? input.values.map((v) => String(v ?? "").slice(0, 300)).slice(0, 20)
    : [];
  if (rowValues.length === 0) {
    return NextResponse.json({ error: "invalid_input", detail: "Row values are required." }, { status: 400 });
  }

  const summary = await readSpreadsheetSummary(
    token,
    spreadsheetId,
    typeof input.sheetTitle === "string" ? input.sheetTitle.trim() : undefined
  );
  if (!summary.ok) {
    return workspaceErrorResponse(summary.status, summary.message);
  }
  const targetTab = summary.data.activeSheet;
  if (!targetTab) {
    return NextResponse.json({ error: "invalid_input", detail: "Spreadsheet has no tabs." }, { status: 400 });
  }

  const range = `'${targetTab.replace(/'/g, "''")}'!A1`;
  const appendRes = await googleFetchJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW`,
    token,
    {
      method: "POST",
      body: JSON.stringify({ values: [rowValues] }),
    }
  );

  if (!appendRes.ok) {
    return workspaceErrorResponse(appendRes.status, appendRes.message);
  }

  return NextResponse.json(
    { appended: true, spreadsheetId, activeSheet: targetTab },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
