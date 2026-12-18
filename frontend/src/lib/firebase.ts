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

const pendingProfileSync = new Map<string, Promise<void>>();
const syncedProfileKeys = new Map<string, string>();

export async function ensureUserProfile(user: User): Promise<void> {
  if (!VALID_ID_REGEX.test(user.uid)) return;
  const displayName = (user.displayName || user.email || "MediCard Clinician").trim().slice(0, 120) || "MediCard Clinician";
  const cacheKey = `${user.uid}:${displayName}`;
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
        await setDoc(ref, {
          ownerId: user.uid,
          displayName,
          role: "clinician",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        if (data?.ownerId === user.uid && data?.displayName !== displayName) {
          await updateDoc(ref, {
            displayName,
            updatedAt: serverTimestamp(),
          });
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
