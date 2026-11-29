import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ActivityType,
  ChatMessage,
  ChatThread,
  CommunityChallenge,
  CommunityTip,
  DailyRoutineRecord,
  ImpactRecord,
  RoutineActivityItem,
  SavedRecommendation,
  SustainableActivityRecord,
  UserProfile,
} from '../types/aircare';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampString(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const cleaned = (val ?? fallback).trim();
  return cleaned.slice(0, maxLen);
}

// ============================================================================
// User Profile (/users/{uid})
// ============================================================================
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const payload = {
      uid: profile.uid,
      displayName: clampString(profile.displayName, 100, 'AirCare Member'),
      email: clampString(profile.email, 254, 'user@example.com'),
      country: clampString(profile.country, 100, ''),
      city: clampString(profile.city, 120, ''),
      locationCoordinates: profile.locationCoordinates
        ? {
            lat: Number(profile.locationCoordinates.lat),
            lon: Number(profile.locationCoordinates.lon),
          }
        : null,
      lifestyle: profile.lifestyle,
      householdSize: Math.max(1, Math.min(25, Math.round(profile.householdSize || 1))),
      commutePreference: profile.commutePreference,
      dailyTravelDistanceKm:
        typeof profile.dailyTravelDistanceKm === 'number' && Number.isFinite(profile.dailyTravelDistanceKm)
          ? Math.max(0, Math.min(1000, profile.dailyTravelDistanceKm))
          : null,
      homeType: profile.homeType,
      cookingFuel: profile.cookingFuel ?? null,
      outdoorActivityPreference: profile.outdoorActivityPreference
        ? clampString(profile.outdoorActivityPreference, 160)
        : null,
      environmentalGoals: (profile.environmentalGoals ?? [])
        .slice(0, 8)
        .map((g) => clampString(g, 80))
        .filter(Boolean),
      preferences: {
        language: clampString(profile.preferences?.language, 32, 'English'),
        theme: profile.preferences?.theme ?? 'light',
        notificationsEnabled: Boolean(profile.preferences?.notificationsEnabled ?? true),
        highAqiAlertThreshold: Math.max(
          25,
          Math.min(400, Number(profile.preferences?.highAqiAlertThreshold ?? 100))
        ),
        shareRegionInCommunity: Boolean(profile.preferences?.shareRegionInCommunity ?? true),
        preferredAqiScale: profile.preferences?.preferredAqiScale ?? 'us_aqi',
      },
      onboardingCompleted: Boolean(profile.onboardingCompleted),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', profile.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Omit<UserProfile, 'uid' | 'email' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (updates.displayName !== undefined) {
      clean.displayName = clampString(updates.displayName, 100, 'AirCare Member');
    }
    if (updates.country !== undefined) clean.country = clampString(updates.country, 100);
    if (updates.city !== undefined) clean.city = clampString(updates.city, 120);
    if (updates.locationCoordinates !== undefined) {
      clean.locationCoordinates = updates.locationCoordinates
        ? {
            lat: Number(updates.locationCoordinates.lat),
            lon: Number(updates.locationCoordinates.lon),
          }
        : null;
    }
    if (updates.lifestyle !== undefined) clean.lifestyle = updates.lifestyle;
    if (updates.householdSize !== undefined) {
      clean.householdSize = Math.max(1, Math.min(25, Math.round(updates.householdSize || 1)));
    }
    if (updates.commutePreference !== undefined) clean.commutePreference = updates.commutePreference;
    if (updates.dailyTravelDistanceKm !== undefined) {
      clean.dailyTravelDistanceKm =
        typeof updates.dailyTravelDistanceKm === 'number' && Number.isFinite(updates.dailyTravelDistanceKm)
          ? Math.max(0, Math.min(1000, updates.dailyTravelDistanceKm))
          : null;
    }
    if (updates.homeType !== undefined) clean.homeType = updates.homeType;
    if (updates.cookingFuel !== undefined) clean.cookingFuel = updates.cookingFuel;
    if (updates.outdoorActivityPreference !== undefined) {
      clean.outdoorActivityPreference = updates.outdoorActivityPreference
        ? clampString(updates.outdoorActivityPreference, 160)
        : null;
    }
    if (updates.environmentalGoals !== undefined) {
      clean.environmentalGoals = updates.environmentalGoals
        .slice(0, 8)
        .map((g) => clampString(g, 80))
        .filter(Boolean);
    }
    if (updates.preferences !== undefined) {
      clean.preferences = {
        language: clampString(updates.preferences.language, 32, 'English'),
        theme: updates.preferences.theme,
        notificationsEnabled: Boolean(updates.preferences.notificationsEnabled),
        highAqiAlertThreshold: Math.max(
          25,
          Math.min(400, Number(updates.preferences.highAqiAlertThreshold || 100))
        ),
        shareRegionInCommunity: Boolean(updates.preferences.shareRegionInCommunity),
        preferredAqiScale: updates.preferences.preferredAqiScale,
      };
    }
    if (updates.onboardingCompleted !== undefined) {
      clean.onboardingCompleted = Boolean(updates.onboardingCompleted);
    }

    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Daily Routines (/users/{uid}/routines/{date})
