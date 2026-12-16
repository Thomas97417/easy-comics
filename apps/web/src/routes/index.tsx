import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";
import { publicHead } from "@/lib/seo/head";

export const Route = createFileRoute("/")({
  head: ({ match }) => publicHead(match, {
    path: "/",
    title: "Trame – Créer et lire des BD, mangas, comics et webtoons en ligne",
    description: "Créez votre BD en ligne, importez vos dessins et ajoutez des bulles. Exportez vos planches en PDF sans compte ou publiez votre série sur Trame.",
    schema: { "@type": "WebSite", name: "Trame", inLanguage: "fr" },
  }),
  component: LandingPage,
});
