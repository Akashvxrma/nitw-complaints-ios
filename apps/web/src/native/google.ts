// Google's web button refuses to run in a webview, so the app uses the phone's own Google sign-in.
import { Capacitor } from '@capacitor/core';
import { isNative } from './platform';

const env = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
const clientIds = () => ({ web: env(import.meta.env.VITE_GOOGLE_CLIENT_ID), ios: env(import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID) });

export function nativeGoogleReady(): boolean {
  const { web, ios } = clientIds();
  return isNative && !!web && (Capacitor.getPlatform() !== 'ios' || !!ios);
}

let started: Promise<void> | null = null;
async function plugin() {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  const { web, ios } = clientIds();
  // iOSServerClientId makes the token's audience the web client, the only one the API accepts. Android's always is.
  started ??= SocialLogin.initialize({
    google: { webClientId: web, iOSClientId: ios, iOSServerClientId: web, mode: 'online', skipAuthOnlyAuthorizationAfterSignIn: true },
  }).catch((error: unknown) => {
    started = null;
    throw error;
  });
  await started;
  return { SocialLogin };
}

const cancelled = (error: unknown) => (error as { code?: unknown } | null)?.code === 'USER_CANCELLED';

/** The ID token for the API to verify, or null when the person closed the sheet. */
export async function nativeGoogleIdToken(): Promise<string | null> {
  if (!nativeGoogleReady()) throw new Error('Google sign-in is not configured in this app.');
  let idToken: string | null = null;
  try {
    const { SocialLogin } = await plugin();
    // Always ask which account: a restored personal one would be refused again and again.
    const { result } = await SocialLogin.login({ provider: 'google', options: { forcePrompt: true } });
    if (result.responseType === 'online') idToken = result.idToken;
  } catch (error) {
    if (cancelled(error)) return null;
    throw new Error('Google sign-in did not work. Check your connection and try again.', { cause: error });
  }
  if (!idToken) throw new Error('Google did not confirm who you are. Try again.');
  return idToken;
}

/** Best effort: our own session has already ended, whatever Google says. */
export async function nativeGoogleSignOut(): Promise<void> {
  if (!nativeGoogleReady()) return;
  try {
    const { SocialLogin } = await plugin();
    await SocialLogin.logout({ provider: 'google' });
  } catch {
    // The next sign-in asks for the account again anyway.
  }
}
