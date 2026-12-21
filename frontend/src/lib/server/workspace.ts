import { NextRequest, NextResponse } from "next/server";

export function extractGoogleBearer(request: NextRequest): string | null {
  const header = request.headers.get("authorization") || "";
  const spaceIdx = header.indexOf(" ");
  if (spaceIdx === -1) return null;
  const scheme = header.slice(0, spaceIdx);
  const token = header.slice(spaceIdx + 1).trim();
  if (scheme.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

export function isValidGoogleId(id: string): boolean {
  return typeof id === "string" && id.length > 0 && id.length <= 200 && !id.includes("..") && /^[a-zA-Z0-9_@.\-]+$/.test(id);
}

export async function googleFetchJson<T = unknown>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (res.status === 204) {
    return { ok: true, data: {} as T };
  }

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { message: text };
  }

  if (!res.ok) {
    const errObj = parsed as { error?: { message?: string } | string; message?: string };
    const message =
      (typeof errObj?.error === "object" && errObj.error?.message) ||
      (typeof errObj?.error === "string" && errObj.error) ||
      errObj?.message ||
      `Google API error (${res.status})`;
    return { ok: false, status: res.status, message };
  }

  return { ok: true, data: parsed as T };
}

export function workspaceErrorResponse(status: number, message: string): NextResponse {
  const safeDetail = message.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [REDACTED]").slice(0, 320);
  return NextResponse.json(
    {
      error: status === 401 ? "workspace_auth_expired" : "workspace_api_error",
      detail: safeDetail,
    },
    {
      status: status >= 400 && status < 600 ? status : 502,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export function decodeBase64Url(input: string): string {
  try {
    return Buffer.from(input, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

export function encodeRfc2822Email(input: { to: string; subject: string; body: string }): string {
  const cleanTo = input.to.replace(/[\r\n]/g, "").trim();
  const cleanSubject = input.subject.replace(/[\r\n]/g, "").trim().slice(0, 240);
  const cleanBody = input.body.slice(0, 10000);
  const lines = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "",
    cleanBody,
  ];
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}

export async function readSpreadsheetSummary(accessToken: string, spreadsheetId: string, requestedSheet?: string) {
  if (!isValidGoogleId(spreadsheetId)) {
    return { ok: false as const, status: 400, message: "Invalid spreadsheet ID" };
  }
  const metaRes = await googleFetchJson<{
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  if (!metaRes.ok) return metaRes;

  const sheetTitles = (metaRes.data.sheets ?? [])
    .map((sheet) => sheet.properties?.title)
    .filter((title): title is string => Boolean(title));

  if (sheetTitles.length === 0) {
    return {
      ok: true as const,
      data: {
        spreadsheetId,
        title: metaRes.data.properties?.title || "Untitled Spreadsheet",
        spreadsheetUrl: metaRes.data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        sheets: [],
        activeSheet: "",
        values: [] as string[][],
      },
    };
  }

  const activeSheet = requestedSheet && sheetTitles.includes(requestedSheet) ? requestedSheet : sheetTitles[0];
  const escapedTitle = `'${activeSheet.replace(/'/g, "''")}'!A1:Z25`;
  const valuesRes = await googleFetchJson<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(escapedTitle)}`,
    accessToken
  );

  if (!valuesRes.ok) return valuesRes;

  return {
    ok: true as const,
    data: {
      spreadsheetId,
      title: metaRes.data.properties?.title || "Untitled Spreadsheet",
      spreadsheetUrl: metaRes.data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      sheets: sheetTitles,
      activeSheet,
      values: valuesRes.data.values ?? [],
    },
  };
}

export function extractDocText(docJson: {
  documentId?: string;
  title?: string;
  body?: {
    content?: Array<{
      paragraph?: {
        elements?: Array<{ textRun?: { content?: string } }>;
      };
      table?: {
        tableRows?: Array<{
          tableCells?: Array<{
            content?: Array<{
              paragraph?: {
                elements?: Array<{ textRun?: { content?: string } }>;
              };
            }>;
          }>;
        }>;
      };
    }>;
  };
}): string {
  const chunks: string[] = [];
  for (const block of docJson.body?.content ?? []) {
    if (block.paragraph?.elements) {
      for (const el of block.paragraph.elements) {
        if (el.textRun?.content) chunks.push(el.textRun.content);
      }
    }
    if (block.table?.tableRows) {
      for (const row of block.table.tableRows) {
        const rowCells: string[] = [];
        for (const cell of row.tableCells ?? []) {
          const cellText: string[] = [];
          for (const p of cell.content ?? []) {
            for (const el of p.paragraph?.elements ?? []) {
              if (el.textRun?.content) cellText.push(el.textRun.content.trim());
            }
          }
          rowCells.push(cellText.join(" "));
        }
        chunks.push(rowCells.join(" | ") + "\n");
      }
    }
  }
  return chunks.join("").trim();
}
