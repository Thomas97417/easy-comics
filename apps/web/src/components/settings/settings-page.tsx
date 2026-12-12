import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ChevronRight, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-current-user";
import { AppearancePanel } from "./appearance-panel";
import { AgentAccess } from "./agent-access";
import ChangePasswordCard from "./change-password-card";
import DeleteAccountCard from "./delete-account-card";
import ProfileImageCard from "./profile-image-card";
import SessionsCard from "./sessions-card";
import { SettingsPanel } from "./settings-card";
import UpdateEmailCard from "./update-email-card";
import UpdateNameCard from "./update-name-card";
import "./settings.css";

const sections = {
  profile: {
    label: "Profil",
    description: "Gérez votre photo, votre nom et votre adresse e-mail.",
    Icon: UserRound,
  },
  security: {
    label: "Sécurité",
    description: "Gérez votre mot de passe et les appareils connectés à votre compte.",
    Icon: ShieldCheck,
  },
  appearance: {
    label: "Apparence",
    description: "Choisissez le thème d’Easy Comics sur cet appareil.",
    Icon: Monitor,
  },
};

export type SettingsSection = keyof typeof sections;
const sectionIds = Object.keys(sections) as SettingsSection[];

export function SettingsPage({ section }: { section: SettingsSection }) {
  const user = useCurrentUser();
  const { isLoading } = useConvexAuth();
  const { label, description, Icon } = sections[section];

  return (
    <main className="mx-auto grid w-full max-w-[76rem] items-start gap-5 px-5 py-7 sm:px-8 sm:py-10 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8 lg:px-10 xl:gap-10">
      <nav aria-label="Rubriques des paramètres" className="settings-panel rounded-2xl bg-card p-1.5 sm:p-2 lg:sticky lg:top-6">
        <ul className="grid grid-cols-3 gap-1 lg:grid-cols-1">
          {sectionIds.map((id) => {
            const { label, Icon } = sections[id];
            return (
              <li key={id}>
                <Link
                  to="/settings"
                  search={id === "profile" ? {} : { section: id }}
                  activeOptions={{ exact: true, includeSearch: true }}
                  aria-current={section === id ? "page" : undefined}
                  data-selected={section === id}
                  className="settings-nav-link flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-xs font-bold sm:flex-row sm:gap-2.5 sm:px-3 sm:text-sm lg:justify-start"
                >
                  <Icon aria-hidden="true" className="size-[17px] shrink-0" />
                  {label}
                  <ChevronRight aria-hidden="true" className="ml-auto hidden size-4 lg:block" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0 space-y-5 sm:space-y-6">
        <header className="settings-panel settings-heading rounded-2xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="settings-stamp grid size-8 shrink-0 place-items-center rounded-lg sm:size-10">
              <Icon aria-hidden="true" className="size-[19px]" strokeWidth={2.2} />
            </span>
            <h1 className="comic-type text-[clamp(2.35rem,5vw,4.15rem)] leading-[0.9]">{label}</h1>
          </div>
          <p className="mt-3 max-w-[56ch] text-sm leading-6 text-muted-foreground">{description}</p>
        </header>

        {user ? (
          <>
            <div hidden={section !== "profile"} className="space-y-5 sm:space-y-6">
              <SettingsPanel className="divide-y divide-border">
                <ProfileImageCard image={user.image ?? undefined} />
                <UpdateNameCard key={user.name} name={user.name} />
                <UpdateEmailCard key={user.email} email={user.email} />
              </SettingsPanel>
              {section === "profile" && <DeleteAccountCard />}
            </div>
            <div hidden={section !== "security"} className="space-y-5 sm:space-y-6">
              <ChangePasswordCard />
              {section === "security" && <AgentAccess />}
              {section === "security" && <SessionsCard />}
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
