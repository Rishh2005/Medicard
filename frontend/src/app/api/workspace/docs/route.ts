import { NextRequest, NextResponse } from "next/server";
import {
  extractDocText,
  extractGoogleBearer,
  googleFetchJson,
  isValidGoogleId,
  workspaceErrorResponse,
} from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("documentId")?.trim() || "";

  if (documentId) {
    if (!isValidGoogleId(documentId)) {
      return NextResponse.json({ error: "invalid_input", detail: "Invalid documentId" }, { status: 400 });
    }
    const docRes = await googleFetchJson<{
      documentId?: string;
      title?: string;
      body?: Parameters<typeof extractDocText>[0]["body"];
    }>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`, token);

    if (!docRes.ok) {
      return workspaceErrorResponse(docRes.status, docRes.message);
    }

    return NextResponse.json(
      {
        document: {
          documentId: docRes.data.documentId || documentId,
          title: docRes.data.title || "Untitled Document",
          text: extractDocText(docRes.data),
          webViewLink: `https://docs.google.com/document/d/${documentId}/edit`,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const listUrl = new URL("https://www.googleapis.com/drive/v3/files");
  listUrl.searchParams.set("q", "mimeType='application/vnd.google-apps.document' and trashed=false");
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
    content?: unknown;
    documentId?: unknown;
  };

  if (input.action === "create") {
    const title = typeof input.title === "string" ? input.title.trim().slice(0, 160) : "";
    const content = typeof input.content === "string" ? input.content.trim().slice(0, 8000) : "";
    if (!title) {
      return NextResponse.json({ error: "invalid_input", detail: "Document title is required." }, { status: 400 });
    }

    const createRes = await googleFetchJson<{ documentId?: string; title?: string }>(
      "https://docs.googleapis.com/v1/documents",
      token,
      {
        method: "POST",
        body: JSON.stringify({ title }),
      }
    );
    if (!createRes.ok) {
      return workspaceErrorResponse(createRes.status, createRes.message);
    }

    const docId = createRes.data.documentId || "";
    if (docId && content) {
      await googleFetchJson(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}:batchUpdate`, token, {
        method: "POST",
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: content,
              },
            },
          ],
        }),
      });
    }

    return NextResponse.json(
      {
        documentId: docId,
        title: createRes.data.title || title,
        webViewLink: `https://docs.google.com/document/d/${docId}/edit`,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  }

  const documentId = typeof input.documentId === "string" ? input.documentId.trim() : "";
  const content = typeof input.content === "string" ? input.content.trim().slice(0, 8000) : "";
  if (!isValidGoogleId(documentId) || !content) {
    return NextResponse.json(
      { error: "invalid_input", detail: "Valid documentId and content are required." },
      { status: 400 }
    );
  }

  const updateRes = await googleFetchJson(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              endOfSegmentLocation: { segmentId: "" },
              text: `\n${content}`,
            },
          },
        ],
      }),
    }
  );

  if (!updateRes.ok) {
    return workspaceErrorResponse(updateRes.status, updateRes.message);
  }

  return NextResponse.json(
    { updated: true, documentId },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
