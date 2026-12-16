import { createFileRoute } from "@tanstack/react-router";
import { ProjectTabs } from "@/components/studio/projects/project-tabs";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { sampleBySlug, type WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";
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
  return <ProjectTabs search={Route.useSearch()} />;
}
