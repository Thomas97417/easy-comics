import type { ConvexQueryClient } from "@convex-dev/react-query";
import { env } from "@my-better-t-app/env/web";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import "overlayscrollbars/overlayscrollbars.scriptingenabled.css";
import "@fontsource-variable/inter";
import headlineFont from "@fontsource/anton/files/anton-latin-400-normal.woff2?url";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@/lib/comic/fonts.css";
import "../index.css";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
  redirect,
  useLocation,
  useMatch,
  useRouteContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { createIsomorphicFn, createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getSessionCookie } from "better-auth/cookies";

import { PrivatePrefetchSession } from "@/components/private-prefetch-session";
import type { createPrivatePrefetch } from "@/lib/route-prefetch";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";
import { Toaster } from "@/components/ui/toast";
import { AgentNotifications } from "@/components/studio/agent/agent-notifications";
import { authClient, clientRouteAuth } from "@/lib/auth-client";
import type { createDiscoverHistory } from "@/lib/comic/discover-history";
import { followedSeriesLink } from "@/lib/comic/notifications";
import { getToken } from "@/lib/auth-server";

import Header from "../components/header";
import SiteFooter from "../components/site-footer";
import ErrorBoundary from "../components/error-boundary";
import NotFound from "../components/not-found";
import { ThemeProvider } from "@/components/theme-provider";

const requestOrigin = createIsomorphicFn()
  .server(() => new URL(getRequest().url).origin)
  .client(() => window.location.origin);

const getAuth = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  if (!getSessionCookie(request) && !request.headers.has("authorization")) return;
  return getToken();
});

const routesWithOverlayScrollbars = new Set([
  "/",
  "/decouvrir",
  "/createurs/$creatorId",
  "/mes-creations",
  "/bibliotheque",
  "/policy",
  "/settings",
  "/series/$seriesId",
  "/publications/$publicationId",
  "/terms",
]);

export interface RouterAppContext {
  discoverHistory: ReturnType<typeof createDiscoverHistory>;
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
  privatePrefetch: ReturnType<typeof createPrivatePrefetch>;
}

interface RootLoadContext {
  siteOrigin: string;
  unmatchedPath: boolean;
  hasOverlayScrollbars: boolean;
  isSettings: boolean;
  isAuthenticated: boolean;
  token: string | undefined;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  shellComponent: RootDocument,
  beforeLoad: async ({ context, matches, location }): Promise<RootLoadContext> => {
    const unmatchedPath = matches.some((match) => match.globalNotFound);
    const routeId = unmatchedPath ? undefined : matches.at(-1)?.routeId;
    const isSettings = routeId === "/settings";
    const search = new URLSearchParams(location.searchStr);
    // Les anciens e-mails doivent aussi retrouver le bon onglet après connexion.
    if (isSettings && search.get("section") === "notifications") {
      throw redirect({ ...followedSeriesLink, replace: true });
    }
    const isAuthPage = matches.some((match) => match.routeId === "/_auth");
    // La liste des brouillons de l’appareil est accessible sans compte.
    const privateCreation = routeId === "/mes-creations" && (search.has("publier") || search.has("statistiques"));
    const isPrivate = isSettings || routeId === "/bibliotheque" || privateCreation || routeId === "/notifications";
    let token: string | undefined;
    let isAuthenticated = false;
    if (!unmatchedPath && (isPrivate || isAuthPage)) {
      if (import.meta.env.SSR) {
        token = await getAuth();
        if (token) context.convexQueryClient.serverHttpClient?.setAuth(token);
        isAuthenticated = !!token;
      } else {
        isAuthenticated = await clientRouteAuth(context.queryClient, async () => !!(await getAuth()));
      }
    }
    // Au survol depuis une page publique, le contexte parent visible dans la route
    // enfant peut encore décrire la page active. Vérifier la destination ici.
    if (isPrivate && !isAuthenticated) {
      if (isSettings) throw redirect({ to: "/sign-in" });
      throw redirect({ to: "/sign-in", search: { retour: location.href } });
    }
    return {
      siteOrigin: env.VITE_SITE_URL ?? requestOrigin(),
      unmatchedPath,
      hasOverlayScrollbars: routeId !== undefined && routesWithOverlayScrollbars.has(routeId),
      isSettings,
      isAuthenticated,
      token,
    };
  },
  head: ({ match }) => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: match.context.unmatchedPath ? "Page introuvable — Trame" : "Trame",
      },
      // Seules les routes publiques remplacent cette directive.
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/trame.svg" },
      { rel: "preload", as: "font", type: "font/woff2", href: headlineFont, crossOrigin: "anonymous" },
    ],
  }),

  errorComponent: ErrorBoundary,
  notFoundComponent: NotFound,
});

function RootDocument({ children }: { children: ReactNode }) {
  const isReader = useMatch({
    from: "/publications/$publicationId",
    shouldThrow: false,
    select: (match) => match.status === "success",
  });
  const isStudio = useLocation({
    select: ({ pathname }) => pathname.replace(/\/+$/, "").toLowerCase() === "/atelier",
  });
  const { hasOverlayScrollbars, isSettings, convexQueryClient, privatePrefetch, token } = useRouteContext({ from: Route.id });
  const initializeScrollbars = hasOverlayScrollbars ? "" : undefined;

  useEffect(() => {
    if (!hasOverlayScrollbars) return;
    return attachSiteScrollbars(document.body);
  }, [hasOverlayScrollbars]);

  return (
    <html lang="fr" className="dark" data-overlayscrollbars-initialize={initializeScrollbars} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className={isStudio ? "studio-theme" : "site-theme"} data-overlayscrollbars-initialize={initializeScrollbars}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          <ConvexBetterAuthProvider client={convexQueryClient.convexClient} authClient={authClient} initialToken={token}>
            <PrivatePrefetchSession prefetch={privatePrefetch}>
              <AgentNotifications>
                {isStudio || isReader ? children : (
                  <div className="grid min-h-svh grid-rows-[auto_1fr_auto]">
                    <Header />
                    <div className="flex min-w-0 flex-col">{children}</div>
                    <SiteFooter />
                  </div>
                )}
              </AgentNotifications>
            </PrivatePrefetchSession>
          </ConvexBetterAuthProvider>
          <Toaster position={isStudio ? "bottom-left" : "bottom-right"} />
          {import.meta.env.DEV && isSettings && <TanStackRouterDevtools position="bottom-left" />}
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
