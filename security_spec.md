# AirCare AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **PII Isolation**: `/users/{uid}` stores `email`, `householdSize`, and optional `locationCoordinates`. Only the authenticated owner (`request.auth.uid == uid`) may read, update, or delete their document. No blanket `list` access exists on `/users`.
2. **Master Gate Ownership**: All subcollections under `/users/{uid}` (`routines`, `activities`, `impact`, `chats`, `savedRecommendations`) require `request.auth.uid == uid`, `request.auth.token.email_verified == true` for writes, matching `uid` field integrity, and parent `/users/{uid}` existence on write.
3. **Nested Chat Integrity**: `/users/{uid}/chats/{chatId}/messages/{messageId}` requires the parent chat thread to exist (`exists(...)`) and `incoming().uid == request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `uid`, `creatorUid`, `authorUid`, and `createdAt` cannot be modified after creation. All `createdAt`, `updatedAt`, `joinedAt`, and `timestamp` fields must equal `request.time`.
5. **Bounded Lists & Strict Keys**: Every write validates required + allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), string length bounds, and bounded array lengths.
6. **Atomic Community Challenge Participation**: Joining or leaving `/communityChallenges/{challengeId}` updates `participantCount` by exactly `+1` or `-1` in an atomic batch synchronized with creating or deleting `/communityChallenges/{challengeId}/participants/{uid}` (`existsAfter` / `!existsAfter`).
7. **Privacy-Safe Public Community Data**: `/communityChallenges` and `/communityTips` explicitly require `visibility == 'public'`, forbid PII fields (`email`, `locationCoordinates`, `phone`), and enforce `resource.data.visibility == 'public'` on `allow list`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Action | Expected Result |
|---|---------------|-------------|------------------------------|-----------------|
| 1 | Cross-User PII Read | `/users/victim_uid` | `get` as `attacker_uid` | `PERMISSION_DENIED` |
| 2 | User Collection Scrape | `/users` | `list` as any authenticated user | `PERMISSION_DENIED` |
| 3 | Unverified Email Write | `/users/attacker_uid` | `create` with `email_verified: false` | `PERMISSION_DENIED` |
| 4 | Shadow / Ghost Field Injection | `/users/user_a` | `create` with extra field `isAdmin: true` | `PERMISSION_DENIED` |
| 5 | Identity Spoofing | `/users/user_a/activities/act_1` | `create` with `uid: "victim_uid"` | `PERMISSION_DENIED` |
| 6 | Client Timestamp Forgery | `/users/user_a/activities/act_1` | `create` with `createdAt: Timestamp(2020-01-01)` | `PERMISSION_DENIED` |
| 7 | Path ID Poisoning (1.5KB ID) | `/users/user_a/savedRecommendations/<200-char-id>` | `create` with oversized/invalid document ID | `PERMISSION_DENIED` |
| 8 | Orphaned Chat Message | `/users/user_a/chats/nonexistent_chat/messages/m1` | `create` when parent chat does not exist | `PERMISSION_DENIED` |
| 9 | Unbounded Array DoS | `/users/user_a/routines/r1` | `create` with `completedActivities` length > 16 | `PERMISSION_DENIED` |
| 10 | Value Poisoning on Update | `/users/user_a` | `update` setting `householdSize: "hacked"` (invalid type) | `PERMISSION_DENIED` |
| 11 | Non-Atomic Participant Count Tampering | `/communityChallenges/ch1` | `update` incrementing `participantCount` by `+100` without participant doc | `PERMISSION_DENIED` |
| 12 | Cross-Author Community Tip Edit | `/communityTips/tip_1` | `update` or `delete` by non-author user | `PERMISSION_DENIED` |
