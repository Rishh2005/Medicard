const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";

export async function healthCheck(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/healthz`, { cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

export type RoutingResult = {
  route: string;
  priority: string;
  reasons: string[];
  diagnosis: null;
  decision_support_only: true;
  requires_clinician_review: true;
  biomechanics?: {
    landmark_count: number;
    normalized_path_length: number;
    interpretation: string;
  };
};

export async function apiRequest<T>(
  path: string,
  token: string,
  body?: unknown,
  method: "GET" | "POST" = "POST"
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store"
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof result.error === "string" ? result.error : `Request failed (${response.status})`);
  }
  return result as T;
}

export type AccountPortalType = "doctor" | "hospital" | "patient";

export interface PatientHealthSurvey {
  ageGroup?: string;
  gender?: string;
  bloodGroup?: string;
  heightCm?: number;
  weightKg?: number;
  allergies?: string;
  conditions?: string[];
  currentMedications?: string;
  smokingStatus?: "never" | "former" | "occasional" | "regular" | "prefer_not";
  exerciseFrequency?: "rarely" | "light" | "moderate" | "active";
  primaryGoal?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  consentGiven?: boolean;
  completedAt?: string;
}

export interface UserProfileFields {
  displayName?: string;
  accountType?: AccountPortalType;
  phone?: string;
  emergencyPhone?: string;
  specialization?: string;
  licenseNumber?: string;
  department?: string;
  facilityName?: string;
  facilityType?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  experienceYears?: number;
  consultationFee?: string;
  bedCount?: number;
  icuBeds?: number;
  departments?: string[];
  languagesSpoken?: string[];
  insuranceAccepted?: string;
  shiftHours?: string;
  website?: string;
  bio?: string;
  preferredLanguage?: string;
  hospitalVerified?: boolean;
  verificationMethod?: string;
  onboardingCompleted?: boolean;
  healthSurvey?: PatientHealthSurvey;
}

export interface AuthAccountSummary {
  username: string;
  displayName: string;
  role: string;
  accountType?: AccountPortalType;
  profile?: UserProfileFields;
  scopes: string[];
}

export interface AuthSessionResponse {
  access_token: string;
  user?: AuthAccountSummary;
}

export async function getAuthStatus(): Promise<{ hasAccounts: boolean; trustedIssuer: string }> {
  try {
    const res = await fetch(`${API_BASE}/auth/status`, { cache: "no-store" });
    if (!res.ok) return { hasAccounts: false, trustedIssuer: "trusted-clinic" };
    return (await res.json()) as { hasAccounts: boolean; trustedIssuer: string };
  } catch {
    return { hasAccounts: false, trustedIssuer: "trusted-clinic" };
  }
}

export async function signInAccount(
  username: string,
  password: string,
  accountType?: AccountPortalType
): Promise<{ accessToken: string; user: AuthAccountSummary }> {
  const response = await fetch(`${API_BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, accountType }),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as Partial<AuthSessionResponse> & {
    error?: string;
  };
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error(typeof result.error === "string" ? result.error : "Sign-in failed");
  }
  return {
    accessToken: result.access_token,
    user: result.user ?? {
      username,
      displayName: username,
      role: "clinician",
      accountType: accountType || "doctor",
      scopes: [],
    },
  };
}

