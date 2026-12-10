export type UserRole = 'student' | 'faculty' | 'staff' | 'admin';

export type ItemStatus =
  | 'Lost'
  | 'Found'
  | 'Matching'
  | 'Verification Pending'
  | 'Approved'
  | 'Recovered'
  | 'Closed';

export type AnalysisMode = 'gemini-ai' | 'heuristic-fallback';

export type AgentName =
  | 'Image Detective'
  | 'Description Detective'
  | 'Location Detective'
  | 'Time Detective'
  | 'Match Coordinator'
  | 'Verification Agent';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  campusDepartment?: string;
  phone?: string;
  emailVerified: boolean;
  campusVerified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LostItem {
  id: string;
  reporterUid: string;
  itemName: string;
  category: string;
  description: string;
  imageUrl?: string;
  lastSeenDate: string;
  lastSeenLocation: string;
  color?: string;
  brand?: string;
  aiVisualTags?: string[];
  aiSummary?: string;
  aiMode: AnalysisMode | 'pending';
  status: 'Lost' | 'Matching' | 'Verification Pending' | 'Approved' | 'Recovered' | 'Closed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FoundItem {
  id: string;
  reporterUid: string;
  itemName: string;
  category: string;
  description: string;
  visibleCharacteristics?: string;
  imageUrl?: string;
  foundDate: string;
  foundLocation: string;
  custodyStatus: string;
  color?: string;
  brand?: string;
  aiVisualTags?: string[];
  aiSummary?: string;
  aiMode: AnalysisMode | 'pending';
  status: 'Found' | 'Matching' | 'Verification Pending' | 'Approved' | 'Recovered' | 'Closed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateItemDetails {
  reporterUid: string;
  identifyingDetails: string;
  contactPreference?: string;
  contactValue?: string;
  custodyLocation?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiMatch {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerUid: string;
  foundReporterUid: string;
  lostItemName?: string;
  foundItemName?: string;
  lostImageUrl?: string;
  foundImageUrl?: string;
  confidenceScore: number;
  categoryScore?: number;
  descriptionScore?: number;
  visualScore?: number;
  locationScore?: number;
  timeScore?: number;
  explanation: string;
  analysisMode: AnalysisMode;
  status: 'Matching' | 'Verification Pending' | 'Approved' | 'Disputed' | 'Rejected' | 'Recovered';
  verificationQuestions?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationSubmission {
  id: string;
  matchId: string;
  claimantUid: string;
  lostItemId: string;
  foundItemId: string;
  questions: string[];
  answers: string[];
  aiEvaluationScore: number;
  aiEvaluationNotes?: string;
  aiEvaluationMode: AnalysisMode;
  status: 'Pending Review' | 'Needs Admin Review' | 'Approved' | 'Rejected';
  adminNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecoveryRequest {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  ownerUid: string;
  finderUid: string;
  pickupLocation: string;
  pickupInstructions: string;
  ownerConfirmed: boolean;
  finderConfirmed: boolean;
  status: 'Approved' | 'Owner Confirmed' | 'Finder Confirmed' | 'Recovered' | 'Disputed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  type:
    | 'match'
    | 'found_submission'
    | 'verification_request'
    | 'verification_approved'
    | 'recovery_confirmed'
    | 'status_update';
  title: string;
  message: string;
  relatedMatchId?: string;
  relatedItemId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AgentActivity {
  id: string;
  agentName: AgentName;
  action: string;
  summary: string;
  relatedItemId?: string;
  confidence?: number;
  mode: AnalysisMode;
  actorUid: string;
  createdAt?: unknown;
}

export interface CampusLocation {
  id: string;
  name: string;
  zone: string;
  buildingCode: string;
  latitude: number;
  longitude: number;
  active: boolean;
}

export interface ItemCategory {
  id: string;
  name: string;
  description?: string;
  active: boolean;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export const DEFAULT_CATEGORIES: string[] = [
  'ID Cards',
  'Mobile Phones',
  'Laptops',
  'Wallets',
  'Books',
  'Bags',
  'Watches',
  'Keys',
  'Electronics',
  'Accessories',
  'Other',
];

export const DEFAULT_CAMPUS_LOCATIONS: CampusLocation[] = [
  {
    id: 'loc_central_library',
    name: 'Central Library',
    zone: 'Academic Core',
    buildingCode: 'LIB-01',
    latitude: 37.4275,
    longitude: -122.1697,
    active: true,
  },
  {
    id: 'loc_engineering_quad',
    name: 'Engineering Quad',
    zone: 'North Campus',
    buildingCode: 'ENG-04',
    latitude: 37.4282,
    longitude: -122.1731,
    active: true,
  },
  {
    id: 'loc_student_union',
    name: 'Student Union Commons',
    zone: 'Central Plaza',
    buildingCode: 'SUC-02',
    latitude: 37.4254,
    longitude: -122.1704,
    active: true,
  },
  {
    id: 'loc_science_hall',
    name: 'Science Lecture Hall',
    zone: 'Academic Core',
    buildingCode: 'SCI-03',
    latitude: 37.4268,
    longitude: -122.1719,
    active: true,
  },
  {
    id: 'loc_athletic_center',
    name: 'Campus Recreation & Gym',
    zone: 'East Campus',
    buildingCode: 'REC-07',
    latitude: 37.4301,
    longitude: -122.1628,
    active: true,
  },
  {
    id: 'loc_security_desk',
    name: 'Campus Security Dispatch Desk',
    zone: 'Central Plaza',
    buildingCode: 'SEC-00',
    latitude: 37.4259,
    longitude: -122.1691,
    active: true,
  },
];

export const GENERATED_ASSETS = {
  heroConsole: '/src/assets/images/hero_detective_console_1796884677278.jpg',
  blackBackpack: '/src/assets/images/sample_black_backpack_1796884676696.jpg',
  silverLaptop: '/src/assets/images/sample_silver_laptop_1796884674932.jpg',
  blueWallet: '/src/assets/images/sample_blue_wallet_1796884675761.jpg',
  wirelessHeadphones: '/src/assets/images/sample_wireless_headphones_1796884676522.jpg',
  studentId: '/src/assets/images/sample_student_id_1796884676972.jpg',
};

export const SAMPLE_SHOWCASE_LOST: LostItem[] = [
  {
    id: 'sample_lost_backpack',
    reporterUid: 'sample_student_1',
    itemName: 'Matte Black Ballistic Backpack',
    category: 'Bags',
    description: 'Black laptop backpack with front zippered pocket, padded shoulder straps, left on the 2nd floor reading bench.',
    imageUrl: GENERATED_ASSETS.blackBackpack,
    lastSeenDate: '2026-12-09T14:30',
    lastSeenLocation: 'Central Library',
    color: 'Black',
    brand: 'Aer',
    aiVisualTags: ['black', 'backpack', 'ballistic nylon', 'laptop bag', 'zippered'],
    aiSummary: 'Matte black minimalist tech backpack reported near Central Library reading area.',
    aiMode: 'heuristic-fallback',
    status: 'Matching',
  },
  {
    id: 'sample_lost_laptop',
    reporterUid: 'sample_student_2',
    itemName: 'Brushed Silver 14-inch Ultrabook',
    category: 'Laptops',
    description: 'Silver aluminum ultrabook left on a dark study desk after CS seminar.',
    imageUrl: GENERATED_ASSETS.silverLaptop,
    lastSeenDate: '2026-12-09T11:15',
    lastSeenLocation: 'Engineering Quad',
    color: 'Silver',
    brand: 'Apple',
    aiVisualTags: ['silver', 'aluminum', 'ultrabook', 'laptop'],
    aiSummary: 'Silver aluminum laptop last seen at Engineering Quad study room.',
    aiMode: 'heuristic-fallback',
    status: 'Verification Pending',
  },
  {
    id: 'sample_lost_headphones',
    reporterUid: 'sample_student_3',
    itemName: 'Charcoal Wireless Over-Ear Headphones',
    category: 'Electronics',
    description: 'Matte charcoal Bluetooth headphones left beside a black hardcover notebook.',
    imageUrl: GENERATED_ASSETS.wirelessHeadphones,
    lastSeenDate: '2026-12-08T17:45',
    lastSeenLocation: 'Science Lecture Hall',
    color: 'Charcoal',
    brand: 'Sony',
    aiVisualTags: ['charcoal', 'headphones', 'wireless', 'over-ear'],
    aiSummary: 'Charcoal over-ear wireless headphones reported near Science Lecture Hall.',
    aiMode: 'heuristic-fallback',
    status: 'Lost',
  },
];

export const SAMPLE_SHOWCASE_FOUND: FoundItem[] = [
  {
    id: 'sample_found_bag',
    reporterUid: 'sample_staff_1',
    itemName: 'Black Laptop Bag',
    category: 'Bags',
    description: 'Found a black nylon laptop bag resting on a stone bench right outside the Central Library entrance.',
    visibleCharacteristics: 'Matte black weave, dual side zippers, padded top handle.',
    imageUrl: GENERATED_ASSETS.blackBackpack,
    foundDate: '2026-12-09T15:10',
    foundLocation: 'Near Central Library',
    custodyStatus: 'Held at Central Library Front Desk',
    color: 'Black',
    brand: 'Aer',
    aiVisualTags: ['black', 'laptop bag', 'backpack', 'nylon'],
    aiSummary: 'Black laptop backpack turned in at Central Library front desk.',
    aiMode: 'heuristic-fallback',
    status: 'Matching',
  },
  {
    id: 'sample_found_wallet',
    reporterUid: 'sample_staff_2',
    itemName: 'Navy Leather Wallet & Brass Key Tag',
    category: 'Wallets',
    description: 'Navy pebbled leather bifold wallet found with a single brass key fob.',
    visibleCharacteristics: 'Pebbled navy leather grain, solid brass rectangle tag.',
    imageUrl: GENERATED_ASSETS.blueWallet,
    foundDate: '2026-12-09T09:40',
    foundLocation: 'Student Union Commons',
    custodyStatus: 'Campus Security Dispatch Desk',
    color: 'Navy Blue',
    brand: 'Unspecified',
    aiVisualTags: ['navy', 'leather', 'wallet', 'brass key'],
    aiSummary: 'Navy leather wallet paired with brass key fob held at Campus Security.',
    aiMode: 'heuristic-fallback',
    status: 'Found',
  },
  {
    id: 'sample_found_id',
    reporterUid: 'sample_staff_3',
    itemName: 'Frosted Campus Access Badge & Navy Lanyard',
    category: 'ID Cards',
    description: 'Campus RFID access card attached to a dark navy woven lanyard.',
    visibleCharacteristics: 'Navy twill lanyard with chrome clasp, frosted card sleeve.',
    imageUrl: GENERATED_ASSETS.studentId,
    foundDate: '2026-12-08T16:20',
    foundLocation: 'Campus Recreation & Gym',
    custodyStatus: 'Campus Security Dispatch Desk',
    color: 'Navy',
    brand: 'Campus ID',
    aiVisualTags: ['lanyard', 'navy', 'id card', 'rfid'],
    aiSummary: 'Campus access credential found near recreation turnstiles.',
    aiMode: 'heuristic-fallback',
    status: 'Recovered',
  },
];
