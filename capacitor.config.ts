import type { CapacitorConfig } from "@capacitor/cli";

// Phone app = our built web app (dist/) inside an Android WebView. Nothing is loaded from the internet.
const config: CapacitorConfig = {
  appId: "com.freeground.app",
  appName: "Free Ground",
  webDir: "dist",
  server: { androidScheme: "https" },
};
export default config;
