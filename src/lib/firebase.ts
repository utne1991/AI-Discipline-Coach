import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Explicitly bind the provisioned Enterprise Firestore database ID for Buddy Squads & Nudges.
// Personal health metrics, plans, and progress photos stay 100% on the user's Google Drive.
export const db =
  'firestoreDatabaseId' in firebaseConfig && firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);

async function testConnection(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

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

export function formatGoogleAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('unauthorized-domain')) {
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname : 'tên miền hiện tại';
    return `Tên miền "${currentHost}" chưa nằm trong danh sách Authorized Domains của dự án Firebase (${firebaseConfig.projectId}). Hãy thêm tên miền này trong Firebase Console → Authentication → Settings → Authorized domains, hoặc dùng Chế độ Cục bộ bên dưới để trải nghiệm ngay.`;
  }

  if (code === 'auth/popup-blocked') {
    return 'Trình duyệt đã chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup cho trang này rồi bấm đăng nhập lại.';
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Cửa sổ đăng nhập Google đã được đóng trước khi hoàn tất. Nếu Google báo "Ứng dụng chưa được xác minh / chưa cấp phép", hãy chọn "Nâng cao → Đi tới ứng dụng" hoặc thêm email của bạn vào mục Test users trong Google Cloud Console (OAuth consent screen).';
  }

  if (code === 'auth/operation-not-allowed') {
    return `Đăng nhập Google chưa được bật trong Firebase Authentication cho dự án ${firebaseConfig.projectId}.`;
  }

  return (
    rawMessage ||
    'Không thể đăng nhập bằng Google. Nếu Google thông báo ứng dụng chưa được cấp phép, hãy kiểm tra mục Test users trên OAuth Consent Screen hoặc sử dụng Chế độ Cục bộ bên dưới.'
  );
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
        'Không nhận được quyền lưu tệp Google Drive từ phiên đăng nhập. Vui lòng thử lại và tích chọn quyền truy cập Google Drive.'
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
