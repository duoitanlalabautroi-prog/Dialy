# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. A user document `/users/{userId}` can only be created by the verified owner (`request.auth.uid == userId && email_verified == true`), and self-registration cannot assign `role: "admin"` (unless the user matches the bootstrapped admin email).
2. No user can list `/users` or read another user's `/users/{otherId}` PII document unless verified as an Admin.
3. Subcollections `/users/{userId}/questions/{questionId}`, `/users/{userId}/roomConfigs/{roomId}`, and `/users/{userId}/matches/{matchId}` require the parent `/users/{userId}` document to exist (Master Gate), strictly match `ownerId == userId`, and validate server timestamps (`request.time`).
4. Completed match records (`/users/{userId}/matches/{matchId}`) have terminal state `status == 'finished'` and cannot be altered after creation.
5. Every document ID and string field has strict `.size()` and regex bounds to prevent resource exhaustion or ID poisoning.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/u1` with `request.auth == null`.
2. **Unverified Email Admin Spoof**: Creating `/users/u2` with `email: "duoitanlalabautroi@gmail.com"` and `email_verified: false`.
3. **Self-Assigned Admin Escalation**: Regular user creating `/users/u3` with `role: "admin"`.
4. **Cross-User PII Read**: Non-admin user `u1` reading `/users/u2`.
5. **Blanket Collection List**: Non-admin user listing `/users` or querying `/users/u2/questions`.
6. **Shadow Ghost Field**: Creating `/users/u1/questions/q1` with extra field `isOfficial: true`.
7. **ID Poisoning**: Creating `/users/u1/questions/../../admin` or a 2KB document ID string.
8. **Type Poisoning**: Updating `correctIndex` on a question to `"zero"` or `99` instead of `0..3` int.
9. **String Oversize Attack**: Creating a question with `prompt` of 5,000 characters (> 600 limit).
10. **Forged Timestamp**: Creating a question with client-supplied `createdAt` not equal to `request.time`.
11. **Immutable Ownership Tampering**: Updating a question to change `ownerId` from `u1` to `u2`.
12. **Terminal Match Mutation**: Updating `/users/u1/matches/m1` (`status: "finished"`) to inflate `winnerBalance`.
