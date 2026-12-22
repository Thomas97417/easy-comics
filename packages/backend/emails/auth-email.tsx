import { renderTrameEmail } from "./layout";

const messages = {
  verify: {
    subject: "Vérifiez votre adresse e-mail sur Trame",
    preview: "Confirmez votre adresse pour accéder à votre compte Trame.",
    banner: "envol.jpg",
    title: "Vérifiez votre adresse",
    punctuation: ".",
    description: "Confirmez que cette adresse e-mail est bien la vôtre pour accéder à votre compte Trame.",
    action: "Vérifier mon adresse",
    notice: "Si vous n’avez pas demandé cette vérification, ignorez cet e-mail.",
  },
  reset: {
    subject: "Réinitialisez votre mot de passe Trame",
    preview: "Votre lien pour choisir un nouveau mot de passe est valable une heure.",
    banner: "train.jpg",
    title: "Mot de passe oublié",
    punctuation: " ?",
    description: "Choisissez un nouveau mot de passe pour retrouver l’accès à votre compte Trame.",
    action: "Changer mon mot de passe",
    notice: "Si vous n’avez pas demandé cette réinitialisation, ignorez cet e-mail. Votre mot de passe restera inchangé.",
  },
};

export async function renderAuthEmail(kind: keyof typeof messages, url: string, siteUrl: string) {
  return renderTrameEmail({ ...messages[kind], expiry: "Ce lien est valable une heure." }, url, siteUrl);
}
