import { createFileRoute } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { fetchAuthAction } from "@/lib/auth-server";

export const Route = createFileRoute("/api/openrouter")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const connected =
          code &&
          state &&
          (await fetchAuthAction(api.agent.oauth.finish, { code, state })
            .then(() => true)
            .catch(() => false));
        const message = connected
          ? "OpenRouter est connecté. Vous pouvez fermer cette fenêtre."
          : "La connexion a échoué ou a été annulée. Fermez cette fenêtre et réessayez depuis Easy Comics.";
        return new Response(
          `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Easy Comics</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <body style="font:16px/1.6 system-ui;padding:8vw"><h2>Easy Comics</h2><p>${message}</p>
          <script>history.replaceState(null,"","/api/openrouter");${connected ? "window.close()" : ""}</script></body></html>`,
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Referrer-Policy": "no-referrer",
            },
          },
        );
      },
    },
  },
});
