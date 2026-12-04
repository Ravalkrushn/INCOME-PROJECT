import {
  EmailAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User as FirebaseUser,
} from 'firebase/auth';
import { db } from '../database/db';
import type { PublicUser } from '../types';
import { announceFinanceChange, defaultCategories, getMonthKey } from './financeService';
import { firebaseAuth, requireFirebaseAuth } from './firebaseClient';

const LEGACY_PASSWORD_ITERATIONS = 310_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(hex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) ?? []);
}

async function deriveLegacyPassword(password: string, salt: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure browser cryptography is unavailable. Use localhost or HTTPS.');
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: LEGACY_PASSWORD_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function firebaseErrorCode(reason: unknown): string {
  if (typeof reason === 'object' && reason !== null && 'code' in reason) {
    const code = reason.code;
    return typeof code === 'string' ? code : '';
  }
  return '';
}

function authError(reason: unknown): Error {
  switch (firebaseErrorCode(reason)) {
    case 'auth/invalid-email':
      return new Error('Enter a valid email address.');
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return new Error('Email or password is incorrect.');
    case 'auth/email-already-in-use':
      return new Error('An account with this email already exists. Sign in instead.');
    case 'auth/weak-password':
      return new Error('Choose a stronger password with at least 8 characters.');
    case 'auth/operation-not-allowed':
      return new Error('Enable Email/Password sign-in in Firebase Authentication settings.');
    case 'auth/unauthorized-domain':
      return new Error('Add this website domain to Firebase Authentication authorized domains.');
    case 'auth/network-request-failed':
      return new Error('Could not reach Firebase. Check your internet connection and try again.');
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Wait a while before trying again.');
    case 'auth/requires-recent-login':
      return new Error('Sign in again before changing sensitive account details.');
    default:
      return reason instanceof Error ? reason : new Error('Firebase authentication failed.');
  }
}

function publicUser(user: FirebaseUser): PublicUser {
  const email = user.email ?? '';
  return {
    id: user.uid,
    fullName: user.displayName?.trim() || email.split('@')[0] || 'Moneta user',
    email,
  };
}

async function linkLocalAccount(user: FirebaseUser): Promise<void> {
  const legacy = await db.users.get('local-user');
  if (legacy?.firebaseUid && legacy.firebaseUid !== user.uid) {
    await signOut(requireFirebaseAuth());
    throw new Error('This browser’s financial records are linked to a different Firebase account.');
  }
  const email = user.email ?? legacy?.email ?? '';
  if (legacy && !legacy.firebaseUid && legacy.email.toLowerCase() !== email.toLowerCase()) {
    await signOut(requireFirebaseAuth());
    throw new Error('Local financial data on this browser belongs to a different email. Use that account to keep access to those records.');
  }
  await db.users.put({
    id: legacy?.id ?? 'local-user',
    fullName: user.displayName?.trim() || legacy?.fullName || email.split('@')[0] || 'Moneta user',
    email,
    firebaseUid: user.uid,
    createdAt: legacy?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

async function ensureLocalWorkspace(): Promise<void> {
  await db.transaction(
    'rw',
    [db.wallets, db.budgets, db.categories, db.userSettings],
    async () => {
      const timestamp = new Date().toISOString();
      for (const id of ['cash', 'upi'] as const) {
        if (!(await db.wallets.get(id))) {
          await db.wallets.add({ id, balancePaise: 0, createdAt: timestamp, updatedAt: timestamp });
        }
      }

      const month = getMonthKey();
      if (!(await db.budgets.get(month))) {
        await db.budgets.add({
          id: month,
          month,
          limitPaise: 300_000,
          categoryLimits: {},
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
      if (await db.categories.count() === 0) await db.categories.bulkAdd(defaultCategories());
      if (!(await db.userSettings.get('preferences'))) {
        await db.userSettings.add({
          id: 'preferences',
          theme: 'dark',
          dateFormat: 'DD/MM/YYYY',
          notifications: true,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
    },
  );
  announceFinanceChange();
}

async function migrateLegacyAccount(
  email: string,
  password: string,
  originalError: unknown,
): Promise<FirebaseUser> {
  const legacy = await db.users.get('local-user');
  if (
    !legacy ||
    legacy.firebaseUid ||
    legacy.email.toLowerCase() !== email ||
    !legacy.passwordHash ||
    !legacy.salt
  ) {
    throw authError(originalError);
  }

  const passwordHash = await deriveLegacyPassword(password, hexToBytes(legacy.salt));
  if (passwordHash !== legacy.passwordHash) throw new Error('Email or password is incorrect.');

  let user: FirebaseUser;
  try {
    const credential = await createUserWithEmailAndPassword(requireFirebaseAuth(), email, password);
    user = credential.user;
  } catch (reason) {
    if (firebaseErrorCode(reason) !== 'auth/email-already-in-use') throw authError(reason);
    try {
      user = (await signInWithEmailAndPassword(requireFirebaseAuth(), email, password)).user;
    } catch (signInError) {
      throw authError(signInError);
    }
  }

  await updateProfile(user, { displayName: legacy.fullName });
  await linkLocalAccount(user);
  return user;
}

export function observeAuthState(
  onUser: (user: PublicUser | null) => void,
  onError: (message: string) => void,
): () => void {
  if (!firebaseAuth) {
    onUser(null);
    return () => undefined;
  }
  return onAuthStateChanged(
    firebaseAuth,
    (user) => {
      if (!user) {
        onUser(null);
        return;
      }
      void linkLocalAccount(user)
        .then(() => onUser(publicUser(user)))
        .catch((reason: unknown) => onError(reason instanceof Error ? reason.message : 'Local account could not be linked.'));
    },
    (reason) => onError(authError(reason).message),
  );
}

export function getAuthenticatedUser(): PublicUser | null {
  return firebaseAuth?.currentUser ? publicUser(firebaseAuth.currentUser) : null;
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<PublicUser> {
  const auth = requireFirebaseAuth();
  const email = input.email.trim().toLowerCase();
  const name = input.fullName.trim();
  const legacy = await db.users.get('local-user');
  if (legacy?.firebaseUid) {
    throw new Error('Local financial data is already linked to a Firebase account. Sign in to that account instead.');
  }
  if (legacy && legacy.email.toLowerCase() !== email) {
    throw new Error('Local financial data on this browser belongs to a different email. Use that account to keep access to those records.');
  }

  let user: FirebaseUser;
  try {
    await setPersistence(auth, browserLocalPersistence);
    user = (await createUserWithEmailAndPassword(auth, email, input.password)).user;
    await updateProfile(user, { displayName: name });
  } catch (reason) {
    throw authError(reason);
  }

  try {
    await linkLocalAccount(user);
    await ensureLocalWorkspace();
  } catch (reason) {
    throw new Error(`Firebase account was created, but the local workspace could not be opened: ${reason instanceof Error ? reason.message : 'unknown local storage error'}`);
  }
  return publicUser(user);
}

export async function loginAccount(
  emailInput: string,
  password: string,
  remember: boolean,
): Promise<PublicUser> {
  const auth = requireFirebaseAuth();
  const email = emailInput.trim().toLowerCase();
  const legacy = await db.users.get('local-user');
  if (legacy && !legacy.firebaseUid && legacy.email.toLowerCase() !== email) {
    throw new Error('Local financial data on this browser belongs to a different email. Use that account to keep access to those records.');
  }

  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    let user: FirebaseUser;
    try {
      user = (await signInWithEmailAndPassword(auth, email, password)).user;
    } catch (reason) {
      const code = firebaseErrorCode(reason);
      if (code !== 'auth/user-not-found' && code !== 'auth/invalid-credential' && code !== 'auth/invalid-login-credentials') {
        throw authError(reason);
      }
      user = await migrateLegacyAccount(email, password, reason);
    }
    await linkLocalAccount(user);
    await ensureLocalWorkspace();
    return publicUser(user);
  } catch (reason) {
    throw reason instanceof Error ? reason : authError(reason);
  }
}

export async function sendPasswordReset(emailInput: string): Promise<void> {
  try {
    await sendPasswordResetEmail(requireFirebaseAuth(), emailInput.trim().toLowerCase());
  } catch (reason) {
    if (firebaseErrorCode(reason) === 'auth/user-not-found') {
      throw new Error('No Firebase account exists for this email. Check the email or create an account.');
    }
    throw authError(reason);
  }
}

export async function updateAccountPassword(currentPassword: string, newPassword: string): Promise<void> {
  const auth = requireFirebaseAuth();
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Sign in again before changing your password.');
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (reason) {
    throw authError(reason);
  }
}

export async function updateAccountProfile(input: {
  fullName: string;
  email: string;
}): Promise<{ user: PublicUser; emailVerificationSent: boolean }> {
  const auth = requireFirebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in again before updating your profile.');

  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  try {
    await updateProfile(user, { displayName: fullName });
    const emailVerificationSent = Boolean(email && email !== user.email);
    if (emailVerificationSent) await verifyBeforeUpdateEmail(user, email);
    await linkLocalAccount(user);
    return { user: publicUser(user), emailVerificationSent };
  } catch (reason) {
    throw authError(reason);
  }
}

export async function signOutAccount(): Promise<void> {
  try {
    await signOut(requireFirebaseAuth());
  } catch (reason) {
    throw authError(reason);
  }
}
