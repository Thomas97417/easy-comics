import DeleteAccountCard from "./delete-account-card";
import { ChapterEmails } from "./chapter-emails";
import ProfileImageCard from "./profile-image-card";
import { SettingsPanel, SettingsRow } from "./settings-card";
import UpdateEmailCard from "./update-email-card";
import UpdateNameCard from "./update-name-card";

export function ProfilePanel({ active, image, name, email }: {
  active: boolean;
  image: string | undefined;
  name: string;
  email: string;
}) {
  return (
    <div hidden={!active} className="space-y-5 pe-0.5 sm:space-y-6">
      <SettingsPanel className="settings-framed-card print-panel divide-y divide-border rounded-sm">
        <SettingsRow title="Photo de profil" description="Choisissez une image de 5 Mio maximum ou déposez-la sur l’aperçu.">
          <ProfileImageCard image={image} />
        </SettingsRow>
        <SettingsRow title="Nom affiché" description="Ce nom apparaît dans votre menu de compte.">
          <UpdateNameCard key={name} name={name} />
        </SettingsRow>
        <SettingsRow title="Adresse e-mail" description="Adresse utilisée pour vous connecter à Trame.">
          <UpdateEmailCard key={email} email={email} />
        </SettingsRow>
        {active && <ChapterEmails />}
      </SettingsPanel>
      {active && <DeleteAccountCard />}
    </div>
  );
}
