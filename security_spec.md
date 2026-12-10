# Security Specification: The Lost & Found Detective

## 1. Data Invariants
1. **PII Isolation**: Contact emails, phone numbers, and private item identifying clues (`identifyingDetails`, `contactValue`) are isolated in `/users/{userId}` and `/lost_items/{itemId}/private/{detailId}` / `/found_items/{itemId}/private/{detailId}`. Public lost/found records contain zero personal contact details.
2. **No Self-Assigned Admin**: Users registering in `/users/{userId}` may only create profiles with `role` in `['student', 'faculty', 'staff']` and `uid == request.auth.uid`. Admin privileges are verified exclusively via `/admins/{uid}` or the verified runtime administrator email (`email_verified == true`).
3. **Immutable Ownership & Timestamps**: `reporterUid`, `ownerUid`, `claimantUid`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` fields must equal `request.time`.
4. **Parent Existence & Relational Integrity**: Private subcollection documents require their parent item document to exist and belong to `request.auth.uid`. Verification submissions require an existing `ai_matches` document where the claimant is `lostOwnerUid` (or an admin). Recovery requests require an existing `ai_matches` document.
5. **Terminal State Locking**: Once a `lost_items`, `found_items`, `ai_matches`, or `recovery_requests` document reaches `'Recovered'` or `'Closed'`, non-admin users cannot mutate its state.
6. **Strict Key Allowlists & Size Bounds**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`, every `update` checks `affectedKeys().hasOnly(...)`, every string enforces `.size()`, and every array enforces `.size() <= MAX`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Admin Role Escalation**: User creates `/users/{uid}` with `role: "admin"`. -> `PERMISSION_DENIED`
2. **Profile Role Mutation**: Existing student updates `/users/{uid}` changing `role` to `"admin"`. -> `PERMISSION_DENIED`
3. **Cross-User Profile Read**: Signed-in user A reads `/users/{userB}`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection**: User creates `/lost_items/{id}` with extra field `isVerified: true`. -> `PERMISSION_DENIED`
5. **Identity Spoofing**: User A creates `/lost_items/{id}` with `reporterUid: userB`. -> `PERMISSION_DENIED`
6. **Private Clues Exfiltration**: User B reads `/lost_items/{id}/private/details` owned by User A. -> `PERMISSION_DENIED`
7. **Unverified Email Write**: User with `email_verified: false` attempts to create `/found_items/{id}`. -> `PERMISSION_DENIED`
8. **Oversized ID Poisoning**: User creates document with 500-character ID or invalid characters `../admin`. -> `PERMISSION_DENIED`
9. **Client Timestamp Forgery**: User creates `/lost_items/{id}` with backdated `createdAt` instead of `serverTimestamp()`. -> `PERMISSION_DENIED`
10. **Verification Bypass / Self-Approval**: Claimant updates `/verification_submissions/{id}` setting `status: "Approved"`. -> `PERMISSION_DENIED`
11. **Terminal State Re-opening**: Non-admin updates `/recovery_requests/{id}` after `status == "Recovered"`. -> `PERMISSION_DENIED`
12. **Unscoped Notification Snooping**: User A reads or modifies `/notifications/{id}` belonging to User B. -> `PERMISSION_DENIED`
