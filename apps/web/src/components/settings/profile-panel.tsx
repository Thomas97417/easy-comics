import { IdCard } from "lucide-react";
import DeleteAccountCard from "./delete-account-card";
import ProfileImageCard from "./profile-image-card";
import { SettingsCard } from "./settings-card";
import UpdateEmailCard from "./update-email-card";
import UpdateNameCard from "./update-name-card";

export function ProfilePanel({ active, image, name, email }: {
  active: boolean;
  image: string | undefined;
  name: string;
  email: string;
}) {
  return (
    <div hidden={!active} className="space-y-6 pe-0.5 sm:space-y-8">
      <section aria-labelledby="profile-details-title" className="space-y-3">
        <h2 id="profile-details-title" className="section-title comic-type text-2xl">Informations du compte</h2>
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <ProfileImageCard image={image} />
          <SettingsCard title="Nom et adresse e-mail" icon={IdCard}>
            <UpdateNameCard key={name} name={name} />
            <div className="border-t pt-4">
              <UpdateEmailCard key={email} email={email} />
            </div>
          </SettingsCard>
        </div>
      </section>
      {active && <DeleteAccountCard />}
    </div>
  );
}
