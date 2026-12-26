import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/settings/settings-page";
import type { SettingsSection } from "@/components/settings/settings-page";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { section?: SettingsSection; checkout?: "success"; recharge?: string } => {
    const section = search.section;
    if (section === "subscription") return {
      section,
      checkout: search.checkout === "success" ? "success" : undefined,
      recharge: typeof search.recharge === "string" && search.recharge.length <= 128 ? search.recharge : undefined,
    };
    return section === "security" || section === "appearance" || section === "moderation" ? { section } : {};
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
  const { section = "profile", checkout, recharge } = Route.useSearch();
  return <SettingsPage section={section} recharge={recharge} checkout={checkout === "success"} />;
}
