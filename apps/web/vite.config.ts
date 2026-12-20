import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths(), tailwindcss(), tanstackStart(), viteReact()],
  optimizeDeps: {
    // Ce point d’entrée Convex est détecté après le premier scan de Vite.
    include: ["convex/browser"],
  },
  server: {
    port: 3001,
    // L’atelier peut être ouvert sur une autre adresse locale que le SITE_URL de Convex.
    proxy: {
      "^/comics/(draft|publication|agent|upload)(\\?|$)": {
        target: loadEnv(mode, ".", "VITE_").VITE_CONVEX_SITE_URL,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (request) => request.removeHeader("cookie"));
        },
      },
    },
  },
  ssr: {
    noExternal: ["@convex-dev/better-auth"],
  },
}));
