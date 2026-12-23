"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../../../firebase-applet-config.json";
import type { PatientHealthSurvey } from "./api";

export const WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://mail.google.com/",
  "https://www.googleapis.com/auth/gmail.addons.current.action.compose",
  "https://www.googleapis.com/auth/gmail.addons.current.message.action",
  "https://www.googleapis.com/auth/gmail.addons.current.message.metadata",
  "https://www.googleapis.com/auth/gmail.addons.current.message.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.insert",
  "https://www.googleapis.com/auth/gmail.labels",
  "https://www.googleapis.com/auth/gmail.metadata",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.settings.basic",
  "https://www.googleapis.com/auth/gmail.settings.sharing",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.acls",
  "https://www.googleapis.com/auth/calendar.acls.readonly",
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.calendarlist",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.calendars",
  "https://www.googleapis.com/auth/calendar.calendars.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.events.freebusy",
  "https://www.googleapis.com/auth/calendar.events.owned",
  "https://www.googleapis.com/auth/calendar.events.owned.readonly",
  "https://www.googleapis.com/auth/calendar.events.public.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.settings.readonly",
  "https://www.googleapis.com/auth/tasks",
  "https://www.googleapis.com/auth/tasks.readonly",
  "https://www.googleapis.com/auth/meetings.space.created",
  "https://www.googleapis.com/auth/meetings.space.readonly",
  "https://www.googleapis.com/auth/meetings.space.settings",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/documents.readonly",
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  include_granted_scopes: "true",
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;
let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (typeof window === "undefined" || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let isEmailAuthActive = false;

export function initAuth(
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (isEmailAuthActive || user.providerData.some((p) => p.providerId === "password")) {
        if (onAuthSuccess) onAuthSuccess(user, null);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      isEmailAuthActive = false;
      if (onAuthFailure) onAuthFailure();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string; idToken: string } | null> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Failed to obtain Google Workspace access token from Firebase Auth.");
    }
    cachedAccessToken = credential.accessToken;
    const idToken = await result.user.getIdToken();
    return { user: result.user, accessToken: cachedAccessToken, idToken };
  } finally {
    isSigningIn = false;
  }
}

export async function emailSignIn(
  email: string,
  password: string
): Promise<{ user: User; idToken: string }> {
  try {
    isSigningIn = true;
    isEmailAuthActive = true;
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    cachedAccessToken = null;
    const idToken = await result.user.getIdToken();
    return { user: result.user, idToken };
  } finally {
    isSigningIn = false;
  }
}

