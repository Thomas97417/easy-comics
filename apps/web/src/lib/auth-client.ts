import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [convexClient()],
});

export function isKnownGuest() {
  if (import.meta.env.SSR) return false;

  // Lire le même état que useSession() depuis le routeur, hors de React.
  const session: ReturnType<typeof authClient.useSession> = authClient.$store.atoms.session.get();
  return session.data === null && !session.isPending && !session.isRefetching && !session.error;
}
