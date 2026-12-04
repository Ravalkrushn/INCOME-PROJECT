import { db } from '../database/db';
import type { PublicUser, UserRecord } from '../types';
import { announceFinanceChange, defaultCategories, initializeLocalFinance } from './financeService';

const ITERATIONS = 310_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(hex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) ?? []);
}

async function derivePassword(password: string, salt: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure browser cryptography is unavailable. Use localhost or HTTPS.');
  }

  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function publicUser(user: UserRecord): PublicUser {
  return { id: user.id, fullName: user.fullName, email: user.email };
}

function maskEmail(email: string): string {
  const separator = email.indexOf('@');
  if (separator <= 0) return 'saved account email';
  const domain = email.slice(separator + 1);
  const domainSeparator = domain.indexOf('.');
  const maskedDomain = domainSeparator > 0
    ? `${domain[0]}***${domain.slice(domainSeparator)}`
    : `${domain[0] ?? '*'}***`;
  return `${email[0]}***@${maskedDomain}`;
}

async function updatePassword(user: UserRecord, newPassword: string): Promise<PublicUser> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  user.salt = bytesToHex(salt);
  user.passwordHash = await derivePassword(newPassword, salt);
  user.updatedAt = new Date().toISOString();
  await db.users.put(user);
  return publicUser(user);
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();
  if (await db.users.where('email').equals(email).first()) {
    throw new Error('An account with this email already exists on this browser.');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const user: UserRecord = {
    id: 'local-user',
    fullName: input.fullName.trim(),
    email,
    salt: bytesToHex(salt),
    passwordHash: await derivePassword(input.password, salt),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await db.transaction(
    'rw',
    [db.users, db.wallets, db.budgets, db.categories, db.userSettings],
    async () => {
      await db.users.add(user);
      await initializeLocalFinance();
      await db.categories.bulkAdd(defaultCategories());
      const timestamp = new Date().toISOString();
      await db.userSettings.put({
        id: 'preferences',
        theme: 'dark',
        dateFormat: 'DD/MM/YYYY',
        notifications: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    },
  );
  announceFinanceChange();
  return publicUser(user);
}

export async function loginAccount(emailInput: string, password: string): Promise<PublicUser> {
  const user = await db.users.where('email').equals(emailInput.trim().toLowerCase()).first();
  if (!user || (await derivePassword(password, hexToBytes(user.salt))) !== user.passwordHash) {
    throw new Error('Email or password is incorrect.');
  }
  return publicUser(user);
}

export async function resetLocalPassword(emailInput: string, newPassword: string): Promise<PublicUser> {
  const email = emailInput.trim().toLowerCase();
  return db.transaction('rw', db.users, async () => {
    const user = await db.users.where('email').equals(email).first();
    if (!user) {
      const localAccount = await db.users.get('local-user');
      if (localAccount) {
        throw new Error(`A local account exists on this website, but its email does not match. Check the saved account email (${maskEmail(localAccount.email)}).`);
      }
      throw new Error('No local account is stored on this website in this browser. Do not create a new account if you need old data; reopen the original website/browser or restore a backup.');
    }
    return updatePassword(user, newPassword);
  });
}

export async function getLocalAccount(): Promise<PublicUser | null> {
  const user = await db.users.get('local-user');
  return user ? publicUser(user) : null;
}

export async function changeLocalPassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = await db.users.get('local-user');
  if (!user || (await derivePassword(currentPassword, hexToBytes(user.salt))) !== user.passwordHash) {
    throw new Error('Current password is incorrect.');
  }
  await updatePassword(user, newPassword);
}

export async function getAccountExists(): Promise<boolean> {
  return (await db.users.count()) > 0;
}
