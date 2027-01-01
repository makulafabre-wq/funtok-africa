import { BannerAd } from "@/components/funtok/Ads";
import { AndroidDownload } from "@/components/funtok/AndroidDownload";
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Logo } from "@/components/funtok/Logo";
import { Button } from "@/components/ui/button";
import { authFeedback } from "@/lib/auth-feedback";
import { authReturnUrl, signInWithNativeGoogle } from "@/lib/native-oauth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Streamy" },
      { name: "description", content: "Sign in to Streamy to post, like and chat." },
      { property: "og:title", content: "Sign in — Streamy" },
      { property: "og:description", content: "Sign in to Streamy to post, like and chat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg aria-hidden="true" className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const returnUrl = () => authReturnUrl(Capacitor.isNativePlatform(), window.location.origin);

  const submit = async () => {
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      toast.error("Please enter your email and password");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setBusy(true);
    try {
      if (mode === "in") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) {
          if (error.code === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed")) {
            setConfirmationEmail(cleanEmail);
          }
          toast.error(authFeedback(error));
          return;
        }
        if (data.session) {
          toast.success("Welcome back!");
          await navigate({ to: "/" });
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: returnUrl() },
        });
        if (error) {
          toast.error(authFeedback(error));
          return;
        }
        if (data.session) {
          toast.success("Welcome to Streamy!");
          await navigate({ to: "/" });
        } else {
          setConfirmationEmail(cleanEmail);
          toast.success("Check your email to confirm your account.");
        }
      }
    } catch (err: unknown) {
      toast.error(authFeedback({ message: err instanceof Error ? err.message : "Authentication failed" }));
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!confirmationEmail || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: confirmationEmail,
        options: { emailRedirectTo: returnUrl() },
      });
      if (error) toast.error(authFeedback(error));
      else toast.success("Confirmation sent again. Check your inbox and spam folder.");
    } catch (err: unknown) {
      toast.error(authFeedback({ message: err instanceof Error ? err.message : "Couldn't resend confirmation" }));
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (Capacitor.isNativePlatform()) {
        const { error } = await signInWithNativeGoogle();
        if (error) toast.error(authFeedback(error));
        return;
      }

      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: authReturnUrl(false, window.location.origin),
        extraParams: { prompt: "select_account" },
      });
      if (result.error) {
        toast.error(authFeedback(result.error));
        return;
      }
      if (result.redirected) return;
      toast.success("Welcome to Streamy!");
      await navigate({ to: "/" });
    } catch (err: unknown) {
      toast.error(authFeedback({ message: err instanceof Error ? err.message : "Google sign-in failed" }));
    } finally {
      setBusy(false);
    }
  };

  if (confirmationEmail) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-6 text-center">
        <Logo />
        <div className="max-w-sm space-y-3">
          <h1 className="text-2xl font-bold text-foreground">Check your email</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            We sent a confirmation link to <span className="font-semibold text-foreground">{confirmationEmail}</span>.
            Open it to finish creating your account, then Streamy will sign you in.
          </p>
          <p className="text-xs text-muted-foreground">If it isn't in your inbox, check spam or junk.</p>
        </div>
        <div className="w-full max-w-sm space-y-3">
          <Button type="button" disabled={busy} onClick={() => void resendConfirmation()} className="h-12 w-full font-semibold shadow-glow">
            {busy ? "Please wait…" : "Resend confirmation"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => { setConfirmationEmail(null); setMode("in"); }}
            className="h-12 w-full text-sm text-muted-foreground"
          >
            Back to sign in
          </Button>
          <AndroidDownload />
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-6 py-10">
      <Logo />
      <div className="w-full max-w-sm space-y-4">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void signInWithGoogle()}
          className="h-12 w-full gap-2.5 border px-3 text-sm font-medium leading-5"
          style={{ backgroundColor: "#131314", borderColor: "#8E918F", color: "#E3E3E3" }}
        >
          <GoogleLogo />
          Continue with Google
        </Button>

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-3">
          <input aria-label="Email address" disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" placeholder="Email address" className="w-full rounded-lg bg-secondary px-4 py-3 text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" />
          <input aria-label="Password" disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} placeholder="Password" className="w-full rounded-lg bg-secondary px-4 py-3 text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" />
          <Button type="submit" disabled={busy} className="h-12 w-full font-semibold shadow-glow">
            {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode(mode === "in" ? "up" : "in")} className="h-auto w-full whitespace-normal py-2 text-center text-sm text-muted-foreground">
            {mode === "in" ? "New to Streamy? Create an account" : "Already have an account? Sign in"}
          </Button>
        </form>
        <AndroidDownload />
        <p className="text-center text-xs text-muted-foreground">Always the latest Android version.</p>
      </div>
      <div className="w-full max-w-sm"><BannerAd /></div>
    </main>
  );
}
