import { expect, mock, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { webtoonWidth } from "@my-better-t-app/backend/comic-file";
import { emptyPlan } from "@/lib/comic/story/plan";
import { readChapterLinks } from "@/lib/comic/story/chapter-drafts";
import { draftStorageKey, readDraft } from "@/lib/comic/storage";
import { withStudio } from "./conversations-test-utils";

const click = element => act(async () => fireEvent.click(element));

async function setup(run) {
  const tab = { ownerId: "creator", active: true, openProject: mock(() => {}) };
  await withStudio(async context => {
    const { agents, ui, editor, send, agent } = context;
    editor.comic.webtoon = true;
    editor.page.width = webtoonWidth;
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await send("Prépare moi la trame pour le chapitre 2");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    const { conversationKey, workspace } = agent.sent[0];
    expect(workspace.chapters).toMatchObject({ published: 0, drafts: [1] });
    const destination = { source: 1, number: 2, action: "auto", title: "Le casier 17", draftKey: crypto.randomUUID() };
    const proposal = await proposeBoard(emptyPlan, {
      scope: "chapter", threads: [], links: [], summary: "Lina fait son choix.",
      nodes: [{ id: "new:a", title: "Le casier" }, { id: "new:b", title: "L’indice" }],
    }, { pages: [] }, destination);
    await act(async () => agent.finish(conversationKey, "Vérifie le chapitre.", {
      storyProposals: [{ proposal }], trace: { cards: [] },
    }));
    const group = within(ui.getByRole("region", { name: "Proposition · Chapitre 2" }));
    const create = await group.findByRole("button", { name: "Créer et ouvrir" });
    expect(group.getByText("Le casier → Puis → L’indice")).toBeTruthy();
    expect(tab.openProject).not.toHaveBeenCalled();
    const read = () => readDraft(draftStorageKey(destination.draftKey));
    expect(await read()).toBeUndefined();
    await run({ ...context, read, group, create, destination, tab });
  }, { supportsStoryEditing: true, scenario: "Fin du premier chapitre.", tab });
}

test("un projet indépendant crée et ouvre un second chapitre avec ses cartes seulement après validation", () =>
  setup(async ({ create, tab, read, destination, editor, draftKey, reopen }) => {
    await click(create);
    await waitFor(() => expect(tab.openProject).toHaveBeenCalledTimes(1));
    const stored = await read();
    expect(stored.comic).toMatchObject({
      title: "Chapitre 2 · Le casier 17", webtoon: true, scenario: "Lina fait son choix.",
    });
    expect(stored.comic.plot.beats.map(beat => beat.title)).toEqual(["Le casier", "L’indice"]);
    expect(stored.comic.plot.links).toHaveLength(1);
    expect(editor.comic.scenario).toBe("Fin du premier chapitre.");
    expect(editor.comic.plot).toBeUndefined();
    expect(tab.openProject.mock.calls[0][0]).toMatchObject({ brouillon: destination.draftKey, webtoon: true });
    expect(tab.openProject.mock.calls[0][1].view).toBe("chapter");
    for (const key of [draftKey, destination.draftKey]) {
      const links = await readChapterLinks({ ownerId: "creator", draftKey: key });
      expect(links.map(entry => entry.number)).toEqual([1, 2]);
      expect(await readChapterLinks({ ownerId: "other", draftKey: key })).toEqual([]);
    }
    const message = await reopen();
    const button = await message.findByRole("button", { name: "Ouvrir le chapitre 2" });
    await waitFor(() => expect(button.disabled).toBe(false));
    await click(button);
    await waitFor(() => expect(tab.openProject).toHaveBeenCalledTimes(2));
    expect(tab.openProject.mock.calls[1][0].brouillon).toBe(destination.draftKey);
    expect(await read()).toEqual(stored);
  }));

test("écarter le chapitre laisse intacts le projet, les onglets et le disque", () =>
  setup(async ({ tab, group, read, editor }) => {
    await click(group.getByRole("button", { name: "Écarter" }));
    expect(await read()).toBeUndefined();
    expect(tab.openProject).not.toHaveBeenCalled();
    expect(editor.comic.scenario).toBe("Fin du premier chapitre.");
    expect(group.getByText("Écartée")).toBeTruthy();
  }));
