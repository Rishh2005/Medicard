import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import fs from "node:fs";

let testEnv: RulesTestEnvironment;

export async function runDirtyDozenSuite() {
  testEnv = await initializeTestEnvironment({
    projectId: "gen-lang-client-0461006276",
    firestore: {
      rules: fs.readFileSync("firestore.rules", "utf8"),
    },
  });

  const userAContext = testEnv.authenticatedContext("userA", { email_verified: true, email: "a@clinic.org" });
  const userBContext = testEnv.authenticatedContext("userB", { email_verified: true, email: "b@clinic.org" });
  const unverifiedContext = testEnv.authenticatedContext("userC", { email_verified: false, email: "c@clinic.org" });

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, "careWorkflows", "wf-completed"), {
      ownerId: "userA",
      title: "Completed follow-up",
      priority: "routine",
      route: "routine_review_queue",
      status: "completed",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(adminDb, "careWorkflows", "wf-userB"), {
      ownerId: "userB",
      title: "User B workflow",
      priority: "urgent",
      route: "urgent_clinician_review",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const dbA = userAContext.firestore();
  const dbB = userBContext.firestore();
  const dbUnverified = unverifiedContext.firestore();

  // 1. Identity Spoofing on CareWorkflow Create
  await assertFails(
    setDoc(doc(dbA, "careWorkflows", "wf-spoof"), {
      ownerId: "userB",
      title: "Spoofed owner",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 2. Self-Assigned Admin Role on Profile Create
  await assertFails(
    setDoc(doc(dbA, "users", "userA"), {
      ownerId: "userA",
      displayName: "Dr A",
      role: "admin",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 3. Shadow / Ghost Field Injection
  await assertFails(
    setDoc(doc(dbA, "careWorkflows", "wf-ghost"), {
      ownerId: "userA",
      title: "Shadow test",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      isApproved: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 4. Unverified Email Write
  await assertFails(
    setDoc(doc(dbUnverified, "careWorkflows", "wf-unverified"), {
      ownerId: "userC",
      title: "Unverified user",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 5. Forged Client Timestamp
  await assertFails(
    setDoc(doc(dbA, "careWorkflows", "wf-backdate"), {
      ownerId: "userA",
      title: "Backdated",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: Timestamp.fromMillis(1000),
      updatedAt: serverTimestamp(),
    })
  );

  // 6. Terminal State Mutation
  await assertFails(
    updateDoc(doc(dbA, "careWorkflows", "wf-completed"), {
      status: "open",
      updatedAt: serverTimestamp(),
    })
  );

  // 7. Immutable Owner Tampering on Update
  await assertFails(
    updateDoc(doc(dbB, "careWorkflows", "wf-userB"), {
      ownerId: "userA",
      updatedAt: serverTimestamp(),
    })
  );

  // 8. Invalid Document ID Poisoning
  await assertFails(
    setDoc(doc(dbA, "careWorkflows", "bad$id..1"), {
      ownerId: "userA",
      title: "Bad ID",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Oversized String Exhaustion
  await assertFails(
    setDoc(doc(dbA, "careWorkflows", "wf-oversize"), {
      ownerId: "userA",
      title: "X".repeat(5000),
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Cross-Tenant List Scraping
  await assertFails(getDocs(collection(dbB, "careWorkflows")));
  await assertFails(getDoc(doc(dbB, "careWorkflows", "wf-completed")));

  // 11. Orphaned / Foreign Workflow Reference
  await assertFails(
    setDoc(doc(dbA, "workspaceLinks", "link-foreign"), {
      ownerId: "userA",
      kind: "doc",
      title: "Care Note",
      externalId: "doc-123",
      externalUrl: "https://docs.google.com/document/d/doc-123",
      workflowId: "wf-userB",
      createdAt: serverTimestamp(),
    })
  );

  // 12. Privilege Escalation on Admins Collection
  await assertFails(setDoc(doc(dbA, "admins", "userA"), { enabled: true }));

  // Positive control check
  await assertSucceeds(
    setDoc(doc(dbA, "careWorkflows", "wf-valid"), {
      ownerId: "userA",
      title: "Valid follow-up",
      priority: "routine",
      route: "routine_review_queue",
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await testEnv.cleanup();
}
