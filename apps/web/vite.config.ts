import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths(), tailwindcss(), tanstackStart(), viteReact()],
  optimizeDeps: {
    // Préparer les modules chargés à la demande pour éviter un rechargement du formulaire en développement.
    include: ["convex/browser", "date-fns", "react-day-picker", "react-day-picker/locale/fr"],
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
