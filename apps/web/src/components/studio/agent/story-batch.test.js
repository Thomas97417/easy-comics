import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { applyBoard, proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { proposeReferences } from "@my-better-t-app/backend/agent/story-references";
import { withStudio } from "./conversations-test-utils";

const studio = run => withStudio(run, { supportsStoryEditing: true, scenario: "Début" });
const click = element => act(async () => fireEvent.click(element));
const accept = { name: "Tout accepter" };
const decided = agent => agent.mutations.filter(m => m === "agent/storyReview:decide");
const nodes = ["Arrivée", "Le test", "Le registre"].map((title, i) => ({ id: "new:" + i, title }));

async function offer({ agents, ui, agent, editor, send }, stale = false) {
  await click(agents());
  await ui.findByRole("textbox", { name: "Message à l’agent" });
  await send("Prépare la série, le chapitre et les fiches.");
  await waitFor(() => expect(agent.sent).toHaveLength(1));
  const { workspace, conversationKey } = agent.sent[0];
  const refs = { pages: editor.comic.pages };
  const make = async scope => {
    const plan = JSON.parse(workspace[scope]);
    if (stale && scope === "chapter") plan.summary = "Version ancienne";
    return proposeBoard(plan, { scope, threads: [], links: [], nodes, summary: "L’école" }, refs);
  };
  const cards = proposeReferences({ cards: [] }, [{ kind: "character", number: 0, name: "Lina", description: "Élève" }]);
  const storyProposals = [{ proposal: cards }, { proposal: await make("chapter") }, { proposal: await make("series") }];
  await act(async () => agent.finish(conversationKey, "Trois propositions.", {
    operations: [{ tool: "proposeStoryChanges", toolCall: true, status: "done", target: "Chapitre", detail: "3 cartes · 2 liens" }],
    trace: { cards: [] }, storyProposals,
  }));
  return ui.getByRole("button", accept);
}

test("tout accepter valide les trois blocs en une fois sans envoyer ni effacer le prochain message", () =>
  studio(async context => {
    const { editor, ui, agent, field, typeMessage, reopen } = context;
    const button = await offer(context);
    const input = field();
    typeMessage("Ensuite, la suite.");
    expect(button.closest("form")).toBeNull();
    expect(button.closest("article")).toBeNull();
    expect(ui.getByText("3 propositions à valider")).toBeTruthy();
    expect(ui.getAllByText("Arrivée → Puis → Le test")).toHaveLength(2);
    const change = spyOn(editor, "change");
    await click(button);
    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    expect(decided(agent)).toHaveLength(1);
    expect(editor.comic.scenario).toBe("L’école");
    for (const plan of [editor.comic.plot, editor.comic.seriesPlot]) {
      expect(plan.beats.map(beat => beat.title)).toEqual(nodes.map(node => node.title));
      expect(plan.links).toHaveLength(2);
    }
    expect(field()).toBe(input);
    expect(field().value).toBe("Ensuite, la suite.");
    expect(agent.sent).toHaveLength(1);
    expect(ui.queryByRole("button", accept)).toBeNull();
    expect(ui.getAllByText("Appliquée")).toHaveLength(3);
    const message = await reopen();
    await click(message.getByRole("button", { name: /1 étape effectuée/ }));
    expect(message.getAllByText(/Proposition appliquée/)).toHaveLength(3);
    expect(message.queryByRole("button", { name: "Relier les cartes" })).toBeNull();
  }));

test("les choix individuels sont préservés en acceptant le reste", () =>
  studio(async context => {
    const { ui, editor } = context;
    await offer(context);
    const area = within(ui.getByRole("region", { name: "Proposition · Série" }));
    await click(area.getByRole("button", { name: "Écarter" }));
    expect(ui.getByText("2 propositions à valider")).toBeTruthy();
    await click(ui.getByRole("button", accept));
    expect(area.getByText("Écartée")).toBeTruthy();
    expect(editor.comic.seriesPlot).toBeUndefined();
    await waitFor(() => expect(editor.comic.plot?.links).toHaveLength(2));
    expect(ui.getAllByText("Appliquée")).toHaveLength(2);
  }));

test("une trame périmée ou une fiche refusée laisse les deux trames intactes", async () => {
  for (const stale of [true, false]) await studio(async context => {
    const { ui, agent, editor } = context;
    const button = await offer(context, stale);
    const before = editor.comic;
    const previous = agent.client.mutation;
    const mutation = spyOn(agent.client, "mutation").mockImplementation(async (ref, args) => {
      if (getFunctionName(ref) === "agent/storyReview:decide") throw new Error("Fiche déjà modifiée");
      return previous(ref, args);
    });
    await click(button);
    await waitFor(() => expect(button.disabled).toBe(false));
    expect(mutation.mock.calls.filter(([ref]) => getFunctionName(ref) === "agent/storyReview:decide")).toHaveLength(stale ? 0 : 1);
    expect(editor.comic).toBe(before);
    expect(ui.getAllByText("À valider")).toHaveLength(3);
    expect(button.disabled).toBe(false);
    mutation.mockRestore();
  });
});

test("une ancienne proposition sans liens se complète sur demande, sans recréer les cartes", () =>
  studio(async ({ agents, ui, agent, editor, send, reopen }) => {
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await send("Prépare trois cartes.");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    const { workspace, conversationKey } = agent.sent[0];
    const plan = JSON.parse(workspace.chapter);
    const refs = { pages: editor.comic.pages };
    const proposal = await proposeBoard(plan, { scope: "chapter", nodes, independent: true, threads: [], links: [] }, refs);
    delete proposal.edit.independent;
    const { summary, ...plot } = await applyBoard(plan, proposal, refs);
    editor.comic = { ...editor.comic, plot };
    await act(async () => agent.finish(conversationKey, "Voici tes cartes.", {
      storyProposals: [{ proposal, outcome: "applied" }],
    }));
    const message = await reopen();
    expect(editor.comic.plot.links).toHaveLength(0);
    await click(message.getByRole("button", { name: "Relier les cartes" }));
    expect(editor.comic.plot.links).toHaveLength(2);
    expect(editor.comic.plot.beats).toEqual(plot.beats);
    expect(decided(agent)).toHaveLength(0);
  }));

test("les cartes manquantes d’une proposition acceptée peuvent être rétablies avec leurs identifiants", () =>
  studio(async context => {
    const { editor, ui, reopen } = context;
    const base = editor.comic;
    await click(await offer(context));
    await waitFor(() => expect(editor.comic.plot?.beats).toHaveLength(3));
    const accepted = editor.comic;
    editor.comic = { ...base, seriesPlot: accepted.seriesPlot };
    const message = await reopen();
    const chapter = within(message.getByRole("region", { name: "Proposition · Chapitre" }));
    await click(chapter.getByRole("button", { name: "Rétablir les cartes" }));
    await waitFor(() => expect(editor.comic.plot).toEqual(accepted.plot));
    expect(editor.comic.seriesPlot).toBe(accepted.seriesPlot);
    expect(ui.queryByRole("button", accept)).toBeNull();
  }));
