import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AgentProjectStudio } from "@/components/studio/agent-project-studio";
import { ComicStudio } from "@/components/studio/comic-studio";
import { SavedComicStudio } from "@/components/studio/saved-comic-studio";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { sampleBySlug, type WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";
import { sampleEpisode } from "@/lib/comic/webtoons/stories";
import { blankComic } from "@/lib/comic/webtoon";
import { sampleComic, sampleWebtoon } from "@/lib/comic/sample";
import { draftStorageKey } from "@/lib/comic/storage";
import { publicHead } from "@/lib/seo/head";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const Route = createFileRoute("/atelier")({
  validateSearch: (search: Record<string, unknown>): {
    projet?: string;
    brouillon?: string;
    exemple?: boolean | WebtoonSample["slug"];
    webtoon?: boolean;
    serie?: string;
    conversation?: string;
  } => ({
    projet: typeof search.projet === "string" && search.projet.length <= 64 ? search.projet : undefined,
    brouillon: typeof search.brouillon === "string" && uuid.test(search.brouillon) ? search.brouillon : undefined,
    webtoon: search.webtoon === true ? true : undefined,
    serie: typeof search.serie === "string" && search.serie.length <= 64 ? search.serie : undefined,
    exemple: search.exemple === true ? true : sampleBySlug(search.exemple)?.slug,
    conversation: typeof search.conversation === "string" &&
      (search.conversation === mainConversation || uuid.test(search.conversation)) ? search.conversation : undefined,
  }),
  head: ({ match }) => {
    const { projet, brouillon, conversation, exemple } = match.search;
    if (projet || brouillon || conversation || exemple) return { meta: [{ title: "Atelier — Trame" }] };
    return publicHead(match, {
      path: "/atelier",
      title: "Atelier BD – Créez vos planches et webtoons en ligne — Trame",
      description: "Composez vos BD et webtoons dans votre navigateur. Ajustez les cases, placez les bulles et exportez votre création en PNG, JPEG, ZIP ou PDF sans compte.",
      schema: { "@type": "WebApplication", name: "Atelier Trame", applicationCategory: "DesignApplication", inLanguage: "fr" },
    });
  },
  component: Atelier,
});

function Atelier() {
  const { projet, brouillon, exemple, conversation, webtoon, serie } = Route.useSearch();
  const selected = conversation === mainConversation ? null : conversation;
  if (projet) return <SavedComicStudio key={projet} projectId={projet} conversation={selected} />;
  if (brouillon && selected !== undefined) {
    return <AgentProjectStudio key={brouillon} draftKey={brouillon} conversation={selected} />;
  }
  if (brouillon) return <NewDraft key={brouillon} draftKey={brouillon} example={exemple} webtoon={webtoon} series={serie} />;
  return <ComicStudio />;
}

function NewDraft({ draftKey, example, webtoon, series }: { draftKey: string; example?: boolean | WebtoonSample["slug"]; webtoon?: boolean; series?: string }) {
  const [draft] = useState(() => {
    const sample = sampleBySlug(example);
    if (sample) return { comic: sampleEpisode(sample), draftKey };
    const comic = example ? (webtoon ? sampleWebtoon : sampleComic) : { ...blankComic(webtoon), targetSeries: series };
    return { comic, draftKey };
  });
  return <ComicStudio initialDraft={draft} storageKey={draftStorageKey(draftKey)} />;
}
