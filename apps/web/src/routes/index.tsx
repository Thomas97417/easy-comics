import { createFileRoute } from "@tanstack/react-router";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import { ComicStudio } from "@/components/studio/comic-studio";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Easy Comics — Atelier de création" },
      {
        name: "description",
        content:
          "Composez vos planches de BD à partir de vos images et exportez-les en PNG, JPEG ou PDF.",
      },
    ],
  }),
  component: ComicStudio,
});
