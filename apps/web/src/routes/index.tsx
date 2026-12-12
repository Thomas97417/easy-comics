import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Easy Comics — Créez, publiez et lisez des BD" },
      {
        name: "description",
        content:
          "Transformez vos images en bande dessinée dans l’atelier en ligne. Publiez vos planches, découvrez les dernières BD et suivez les séries de la communauté.",
      },
    ],
  }),
  component: LandingPage,
});
