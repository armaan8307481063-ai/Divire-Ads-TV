# Firestore Security Specification — Divire Ads TV (`divire-ads-tv`)

## 1. Data Invariants
1. **Default Deny**: All collections and subcollections are denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **PII Isolation**: `inquiries`, `clients`, and `admins` contain personally identifiable information (`email`, `phone`, `name`). Only verified administrators (`isAdmin()`, verified Google Auth email in admin allowlist or `/admins/{uid}`) may `get`, `list`, `update`, or `delete` them.
3. **Public Lead Submission Integrity**: Unauthenticated `create` on `/inquiries/{inquiryId}` (if enabled) or authenticated lead creation MUST enforce `status == 'New'`, disallow internal `notes`, match `incoming().id == inquiryId`, validate strict key allowlists (`hasAll` + `hasOnly`), bound all string/list lengths, and pin `createdAt == request.time` and `updatedAt == request.time`.
4. **Immutability & Temporal Integrity**: `id` and `createdAt` are immutable across updates (`incoming().id == existing().id && incoming().createdAt == existing().createdAt`); `updatedAt` must equal `request.time`.
5. **Path Hardening**: All single-document `get`, `create`, `update`, `delete` operations validate document IDs via `isValidId(docId)` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).
6. **Admin RBAC Protection**: Users cannot self-assign or escalate roles in `/admins/{adminId}`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated PII Read**: Unauthenticated client calls `getDocs(collection(db, 'inquiries'))` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: User signs in with `email_verified: false` claiming an admin email -> `PERMISSION_DENIED`.
3. **Non-Admin Authenticated Client Read**: Signed-in non-admin user calls `getDoc(doc(db, 'clients', 'c1'))` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (Inquiry)**: Create inquiry with extra ghost field `{ ..., isVerified: true }` -> `PERMISSION_DENIED` (`hasOnly` check).
5. **Pre-Escalated Lead Status**: Public create inquiry with `status: 'Converted'` -> `PERMISSION_DENIED` (`status == 'New'` check).
6. **Notes Injection on Create**: Public create inquiry injecting internal `notes: 'approved'` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Create inquiry or project with backdated client `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
8. **ID Poisoning**: Document ID containing spaces, slashes, or 500-char string -> `PERMISSION_DENIED` (`isValidId`).
9. **Resource Exhaustion / Denial of Wallet**: Inquiry `message` > 2000 chars or `services` array > 12 items -> `PERMISSION_DENIED`.
10. **Immortal Field Tampering**: Update inquiry attempting to alter `createdAt` or `id` -> `PERMISSION_DENIED`.
11. **Self-Role Escalation**: Signed-in regular user tries `setDoc(doc(db, 'admins', uid), { role: 'admin' })` -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: Non-admin attempt to reopen/modify a `Converted`/`Completed` record -> `PERMISSION_DENIED`.
