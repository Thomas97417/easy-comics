import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { authClient, clientRouteAuth } from "./auth-client";

const signedIn = { data: { session: { expiresAt: new Date(Date.now() + 60_000) } } };
const signedOut = { data: null };

afterEach(() => mock.restore());

test("le routeur réutilise la session courante et tient compte de la déconnexion", async () => {
  const client = new QueryClient();
  const state = spyOn(authClient.$store.atoms.session, "get").mockReturnValue(signedIn);
  const verify = mock(async () => true);
  expect(await clientRouteAuth(client, verify)).toBe(true);
  state.mockReturnValue(signedOut);
  expect(await clientRouteAuth(client, verify)).toBe(false);
  expect(verify).not.toHaveBeenCalled();
});

test("une session incertaine ou expirée est vérifiée une fois pour les navigations simultanées", async () => {
  const client = new QueryClient();
  const state = spyOn(authClient.$store.atoms.session, "get");
  for (const snapshot of [
    { ...signedOut, isPending: true },
    { ...signedIn, isRefetching: true },
    { ...signedOut, error: new Error() },
    { data: { session: { expiresAt: new Date(0) } } },
  ]) {
    state.mockReturnValue(snapshot);
    const verify = mock(async () => false);
    const results = await Promise.all([clientRouteAuth(client, verify), clientRouteAuth(client, verify)]);
    expect(results).toEqual([false, false]);
    expect(verify).toHaveBeenCalledTimes(1);
  }
  client.clear();
});
