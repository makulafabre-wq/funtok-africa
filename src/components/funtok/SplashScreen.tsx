import { useEffect, useState } from "react";
import { Sparkle } from "lucide-react";

export function SplashScreen() {
  const [stage, setStage] = useState<"logo" | "text" | "tagline" | "fadeout" | "done">("done");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
    // Native launch hands off after the first React frame; navigation never repeats it.
    void import("@capacitor/core").then(async ({ Capacitor }) => {
      if (Capacitor.isNativePlatform()) {
        const { SplashScreen: NativeSplash } = await import("@capacitor/splash-screen");
        requestAnimationFrame(() => { void NativeSplash.hide(); });
      }
    }).catch(() => undefined);
    try {
      if (sessionStorage.getItem("funtok_splash_seen")) return;
      sessionStorage.setItem("funtok_splash_seen", "1");
    } catch {}
    setStage("logo");
    const timers = [
      setTimeout(() => setStage("text"), 250),
      setTimeout(() => setStage("tagline"), 650),
      setTimeout(() => setStage("fadeout"), 2200),
      setTimeout(() => setStage("done"), 2700),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  if (!hydrated || stage === "done") return null;

  const isFadingOut = stage === "fadeout";
  const showText = stage === "text" || stage === "tagline" || stage === "fadeout";
  const showTagline = stage === "tagline" || stage === "fadeout";

  return (
    <div
      aria-hidden="true"
      className={`splash-screen fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background px-4 transition-opacity duration-500 ease-out select-none pointer-events-none ${
        isFadingOut ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center justify-center gap-4">
        <div className="relative flex h-24 w-24 items-center justify-center rounded-[28px] bg-brand shadow-glow transition-transform duration-700 ease-out">
          <Sparkle className="h-12 w-12 fill-primary-foreground text-primary-foreground drop-shadow-md" />
          <span className="absolute -bottom-1 left-3 h-3 w-3 rotate-45 bg-accent" />
        </div>

        <div className="overflow-hidden pt-1">
          <h1
            className={`font-display text-4xl font-extrabold text-foreground transition-all duration-700 ease-out ${
              showText
                ? "translate-y-0 opacity-100 scale-100"
                : "translate-y-4 opacity-0 scale-95"
            }`}
          >
            Streamy
          </h1>
        </div>

        <div className="min-h-12 text-center">
          {showTagline && (
            <p className="splash-tagline flex flex-wrap justify-center gap-x-1.5 text-sm font-semibold">
              {"Infinite happiness and save data".split(" ").map((word, index) => (
                <span key={word} className={`splash-word ${index < 2 ? "text-accent" : "text-primary"}`}>{word}</span>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
