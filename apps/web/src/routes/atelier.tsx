import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AgentProjectStudio } from "@/components/studio/agent-project-studio";
import { ComicStudio } from "@/components/studio/comic-studio";
import { SavedComicStudio } from "@/components/studio/saved-comic-studio";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { newPage } from "@/lib/comic/model";
import { sampleComic } from "@/lib/comic/sample";
import { draftStorageKey } from "@/lib/comic/storage";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const Route = createFileRoute("/atelier")({
  validateSearch: (search: Record<string, unknown>): {
    projet?: string;
    brouillon?: string;
    exemple?: boolean;
    conversation?: string;
  } => ({
    projet: typeof search.projet === "string" && search.projet.length <= 64 ? search.projet : undefined,
    brouillon: typeof search.brouillon === "string" && uuid.test(search.brouillon) ? search.brouillon : undefined,
    exemple: search.exemple === true ? true : undefined,
    conversation: typeof search.conversation === "string" &&
      (search.conversation === mainConversation || uuid.test(search.conversation)) ? search.conversation : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Atelier — Trame" },
      {
        name: "description",
        content:
          "Composez vos planches de BD, enregistrez vos créations et préparez leur publication.",
      },
    ],
  }),
  component: Atelier,
});

function Atelier() {
  const { projet, brouillon, exemple, conversation } = Route.useSearch();
  const selected = conversation === mainConversation ? null : conversation;
  if (projet) return <SavedComicStudio key={projet} projectId={projet} conversation={selected} />;
  if (brouillon && selected !== undefined) {
    return <AgentProjectStudio key={brouillon} draftKey={brouillon} conversation={selected} />;
  }
  if (brouillon) return <NewDraft key={brouillon} draftKey={brouillon} example={exemple} />;
  return <ComicStudio />;
}

function NewDraft({ draftKey, example }: { draftKey: string; example?: boolean }) {
  const [draft] = useState(() => ({
    comic: example ? sampleComic : { title: "Sans titre", pages: [newPage("Page 1")] },
    draftKey,
  }));
  return <ComicStudio initialDraft={draft} storageKey={draftStorageKey(draftKey)} />;
}
