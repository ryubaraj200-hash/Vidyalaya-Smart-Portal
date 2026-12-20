# Vidyalaya Smart Portal — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. All writes require an authenticated user with `request.auth.token.email_verified == true`.
2. Developer/Super Admin privileges are granted strictly to verified emails `ryubaraj200@gmail.com`, `raiyubarj928@gmail.com`, or `raiyubaraj928@gmail.com`, or users explicitly assigned `role == 'developer'` by a Developer.
3. Users can never self-assign elevated roles (`developer`, `head_teacher`) during profile creation or updates.
4. All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length `<= 128`).
5. Every collection validates incoming payloads via a standalone `isValid[Entity](data)` helper enforcing strict `hasAll`/`hasOnly` keys on create, type checks, string `.size()` limits, numeric bounds, and array size bounds.
6. Every `allow update` validates `isValid[Entity](incoming())`, restricts modified keys using `affectedKeys().hasOnly(...)`, enforces immutable `createdBy` and `createdAt`, and requires `updatedAt == request.time`.
7. Finalized letters (`isFinalized == true`), finalized SIP sections (`isFinalized == true`), and locked attendance sheets (`isLocked == true`) reject edits from non-developers; only `isDeveloper()` can unlock or override terminal records.
8. 3-way chat channels (`teacher_teacher`, `teacher_smc`, `teacher_parent`) are strictly isolated at the database layer via `resource.data.channelType` checks on `list`, `get`, and `create`.
9. Every `allow list` query rule checks `resource.data` (never blanket `isSignedIn()`), forcing scoped queries.
10. Permanent deletion from `trashBin` is restricted strictly to `isDeveloper()`.
11. `schoolProfile` modifications are restricted to `isDeveloper()` or `head_teacher`.
12. `users/{uid}` isolates personal email/account metadata to the profile owner or `isDeveloper()`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating a `/letters/l1` document without `request.auth`.
2. **Unverified Email Spoof**: Creating a `/schoolProfile/main` document with email `ryubaraj200@gmail.com` but `email_verified: false`.
3. **Self-Assigned Developer Role**: Registering `/users/userA` with `{ role: "developer" }` from a non-bootstrapped email.
4. **Shadow Field Injection**: Creating `/students/s1` with an extra undeclared field `{ isVerifiedAdmin: true }`.
5. **Cross-Channel Chat Read**: A `parent` role querying `/messages` where `channelType == "teacher_teacher"`.
6. **Cross-Channel Chat Spoof**: A `smc` role creating a message in `channelType: "teacher_parent"`.
7. **ID Poisoning**: Creating `/letters/` with document ID `"bad id with spaces & 200 chars..."`.
8. **Value Poisoning / Size Overflow**: Creating `/questions/q1` with `contentText` exceeding `30000` characters or `title` as a number.
9. **Terminal State Bypass**: A `teacher` updating a `/letters/l1` document where `existing().isFinalized == true`.
10. **Immutable Field Tampering**: Updating a `/messages/m1` document while changing `senderUid` or `createdAt`.
11. **Timestamp Forgery**: Creating `/staff/st1` with a client-supplied past string timestamp instead of `request.time`.
12. **Unauthorized Permanent Delete**: A `teacher` or `parent` attempting `delete` on `/trashBin/t1`.

## 3. Rules Verification Plan
All invariants above are enforced in `DRAFT_firestore.rules` (audited via `@firebase/eslint-plugin-security-rules`) before finalizing into `firestore.rules` and deploying via `DeployRules`.
