import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const config: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

const isConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
const app = isConfigured ? (getApps().length > 0 ? getApp() : initializeApp(config)) : null;

export const firebaseAuth: Auth | null = app ? getAuth(app) : null;

export function requireFirebaseAuth(): Auth {
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Add the Firebase web app settings to .env.local and restart the app.');
  }
  return firebaseAuth;
}
