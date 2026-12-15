import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export class UnauthorizedDomainError extends Error {
  hostname: string;
  consoleUrl: string;

  constructor(hostname: string) {
    const consoleUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
      firebaseConfig.projectId
    )}/authentication/settings`;
    super(
      `目前網域「${hostname}」尚未加入 Firebase（${firebaseConfig.projectId}）的已授權網域（auth/unauthorized-domain）。請將此網域加入 Firebase Authentication → Settings → Authorized domains 後再登入。`
    );
    this.name = 'UnauthorizedDomainError';
    this.hostname = hostname;
    this.consoleUrl = consoleUrl;
  }
}

export class InsufficientScopeError extends Error {
  constructor(
    message = 'Google 授權未包含試算表讀寫權限。請點選「重新授權試算表權限」，並在 Google 登入彈窗中勾選「查看、編輯、建立及刪除您的所有 Google 試算表」核取方塊後再按繼續。'
  ) {
    super(message);
    this.name = 'InsufficientScopeError';
  }
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

function buildSheetsProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SHEETS_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
  });
  return provider;
}

// Keep access token strictly in memory (never in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

async function verifyTokenHasSheetsScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return true; // If tokeninfo is unreachable, let Sheets API validate
    const data = await res.json();
    const grantedScopes = String(data.scope || '');
    return grantedScopes.includes('https://www.googleapis.com/auth/spreadsheets');
  } catch {
    return true;
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const provider = buildSheetsProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('無法取得 Google 授權存取權杖，請確認已允許試算表讀寫權限。');
    }

    const hasScope = await verifyTokenHasSheetsScope(credential.accessToken);
    if (!hasScope) {
      cachedAccessToken = null;
      throw new InsufficientScopeError();
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = (err as { message?: string })?.message || '';
    if (code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(msg)) {
      const hostname =
        typeof window !== 'undefined' ? window.location.hostname : '目前網址';
      throw new UnauthorizedDomainError(hostname);
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('登入彈窗被瀏覽器封鎖，請允許彈出式視窗後再重試。');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('已關閉 Google 登入視窗，若需同步試算表請再點一次登入。');
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const logout = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};
