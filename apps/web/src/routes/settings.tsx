import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/settings/settings-page";
import type { SettingsSection } from "@/components/settings/settings-page";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { section?: SettingsSection; checkout?: "success" } => {
    const section = search.section;
    if (section === "subscription") return { section, checkout: search.checkout === "success" ? "success" : undefined };
    return section === "security" || section === "appearance" ? { section } : {};
  },
  loader: ({ context, preload }) => {
    if (preload) context.privatePrefetch.settings();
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
  component: RouteComponent,
});

function RouteComponent() {
  const { section = "profile", checkout } = Route.useSearch();
  return <SettingsPage section={section} checkout={checkout === "success"} />;
}
