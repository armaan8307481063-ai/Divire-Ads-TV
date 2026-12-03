import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  collection,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ContactInquiry, InquiryStatus } from '../types.js';

const runtimeFirebaseConfig = {
  ...firebaseConfig,
  measurementId: firebaseConfig.measurementId || 'G-MVHGSZNLH2',
};

export const firebaseProjectInfo = {
  projectId: runtimeFirebaseConfig.projectId,
  authDomain: runtimeFirebaseConfig.authDomain,
  storageBucket: runtimeFirebaseConfig.storageBucket,
  firestoreDatabaseId: runtimeFirebaseConfig.firestoreDatabaseId,
  measurementId: runtimeFirebaseConfig.measurementId,
};

// Initialize Firebase App
export const app = initializeApp(runtimeFirebaseConfig);

// Initialize Firestore against the provisioned database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Initialize Firebase Auth
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithFirebaseEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

// Initialize Firebase Analytics safely when supported in browser
let analyticsInstance: Analytics | null = null;
export const analyticsPromise: Promise<Analytics | null> =
  typeof window !== 'undefined'
    ? isSupported()
        .then((supported) => {
          if (supported) {
            analyticsInstance = getAnalytics(app);
            return analyticsInstance;
          }
          return null;
        })
        .catch(() => null)
    : Promise.resolve(null);

export function trackFirebaseEvent(eventName: string, params?: Record<string, string | number | boolean>) {
  if (analyticsInstance) {
    try {
      logEvent(analyticsInstance, eventName, params);
    } catch {
      // Non-blocking analytics failure
    }
  }
}

// Structured Firestore Error Handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on boot
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

// Blueprint constants matching firebase-blueprint.json & firestore.rules
const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const ALLOWED_ADMIN_EMAILS = ['armaan8307481063@gmail.com'];

export function isVerifiedAdminEmail(email?: string | null, emailVerified?: boolean | null): boolean {
  return Boolean(email && emailVerified && ALLOWED_ADMIN_EMAILS.includes(email.toLowerCase()));
}

function sanitizeSafeId(rawId?: string): string {
  const cleaned = (rawId || `divire-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned && ID_PATTERN.test(cleaned) ? cleaned : `divire-${Date.now()}`;
}

function formatTimestampValue(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

function mapFirestoreDocToInquiry(id: string, data: Record<string, unknown>): ContactInquiry {
  const services = Array.isArray(data.services)
    ? data.services.map((s) => String(s).trim()).filter(Boolean)
    : ['Digital Marketing'];

  const rawStatus = String(data.status || 'New');
  const validStatuses: InquiryStatus[] = ['New', 'Contacted', 'Converted', 'Rejected', 'Archived'];
  const status: InquiryStatus = validStatuses.includes(rawStatus as InquiryStatus)
    ? (rawStatus as InquiryStatus)
    : 'New';

  return {
    id: String(data.id || id),
    name: String(data.name || 'Valued Client'),
    brandName: String(data.brandName || 'Divire Partner'),
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    services: services.length > 0 ? services : ['Digital Marketing'],
    message: typeof data.message === 'string' && data.message.trim() ? data.message : undefined,
    status,
    notes: typeof data.notes === 'string' && data.notes.trim() ? data.notes : undefined,
    createdAt: formatTimestampValue(data.createdAt),
    updatedAt: formatTimestampValue(data.updatedAt),
  };
}

/**
 * Saves an enquiry/order document to Firestore `/inquiries/{id}` obeying blueprint & security rule constraints.
 */
export async function saveInquiryToFirestore(input: {
  id?: string;
  name: string;
  brandName: string;
  email: string;
  phone: string;
  services: string[];
  message?: string;
}): Promise<string> {
  const safeId = sanitizeSafeId(input.id);
  const path = `inquiries/${safeId}`;

  const safeServices = input.services
    .map((s) => s.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 12);

  const payload: Record<string, unknown> = {
    id: safeId,
    name: input.name.trim().slice(0, 120),
    brandName: input.brandName.trim().slice(0, 160),
    email: input.email.trim().toLowerCase().slice(0, 180),
    phone: input.phone.trim().slice(0, 32),
    services: safeServices.length > 0 ? safeServices : ['Digital Marketing'],
    status: 'New',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedMsg = input.message?.trim().slice(0, 2000);
  if (trimmedMsg) {
    payload.message = trimmedMsg;
  }

  try {
    await setDoc(doc(db, 'inquiries', safeId), payload);
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Lists all inquiries from Firestore (requires verified admin authentication).
 */
export async function fetchInquiriesFromFirestore(): Promise<ContactInquiry[]> {
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapFirestoreDocToInquiry(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Subscribes to live Firestore inquiry changes for authenticated admins.
 */
export function subscribeToFirestoreInquiries(
  onData: (items: ContactInquiry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'inquiries';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapFirestoreDocToInquiry(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Updates inquiry status or notes in Firestore (requires verified admin authentication).
 */
export async function updateInquiryInFirestore(
  id: string,
  updates: { status?: InquiryStatus; notes?: string }
): Promise<void> {
  const safeId = sanitizeSafeId(id);
  const path = `inquiries/${safeId}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.status !== undefined) {
    patch.status = updates.status;
  }
  if (updates.notes !== undefined) {
    patch.notes = updates.notes.trim().slice(0, 2000);
  }

  try {
    await updateDoc(doc(db, 'inquiries', safeId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes an inquiry document from Firestore (requires verified admin authentication).
 */
export async function deleteInquiryFromFirestore(id: string): Promise<void> {
  const safeId = sanitizeSafeId(id);
  const path = `inquiries/${safeId}`;
  try {
    await deleteDoc(doc(db, 'inquiries', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
