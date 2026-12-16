# Security Specification — MediCard Firestore

## 1. Data Invariants

1. **Ownership & Verified Identity**: Every write operation across `/users/{userId}`, `/careWorkflows/{workflowId}`, and `/workspaceLinks/{linkId}` requires an authenticated Firebase user with `email_verified == true` and an immutable `ownerId` strictly matching `request.auth.uid`.
2. **No Self-Assigned Privileges**: Users registering `/users/{userId}` can only set `role == 'clinician'`. Administrative privilege is evaluated exclusively via server-provisioned `/admins/{uid}` existence checks, and clients are denied all writes to `/admins/{adminId}`.
3. **PII & Query Isolation**: `/users/{userId}` allows `get` only for the owning user or an admin and denies `list` completely. `/careWorkflows` and `/workspaceLinks` enforce `resource.data.ownerId == request.auth.uid` on both `get` and `list`.
4. **Strict Schema & Shadow Field Rejection**: All creates require exact mandatory keys (`hasAll`) and reject undeclared fields (`hasOnly`). All updates wrap `isValid[Entity](incoming())` and partition mutations into explicit action branches using `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
5. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` must equal `request.time` on creation; `ownerId` and `createdAt` are immutable across updates.
6. **Terminal State Locking**: Once a `CareWorkflow` reaches `status == 'completed'`, all non-admin updates are blocked.
7. **Referential Integrity**: When `WorkspaceLink.workflowId` is provided, Firestore verifies the referenced `CareWorkflow` exists and belongs to `request.auth.uid`.
8. **ID & Size Bounding**: All document IDs are validated against `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every string is bounded by explicit `.size()` limits.

## 2. The "Dirty Dozen" Attack Payloads

1. **Identity Spoofing on CareWorkflow Create**: Authenticated `userA` attempts to create `/careWorkflows/wf-1` with `ownerId: "userB"`.
2. **Self-Assigned Admin Role on Profile Create**: Authenticated `userA` attempts to create `/users/userA` with `role: "admin"`.
3. **Shadow / Ghost Field Injection**: Authenticated `userA` creates `/careWorkflows/wf-2` including an undeclared `isApproved: true` field.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/careWorkflows/wf-3`.
5. **Forged Client Timestamp**: Authenticated `userA` creates `/careWorkflows/wf-4` with a backdated `createdAt` timestamp instead of `request.time`.
6. **Terminal State Mutation**: Non-admin `userA` attempts to reopen or edit a `CareWorkflow` whose existing `status == "completed"`.
7. **Immutable Owner Tampering on Update**: `userA` attempts to update `ownerId` on an existing `/careWorkflows/wf-5` document.
8. **Invalid Document ID Poisoning**: `userA` attempts to create `/careWorkflows/bad$id..1` violating `^[a-zA-Z0-9_-]+$`.
9. **Oversized String Exhaustion (Denial of Wallet)**: `userA` attempts to write a 5,000-character `title` field on `/careWorkflows/wf-6`.
10. **Cross-Tenant List Scraping**: Authenticated `userB` attempts `getDocs(collection(db, "careWorkflows"))` without filtering to `ownerId == userB`.
11. **Orphaned / Foreign Workflow Reference**: `userA` creates `/workspaceLinks/link-1` referencing `workflowId: "wf-owned-by-userB"`.
12. **Privilege Escalation on Admins Collection**: `userA` attempts to write `/admins/userA` to grant themselves admin status.
