import { supabase } from "@/integrations/supabase/client";
import { APP_SERVER_ORIGIN } from "@/lib/native-rpc";

export const NATIVE_OAUTH_SCHEME = "com.funtok.app";
export const NATIVE_OAUTH_RETURN_URL = `${APP_SERVER_ORIGIN}/native-auth-callback`;
const NATIVE_OAUTH_PREFIX = `${NATIVE_OAUTH_SCHEME}://oauth-callback`;

export type OAuthTokens = { access_token: string; refresh_token: string };

/**
 * Split a URL into its query and fragment by hand.
 * Older Android WebViews (before Chrome 130) don't parse custom-scheme links
 * like com.funtok.app://oauth-callback?... correctly with `new URL`, so we never rely on it here.
 */
function paramsFromUrl(rawUrl: string): [URLSearchParams, URLSearchParams] {
  const text = String(rawUrl || "");
  const hashAt = text.indexOf("#");
  const beforeHash = hashAt >= 0 ? text.slice(0, hashAt) : text;
  const hash = hashAt >= 0 ? text.slice(hashAt + 1) : "";
  const queryAt = beforeHash.indexOf("?");
  const query = queryAt >= 0 ? beforeHash.slice(queryAt + 1) : "";
  return [new URLSearchParams(query), new URLSearchParams(hash)];
}

/** Read tokens from either the query string or the URL fragment. */
export function oauthTokensFromUrl(rawUrl: string): OAuthTokens | null {
  try {
    const [query, fragment] = paramsFromUrl(rawUrl);
    const accessToken = query.get("access_token") ?? fragment.get("access_token");
    const refreshToken = query.get("refresh_token") ?? fragment.get("refresh_token");
    return accessToken && refreshToken ? { access_token: accessToken, refresh_token: refreshToken } : null;
  } catch {
    return null;
  }
}

export function nativeOAuthTokensFromDeepLink(rawUrl: string): OAuthTokens | null {
  const text = String(rawUrl || "").trim();
  if (text.slice(0, NATIVE_OAUTH_PREFIX.length).toLowerCase() !== NATIVE_OAUTH_PREFIX) return null;
  const next = text.charAt(NATIVE_OAUTH_PREFIX.length);
  if (next && next !== "?" && next !== "#" && next !== "/") return null;
  return oauthTokensFromUrl(text);
}

export function buildNativeOAuthDeepLink(tokens: OAuthTokens): string {
  const params = new URLSearchParams({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
  });
  return `${NATIVE_OAUTH_PREFIX}?${params.toString()}`;
}

/** Confirmation links opened from Android return through the published callback. */
export function authReturnUrl(isNative: boolean, webOrigin: string): string {
  return isNative ? NATIVE_OAUTH_RETURN_URL : `${webOrigin.replace(/\/$/, "")}/auth-callback`;
}

/** Use the managed Google broker on the public origin, then deep-link back to the APK. */
export function nativeGoogleBrokerUrl(state: string): string {
  const url = new URL(`${APP_SERVER_ORIGIN}/~oauth/initiate`);
  url.search = new URLSearchParams({ provider: "google", redirect_uri: NATIVE_OAUTH_RETURN_URL, prompt: "select_account", state }).toString();
  return url.href;
}

function randomState(): string {
  const c = typeof crypto !== "undefined" ? (crypto as Crypto & { randomUUID?: () => string }) : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export async function signInWithNativeGoogle(): Promise<{ error: Error | null }> {
  try {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: nativeGoogleBrokerUrl(randomState()) });
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error("Couldn't open Google sign-in") };
  }
}

type NativeOAuthCallbacks = {
  onSignedIn: () => void;
  onError: (message: string) => void;
};

/** Handle both warm deep links and a cold launch from the OAuth/email callback. */
export function registerNativeOAuthListener({ onSignedIn, onError }: NativeOAuthCallbacks): () => void {
  let active = true;
  let removeListener: (() => Promise<void>) | undefined;
  const consumed = new Set<string>();

  const consume = async (rawUrl: string) => {
    if (!active || consumed.has(rawUrl)) return;
    const tokens = nativeOAuthTokensFromDeepLink(rawUrl);
    if (!tokens) return;
    consumed.add(rawUrl);
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.close().catch(() => undefined);
    } catch {
      // Closing the browser is optional; keep signing in.
    }
    const { error } = await supabase.auth.setSession(tokens);
    if (!active) return;
    if (error) onError("Couldn't finish sign-in. Please try again.");
    else onSignedIn();
  };

  void (async () => {
    const [{ Capacitor }, { App }] = await Promise.all([
      import("@capacitor/core"),
      import("@capacitor/app"),
    ]);
    if (!active || !Capacitor.isNativePlatform()) return;

    const listener = await App.addListener("appUrlOpen", ({ url }) => {
      void consume(url);
    });
    if (!active) {
      await listener.remove();
      return;
    }
    removeListener = () => listener.remove();

    const launch = await App.getLaunchUrl();
    if (launch?.url) await consume(launch.url);
  })().catch(() => {
    if (active) onError("Couldn't finish sign-in. Please try again.");
  });

  return () => {
    active = false;
    if (removeListener) void removeListener();
  };
}
