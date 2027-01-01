import { createFileRoute, useHydrated } from "@tanstack/react-router";
import { ProjectTabs } from "@/components/studio/projects/project-tabs";
import { authClient } from "@/lib/auth-client";
import { validateStudioSearch } from "@/lib/comic/studio-session";
import { publicHead } from "@/lib/seo/head";

export const Route = createFileRoute("/atelier")({
  validateSearch: validateStudioSearch,
  head: ({ match }) => {
    const { projet, brouillon, conversation, exemple } = match.search;
    if (match.search.nouveau) return { meta: [{ title: "Nouveau projet — Atelier Trame" }] };
    if (projet || brouillon || conversation || exemple || match.search.local) return { meta: [{ title: "Atelier — Trame" }] };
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
  const search = Route.useSearch();
  const hydrated = useHydrated();
  const { data, isPending } = authClient.useSession();
  if (!hydrated || isPending) {
    return <main className="grid h-svh place-items-center text-sm text-muted-foreground" role="status">Ouverture de l’atelier…</main>;
  }
  const ownerId = data?.user.id;
  return <ProjectTabs key={ownerId ?? "guest"} search={search} ownerId={ownerId} />;
}
