import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.funtok.app",
  appName: "Funtok",
  webDir: ".output/public",
  backgroundColor: "#000000",
  android: {
    minWebViewVersion: 111,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 3000,
      backgroundColor: "#000000",
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_INSIDE",
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    SystemBars: {
      hidden: false,
      style: "DARK",
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
    },
    AdMob: {
      appId: "ca-app-pub-3877753844959715~4589245523",
    },
  },
};

export default config;
