import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.winchat.school",
  appName: "Cordy School",
  webDir: "dist",
  // `vite-plugin-singlefile` встраивает JS/CSS в dist/index.html,
  // поэтому дополнительные ассеты подгружать не нужно.
  android: {
    allowMixedContent: true,
  },
};

export default config;
