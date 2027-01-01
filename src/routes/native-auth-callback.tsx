import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CometLoader } from "@/components/funtok/CometLoader";
import { Logo } from "@/components/funtok/Logo";
import { buildNativeOAuthDeepLink, oauthTokensFromUrl } from "@/lib/native-oauth";

export const Route = createFileRoute("/native-auth-callback")({
  head: () => ({
    meta: [
      { title: "Return to Streamy" },
      { name: "description", content: "Return to the Streamy Android app after signing in." },
      { property: "og:title", content: "Return to Streamy" },
      { property: "og:description", content: "Return to the Streamy Android app after signing in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NativeAuthCallbackPage,
});

function NativeAuthCallbackPage() {
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const tokens = oauthTokensFromUrl(window.location.href);
    if (!tokens) {
      setFailed(true);
      return;
    }
    const target = buildNativeOAuthDeepLink(tokens);
    setDeepLink(target);
    window.history.replaceState(null, "", "/native-auth-callback");
    window.location.replace(target);
  }, []);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <Logo />
      {failed ? (
        <>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground">This sign-in link is incomplete</h1>
            <p className="text-sm text-muted-foreground">Go back to Streamy and try signing in again.</p>
          </div>
          <Link to="/auth" className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
            Back to sign in
          </Link>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-3" role="status">
            <CometLoader label="Returning to Streamy" />
            <h1 className="text-xl font-semibold text-foreground">Returning to Streamy…</h1>
            <p className="text-sm text-muted-foreground">Your sign-in will finish inside the app.</p>
          </div>
          {deepLink && (
            <a href={deepLink} className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
              Open Streamy
            </a>
          )}
        </>
      )}
    </main>
  );
}
