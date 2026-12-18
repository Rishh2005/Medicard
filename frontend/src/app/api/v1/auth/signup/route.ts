import { NextRequest, NextResponse } from "next/server";
import { hashPasswordScrypt, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import {
  cassandraWriteEvent,
  countSqlUsers,
  neo4jUpsertRelation,
  redisSet,
  registerSqlUser,
  runSqlTransaction,
} from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

const USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,64}$/;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;

  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const displayName = typeof input.displayName === "string" ? input.displayName.trim().slice(0, 120) : "";
  const requestedRole = typeof input.role === "string" ? input.role.trim().toLowerCase() : "clinician";

  if (!USERNAME_REGEX.test(username)) {
    return NextResponse.json(
      { error: "Username or email must be 3–64 characters using letters, numbers, '.', '_', '@', or '-'." },
      { status: 400 }
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 8 and 128 characters." },
      { status: 400 }
    );
  }

  const config = getConfig();
  const isFirstRun = countSqlUsers() + Object.keys(config.AUTH_USERS).length === 0;
  let role: "admin" | "clinician" | "coordinator" = "clinician";
  if (requestedRole === "coordinator") {
    role = "coordinator";
  } else if (requestedRole === "admin") {
    if (!isFirstRun) {
      return NextResponse.json(
        { error: "Administrator role can only be claimed during initial empty-database setup." },
        { status: 403 }
      );
    }
    role = "admin";
  }

  if (config.AUTH_USERS[username]) {
    return NextResponse.json({ error: "Account username already exists." }, { status: 409 });
  }

  const scopes =
    role === "admin"
      ? ["records:read", "records:read:full", "records:write", "clinical:route", "identity:verify"]
      : ["records:read", "records:write", "clinical:route", "identity:verify"];

  const passwordHash = hashPasswordScrypt(password);

  try {
    const { result: userRow } = runSqlTransaction(
      {
        tableName: "users",
        operation: "SIGNUP_ACCOUNT",
        actor: username,
        entityRef: `user:${username}`,
        amountOrCount: 1,
        payloadSummary: `Registered ${role} account`,
      },
      () =>
        registerSqlUser({
          username,
          displayName: displayName || username,
          role,
          passwordHash,
          scopes,
        })
    );

    redisSet(`session:profile:${userRow.username}`, {
      displayName: userRow.displayName,
      role: userRow.role,
    }, 600);

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "USER_REGISTERED",
      actor: userRow.username,
      payload: { role: userRow.role },
    });

    neo4jUpsertRelation({
      fromId: `clinician:${userRow.username}`,
      fromLabel: userRow.displayName,
      fromType: "Clinician",
      relType: "BELONGS_TO",
      toId: "org:medicard",
      toLabel: "MediCard Network",
      toType: "Facility",
    });

    const accessToken = issueToken(userRow.username, userRow.scopes, config);

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        user: {
          username: userRow.username,
          displayName: userRow.displayName,
          role: userRow.role,
          scopes: userRow.scopes,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 409 }
    );
  }
}