export async function emailSignUp(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: User; idToken: string; verificationSent: boolean }> {
  try {
    isSigningIn = true;
    isEmailAuthActive = true;
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(result.user, { displayName: displayName.trim().slice(0, 120) });
    }
    let verificationSent = false;
    try {
      await sendEmailVerification(result.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    cachedAccessToken = null;
    const idToken = await result.user.getIdToken(true);
    return { user: result.user, idToken, verificationSent };
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function logout(): Promise<void> {
  const uid = auth.currentUser?.uid;
  await auth.signOut();
  cachedAccessToken = null;
  if (uid) {
    syncedProfileKeys.delete(uid);
  }
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export interface CareWorkflowRecord {
  id: string;
  ownerId: string;
  title: string;
  priority: "routine" | "urgent" | "immediate";
  route: "routine_review_queue" | "urgent_clinician_review" | "immediate_clinician_review";
  status: "open" | "in_progress" | "completed";
  facilityName?: string;
  facilityAddress?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceLinkRecord {
  id: string;
  ownerId: string;
  kind: "doc" | "sheet" | "calendar" | "meet" | "task" | "gmail";
  title: string;
  externalId: string;
  externalUrl: string;
  workflowId?: string;
  createdAt?: unknown;
}

export interface UserProfileData {
  ownerId: string;
  displayName: string;
  role: "clinician" | "doctor" | "hospital" | "patient";
  accountType?: "doctor" | "hospital" | "patient";
  department?: string;
  phone?: string;
  emergencyPhone?: string;
  specialization?: string;
  licenseNumber?: string;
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
  onboardingCompleted?: boolean;
  healthSurvey?: PatientHealthSurvey;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const pendingProfileSync = new Map<string, Promise<void>>();
const syncedProfileKeys = new Map<string, string>();

export async function ensureUserProfile(
  user: User,
  accountType?: "doctor" | "hospital" | "patient"
): Promise<void> {
  if (!VALID_ID_REGEX.test(user.uid)) return;
  const displayName =
    (user.displayName || user.email || "MediCard User").trim().slice(0, 120) ||
    "MediCard User";
  const cacheKey = `${user.uid}:${displayName}:${accountType || ""}`;
  if (syncedProfileKeys.get(user.uid) === cacheKey) return;

  const existingPromise = pendingProfileSync.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncTask = (async () => {
    const profilePath = `users/${user.uid}`;
    const ref = doc(db, "users", user.uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const resolvedType = accountType || "patient";
        await setDoc(ref, {
          ownerId: user.uid,
          displayName,
          role: resolvedType === "patient" ? "patient" : "clinician",
          accountType: resolvedType,
          onboardingCompleted: resolvedType !== "patient",
          country: "India",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        const patch: Record<string, unknown> = {};
        if (data?.ownerId === user.uid && !data?.displayName) {
          patch.displayName = displayName;
        }
        if (data?.ownerId === user.uid && !data?.accountType) {
          if (data?.role === "patient") {
            patch.accountType = "patient";
          } else if (data?.role === "hospital") {
            patch.accountType = "hospital";
          } else if (accountType) {
            patch.accountType = accountType;
          }
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = serverTimestamp();
          await setDoc(ref, patch, { merge: true });
        }
      }
      syncedProfileKeys.set(user.uid, cacheKey);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    } finally {
      pendingProfileSync.delete(user.uid);
    }
  })();

  pendingProfileSync.set(user.uid, syncTask);
  return syncTask;
}

export async function getUserProfile(uid: string): Promise<UserProfileData | null> {
  if (!VALID_ID_REGEX.test(uid)) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileData;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  patch: Omit<UserProfileData, "ownerId" | "role" | "createdAt" | "updatedAt">
): Promise<void> {
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error("Invalid user identifier.");
  }
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const cleanPayload: Record<string, unknown> = {
    displayName: (patch.displayName || "MediCard User").trim().slice(0, 120),
    accountType:
      patch.accountType === "hospital"
        ? "hospital"
        : patch.accountType === "doctor"
        ? "doctor"
        : "patient",
    updatedAt: serverTimestamp(),
  };

  const stringFields: Array<[keyof typeof patch, number]> = [
    ["department", 120],
    ["phone", 40],
    ["emergencyPhone", 40],
    ["specialization", 120],
    ["licenseNumber", 80],
    ["facilityName", 160],
    ["facilityType", 100],
    ["address", 240],
    ["city", 100],
    ["state", 100],
    ["postalCode", 24],
    ["country", 80],
    ["consultationFee", 40],
    ["insuranceAccepted", 240],
    ["shiftHours", 120],
    ["bio", 600],
    ["preferredLanguage", 12],
  ];
  for (const [key, maxLen] of stringFields) {
    const v = patch[key];
    if (typeof v === "string") {
      cleanPayload[key] = v.trim().slice(0, maxLen);
    }
  }
  if (typeof patch.website === "string") {
    const trimmed = patch.website.trim().slice(0, 240);
    cleanPayload.website = trimmed.startsWith("https://") ? trimmed : "";
  }
  if (typeof patch.experienceYears === "number" && Number.isFinite(patch.experienceYears)) {
    cleanPayload.experienceYears = Math.max(0, Math.min(80, Math.round(patch.experienceYears)));
  }
  if (typeof patch.bedCount === "number" && Number.isFinite(patch.bedCount)) {
    cleanPayload.bedCount = Math.max(0, Math.min(50000, Math.round(patch.bedCount)));
  }
  if (typeof patch.icuBeds === "number" && Number.isFinite(patch.icuBeds)) {
    cleanPayload.icuBeds = Math.max(0, Math.min(10000, Math.round(patch.icuBeds)));
  }
  if (Array.isArray(patch.departments)) {
    cleanPayload.departments = patch.departments.map((d) => d.trim().slice(0, 60)).filter(Boolean).slice(0, 25);
  }
  if (Array.isArray(patch.languagesSpoken)) {
    cleanPayload.languagesSpoken = patch.languagesSpoken.map((l) => l.trim().slice(0, 40)).filter(Boolean).slice(0, 30);
  }
  if (typeof patch.onboardingCompleted === "boolean") {
    cleanPayload.onboardingCompleted = patch.onboardingCompleted;
  }
  if (patch.healthSurvey && typeof patch.healthSurvey === "object") {
    const s = patch.healthSurvey;
    const cleanSurvey: Record<string, unknown> = {};
    if (typeof s.ageGroup === "string") cleanSurvey.ageGroup = s.ageGroup.trim().slice(0, 32);
    if (typeof s.gender === "string") cleanSurvey.gender = s.gender.trim().slice(0, 40);
    if (typeof s.bloodGroup === "string") cleanSurvey.bloodGroup = s.bloodGroup.trim().slice(0, 16);
    if (typeof s.heightCm === "number" && Number.isFinite(s.heightCm)) cleanSurvey.heightCm = Math.round(s.heightCm);
    if (typeof s.weightKg === "number" && Number.isFinite(s.weightKg)) cleanSurvey.weightKg = Math.round(s.weightKg);
    if (typeof s.allergies === "string") cleanSurvey.allergies = s.allergies.trim().slice(0, 300);
    if (Array.isArray(s.conditions)) cleanSurvey.conditions = s.conditions.map((c) => c.trim().slice(0, 60)).filter(Boolean).slice(0, 15);
    if (typeof s.currentMedications === "string") cleanSurvey.currentMedications = s.currentMedications.trim().slice(0, 300);
    if (typeof s.smokingStatus === "string") cleanSurvey.smokingStatus = s.smokingStatus.slice(0, 20);
    if (typeof s.exerciseFrequency === "string") cleanSurvey.exerciseFrequency = s.exerciseFrequency.slice(0, 20);
    if (typeof s.primaryGoal === "string") cleanSurvey.primaryGoal = s.primaryGoal.trim().slice(0, 100);
    if (typeof s.emergencyContactName === "string") cleanSurvey.emergencyContactName = s.emergencyContactName.trim().slice(0, 120);
    if (typeof s.emergencyContactPhone === "string") cleanSurvey.emergencyContactPhone = s.emergencyContactPhone.trim().slice(0, 40);
    if (typeof s.consentGiven === "boolean") cleanSurvey.consentGiven = s.consentGiven;
    if (typeof s.completedAt === "string") cleanSurvey.completedAt = s.completedAt.slice(0, 40);
    cleanPayload.healthSurvey = cleanSurvey;
  }

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const resolvedType =
        patch.accountType === "hospital"
          ? "hospital"
          : patch.accountType === "doctor"
          ? "doctor"
          : "patient";
      await setDoc(ref, {
        ownerId: uid,
        role: resolvedType === "patient" ? "patient" : "clinician",
        ...cleanPayload,
        accountType: resolvedType,
        createdAt: serverTimestamp(),
      });
    } else {
      // Do not overwrite immutable role/accountType on update
      const updatePayload = { ...cleanPayload };
      delete updatePayload.accountType;
      await setDoc(ref, updatePayload, { merge: true });
    }
    syncedProfileKeys.delete(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCareWorkflows(ownerId: string): Promise<CareWorkflowRecord[]> {
  if (!VALID_ID_REGEX.test(ownerId)) return [];
  const path = "careWorkflows";
  try {
    const q = query(collection(db, path), where("ownerId", "==", ownerId), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((item) => ({
      id: item.id,
      ...(item.data() as Omit<CareWorkflowRecord, "id">),
    }));
    return items.sort((a, b) => {
      const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCareWorkflow(input: {
  ownerId: string;
  title: string;
  priority: "routine" | "urgent" | "immediate";
  route: "routine_review_queue" | "urgent_clinician_review" | "immediate_clinician_review";
  facilityName?: string;
  facilityAddress?: string;
  notes?: string;
}): Promise<string> {
  const path = "careWorkflows";
  if (!VALID_ID_REGEX.test(input.ownerId)) {
    throw new Error("Invalid clinician identifier.");
  }
  const cleanTitle = input.title.trim().slice(0, 140);
  if (!cleanTitle) {
    throw new Error("Workflow title is required.");
  }
  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    title: cleanTitle,
    priority: input.priority,
    route: input.route,
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.facilityName?.trim()) {
    payload.facilityName = input.facilityName.trim().slice(0, 140);
  }
  if (input.facilityAddress?.trim()) {
    payload.facilityAddress = input.facilityAddress.trim().slice(0, 220);
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim().slice(0, 1000);
  }

  try {
    const created = await addDoc(collection(db, path), payload);
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCareWorkflowStatus(
  workflowId: string,
  status: "open" | "in_progress" | "completed",
  notes?: string
): Promise<void> {
  if (!VALID_ID_REGEX.test(workflowId)) {
    throw new Error("Invalid workflow identifier.");
  }
  const path = `careWorkflows/${workflowId}`;
  const updates: {
    status: "open" | "in_progress" | "completed";
    updatedAt: ReturnType<typeof serverTimestamp>;
    notes?: string;
  } = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (typeof notes === "string") {
    updates.notes = notes.trim().slice(0, 1000);
  }
  try {
    await updateDoc(doc(db, "careWorkflows", workflowId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeCareWorkflow(workflowId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(workflowId)) {
    throw new Error("Invalid workflow identifier.");
  }
  const path = `careWorkflows/${workflowId}`;
  try {
    await deleteDoc(doc(db, "careWorkflows", workflowId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listWorkspaceLinks(ownerId: string): Promise<WorkspaceLinkRecord[]> {
  if (!VALID_ID_REGEX.test(ownerId)) return [];
  const path = "workspaceLinks";
  try {
    const q = query(collection(db, path), where("ownerId", "==", ownerId), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((item) => ({
      id: item.id,
      ...(item.data() as Omit<WorkspaceLinkRecord, "id">),
    }));
    return items.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWorkspaceLink(input: {
  ownerId: string;
  kind: "doc" | "sheet" | "calendar" | "meet" | "task" | "gmail";
  title: string;
  externalId: string;
  externalUrl: string;
  workflowId?: string;
}): Promise<string> {
  const path = "workspaceLinks";
  if (!VALID_ID_REGEX.test(input.ownerId)) {
    throw new Error("Invalid clinician identifier.");
  }
  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    kind: input.kind,
    title: input.title.trim().slice(0, 160) || "Workspace Item",
    externalId: input.externalId.trim().slice(0, 200) || "item",
    externalUrl: input.externalUrl.trim().slice(0, 500),
    createdAt: serverTimestamp(),
  };
  if (input.workflowId && VALID_ID_REGEX.test(input.workflowId)) {
    payload.workflowId = input.workflowId;
  }
  try {
    const created = await addDoc(collection(db, path), payload);
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeWorkspaceLink(linkId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(linkId)) {
    throw new Error("Invalid workspace link identifier.");
  }
  const path = `workspaceLinks/${linkId}`;
  try {
    await deleteDoc(doc(db, "workspaceLinks", linkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
