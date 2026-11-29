/**
 * AirCare AI — Phase 0 Firestore Security Rules Test Specification
 *
 * Verifies all 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED
 * when executed against the Firebase Emulator Suite (`@firebase/rules-unit-testing`).
 *
 * Run with Firebase Emulator:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-user PII read on /users/{uid}',
    actorUid: 'attacker_uid',
    emailVerified: true,
    operation: 'get',
    path: 'users/victim_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket list query on /users collection',
    actorUid: 'attacker_uid',
    emailVerified: true,
    operation: 'list',
    path: 'users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email account attempting profile write',
    actorUid: 'unverified_uid',
    emailVerified: false,
    operation: 'create',
    path: 'users/unverified_uid',
    payload: {
      uid: 'unverified_uid',
      displayName: 'Unverified User',
      email: 'unverified@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / ghost field injection (isAdmin: true)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_a',
    payload: {
      uid: 'user_a',
      displayName: 'User A',
      email: 'a@example.com',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing via mismatched uid field in activity',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_a/activities/act_spoof',
    payload: {
      uid: 'victim_uid',
      activityType: 'public_transport',
      description: 'Spoofed activity',
      date: '2026-11-29',
      quantity: 10,
      unit: 'km',
      impactEstimate: 1.3,
      verified: true,
      calculationAssumptions: 'DEFRA factor',
      sourceReference: 'UK DEFRA 2024',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-forged createdAt timestamp instead of serverTimestamp()',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_a/savedRecommendations/rec_1',
    payload: {
      uid: 'user_a',
      title: 'Use HEPA filter',
      description: 'Run certified HEPA purifier during smog peaks.',
      category: 'Air Filtration',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path ID poisoning with oversized/invalid document ID',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: `users/user_a/savedRecommendations/${'x'.repeat(200)}`,
    payload: {
      uid: 'user_a',
      title: 'Oversized ID attempt',
      description: 'Should be rejected by isValidId().',
      category: 'General',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned chat message without existing parent chat thread',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_a/chats/nonexistent_thread/messages/msg_1',
    payload: {
      uid: 'user_a',
      role: 'user',
      content: 'Orphan message',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbounded array denial-of-wallet payload on routine',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_a/routines/2026-11-29',
    payload: {
      uid: 'user_a',
      date: '2026-11-29',
      locationName: 'Delhi',
      aqiSnapshot: 'US AQI 210',
      schedule: [],
      completedActivities: Array.from({ length: 50 }, (_, i) => `item_${i}`),
      summary: 'Oversized array payload',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value poisoning on allowed field during user update',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: 'users/user_a',
    payload: {
      householdSize: 'not-an-integer',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Non-atomic community challenge participantCount inflation (+100)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: 'communityChallenges/ch_transit_week',
    payload: {
      participantCount: 101,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-author modification of another user community tip',
    actorUid: 'attacker_uid',
    emailVerified: true,
    operation: 'delete',
    path: 'communityTips/tip_owned_by_user_a',
    expected: 'PERMISSION_DENIED',
  },
];
