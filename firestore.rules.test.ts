/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Documents expected PERMISSION_DENIED invariants verified against DRAFT_firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Admin Role Escalation on Create',
    collectionPath: 'users/attacker_uid',
    operation: 'create',
    payload: { uid: 'attacker_uid', role: 'admin', email: 'attacker@campus.edu' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Profile Role Mutation on Update',
    collectionPath: 'users/student_uid',
    operation: 'update',
    payload: { role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-User PII Profile Read',
    collectionPath: 'users/victim_uid',
    operation: 'get',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Lost Item',
    collectionPath: 'lost_items/item_1',
    operation: 'create',
    payload: { id: 'item_1', itemName: 'Bag', isVerified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Lost Item',
    collectionPath: 'lost_items/item_2',
    operation: 'create',
    payload: { id: 'item_2', reporterUid: 'other_student_uid', itemName: 'Laptop' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Private Identifying Details Exfiltration',
    collectionPath: 'lost_items/item_1/private/details',
    operation: 'get',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unverified Email Write',
    collectionPath: 'found_items/found_1',
    operation: 'create',
    payload: { id: 'found_1', itemName: 'Phone' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Path ID Poisoning',
    collectionPath: 'lost_items/invalid..id/slash',
    operation: 'create',
    payload: { id: 'invalid..id/slash' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collectionPath: 'lost_items/item_3',
    operation: 'create',
    payload: { id: 'item_3', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Claimant Self-Approval on Verification',
    collectionPath: 'verification_submissions/sub_1',
    operation: 'update',
    payload: { status: 'Approved' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Re-opening on Recovery',
    collectionPath: 'recovery_requests/rec_1',
    operation: 'update',
    payload: { status: 'Approved' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-User Notification Read',
    collectionPath: 'notifications/notif_other',
    operation: 'get',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
];