export async function signUpAccount(input: {
  username: string;
  password: string;
  displayName: string;
  role?: "clinician" | "coordinator" | "admin" | "patient";
  accountType: AccountPortalType;
  verificationCode?: string;
  profile?: UserProfileFields;
  healthSurvey?: PatientHealthSurvey;
}): Promise<{ accessToken: string; user: AuthAccountSummary }> {
  const response = await fetch(`${API_BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as Partial<AuthSessionResponse> & {
    error?: string;
  };
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error(typeof result.error === "string" ? result.error : "Sign-up failed");
  }
  return {
    accessToken: result.access_token,
    user: result.user ?? {
      username: input.username,
      displayName: input.displayName || input.username,
      role:
        input.accountType === "patient"
          ? "patient"
          : input.accountType === "hospital"
          ? "coordinator"
          : "clinician",
      accountType: input.accountType,
      profile: input.profile,
      scopes: input.accountType === "patient" ? ["records:read"] : [],
    },
  };
}

export async function requestHospitalVerificationCode(input: {
  email: string;
  registrationNumber: string;
  facilityName: string;
}): Promise<{
  sent: boolean;
  expiresInSeconds: number;
  delivery: "email" | "preview";
  previewCode?: string;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/auth/hospital-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "request_otp", ...input }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    sent?: boolean;
    expiresInSeconds?: number;
    delivery?: "email" | "preview";
    previewCode?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.sent) {
    throw new Error(data.error || "Could not send verification code.");
  }
  return {
    sent: true,
    expiresInSeconds: data.expiresInSeconds || 900,
    delivery: data.delivery === "email" ? "email" : "preview",
    previewCode: data.previewCode,
    message: data.message || "Verification code sent.",
  };
}

export async function checkHospitalVerificationCodeApi(input: {
  email: string;
  registrationNumber: string;
  code: string;
}): Promise<{ valid: boolean; method?: string; error?: string }> {
  const res = await fetch(`${API_BASE}/auth/hospital-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "check_code", ...input }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    valid?: boolean;
    method?: string;
    error?: string;
  };
  return {
    valid: Boolean(res.ok && data.valid),
    method: data.method,
    error: data.error,
  };
}

export interface HospitalInviteSummary {
  id: string;
  label: string;
  createdBy: string;
  used: boolean;
  usedBy?: string;
  expiresAt: string;
  createdAt: string;
}

export async function listHospitalInvitesApi(token: string): Promise<HospitalInviteSummary[]> {
  const res = await fetch(`${API_BASE}/auth/hospital-code`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as { invites?: HospitalInviteSummary[] };
  return data.invites ?? [];
}

export async function createHospitalInviteApi(
  token: string,
  input: { label?: string; ttlHours?: number }
): Promise<{
  invite: { code: string; id: string; label: string; expiresAt: string };
  invites: HospitalInviteSummary[];
}> {
  const res = await fetch(`${API_BASE}/auth/hospital-code`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action: "create_invite", ...input }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    invite?: { code: string; id: string; label: string; expiresAt: string };
    invites?: HospitalInviteSummary[];
    error?: string;
  };
  if (!res.ok || !data.invite) {
    throw new Error(data.error || "Could not create invite code.");
  }
  return { invite: data.invite, invites: data.invites ?? [] };
}

export async function fetchServerProfile(
  token: string
): Promise<AuthAccountSummary | null> {
  if (!token) return null;
  const res = await fetch(`${API_BASE}/profile`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { user?: AuthAccountSummary | null };
  return data.user ?? null;
}

export async function updateServerProfile(
  token: string,
  payload: {
    displayName: string;
    accountType: AccountPortalType;
    profile: UserProfileFields;
  }
): Promise<AuthAccountSummary> {
  const res = await fetch(`${API_BASE}/profile`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { user?: AuthAccountSummary; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || "Could not save profile.");
  }
  return data.user;
}

export async function signInWithCredential(
  credential: unknown
): Promise<{ accessToken: string; user: AuthAccountSummary }> {
  const response = await fetch(`${API_BASE}/auth/credential`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as Partial<AuthSessionResponse> & {
    error?: string;
  };
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error(typeof result.error === "string" ? result.error : "Credential sign-in failed");
  }
  return {
    accessToken: result.access_token,
    user: result.user ?? {
      username: "credential-user",
      displayName: "Verified Credential",
      role: "clinician",
      scopes: [],
    },
  };
}

export async function signIn(username: string, password: string): Promise<string> {
  const { accessToken } = await signInAccount(username, password);
  return accessToken;
}
