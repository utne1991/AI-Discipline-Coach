import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Kept exported for backward compatibility with existing repository modules; live app stores user data in Google Drive.
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  googleAuthProvider.addScope(scope);
}
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage).
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export function initDriveAuth(callbacks: {
  onAuthReady: (state: { user: User | null; accessToken: string | null }) => void;
}) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
      callbacks.onAuthReady({ user: null, accessToken: null });
      return;
    }

    if (cachedDriveAccessToken) {
      callbacks.onAuthReady({ user, accessToken: cachedDriveAccessToken });
    } else if (!isSigningIn) {
      // User session persisted by Firebase Auth across page reload, but Drive OAuth token is in-memory only.
      callbacks.onAuthReady({ user, accessToken: null });
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Không nhận được quyền truy cập Google Drive từ phiên đăng nhập. Vui lòng thử lại và đồng ý quyền lưu tệp Google Drive.'
      );
    }
    cachedDriveAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedDriveAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}
