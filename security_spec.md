# Exydus Security Specification

## 1. Data Invariants
- Every user document under `/users/{userId}` can only be read or updated by its verified owner (`request.auth.uid == userId`) or a verified Founder (`alexandrustanescu583@gmail.com` with `email_verified == true` or existence in `/admins/{uid}`).
- No user can self-assign `role: "fondator"` on creation unless `request.auth.token.email == "alexandrustanescu583@gmail.com"` AND `request.auth.token.email_verified == true`.
- Every collection entry under `/users/{userId}/collections/{itemId}` belongs exclusively to `userId` (`ownerId == request.auth.uid`), bounded in size and key set.
- Global announcement `/settings/announcement` is publicly readable, writable exclusively by a verified Founder.
- All timestamps (`createdAt`, `updatedAt`, `grantedAt`) must match `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Role Escalation on Signup**: Regular user creates `/users/abc` with `{ role: "fondator" }` -> DENIED.
2. **Email Spoofing**: Unverified token (`email_verified: false`) with founder email writes `/admins/abc` -> DENIED.
3. **Ghost Field Injection**: Authenticated user updates `/users/abc` with `{ displayName: "X", isAdmin: true, updatedAt: serverTime }` -> DENIED.
4. **Cross-User PII Read**: User B executes `get /users/userA` -> DENIED.
5. **Cross-User Collection Read**: User B executes `list /users/userA/collections` -> DENIED.
6. **Unauthorized List All Users**: Regular user executes `list /users` -> DENIED.
7. **ID Poisoning**: Creating `/users/{1.5KB_string}` -> DENIED.
8. **Owner Spoofing**: Creating `/users/userA/collections/x` with `ownerId: "userB"` -> DENIED.
9. **Announcement Hijack**: Regular user writes `/settings/announcement` -> DENIED.
10. **Immutable Field Tampering**: Updating `createdAt` or `uid` on `/users/userA` -> DENIED.
11. **Oversized String Attack**: Creating collection entry with 100KB `title` -> DENIED.
12. **Client Timestamp Forgery**: Creating entry with backdated client `createdAt` -> DENIED.
