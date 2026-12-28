import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { proposeReferences } from "@my-better-t-app/backend/agent/story-references";
import { withStudio } from "./conversations-test-utils";

const click = element => act(async () => fireEvent.click(element));

test("le chat soumet les cartes de Trame et permet d’accepter le chapitre indépendamment des fiches", () =>
  withStudio(async ({ agents, ui, agent, editor, send, reopen }) => {
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    expect(ui.getByRole("button", { name: "Construire la trame" })).toBeTruthy();
    await send("Prépare l’arrivée au port.");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    const { workspace, conversationKey } = agent.sent[0];
    const chapter = JSON.parse(workspace.chapter);
    expect(chapter.summary).toBe("Version initiale");
    expect(JSON.parse(workspace.series).beats).toEqual([]);
    const usage = { startedAt: Date.now(), calls: 1, tokens: 0 };
    const card = (text, prepared) => ({ scope: "chapter", earlier: 0, prepared,
      items: [{ label: "Scène", title: "L’arrivée", text }] });
    await act(async () => agent.progress(conversationKey, "", {
      ...usage, preparingTool: "proposeStoryChanges", writing: [card("Le quai est", false)],
    }));
    const preview = name => ui.getByRole("region", { name: "Brouillon · " + name });
    expect(within(preview("Chapitre")).getByText("Le quai est")).toBeTruthy();
    expect(preview("Chapitre").getAttribute("aria-busy")).toBe("true");
    await act(async () => agent.progress(conversationKey, "L’arrivée prépare", {
      ...usage, liveNote: "Je joue sur le silence.", writing: [card("Le quai est désert.", true), {
        scope: "references", earlier: 0, prepared: true, items: [{ label: "Style", title: "Nocturne", text: "Brume" }],
      }],
    }));
    expect(within(preview("Chapitre")).getByText("Le quai est désert.")).toBeTruthy();
    expect(preview("Chapitre").getAttribute("aria-busy")).toBe("false");
    expect(within(preview("Références")).getByText("Brume")).toBeTruthy();
    expect(ui.getByText(/Je joue sur le silence/)).toBeTruthy();
    expect(ui.getByText("L’arrivée prépare").getAttribute("aria-busy")).toBe("true");
    expect(ui.queryByRole("button", { name: /^(Appliquer|Écarter)$/ })).toBeNull();
    expect(editor.comic.scenario).toBe("Version initiale");
    expect(agent.mutations).not.toContain("agent/storyReview:decide");
    const proposal = await proposeBoard(chapter, {
      scope: "chapter", threads: [], summary: "Le quai est désert.",
      nodes: [{ id: "new:a", title: "L’arrivée" }, { id: "new:b", title: "Le départ" }],
      links: [{ from: "new:a", to: "new:b", relation: "Provoque" }],
    }, { pages: editor.comic.pages });
    const cards = proposeReferences({ cards: [] }, [{ kind: "style", number: 0, name: "Nocturne", description: "Brume" }]);
    await act(async () => agent.finish(conversationKey, "L’arrivée prépare le départ.", {
      operations: [{ tool: "readStoryGraph", toolCall: true, status: "done", target: "Chapitre", board: { scope: "chapter" } },
        { tool: "proposeStoryChanges", toolCall: true, status: "done", target: "Chapitre", detail: "2 cartes · 1 lien" }],
      trace: { cards: [] }, storyProposals: [{ proposal }, { proposal: cards }],
    }));
    expect(ui.queryByRole("region", { name: /^Brouillon ·/ })).toBeNull();
    expect(ui.getAllByText("L’arrivée prépare le départ.")).toHaveLength(1);
    expect(editor.comic.plot).toBeUndefined();
    expect(ui.queryByText(/Garder comme idée du chapitre/)).toBeNull();
    const area = name => within(ui.getByRole("region", { name: "Proposition · " + name }));
    expect(area("Chapitre").getByText("Version initiale")).toBeTruthy();
    expect(area("Chapitre").getByText("L’arrivée → Provoque → Le départ")).toBeTruthy();
    await click(area("Références").getByRole("button", { name: "Écarter" }));
    expect(area("Références").getByText("Écartée")).toBeTruthy();
    await click(area("Chapitre").getByRole("button", { name: "Appliquer" }));
    await waitFor(() => expect(area("Chapitre").getByText("Appliquée")).toBeTruthy());
    expect(editor.comic.scenario).toBe("Le quai est désert.");
    expect(editor.comic.plot.links[0].to).toBe(editor.comic.plot.beats[1].id);
    expect(agent.mutations.filter(m => m === "agent/storyReview:decide")).toHaveLength(2);
    const message = await reopen();
    expect(message.queryByRole("button", { name: "Appliquer" })).toBeNull();
    expect(message.getByText("Appliquée")).toBeTruthy();
    await click(message.getByRole("button", { name: /2 étapes effectuées/ }));
    expect(message.getByText("Lecture de la trame")).toBeTruthy();
    expect(message.getByText(/Chapitre · 4 changements · Proposition appliquée/)).toBeTruthy();
    expect(message.getByText(/Références · 1 changement · Proposition écartée/)).toBeTruthy();
    expect(message.getByText(/2 cartes · 1 lien/)).toBeTruthy();
    expect(message.getByRole("button", { name: /Chapitre.*Ouvrir dans Trame/ })).toBeTruthy();
  }, { supportsStoryEditing: true, scenario: "Version initiale" }));

test("désactiver Trame retire les deux graphes et les extraits de la demande", () =>
  withStudio(async ({ agents, ui, agent, send }) => {
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await click(ui.getByRole("button", { name: /^Références ·/ }));
    await click(ui.getByRole("switch", { name: "Partager la trame avec l’agent" }));
    await click(ui.getByRole("button", { name: "Retour à la conversation" }));
    await send("Fais une fiche de personnage.");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    expect(agent.sent[0].workspace).toEqual({});
    expect(JSON.parse(agent.sent[0].context).storyPlan).toBeUndefined();
  }, { supportsStoryEditing: true, scenario: "Indiscret" }));
