import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouteContext,
  useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { createServerFn } from "@tanstack/react-start";

import { Toaster } from "@/components/ui/sonner";
import { authClient } from "@/lib/auth-client";
import { getToken } from "@/lib/auth-server";

import Header from "../components/header";
import ErrorBoundary from "../components/error-boundary";
import NotFound from "../components/not-found";
import appCss from "../index.css?url";
import { ThemeProvider } from "@/components/theme-provider";

const getAuth = createServerFn({ method: "GET" }).handler(async () => {
  return await getToken();
});

export interface RouterAppContext {
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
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
        title: "Easy Comics",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),

  component: RootDocument,
  beforeLoad: async (ctx) => {
    const token = ctx.location.pathname === "/" ? undefined : await getAuth();
    if (token) {
      ctx.context.convexQueryClient.serverHttpClient?.setAuth(token);
    }
    return {
      isAuthenticated: !!token,
      token,
    };
  },
  errorComponent: ErrorBoundary,
  notFoundComponent: NotFound,
});

function RootDocument() {
  const context = useRouteContext({ from: Route.id });
  const isStudio = useRouterState({ select: (state) => state.matches.at(-1)?.routeId === "/" });
  return (
    <html lang={isStudio ? "fr" : "en"} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className={isStudio ? "studio-theme" : undefined}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          forcedTheme={isStudio ? "light" : undefined}
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          {isStudio ? (
            <Outlet />
          ) : (
            <ConvexBetterAuthProvider
              client={context.convexQueryClient.convexClient}
              authClient={authClient}
              initialToken={context.token}
            >
              <div className="grid h-svh grid-rows-[auto_1fr]">
                <Header />
                <div className="overflow-y-auto">
                  <Outlet />
                </div>
              </div>
            </ConvexBetterAuthProvider>
          )}
          <Toaster richColors />
          {!isStudio && <TanStackRouterDevtools position="bottom-left" />}
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
