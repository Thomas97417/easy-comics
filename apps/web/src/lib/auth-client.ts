import { convexClient } from "@convex-dev/better-auth/client/plugins";
import type { QueryClient } from "@tanstack/react-query";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [convexClient()],
});

type SessionState = ReturnType<typeof authClient.useSession>;

// Indication pour la navigation uniquement. Convex valide les accès aux données.
function sessionStatus(state: SessionState): boolean | undefined {
  if (state.isPending || state.isRefetching || state.error) return;
  if (state.data === null) return false;
  if (new Date(state.data.session.expiresAt).getTime() > Date.now()) return true;
}

export function clientRouteAuth(queryClient: QueryClient, verify: () => Promise<boolean>) {
  const known = sessionStatus(authClient.$store.atoms.session.get());
  // Partager seulement la vérification en cours entre préchargement et clic.
  return known ?? queryClient.fetchQuery<boolean>({
    queryKey: ["route-session"],
    queryFn: verify,
    gcTime: 0,
  });
}
