# Humlelog Firestore Security Specification

## 1. Data Invariants
1. Every document in `/beers/{beerId}` belongs to exactly one authenticated, email-verified user identified by `ownerId == request.auth.uid`.
2. Users may only `get`, `list`, `create`, `update`, and `delete` their own beer entries; cross-user reads and writes are strictly denied.
3. Document IDs (`beerId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. Immutable fields (`ownerId`, `createdAt`) cannot be altered after creation.
5. Timestamps (`createdAt` on create, `updatedAt` on create and update) must strictly equal `request.time`.
6. Every string field has strict `.size()` bounds; `imageUrl` never stores raw base64 blobs (max 600 chars, HTTPS or relative studio asset path); `flavorTags` is bounded to at most 12 items; `rating` is strictly bounded between `1` and `5`.
7. No shadow/ghost fields are allowed (`keys().hasAll(...) && keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: Attempting `get` or `create` on `/beers/beer-1` when `request.auth == null`.
2. **Unverified Email Write**: Creating a beer when `request.auth.token.email_verified == false`.
3. **Identity Spoofing on Create**: User A sets `ownerId: "user-B"` on create.
4. **Cross-User Read (`get`)**: User A requests `get` on `/beers/userB-beer`.
5. **Cross-User List Scraping**: User A runs an unscoped `list` query on `/beers` without matching `ownerId == request.auth.uid`.
6. **ID Poisoning**: Creating `/beers/${"a".repeat(200)}` or `/beers/bad$id!`.
7. **Shadow / Ghost Field Injection**: Creating or updating a beer with an extra undeclared field `{ isAdmin: true }`.
8. **Immutable Field Tampering**: Updating `ownerId` or `createdAt` on an existing beer document.
9. **Client Timestamp Forgery**: Creating or updating with a client-supplied past/future timestamp instead of `serverTimestamp()` (`request.time`).
10. **Rating Out of Bounds / Value Poisoning**: Setting `rating: 99`, `rating: 0`, or `rating: "five"`.
11. **Denial-of-Wallet Oversized String / Blob**: Storing a 500KB base64 string in `imageUrl` or a 50KB string in `notes`.
12. **Unbounded Array / Invalid Element Type**: Sending 25 elements in `flavorTags` or `[12345]` instead of strings.
