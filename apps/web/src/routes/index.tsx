import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Trame — Atelier de création de BD, mangas et comics" },
      {
        name: "description",
        content:
          "Importez vos dessins, composez vos planches et ajoutez vos bulles dans l’atelier de Trame. Exportez votre BD ou partagez-la avec la communauté.",
      },
    ],
  }),
  component: LandingPage,
});
