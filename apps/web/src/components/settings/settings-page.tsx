import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ArrowUpRight, Bell, ChevronRight, CreditCard, MessageSquareWarning, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-current-user";
import { followedSeriesLink } from "@/lib/comic/notifications";
import { AppearancePanel } from "./appearance-panel";
import { ModerationPanel } from "./moderation-panel";
import { AgentAccess } from "./agent-access";
import ChangePasswordCard from "./change-password-card";
import { ProfilePanel } from "./profile-panel";
import SessionsCard from "./sessions-card";
import { SubscriptionPanel } from "../subscription/panel";
import { SettingsPanel } from "./settings-card";
import "./settings.css";

const sections = {
  profile: {
    label: "Profil",
    description: "Gérez votre photo, votre nom et votre adresse e-mail.",
    Icon: UserRound,
  },
  security: {
    label: "Sécurité",
    description: "Gérez vos connexions IA, votre mot de passe et vos appareils connectés.",
    Icon: ShieldCheck,
  },
  subscription: {
    label: "Abonnement",
    description: "Écrivez et illustrez vos histoires dans l’atelier avec l’IA, sans clé API.",
    Icon: CreditCard,
  },
  moderation: {
    label: "Modération",
    description: "Examinez les commentaires signalés et gérez les membres bloqués.",
    Icon: MessageSquareWarning,
  },
  appearance: {
    label: "Apparence",
    description: "Choisissez le thème de Trame sur cet appareil.",
    Icon: Monitor,
  },
};

export type SettingsSection = keyof typeof sections;
const sectionIds = Object.keys(sections) as SettingsSection[];
const navLink = "settings-nav-link flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-xs font-semibold sm:max-md:flex-col md:gap-2 md:text-sm lg:justify-start lg:px-3";

export function SettingsPage({ section, checkout, recharge }: { section: SettingsSection; checkout?: boolean; recharge?: string }) {
  const user = useCurrentUser();
  const { isLoading } = useConvexAuth();
  const { label, description } = sections[section];

  return (
    <main className="mx-auto grid w-full max-w-[76rem] items-start gap-5 px-5 py-7 sm:px-8 sm:py-10 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8 lg:px-10 xl:gap-10">
      <nav aria-label="Rubriques des paramètres" className="border-b pb-3 lg:border-b-0 lg:pb-0 lg:sticky lg:top-6">
        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
          {sectionIds.map((id) => {
            const { label, Icon } = sections[id];
            return (
              <li key={id}>
                <Link
                  to="/settings"
                  preload={false}
                  search={id === "profile" ? {} : { section: id }}
                  activeOptions={{ exact: true, includeSearch: true }}
                  aria-current={section === id ? "page" : undefined}
                  data-selected={section === id}
                  className={navLink}
                >
                  <Icon aria-hidden="true" className="size-[17px] shrink-0" />
                  {label}
                  <ChevronRight aria-hidden="true" className="ml-auto hidden size-4 lg:block" />
                </Link>
              </li>
            );
          })}
          <li>
            <Link {...followedSeriesLink} className={navLink}>
              <Bell aria-hidden="true" className="size-[17px] shrink-0" />
              Notifications
              <ArrowUpRight aria-hidden="true" className="ml-auto hidden size-4 lg:block" />
            </Link>
          </li>
        </ul>
      </nav>

      <div className="min-w-0 space-y-5 sm:space-y-6">
        <header>
          <h1 className="comic-type text-[clamp(2.35rem,5vw,4.15rem)]">{label}<span className="text-brand">.</span></h1>
          <p className="mt-3 max-w-[56ch] text-sm leading-6 text-muted-foreground">{description}</p>
        </header>

        {user ? (
          <>
            {section === "subscription" && <SubscriptionPanel ownerId={user._id} checkout={checkout} recharge={recharge} />}
            {section === "moderation" && <ModerationPanel />}
            <ProfilePanel
              ownerId={user._id}
              active={section === "profile"}
              image={user.image ?? undefined}
              name={user.name}
              email={user.email}
            />
            <div hidden={section !== "security"} className="space-y-6 sm:space-y-8">
              {section === "security" && <AgentAccess />}
              <section aria-labelledby="security-account-title" className="space-y-3">
                <h2 id="security-account-title" className="section-title comic-type text-2xl">Accès au compte</h2>
                <div className="grid auto-rows-fr gap-4 pe-0.5 md:grid-cols-2">
                  <ChangePasswordCard />
                  {section === "security" && <SessionsCard />}
                </div>
              </section>
            </div>
          </>
        ) : section !== "appearance" && (
          <SettingsPanel className="space-y-4 p-5 sm:p-6">
            {isLoading || user === undefined ? (
              <>
                <p role="status" className="sr-only">Chargement des paramètres du compte…</p>
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-11 w-full max-w-md" />
              </>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">Les paramètres du compte sont indisponibles.</p>
            )}
          </SettingsPanel>
        )}

        <div hidden={section !== "appearance"}>
          <AppearancePanel />
        </div>
      </div>
    </main>
  );
}
