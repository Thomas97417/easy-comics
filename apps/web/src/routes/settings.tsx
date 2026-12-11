import { createFileRoute, redirect } from "@tanstack/react-router";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import { SettingsPage } from "@/components/settings/settings-page";
import type { SettingsSection } from "@/components/settings/settings-page";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { section?: SettingsSection } => {
    const section = search.section;
    return section === "security" || section === "appearance" ? { section } : {};
  },
  head: () => ({
    meta: [
      { title: "Paramètres — Easy Comics" },
      {
        name: "description",
        content: "Gérez votre profil, vos sessions et l’apparence d’Easy Comics.",
      },
    ],
  }),
  beforeLoad: async ({ context }) => {
    if (!context.isAuthenticated) {
      throw redirect({ to: "/sign-in" });
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { section = "profile" } = Route.useSearch();
  return <SettingsPage section={section} />;
}
