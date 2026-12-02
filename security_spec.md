# Opus AI Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A user profile document at `/users/{userId}/private/profile` belongs strictly to `request.auth.uid == userId` with `email_verified == true` (or Google/Apple OAuth provider). Optional `birthday` (`""` or `YYYY-MM-DD`, <= 20 chars) and account-hold fields (`holdActive`, `holdStartedAtMs`, `holdUntilMs`, `holdReason` <= 300 chars) are type-, format-, and size-validated. No other user may read, list, create, update, or delete it.
2. Every `ChatSessionDoc` at `/users/{userId}/chats/{chatId}` must satisfy `ownerId == userId == request.auth.uid`, `id == chatId` matching `^[a-zA-Z0-9_\-]+$`, bounded `msgs` (`<= 200`), immutable `ownerId` and `createdAt`, and server-enforced `request.time` timestamps.
3. Every `ProjectWorkspaceDoc` at `/users/{userId}/projects/{projectId}` must satisfy `ownerId == userId == request.auth.uid`, `id == projectId` matching `^[a-zA-Z0-9_\-]+$`, bounded `files` (`<= 16`), and server-enforced timestamps.
4. All unmapped collections and blanket `users` lists are denied by default (`match /{document=**} { allow read, write: if false; }`).

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/users/u1/private/profile` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) writing `/users/u1/private/profile` -> `PERMISSION_DENIED`.
3. Cross-user read (`u2` reading `/users/u1/private/profile` or `/users/u1/chats/c1`) -> `PERMISSION_DENIED`.
4. Identity spoofing (`u1` creating chat under `/users/u1/chats/c1` with `ownerId: "u2"`) -> `PERMISSION_DENIED`.
5. Shadow/ghost field injection (`isAdmin: true` or `plan: "enterprise"`) in profile create or update -> `PERMISSION_DENIED`.
6. Path variable ID poisoning (`chatId` containing invalid chars or >128 chars) -> `PERMISSION_DENIED`.
7. Type poisoning (`effort: 999`, `tier: "pro"`, `learned: "not-a-list"`) -> `PERMISSION_DENIED`.
8. Resource exhaustion (`nickname` > 60 chars, `instructions` > 4000 chars, `learned.size()` > 40) -> `PERMISSION_DENIED`.
9. Client-spoofed `createdAt` or `updatedAt` timestamp (not equal to `request.time`) -> `PERMISSION_DENIED`.
10. Immutable field tampering (`createdAt` or `ownerId` changed during `update`) -> `PERMISSION_DENIED`.
11. Unbounded `list` query by `u2` on `/users/u1/chats` -> `PERMISSION_DENIED`.
12. Accessing private subcollection document other than `profile` (`/users/u1/private/adminFlags`) -> `PERMISSION_DENIED`.
