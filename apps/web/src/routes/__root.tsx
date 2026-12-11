import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";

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

interface RootLoadContext {
  isSettings: boolean;
  hasAuthProvider: boolean;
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

  shellComponent: RootDocument,
  beforeLoad: async ({ context, matches }): Promise<RootLoadContext> => {
    const isNotFound = matches.some((match) => match.globalNotFound);
    const routeId = isNotFound ? undefined : matches.at(-1)?.routeId;
    const isSettings = routeId === "/settings";
    const hasAuthProvider = !isNotFound && (isSettings || matches.some((match) => match.routeId === "/_auth"));
    const token = hasAuthProvider ? await getAuth() : undefined;
    if (token) {
      context.convexQueryClient.serverHttpClient?.setAuth(token);
    }
    return {
      isSettings,
      hasAuthProvider,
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
  const { isSettings, hasAuthProvider, convexQueryClient, token } = useRouteContext({ from: Route.id });
  const content = hasAuthProvider ? (
    <ConvexBetterAuthProvider
      client={convexQueryClient.convexClient}
      authClient={authClient}
      initialToken={token}
    >
      {children}
    </ConvexBetterAuthProvider>
  ) : children;

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className={isStudio ? "studio-theme" : "site-theme"}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          forcedTheme={isStudio ? "light" : undefined}
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          {isStudio ? content : (
            <div className="grid min-h-svh grid-rows-[auto_1fr]">
              <Header />
              <div className="flex min-w-0 flex-col">{content}</div>
            </div>
          )}
          <Toaster richColors />
          {isSettings && <TanStackRouterDevtools position="bottom-left" />}
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
