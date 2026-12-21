import { ConvexQueryClient } from "@convex-dev/react-query";
import { env } from "@my-better-t-app/env/web";
import { QueryClient } from "@tanstack/react-query";
import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import Loader from "./components/loader";
import { createDiscoverHistory } from "./lib/comic/discover-history";
import { prefetchLifetime } from "./lib/comic/route-lists";
import { createPrivatePrefetch } from "./lib/route-prefetch";
import "./index.css";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const convexUrl = env.VITE_CONVEX_URL;
  if (!convexUrl) {
    throw new Error("VITE_CONVEX_URL is not set");
  }

  const convexQueryClient = new ConvexQueryClient(convexUrl);

  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
      },
    },
  });
  convexQueryClient.connect(queryClient);

  const discoverHistory = createDiscoverHistory();
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadDelay: 120,
    // La fraîcheur des données est gérée par Convex et TanStack Query.
    defaultPreloadStaleTime: 0,
    defaultPreloadGcTime: prefetchLifetime,
    defaultPendingComponent: () => <Loader />,
    defaultNotFoundComponent: () => <div>Not Found</div>,
    context: {
      queryClient,
      convexQueryClient,
      discoverHistory,
      privatePrefetch: createPrivatePrefetch(convexQueryClient.convexClient, queryClient),
    },
  });
  router.subscribe("onBeforeNavigate", discoverHistory.navigate);

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
