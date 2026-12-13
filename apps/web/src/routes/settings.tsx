import { createFileRoute, redirect } from "@tanstack/react-router";
import { SettingsPage } from "@/components/settings/settings-page";
import type { SettingsSection } from "@/components/settings/settings-page";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { section?: SettingsSection } => {
    const section = search.section;
    return section === "security" || section === "appearance" ? { section } : {};
  },
  head: () => ({
    meta: [
      { title: "Paramètres — Trame" },
      {
        name: "description",
        content: "Gérez votre profil, vos sessions et l’apparence de Trame.",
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
