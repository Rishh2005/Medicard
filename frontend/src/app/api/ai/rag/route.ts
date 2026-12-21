import { NextRequest, NextResponse } from "next/server";
import {
  addRagDocument,
  deleteRagDocument,
  listRagDocuments,
  RagDocument,
  retrieveRagDocs,
} from "@/lib/server/aiPipeline";
import { verifyBearerScope } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  const query = request.nextUrl.searchParams.get("q")?.trim() || "";
  return NextResponse.json(
    {
      documents: listRagDocuments(),
      searchHits: query ? retrieveRagDocs(query, 5) : [],
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;

  try {
    const tags = Array.isArray(input.tags)
      ? input.tags.filter((t): t is string => typeof t === "string")
      : typeof input.tags === "string"
      ? input.tags.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const allowedCats = new Set<RagDocument["category"]>(["policy", "sop", "billing", "security", "custom"]);
    const category = allowedCats.has(input.category as RagDocument["category"])
      ? (input.category as RagDocument["category"])
      : "custom";

    const doc = addRagDocument({
      title: typeof input.title === "string" ? input.title : "",
      content: typeof input.content === "string" ? input.content : "",
      category,
      tags,
      actor: auth.user,
    });

    return NextResponse.json(
      { document: doc, documents: listRagDocuments() },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add document" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  const docId = request.nextUrl.searchParams.get("id")?.trim() || "";
  if (!docId) {
    return NextResponse.json({ error: "Document id is required" }, { status: 400 });
  }

  const removed = deleteRagDocument(docId, auth.user);
  if (!removed) {
    return NextResponse.json(
      { error: "Built-in policy documents cannot be deleted, or document not found." },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { removed: true, documents: listRagDocuments() },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
