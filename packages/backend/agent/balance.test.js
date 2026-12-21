import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, provider, restoreMocks, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

test("le solde utilise uniquement la clé OpenRouter du compte connecté", async () => {
  const { t, alice, bob } = await setup();
  const calls = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({
    data: { total_credits: 25, total_usage: 4.25, grant_credits: 10, grant_usage: 3, label: "privé" },
  }));
  await expect(t.action(agent.openrouter.balance, {})).rejects.toThrow("Connectez-vous");
  await bob.action(agent.providerKeys.save, { provider: "gemini", apiKey: "test-gemini" });
  expect(await bob.action(agent.openrouter.balance, {})).toBeNull();
  expect(calls).not.toHaveBeenCalled();

  expect(await alice.action(agent.openrouter.balance, {})).toEqual({ remaining: 20.75, grants: 7 });
  const request = new Request(...calls.mock.calls[0]);
  expect(request.url).toBe("https://openrouter.ai/api/v1/credits");
  expect(request.method).toBe("GET");
  expect(request.headers.get("authorization")).toBe("Bearer test-only");
  await alice.mutation(agent.keys.disconnect, {});
  expect(await alice.action(agent.openrouter.balance, {})).toBeNull();
  expect(calls).toHaveBeenCalledTimes(1);
});

test("les soldes nuls ou négatifs restent distincts d’un solde inaccessible", async () => {
  const { alice } = await setup();
  spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ data: { total_credits: 5, total_usage: 5 } }))
    .mockResolvedValueOnce(Response.json({ data: { total_credits: 5, total_usage: 5.25 } }))
    .mockResolvedValueOnce(Response.json({ data: { total_credits: 5, total_usage: null } }))
    .mockResolvedValueOnce(Response.json({ error: "privé" }, { status: 403 }));
  const balance = () => alice.action(agent.openrouter.balance, {});
  expect(await balance()).toEqual({ remaining: 0 });
  expect(await balance()).toEqual({ remaining: -0.25 });
  expect(await balance()).toBeNull();
  expect(await balance()).toBeNull();
});

test("une panne d’OpenRouter ne divulgue pas l’erreur et les lectures répétées sont limitées", async () => {
  const { alice } = await setup();
  const calls = spyOn(globalThis, "fetch").mockRejectedValue(new Error("erreur privée"));
  for (let i = 0; i < 22; i++) expect(await alice.action(agent.openrouter.balance, {})).toBeNull();
  expect(calls).toHaveBeenCalledTimes(20);
});

test("le solde évolue à la réponse puis à chaque illustration, même avant la fin du lot", async () => {
  const { alice, bob, queued, timeouts } = await setup();
  const revision = async () => (await alice.query(agent.keys.connection, {})).balanceRevision;
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  expect(await revision()).toBeUndefined();
  await queued.shift()();
  expect(await revision()).toBe(1);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  expect(await revision()).toBe(1);
  await queued.shift()();
  expect(await revision()).toBe(2);
  await queued.shift()();
  expect(await revision()).toBe(3);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  for (const timeout of timeouts) await timeout();
  expect(await revision()).toBe(3);
  expect((await bob.query(agent.keys.connection, {})).balanceRevision).toBeUndefined();
});

test("une réponse sans illustration signale une seule actualisation du solde", async () => {
  const { alice, queued } = await setup();
  provider({ message: "Une idée de scénario.", commands: [] });
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await alice.query(agent.keys.connection, {})).balanceRevision).toBe(1);
});