// ============================================================================
export function subscribeToRoutines(
  uid: string,
  callback: (routines: DailyRoutineRecord[]) => void
): Unsubscribe {
  const path = `users/${uid}/routines`;
  const q = query(
    collection(db, 'users', uid, 'routines'),
    where('uid', '==', uid),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DailyRoutineRecord) }));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveDailyRoutine(
  uid: string,
  routine: {
    date: string;
    locationName: string;
    aqiSnapshot: string;
    schedule: RoutineActivityItem[];
    completedActivities: string[];
    summary: string;
  }
): Promise<void> {
  const routineId = routine.date.replace(/[^0-9-]/g, '');
  const path = `users/${uid}/routines/${routineId}`;
  const ref = doc(db, 'users', uid, 'routines', routineId);

  try {
    const existingSnap = await getDoc(ref);
    const safeSchedule = routine.schedule.slice(0, 16);
    const safeCompleted = routine.completedActivities
      .slice(0, 16)
      .map((id) => clampString(id, 64))
      .filter(Boolean);

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        locationName: clampString(routine.locationName, 140, 'Selected Location'),
        aqiSnapshot: clampString(routine.aqiSnapshot, 120, 'Unavailable'),
        schedule: safeSchedule,
        completedActivities: safeCompleted,
        summary: clampString(routine.summary, 600),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        date: routineId,
        locationName: clampString(routine.locationName, 140, 'Selected Location'),
        aqiSnapshot: clampString(routine.aqiSnapshot, 120, 'Unavailable'),
        schedule: safeSchedule,
        completedActivities: safeCompleted,
        summary: clampString(routine.summary, 600),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCompletedRoutineActivities(
  uid: string,
  date: string,
  completedActivities: string[]
): Promise<void> {
  const routineId = date.replace(/[^0-9-]/g, '');
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', routineId), {
      completedActivities: completedActivities.slice(0, 16).map((id) => clampString(id, 64)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Sustainable Activities & Daily Impact (/users/{uid}/activities + /impact)
// ============================================================================
export function subscribeToActivities(
  uid: string,
  callback: (activities: SustainableActivityRecord[]) => void
): Unsubscribe {
  const path = `users/${uid}/activities`;
  const q = query(
    collection(db, 'users', uid, 'activities'),
    where('uid', '==', uid),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as SustainableActivityRecord),
      }));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToImpactRecords(
  uid: string,
  callback: (records: ImpactRecord[]) => void
): Unsubscribe {
  const path = `users/${uid}/impact`;
  const q = query(
    collection(db, 'users', uid, 'impact'),
    where('uid', '==', uid),
    orderBy('date', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as ImpactRecord) }));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

function getCategoryGroupForActivity(type: ActivityType): 'transport' | 'energy' | 'waste' {
  if (type === 'public_transport' || type === 'shared_journey' || type === 'combined_errands') {
    return 'transport';
  }
  if (type === 'energy_saving') return 'energy';
  return 'waste';
}

export async function logSustainableActivity(
  uid: string,
  entry: {
    activityType: ActivityType;
    description: string;
    date: string;
    quantity: number;
    unit: string;
    impactEstimate: number;
    verified: boolean;
    calculationAssumptions: string;
    sourceReference: string;
  }
): Promise<string> {
  const actId = makeSafeId('act');
  const dateId = entry.date.replace(/[^0-9-]/g, '');
  const actPath = `users/${uid}/activities/${actId}`;
  const impactRef = doc(db, 'users', uid, 'impact', dateId);

  try {
    const existingImpactSnap = await getDoc(impactRef);
    const group = getCategoryGroupForActivity(entry.activityType);
    const delta = entry.verified ? Number(entry.impactEstimate.toFixed(3)) : 0;

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'activities', actId), {
      uid,
      activityType: entry.activityType,
      description: clampString(entry.description, 300, 'Sustainable action'),
      date: dateId,
      quantity: Math.max(0, Math.min(100000, Number(entry.quantity || 0))),
      unit: clampString(entry.unit, 32, 'units'),
      impactEstimate: Math.max(0, Math.min(100000, Number(entry.impactEstimate || 0))),
      verified: Boolean(entry.verified),
      calculationAssumptions: clampString(entry.calculationAssumptions, 500),
      sourceReference: clampString(entry.sourceReference, 200),
      createdAt: serverTimestamp(),
    });

    if (existingImpactSnap.exists()) {
      const prev = existingImpactSnap.data() as ImpactRecord;
      const nextTransport = Number(
        (prev.transportEmissionsEstimate + (group === 'transport' ? delta : 0)).toFixed(3)
      );
      const nextEnergy = Number(
        (prev.energySavingsEstimate + (group === 'energy' ? delta : 0)).toFixed(3)
      );
      const nextWaste = Number(
        (prev.wasteSavingsEstimate + (group === 'waste' ? delta : 0)).toFixed(3)
      );
      batch.update(impactRef, {
        transportEmissionsEstimate: nextTransport,
        energySavingsEstimate: nextEnergy,
        wasteSavingsEstimate: nextWaste,
        totalEstimatedCO2eAvoided: Number((nextTransport + nextEnergy + nextWaste).toFixed(3)),
        actionsCount: (prev.actionsCount ?? 0) + 1,
        updatedAt: serverTimestamp(),
      });
    } else {
      const t = group === 'transport' ? delta : 0;
      const e = group === 'energy' ? delta : 0;
      const w = group === 'waste' ? delta : 0;
      batch.set(impactRef, {
        uid,
        date: dateId,
        transportEmissionsEstimate: t,
        energySavingsEstimate: e,
        wasteSavingsEstimate: w,
        totalEstimatedCO2eAvoided: Number((t + e + w).toFixed(3)),
        actionsCount: 1,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return actId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, actPath);
  }
}

export async function deleteSustainableActivity(
  uid: string,
  activity: SustainableActivityRecord
): Promise<void> {
  if (!activity.id) return;
  const actPath = `users/${uid}/activities/${activity.id}`;
  const impactRef = doc(db, 'users', uid, 'impact', activity.date);

  try {
    const existingImpactSnap = await getDoc(impactRef);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'activities', activity.id));

    if (existingImpactSnap.exists()) {
      const prev = existingImpactSnap.data() as ImpactRecord;
      const group = getCategoryGroupForActivity(activity.activityType);
      const delta = activity.verified ? activity.impactEstimate : 0;
      const nextTransport = Math.max(
        0,
        Number((prev.transportEmissionsEstimate - (group === 'transport' ? delta : 0)).toFixed(3))
      );
      const nextEnergy = Math.max(
        0,
        Number((prev.energySavingsEstimate - (group === 'energy' ? delta : 0)).toFixed(3))
      );
      const nextWaste = Math.max(
        0,
        Number((prev.wasteSavingsEstimate - (group === 'waste' ? delta : 0)).toFixed(3))
      );
      batch.update(impactRef, {
        transportEmissionsEstimate: nextTransport,
        energySavingsEstimate: nextEnergy,
        wasteSavingsEstimate: nextWaste,
        totalEstimatedCO2eAvoided: Number((nextTransport + nextEnergy + nextWaste).toFixed(3)),
        actionsCount: Math.max(0, (prev.actionsCount ?? 1) - 1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, actPath);
  }
}

// ============================================================================
// Chats & Messages (/users/{uid}/chats/{chatId}/messages/{messageId})
// ============================================================================
export function subscribeToChatThreads(
  uid: string,
  callback: (threads: ChatThread[]) => void
): Unsubscribe {
  const path = `users/${uid}/chats`;
  const q = query(
    collection(db, 'users', uid, 'chats'),
    where('uid', '==', uid),
    orderBy('updatedAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToChatMessages(
  uid: string,
  chatId: string,
  callback: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/chats/${chatId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'chats', chatId, 'messages'),
    where('uid', '==', uid),
    orderBy('timestamp', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createChatThread(
  uid: string,
  title: string,
  language: string
): Promise<string> {
  const chatId = makeSafeId('chat');
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', chatId), {
      uid,
      title: clampString(title, 120, 'AirCare Conversation'),
      language: clampString(language, 32, 'English'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addChatMessage(
  uid: string,
  chatId: string,
  role: 'user' | 'assistant',
  content: string,
  language: string,
  titleUpdate?: string
): Promise<string> {
  const msgId = makeSafeId('msg');
  const path = `users/${uid}/chats/${chatId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', chatId, 'messages', msgId), {
      uid,
      role,
      content: clampString(content, 8000, ' '),
      timestamp: serverTimestamp(),
    });
    const threadUpdate: Record<string, unknown> = {
      language: clampString(language, 32, 'English'),
      updatedAt: serverTimestamp(),
    };
    if (titleUpdate) {
      threadUpdate.title = clampString(titleUpdate, 120);
    }
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), threadUpdate);
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChatThread(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    const msgsSnap = await getDocs(
      query(collection(db, 'users', uid, 'chats', chatId, 'messages'), where('uid', '==', uid))
    );
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'chats', chatId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Saved Recommendations (/users/{uid}/savedRecommendations/{recId})
// ============================================================================
export function subscribeToSavedRecommendations(
  uid: string,
  callback: (items: SavedRecommendation[]) => void
): Unsubscribe {
  const path = `users/${uid}/savedRecommendations`;
  const q = query(
    collection(db, 'users', uid, 'savedRecommendations'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedRecommendation, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveRecommendationItem(
  uid: string,
  item: { title: string; description: string; category: string }
): Promise<string> {
  const recId = makeSafeId('rec');
  const path = `users/${uid}/savedRecommendations/${recId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedRecommendations', recId), {
      uid,
      title: clampString(item.title, 160, 'Recommendation'),
      description: clampString(item.description, 1000, 'Saved environmental action.'),
      category: clampString(item.category, 64, 'General'),
      createdAt: serverTimestamp(),
    });
    return recId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSavedRecommendation(uid: string, recId: string): Promise<void> {
  const path = `users/${uid}/savedRecommendations/${recId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedRecommendations', recId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Community Challenges & Tips (Privacy-Safe Public Model)
// ============================================================================
export function subscribeToCommunityChallenges(
  callback: (challenges: CommunityChallenge[]) => void
): Unsubscribe {
  const path = 'communityChallenges';
  const q = query(
    collection(db, 'communityChallenges'),
    where('visibility', '==', 'public'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityChallenge, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function checkUserJoinedChallenges(
  uid: string,
  challengeIds: string[]
): Promise<Set<string>> {
  const joined = new Set<string>();
  await Promise.all(
    challengeIds.map(async (challengeId) => {
      try {
        const snap = await getDoc(doc(db, 'communityChallenges', challengeId, 'participants', uid));
        if (snap.exists()) joined.add(challengeId);
      } catch {
        // Ignore single check errors
      }
    })
  );
  return joined;
}

export async function createCommunityChallenge(params: {
  uid: string;
  displayName: string;
  title: string;
  description: string;
  category: CommunityChallenge['category'];
  regionLabel: string;
  weekLabel: string;
}): Promise<string> {
  const challengeId = makeSafeId('chal');
  const path = `communityChallenges/${challengeId}`;
  try {
    const batch = writeBatch(db);
    const challengeRef = doc(db, 'communityChallenges', challengeId);
    const participantRef = doc(db, 'communityChallenges', challengeId, 'participants', params.uid);

    batch.set(challengeRef, {
      title: clampString(params.title, 120, 'Weekly Clean Air Challenge'),
      description: clampString(params.description, 600, 'Join neighbors in lowering local emissions.'),
      category: params.category,
      regionLabel: clampString(params.regionLabel, 80, 'Global Community'),
      weekLabel: clampString(params.weekLabel, 40, 'This Week'),
      creatorUid: params.uid,
      creatorDisplayName: clampString(params.displayName, 60, 'Community Member'),
      participantCount: 1,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(participantRef, {
      uid: params.uid,
      challengeId,
      displayName: clampString(params.displayName, 60, 'Community Member'),
      joinedAt: serverTimestamp(),
    });

    await batch.commit();
    return challengeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleChallengeParticipation(params: {
  challenge: CommunityChallenge;
  uid: string;
  displayName: string;
  currentlyJoined: boolean;
}): Promise<void> {
  const path = `communityChallenges/${params.challenge.id}`;
  try {
    const batch = writeBatch(db);
    const challengeRef = doc(db, 'communityChallenges', params.challenge.id);
    const participantRef = doc(
      db,
      'communityChallenges',
      params.challenge.id,
      'participants',
      params.uid
    );

    if (params.currentlyJoined) {
      batch.delete(participantRef);
      batch.update(challengeRef, {
        participantCount: Math.max(0, params.challenge.participantCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(participantRef, {
        uid: params.uid,
        challengeId: params.challenge.id,
        displayName: clampString(params.displayName, 60, 'Community Member'),
        joinedAt: serverTimestamp(),
      });
      batch.update(challengeRef, {
        participantCount: params.challenge.participantCount + 1,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToCommunityTips(callback: (tips: CommunityTip[]) => void): Unsubscribe {
  const path = 'communityTips';
  const q = query(
    collection(db, 'communityTips'),
    where('visibility', '==', 'public'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityTip, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCommunityTip(params: {
  uid: string;
  displayName: string;
  category: CommunityTip['category'];
  regionLabel: string;
  title: string;
  body: string;
}): Promise<string> {
  const tipId = makeSafeId('tip');
  const path = `communityTips/${tipId}`;
  try {
    await setDoc(doc(db, 'communityTips', tipId), {
      authorUid: params.uid,
      authorDisplayName: clampString(params.displayName, 60, 'Community Member'),
      category: params.category,
      regionLabel: clampString(params.regionLabel, 80, 'Global Community'),
      title: clampString(params.title, 120),
      body: clampString(params.body, 800),
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    return tipId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunityTip(tipId: string): Promise<void> {
  const path = `communityTips/${tipId}`;
  try {
    await deleteDoc(doc(db, 'communityTips', tipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Complete User Data Deletion (GDPR / Account Deletion in Settings)
// ============================================================================
export async function deleteAllUserData(uid: string): Promise<void> {
  const rootPath = `users/${uid}`;
  try {
    const subcollections = ['routines', 'activities', 'impact', 'savedRecommendations'];
    for (const sub of subcollections) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, sub), where('uid', '==', uid))
      );
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // Delete chat threads and nested messages
    const chatsSnap = await getDocs(
      query(collection(db, 'users', uid, 'chats'), where('uid', '==', uid))
    );
    for (const chatDoc of chatsSnap.docs) {
      await deleteChatThread(uid, chatDoc.id);
    }

    // Delete root profile document
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, rootPath);
  }
}
