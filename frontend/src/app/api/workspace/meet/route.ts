import { NextRequest, NextResponse } from "next/server";
import { extractGoogleBearer, googleFetchJson, workspaceErrorResponse } from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

interface MeetSpace {
  name?: string;
  meetingUri?: string;
  meetingCode?: string;
  config?: {
    accessType?: string;
  };
}

export async function GET(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const { searchParams } = new URL(request.url);
  const spaceName = searchParams.get("name")?.trim() || "";
  if (!spaceName || !/^spaces\/[a-zA-Z0-9_\-]+$/.test(spaceName)) {
    return NextResponse.json(
      { error: "invalid_input", detail: "Valid Meet space name (spaces/...) is required." },
      { status: 400 }
    );
  }

  const res = await googleFetchJson<MeetSpace>(`https://meet.googleapis.com/v2/${spaceName}`, token);
  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  return NextResponse.json({ space: res.data }, { status: 200, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const token = extractGoogleBearer(request);
  if (!token) {
    return workspaceErrorResponse(401, "Google Workspace authentication required.");
  }

  const res = await googleFetchJson<MeetSpace>("https://meet.googleapis.com/v2/spaces", token, {
    method: "POST",
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    return workspaceErrorResponse(res.status, res.message);
  }

  return NextResponse.json(
    {
      space: {
        name: res.data.name || "",
        meetingUri: res.data.meetingUri || "",
        meetingCode: res.data.meetingCode || "",
      },
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
