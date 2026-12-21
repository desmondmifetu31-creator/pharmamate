# Pharmamate Security Specification

## Data Invariants
1. User profiles (`/users/{userId}`) store PII (`email`) and are strictly readable and writable only by the owner (`userId == request.auth.uid`) or an admin. List queries on `/users` are forbidden.
2. Care code lookups (`/careCodes/{code}`) expose zero PII (only `code`, `patientId`, `displayLabel`), allow exact `get` only to verified signed-in users, and forbid `list` scraping.
3. A prescription (`/prescriptions/{rxId}`) cannot exist without a verified `pharmacistId == request.auth.uid` on creation and an existing `patientId` document in `/users`.
4. Prescriptions are readable and listable only where `resource.data.patientId == request.auth.uid` or `resource.data.pharmacistId == request.auth.uid` (or admin).
5. Once a prescription reaches a terminal state (`completed` or `discontinued`), no non-admin updates are permitted.
6. Dose logs (`/prescriptions/{rxId}/doses/{doseId}`) and messages (`/prescriptions/{rxId}/messages/{messageId}`) validate their parent prescription via `get()` (Master Gate) and bind `patientId` and `pharmacistId` to the parent.
7. Refill requests (`/refillRequests/{reqId}`) must reference an existing active prescription owned by the requesting patient, cannot exceed `refillsTotal` when approved, and lock against updates once `approved` or `declined`.
8. All timestamps (`createdAt`, `updatedAt`, `recordedAt`) must equal `request.time` on write, and `createdAt` is immutable on update.
9. All string fields enforce explicit `.size()` bounds; all ID fields enforce `^[a-zA-Z0-9_\-]+$`.
10. All write operations require `request.auth != null && request.auth.token.email_verified == true`.

## The Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: Anonymous GET to `/prescriptions/rx_1`.
2. **PII scrape**: User B attempts `GET /users/userA` or `LIST /users`.
3. **Care code scraping**: User A attempts `LIST /careCodes`.
4. **Pharmacist spoofing**: User B tries to create `/prescriptions/rx_bad` with `pharmacistId: "userA"`.
5. **Orphan prescription**: Pharmacist tries to create `/prescriptions/rx_orphan` pointing to non-existent `patientId: "ghost_uid"`.
6. **Shadow field injection**: User creates `/users/userA` with extra ghost field `isAdmin: true`.
7. **Terminal state mutation**: Pharmacist attempts to modify a `completed` or `discontinued` prescription.
8. **Patient modifying instructions**: Patient tries to update `dosage` or `instructions` on `/prescriptions/rx_1`.
9. **Value poisoning on array**: Create prescription with `timesOfDay: ["not-a-time"]` or 10 elements.
10. **Forged timestamp**: Create dose log with client-supplied past timestamp instead of `request.time`.
11. **Refill forgery**: User B attempts to create a refill request for User A's prescription, or patient tries to self-approve (`status: "approved"`).
12. **Unverified email write**: Token with `email_verified: false` attempts to write a message or prescription.
