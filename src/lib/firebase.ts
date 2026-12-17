import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

let pendingProfileName: string | null = null;

export function setPendingProfileName(name: string | null) {
  pendingProfileName = name?.trim() ? name.trim() : null;
}

export function consumePendingProfileName(): string | null {
  const val = pendingProfileName;
  pendingProfileName = null;
  return val;
}

async function applyAuthPersistence(rememberMe: boolean) {
  try {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    );
  } catch (err) {
    // Some restricted headless environments may reject persistence storage
    console.warn('Could not configure Firebase auth persistence:', err);
  }
}

export const signInWithGoogle = async (rememberMe = true) => {
  await applyAuthPersistence(rememberMe);
  return signInWithPopup(auth, googleAuthProvider);
};

export const signInWithEmail = async (email: string, password: string, rememberMe = true) => {
  await applyAuthPersistence(rememberMe);
  return signInWithEmailAndPassword(auth, email, password);
};

export const registerWithEmail = async (
  name: string,
  email: string,
  password: string,
  rememberMe = true,
) => {
  const trimmedName = name.trim();
  setPendingProfileName(trimmedName);
  await applyAuthPersistence(rememberMe);
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (cred.user && trimmedName) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }
    return cred;
  } catch (err) {
    setPendingProfileName(null);
    throw err;
  }
};

export const resetPasswordEmail = (email: string) => sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
