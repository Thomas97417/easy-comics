import { useState } from "react";
import { AgentProjectStudio } from "@/components/studio/agent-project-studio";
import { ComicStudio } from "@/components/studio/comic-studio";
import { SavedComicStudio } from "@/components/studio/saved-comic-studio";
import { sampleBySlug } from "@my-better-t-app/backend/collection/webtoons";
import { sampleEpisode } from "@/lib/comic/webtoons/stories";
import { blankComic } from "@/lib/comic/webtoon";
import { sampleComic, sampleWebtoon } from "@/lib/comic/sample";
import { draftStorageKey } from "@/lib/comic/storage";
import type { StudioSearch } from "./project-tab";

export function ProjectEditor({ search, conversation }: { search: StudioSearch; conversation?: string | null }) {
  const { projet, brouillon } = search;
  if (projet) return <SavedComicStudio projectId={projet} conversation={conversation} />;
  if (brouillon && search.conversation !== undefined) {
    return <AgentProjectStudio draftKey={brouillon} conversation={conversation ?? null} />;
  }
  if (brouillon) return <NewDraft search={search} draftKey={brouillon} conversation={conversation} />;
  return <ComicStudio conversation={conversation} />;
}

function NewDraft({ conversation, draftKey, search }: {
  conversation?: string | null;
  draftKey: string;
  search: StudioSearch;
}) {
  const [draft] = useState(() => {
    const { exemple, webtoon, serie } = search;
    const sample = sampleBySlug(exemple);
    if (sample) return { comic: sampleEpisode(sample), draftKey };
    const comic = exemple ? (webtoon ? sampleWebtoon : sampleComic) : { ...blankComic(webtoon), targetSeries: serie };
    return { comic, draftKey };
  });
  return <ComicStudio conversation={conversation} initialDraft={draft} storageKey={draftStorageKey(draftKey)} />;
}
