import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CometLoader } from "@/components/funtok/CometLoader";
import { Logo } from "@/components/funtok/Logo";
import { supabase } from "@/integrations/supabase/client";
import { oauthTokensFromUrl } from "@/lib/native-oauth";

export const Route = createFileRoute("/auth-callback")({
  head: () => ({
    meta: [
      { title: "Finishing sign in — Streamy" },
      { name: "description", content: "Finish signing in to Streamy and return to videos, chat and live." },
      { property: "og:title", content: "Finishing sign in — Streamy" },
      { property: "og:description", content: "Finish signing in to Streamy and return to videos, chat and live." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const finish = async () => {
      const tokens = oauthTokensFromUrl(window.location.href);
      if (tokens) {
        const { error } = await supabase.auth.setSession(tokens);
        if (!active) return;
        if (error) {
          setFailed(true);
          return;
        }
        window.history.replaceState(null, "", "/auth-callback");
        await navigate({ to: "/", replace: true });
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session) await navigate({ to: "/", replace: true });
      else setFailed(true);
    };
    void finish();
    return () => { active = false; };
  }, [navigate]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <Logo />
      {failed ? (
        <>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground">Sign-in couldn't finish</h1>
            <p className="text-sm text-muted-foreground">The link may have expired. Request a new one and try again.</p>
          </div>
          <Link to="/auth" className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
            Back to sign in
          </Link>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3" role="status">
          <CometLoader label="Finishing sign in" />
          <p className="text-sm text-muted-foreground">Finishing sign in…</p>
        </div>
      )}
    </main>
  );
}
