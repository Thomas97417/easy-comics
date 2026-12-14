import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { OverlayScrollbars } from "overlayscrollbars";
import "overlayscrollbars/overlayscrollbars.scriptingenabled.css";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@/lib/comic/fonts.css";
import "../index.css";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
  useLocation,
  useRouteContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getSessionCookie } from "better-auth/cookies";

import { Toaster } from "@/components/ui/sonner";
import { AgentNotifications } from "@/components/studio/agent/agent-notifications";
import { authClient, clientRouteAuth } from "@/lib/auth-client";
import { getToken } from "@/lib/auth-server";

import Header from "../components/header";
import SiteFooter from "../components/site-footer";
import ErrorBoundary from "../components/error-boundary";
import NotFound from "../components/not-found";
import { ThemeProvider } from "@/components/theme-provider";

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
  "/settings",
  "/series/$seriesId",
  "/publications/$publicationId",
]);

export interface RouterAppContext {
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
}

interface RootLoadContext {
  hasOverlayScrollbars: boolean;
  isSettings: boolean;
  isAuthenticated: boolean;
  token: string | undefined;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Trame",
      },
    ],
    links: [{ rel: "icon", type: "image/svg+xml", href: "/trame.svg" }],
  }),

  shellComponent: RootDocument,
  beforeLoad: async ({ context, matches }): Promise<RootLoadContext> => {
    const isNotFound = matches.some((match) => match.globalNotFound);
    const routeId = isNotFound ? undefined : matches.at(-1)?.routeId;
    const isSettings = routeId === "/settings";
    const isAuthPage = matches.some((match) => match.routeId === "/_auth");
    const needsAuth = !isNotFound && (
      isSettings || routeId === "/mes-creations" || routeId === "/notifications" || isAuthPage
    );
    let token: string | undefined;
    let isAuthenticated = false;
    if (needsAuth) {
      if (import.meta.env.SSR) {
        token = await getAuth();
        if (token) context.convexQueryClient.serverHttpClient?.setAuth(token);
        isAuthenticated = !!token;
      } else {
        isAuthenticated = await clientRouteAuth(context.queryClient, async () => !!(await getAuth()));
      }
    }
    return {
      hasOverlayScrollbars: routeId !== undefined && routesWithOverlayScrollbars.has(routeId),
      isSettings,
      isAuthenticated,
      token,
    };
  },
  errorComponent: ErrorBoundary,
  notFoundComponent: NotFound,
});

function RootDocument({ children }: { children: ReactNode }) {
  const isStudio = useLocation({
    select: ({ pathname }) => pathname.replace(/\/+$/, "").toLowerCase() === "/atelier",
  });
  const { hasOverlayScrollbars, isSettings, convexQueryClient, token } = useRouteContext({ from: Route.id });
  const initializeScrollbars = hasOverlayScrollbars ? "" : undefined;

  useEffect(() => {
    if (!hasOverlayScrollbars) return;
    const scrollbars = OverlayScrollbars(document.body, {
      scrollbars: {
        theme: "site-scrollbar",
        clickScroll: "instant",
        autoHide: "scroll",
        autoHideDelay: 1200,
        autoHideSuspend: true,
      },
    });
    return () => scrollbars.destroy();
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
            <AgentNotifications>
              {isStudio ? children : (
                <div className="grid min-h-svh grid-rows-[auto_1fr_auto]">
                  <Header />
                  <div className="flex min-w-0 flex-col">{children}</div>
                  <SiteFooter />
                </div>
              )}
            </AgentNotifications>
          </ConvexBetterAuthProvider>
          <Toaster richColors position={isStudio ? "bottom-left" : "bottom-right"} />
          {import.meta.env.DEV && isSettings && <TanStackRouterDevtools position="bottom-left" />}
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
