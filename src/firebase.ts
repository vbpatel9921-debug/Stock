import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const LIVE_APP_URL = 'https://erp.somyatouchlaminate.com';
export const FIREBASE_AUTH_CONSOLE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  offline: boolean;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true, offline: false };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. Firestore client is offline.');
      return { connected: false, offline: true };
    }
    // Permission error on non-existent test doc still proves live connectivity to Firestore server
    return { connected: true, offline: false };
  }
}

export async function signInWithEmailCloud(
  email: string,
  password: string
): Promise<FirebaseUser> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function sendPasswordResetCloud(email: string): Promise<void> {
  const trimmed = email.trim();
  try {
    await sendPasswordResetEmail(auth, trimmed, {
      url: `${LIVE_APP_URL}/`,
      handleCodeInApp: false,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      await sendPasswordResetEmail(auth, trimmed);
      return;
    }
    throw err;
  }
}

export type StaffProvisionStatus =
  | 'created'
  | 'already_synced'
  | 'password_updated'
  | 'exists_different_password'
  | 'error';

export interface StaffProvisionResult {
  status: StaffProvisionStatus;
  error?: string;
}

const SECONDARY_APP_NAME = 'somya-staff-provisioner';
let cachedSecondaryAuth: Auth | null = null;

function getSecondaryAuth(): Auth {
  if (cachedSecondaryAuth) return cachedSecondaryAuth;
  const existingApp = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  const secondaryApp = existingApp || initializeApp(firebaseConfig, SECONDARY_APP_NAME);
  try {
    cachedSecondaryAuth = initializeAuth(secondaryApp, {
      persistence: inMemoryPersistence,
    });
  } catch {
    cachedSecondaryAuth = getAuth(secondaryApp);
  }
  return cachedSecondaryAuth;
}

/**
 * Provisions or syncs a staff Email & Password account in Firebase Authentication
 * using an isolated in-memory secondary Firebase App so the currently logged-in
 * Admin session is never signed out or interrupted.
 */
export async function provisionStaffAccountCloud(
  email: string,
  password: string,
  displayName?: string,
  previousPassword?: string
): Promise<StaffProvisionResult> {
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail) {
    return { status: 'error', error: 'Valid email address is required.' };
  }
  if (!password || password.length < 6) {
    return {
      status: 'error',
      error: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए। (Password must be at least 6 characters.)',
    };
  }

  const secondaryAuth = getSecondaryAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, trimmedEmail, password);
    if (displayName?.trim()) {
      try {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      } catch {
        // non-blocking
      }
    }
    return { status: 'created' };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      // Check if Firebase Auth already has this exact password
      try {
        const existingCred = await signInWithEmailAndPassword(secondaryAuth, trimmedEmail, password);
        if (displayName?.trim() && existingCred.user.displayName !== displayName.trim()) {
          try {
            await updateProfile(existingCred.user, { displayName: displayName.trim() });
          } catch {
            // non-blocking
          }
        }
        return { status: 'already_synced' };
      } catch {
        // Try updating password using previousPassword if admin just changed it in ERP
        if (previousPassword && previousPassword !== password && previousPassword.length >= 6) {
          try {
            const oldCred = await signInWithEmailAndPassword(
              secondaryAuth,
              trimmedEmail,
              previousPassword
            );
            await updatePassword(oldCred.user, password);
            if (displayName?.trim()) {
              try {
                await updateProfile(oldCred.user, { displayName: displayName.trim() });
              } catch {
                // non-blocking
              }
            }
            return { status: 'password_updated' };
          } catch {
            // fall through to exists_different_password
          }
        }
        return { status: 'exists_different_password' };
      }
    }
    if (code === 'auth/weak-password') {
      return {
        status: 'error',
        error: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए। (Password must be at least 6 characters.)',
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        status: 'error',
        error: 'कृपया सही ईमेल एड्रेस दर्ज करें। (Please enter a valid email address.)',
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        status: 'error',
        error:
          'Firebase Console -> Authentication -> Sign-in method में Email/Password लॉगिन चालू नहीं है।',
      };
    }
    return {
      status: 'error',
      error: err instanceof Error ? err.message : 'Firebase Auth में यूज़र नहीं बनाया जा सका।',
    };
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // ignore cleanup errors
    }
  }
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export async function getAuthIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export { onAuthStateChanged };
export type { FirebaseUser };
