import { createFileRoute } from "@tanstack/react-router";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import { LandingPage } from "@/components/landing/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Easy Comics — Créez votre bande dessinée" },
      {
        name: "description",
        content:
          "Créez vos bandes dessinées à partir de vos images. Composez vos cases, ajoutez des bulles et exportez vos planches, directement dans le navigateur.",
      },
    ],
  }),
  component: LandingPage,
});
