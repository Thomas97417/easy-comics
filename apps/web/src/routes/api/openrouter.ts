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
        const title = connected ? "OpenRouter connecté" : "Connexion OpenRouter interrompue";
        const message = connected
          ? "Vous pouvez fermer cette fenêtre."
          : "Fermez cette fenêtre et réessayez depuis Trame.";
        return new Response(
          `<!doctype html>
          <html lang="fr">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="color-scheme" content="light dark">
              <title>${title} — Trame</title>
              <link rel="icon" href="/trame.svg" type="image/svg+xml">
              <style>
                body { max-width: 32rem; margin: 2rem auto; padding: 0 1.25rem; font: 1rem/1.5 system-ui; }
                header { display: flex; align-items: center; gap: .5rem; font-size: 1.25rem; font-weight: 800; }
                h1 { margin: 2rem 0 .5rem; padding-inline-start: .65rem; border-inline-start: .25rem solid #ff4b23; font-size: 1.5rem; line-height: 1.2; }
                p { margin: 0; }
              </style>
            </head>
            <body>
              <header><img src="/trame.svg" alt="" width="34" height="28">Trame</header>
              <main><h1>${title}</h1><p>${message}</p></main>
              <script>history.replaceState(null,"","/api/openrouter");${connected ? "window.close()" : ""}</script>
            </body>
          </html>`,
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "X-Robots-Tag": "noindex, nofollow",
              "Referrer-Policy": "no-referrer",
            },
          },
        );
      },
    },
  },
});
