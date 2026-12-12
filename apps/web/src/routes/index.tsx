import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Trame — Créez et lisez des BD, mangas et comics" },
      {
        name: "description",
        content:
          "Créez vos BD, mangas et comics dans l’atelier en ligne de Trame. Publiez vos planches et suivez les séries de la communauté.",
      },
    ],
  }),
  component: LandingPage,
});
