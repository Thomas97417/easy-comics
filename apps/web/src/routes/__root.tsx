import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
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

import { Toaster } from "@/components/ui/sonner";
import { AgentNotifications } from "@/components/studio/agent/agent-notifications";
import { authClient } from "@/lib/auth-client";
import { getToken } from "@/lib/auth-server";

import Header from "../components/header";
import SiteFooter from "../components/site-footer";
import ErrorBoundary from "../components/error-boundary";
import NotFound from "../components/not-found";
import { ThemeProvider } from "@/components/theme-provider";

const getAuth = createServerFn({ method: "GET" }).handler(async () => {
  return await getToken();
});

export interface RouterAppContext {
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
}

interface RootLoadContext {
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
    const needsToken = !isNotFound && (
      isSettings || routeId === "/mes-creations" || routeId === "/notifications" ||
      matches.some((match) => match.routeId === "/_auth")
    );
    const token = needsToken ? await getAuth() : undefined;
    if (token) {
      context.convexQueryClient.serverHttpClient?.setAuth(token);
    }
    return {
      isSettings,
      isAuthenticated: !!token,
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
  const { isSettings, convexQueryClient, token } = useRouteContext({ from: Route.id });

  return (
    <html lang="fr" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className={isStudio ? "studio-theme" : "site-theme"}>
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
