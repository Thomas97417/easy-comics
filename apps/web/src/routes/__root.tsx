import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouteContext,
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
  beforeLoad: async ({ context, matches }) => {
    const routeId = matches.at(-1)?.routeId;
    const isComicPage = routeId === "/" || routeId === "/atelier";
    const isAuthPage = matches.some((match) => match.routeId === "/_auth");
    const token = isComicPage ? undefined : await getAuth();
    if (token) {
      context.convexQueryClient.serverHttpClient?.setAuth(token);
    }
    return {
      isComicPage,
      isAuthPage,
      isAuthenticated: !!token,
      token,
    };
  },
  errorComponent: ErrorBoundary,
  notFoundComponent: NotFound,
});

function RootDocument() {
  const { isAuthPage, isComicPage, convexQueryClient, token } = useRouteContext({ from: Route.id });
  return (
    <html lang={isComicPage || isAuthPage ? "fr" : "en"} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className={isComicPage ? "studio-theme" : undefined}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          forcedTheme={isComicPage ? "light" : undefined}
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          {isComicPage ? (
            <Outlet />
          ) : (
            <ConvexBetterAuthProvider
              client={convexQueryClient.convexClient}
              authClient={authClient}
              initialToken={token}
            >
              {isAuthPage ? (
                <Outlet />
              ) : (
                <div className="grid h-svh grid-rows-[auto_1fr]">
                  <Header />
                  <div className="overflow-y-auto">
                    <Outlet />
                  </div>
                </div>
              )}
            </ConvexBetterAuthProvider>
          )}
          <Toaster richColors />
          {!isComicPage && !isAuthPage && <TanStackRouterDevtools position="bottom-left" />}
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
