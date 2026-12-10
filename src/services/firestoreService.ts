import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  DEFAULT_CAMPUS_LOCATIONS,
  DEFAULT_CATEGORIES,
  SAMPLE_SHOWCASE_FOUND,
  SAMPLE_SHOWCASE_LOST,
  type AgentActivity,
  type AiMatch,
  type AuditLog,
  type CampusLocation,
  type FoundItem,
  type ItemCategory,
  type LostItem,
  type NotificationItem,
  type PrivateItemDetails,
  type RecoveryRequest,
  type UserProfile,
  type UserRole,
  type VerificationSubmission,
} from '../types/detective.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'udayteja1222@gmail.com';

export function makeSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 14);
  return `${prefix}_${rand}`;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  emailVerified: boolean,
  requestedRole: UserRole = 'student',
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && emailVerified;

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const adminDoc = await getDoc(doc(db, 'admins', uid)).catch(() => null);
      const effectiveRole: UserRole =
        isBootstrapAdmin || adminDoc?.exists() ? 'admin' : existing.role;
      return { ...existing, role: effectiveRole, emailVerified };
    }

    const safeCreateRole: 'student' | 'faculty' | 'staff' =
      requestedRole === 'faculty' || requestedRole === 'staff' ? requestedRole : 'student';

    const profile: UserProfile = {
      uid,
      displayName: displayName || email.split('@')[0] || 'Campus Member',
      email,
      role: safeCreateRole,
      campusDepartment: '',
      phone: '',
      emailVerified,
      campusVerified: email.endsWith('.edu'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (emailVerified) {
      await setDoc(userRef, profile);
    }

    return {
      ...profile,
      role: isBootstrapAdmin ? 'admin' : safeCreateRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; campusDepartment: string; phone: string },
) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, 100),
      campusDepartment: updates.campusDepartment.slice(0, 120),
      phone: updates.phone.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllLostItems(maxItems = 50): Promise<LostItem[]> {
  const path = 'lost_items';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['Lost', 'Matching', 'Verification Pending', 'Approved', 'Recovered', 'Closed']),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LostItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllFoundItems(maxItems = 50): Promise<FoundItem[]> {
  const path = 'found_items';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['Found', 'Matching', 'Verification Pending', 'Approved', 'Recovered', 'Closed']),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FoundItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLostReport(
  payload: Omit<LostItem, 'id' | 'reporterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  privateDetails: {
    identifyingDetails: string;
    contactPreference: string;
    contactValue: string;
  },
): Promise<LostItem> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = makeSafeId('lost');
  const path = `lost_items/${id}`;
  try {
    const record: LostItem = {
      id,
      reporterUid: uid,
      itemName: payload.itemName.slice(0, 120),
      category: payload.category.slice(0, 60),
      description: payload.description.slice(0, 1500),
      imageUrl: (payload.imageUrl || '').slice(0, 500),
      lastSeenDate: payload.lastSeenDate.slice(0, 40),
      lastSeenLocation: payload.lastSeenLocation.slice(0, 120),
      color: (payload.color || '').slice(0, 60),
      brand: (payload.brand || '').slice(0, 80),
      aiVisualTags: (payload.aiVisualTags || []).slice(0, 8),
      aiSummary: (payload.aiSummary || '').slice(0, 600),
      aiMode: payload.aiMode,
      status: 'Lost',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'lost_items', id), record);

    const priv: PrivateItemDetails = {
      reporterUid: uid,
      identifyingDetails: privateDetails.identifyingDetails.slice(0, 1500),
      contactPreference: privateDetails.contactPreference.slice(0, 80),
      contactValue: privateDetails.contactValue.slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'lost_items', id, 'private', 'details'), priv);

    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createFoundReport(
  payload: Omit<FoundItem, 'id' | 'reporterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  privateDetails: {
    identifyingDetails: string;
    custodyLocation: string;
    contactPreference: string;
    contactValue: string;
  },
): Promise<FoundItem> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = makeSafeId('found');
  const path = `found_items/${id}`;
  try {
    const record: FoundItem = {
      id,
      reporterUid: uid,
      itemName: payload.itemName.slice(0, 120),
      category: payload.category.slice(0, 60),
      description: payload.description.slice(0, 1500),
      visibleCharacteristics: (payload.visibleCharacteristics || '').slice(0, 600),
      imageUrl: (payload.imageUrl || '').slice(0, 500),
      foundDate: payload.foundDate.slice(0, 40),
      foundLocation: payload.foundLocation.slice(0, 120),
      custodyStatus: payload.custodyStatus.slice(0, 120),
      color: (payload.color || '').slice(0, 60),
      brand: (payload.brand || '').slice(0, 80),
      aiVisualTags: (payload.aiVisualTags || []).slice(0, 8),
      aiSummary: (payload.aiSummary || '').slice(0, 600),
      aiMode: payload.aiMode,
      status: 'Found',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'found_items', id), record);

    const priv: PrivateItemDetails = {
      reporterUid: uid,
      identifyingDetails: privateDetails.identifyingDetails.slice(0, 1500),
      custodyLocation: privateDetails.custodyLocation.slice(0, 200),
      contactPreference: privateDetails.contactPreference.slice(0, 80),
      contactValue: privateDetails.contactValue.slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'found_items', id, 'private', 'details'), priv);

    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchPrivateItemDetails(
  collectionName: 'lost_items' | 'found_items',
  itemId: string,
): Promise<PrivateItemDetails | null> {
  const path = `${collectionName}/${itemId}/private/details`;
  try {
    const snap = await getDoc(doc(db, collectionName, itemId, 'private', 'details'));
    return snap.exists() ? (snap.data() as PrivateItemDetails) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAiMatch(
  match: Omit<AiMatch, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<AiMatch> {
  const id = makeSafeId('match');
  const path = `ai_matches/${id}`;
  try {
    const record: AiMatch = {
      ...match,
      id,
      explanation: match.explanation.slice(0, 1200),
      verificationQuestions: (match.verificationQuestions || []).slice(0, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'ai_matches', id), record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMatchesForUser(uid: string, isAdmin: boolean): Promise<AiMatch[]> {
  const path = 'ai_matches';
  try {
    if (isAdmin) {
      const snap = await getDocs(
        query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)),
      );
      return snap.docs.map((d) => d.data() as AiMatch);
    }

    const [lostSnap, foundSnap] = await Promise.all([
      getDocs(
        query(collection(db, path), where('lostOwnerUid', '==', uid), limit(30)),
      ),
      getDocs(
        query(collection(db, path), where('foundReporterUid', '==', uid), limit(30)),
      ),
    ]);

    const merged = new Map<string, AiMatch>();
    lostSnap.docs.forEach((d) => merged.set(d.id, d.data() as AiMatch));
    foundSnap.docs.forEach((d) => merged.set(d.id, d.data() as AiMatch));
    return Array.from(merged.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNotification(
  payload: Omit<NotificationItem, 'id' | 'read' | 'createdAt'>,
): Promise<void> {
  const id = makeSafeId('notif');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientUid: payload.recipientUid,
      type: payload.type,
      title: payload.title.slice(0, 160),
      message: payload.message.slice(0, 600),
      relatedMatchId: payload.relatedMatchId || '',
      relatedItemId: payload.relatedItemId || '',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logAgentActivity(
  payload: Omit<AgentActivity, 'id' | 'actorUid' | 'createdAt'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = makeSafeId('act');
  const path = `agent_activities/${id}`;
  try {
    await setDoc(doc(db, 'agent_activities', id), {
      id,
      agentName: payload.agentName,
      action: payload.action.slice(0, 140),
      summary: payload.summary.slice(0, 500),
      relatedItemId: payload.relatedItemId || '',
      confidence: typeof payload.confidence === 'number' ? payload.confidence : 0,
      mode: payload.mode,
      actorUid: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAgentActivities(maxRows = 30): Promise<AgentActivity[]> {
  const path = 'agent_activities';
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('mode', 'in', ['gemini-ai', 'heuristic-fallback']),
        orderBy('createdAt', 'desc'),
        limit(maxRows),
      ),
    );
    return snap.docs.map((d) => d.data() as AgentActivity);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitVerificationClaim(
  payload: Omit<VerificationSubmission, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<VerificationSubmission> {
  const id = makeSafeId('ver');
  const path = `verification_submissions/${id}`;
  try {
    const record: VerificationSubmission = {
      ...payload,
      id,
      questions: payload.questions.slice(0, 5),
      answers: payload.answers.slice(0, 5),
      aiEvaluationNotes: (payload.aiEvaluationNotes || '').slice(0, 1000),
      adminNotes: (payload.adminNotes || '').slice(0, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'verification_submissions', id), record);

    await updateDoc(doc(db, 'ai_matches', payload.matchId), {
      status: 'Verification Pending',
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'lost_items', payload.lostItemId), {
      status: 'Verification Pending',
      updatedAt: serverTimestamp(),
    });

    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchVerificationSubmissions(
  uid: string,
  isAdmin: boolean,
): Promise<VerificationSubmission[]> {
  const path = 'verification_submissions';
  try {
    const q = isAdmin
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, path), where('claimantUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VerificationSubmission);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminReviewVerification(
  submission: VerificationSubmission,
  match: AiMatch,
  decision: 'Approved' | 'Rejected',
  adminNotes: string,
  pickupLocation: string,
  pickupInstructions: string,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const path = `verification_submissions/${submission.id}`;
  try {
    await updateDoc(doc(db, 'verification_submissions', submission.id), {
      status: decision,
      adminNotes: adminNotes.slice(0, 600),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'ai_matches', match.id), {
      status: decision,
      updatedAt: serverTimestamp(),
    });

    if (decision === 'Approved') {
      const recId = makeSafeId('rec');
      const rec: RecoveryRequest = {
        id: recId,
        matchId: match.id,
        lostItemId: match.lostItemId,
        foundItemId: match.foundItemId,
        ownerUid: match.lostOwnerUid,
        finderUid: match.foundReporterUid,
        pickupLocation: pickupLocation.slice(0, 200),
        pickupInstructions: pickupInstructions.slice(0, 600),
        ownerConfirmed: false,
        finderConfirmed: false,
        status: 'Approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'recovery_requests', recId), rec);
      await updateDoc(doc(db, 'lost_items', match.lostItemId), {
        status: 'Approved',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'found_items', match.foundItemId), {
        status: 'Approved',
        updatedAt: serverTimestamp(),
      });

      await createNotification({
        recipientUid: match.lostOwnerUid,
        type: 'verification_approved',
        title: 'Ownership Verified — Pickup Ready',
        message: `Your claim for ${match.lostItemName || 'your item'} is approved. Pickup location: ${pickupLocation}.`,
        relatedMatchId: match.id,
        relatedItemId: match.lostItemId,
      });
    }

    const logId = makeSafeId('audit');
    await setDoc(doc(db, 'audit_logs', logId), {
      id: logId,
      actorUid: uid,
      action: `Verification ${decision}`,
      targetType: 'verification_submission',
      targetId: submission.id,
      details: adminNotes || `Admin marked verification as ${decision}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRecoveryRequests(
  uid: string,
  isAdmin: boolean,
): Promise<RecoveryRequest[]> {
  const path = 'recovery_requests';
  try {
    if (isAdmin) {
      const snap = await getDocs(
        query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)),
      );
      return snap.docs.map((d) => d.data() as RecoveryRequest);
    }
    const [ownerSnap, finderSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('ownerUid', '==', uid), limit(30))),
      getDocs(query(collection(db, path), where('finderUid', '==', uid), limit(30))),
    ]);
    const merged = new Map<string, RecoveryRequest>();
    ownerSnap.docs.forEach((d) => merged.set(d.id, d.data() as RecoveryRequest));
    finderSnap.docs.forEach((d) => merged.set(d.id, d.data() as RecoveryRequest));
    return Array.from(merged.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function confirmRecoveryHandover(
  recovery: RecoveryRequest,
  party: 'owner' | 'finder',
  isAdminOverride = false,
): Promise<void> {
  const path = `recovery_requests/${recovery.id}`;
  try {
    const nextOwner = party === 'owner' || isAdminOverride ? true : recovery.ownerConfirmed;
    const nextFinder = party === 'finder' || isAdminOverride ? true : recovery.finderConfirmed;
    const bothConfirmed = nextOwner && nextFinder;
    const nextStatus: RecoveryRequest['status'] = bothConfirmed
      ? 'Recovered'
      : nextOwner
        ? 'Owner Confirmed'
        : 'Finder Confirmed';

    const updatePayload: Partial<RecoveryRequest> =
      isAdminOverride
        ? {
            ownerConfirmed: true,
            finderConfirmed: true,
            status: 'Recovered',
            updatedAt: serverTimestamp(),
          }
        : party === 'owner'
          ? {
              ownerConfirmed: true,
              status: nextStatus,
              updatedAt: serverTimestamp(),
            }
          : {
              finderConfirmed: true,
              status: nextStatus,
              updatedAt: serverTimestamp(),
            };

    await updateDoc(doc(db, 'recovery_requests', recovery.id), updatePayload);

    if (bothConfirmed && isAdminOverride) {
      await updateDoc(doc(db, 'lost_items', recovery.lostItemId), {
        status: 'Recovered',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'found_items', recovery.foundItemId), {
        status: 'Recovered',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'ai_matches', recovery.matchId), {
        status: 'Recovered',
        updatedAt: serverTimestamp(),
      });
    } else if (bothConfirmed) {
      // Owner or finder updates their own item status to Recovered
      if (party === 'owner') {
        await updateDoc(doc(db, 'lost_items', recovery.lostItemId), {
          status: 'Recovered',
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'found_items', recovery.foundItemId), {
          status: 'Recovered',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCampusLocations(): Promise<CampusLocation[]> {
  const path = 'campus_locations';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('active', 'in', [true, false]), limit(50)),
    );
    return snap.docs.map((d) => d.data() as CampusLocation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCategories(): Promise<ItemCategory[]> {
  const path = 'categories';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('active', 'in', [true, false]), limit(50)),
    );
    return snap.docs.map((d) => d.data() as ItemCategory);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpsertLocation(loc: CampusLocation): Promise<void> {
  const path = `campus_locations/${loc.id}`;
  try {
    await setDoc(doc(db, 'campus_locations', loc.id), {
      ...loc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpsertCategory(cat: ItemCategory): Promise<void> {
  const path = `categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'categories', cat.id), {
      ...cat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminFetchUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserRole(uid: string, role: UserRole): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return;
    const data = userSnap.data() as UserProfile;
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
    if (role === 'admin') {
      await setDoc(doc(db, 'admins', uid), {
        ...data,
        role: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminFetchAuditLogs(): Promise<AuditLog[]> {
  const path = 'audit_logs';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)),
    );
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSeedCampusDataset(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in required.');
  const path = 'lost_items';
  try {
    const batch = writeBatch(db);

    for (const loc of DEFAULT_CAMPUS_LOCATIONS) {
      batch.set(doc(db, 'campus_locations', loc.id), {
        ...loc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const catName of DEFAULT_CATEGORIES.slice(0, 6)) {
      const catId = `cat_${catName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      batch.set(doc(db, 'categories', catId), {
        id: catId,
        name: catName,
        description: `Campus reports for ${catName}`,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of SAMPLE_SHOWCASE_LOST.slice(0, 2)) {
      batch.set(doc(db, 'lost_items', item.id), {
        ...item,
        reporterUid: uid,
        status: 'Lost',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of SAMPLE_SHOWCASE_FOUND.slice(0, 2)) {
      batch.set(doc(db, 'found_items', item.id), {
        ...item,
        reporterUid: uid,
        status: 'Found',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
