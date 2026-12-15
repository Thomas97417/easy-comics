import { createFileRoute, Link } from "@tanstack/react-router";
import { publicHead } from "@/lib/seo/head";
import { ContactLink, LegalPage } from "@/components/legal/legal-page";

const title = "Conditions d’utilisation";

export const Route = createFileRoute("/terms")({
  head: ({ match }) => publicHead(match, {
    path: "/terms",
    title: `${title} — Trame`,
    description: "Les règles à connaître pour créer et publier vos BD, lire des chapitres et échanger avec la communauté sur Trame.",
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title={title} updated="2026-12-15" sections={sections}
      related={{ to: "/policy", label: "Politique de confidentialité" }}
    />
  );
}

const sections = [
  {
    id: "acces",
    title: "Accès à Trame",
    content: (
      <>
        <p>
          Trame est un service de création et de lecture de bandes dessinées édité par TOMAlab.
          Ces conditions s’appliquent à l’utilisation de l’atelier, du catalogue et des espaces de discussion.
        </p>
        <p>
          Vous pouvez lire les chapitres publics et composer des planches sans compte. Un compte est
          nécessaire pour enregistrer vos projets en ligne, les publier, commenter ou suivre des créateurs.
        </p>
      </>
    ),
  },
  {
    id: "compte",
    title: "Votre compte",
    content: (
      <p>
        Utilisez une adresse e-mail à laquelle vous avez accès et gardez vos identifiants confidentiels.
        Si vous constatez une connexion inhabituelle, ouvrez la rubrique « Sécurité » des paramètres
        pour déconnecter l’appareil concerné et changer votre mot de passe.
      </p>
    ),
  },
  {
    id: "creations",
    title: "Droits sur vos créations",
    content: (
      <>
        <p>
          Vous conservez vos droits sur vos créations. N’importez dans l’atelier que des dessins,
          textes et autres éléments que vous avez le droit d’utiliser. Avant de les publier,
          vérifiez que vos autorisations couvrent aussi leur diffusion en ligne.
        </p>
        <p>
          En publiant un chapitre, vous autorisez TOMAlab à l’héberger, à en créer des miniatures
          et à l’afficher sur Trame. Vous pouvez le rendre privé depuis « Mes créations » pour
          interrompre sa diffusion.
        </p>
      </>
    ),
  },
  {
    id: "communaute",
    title: "Vie de la communauté",
    content: (
      <>
        <p>
          Respectez les autres membres dans vos publications, votre profil et vos commentaires.
          Les menaces, le harcèlement, les propos haineux et les messages indésirables sont interdits.
          Ne divulguez pas les informations privées d’une autre personne sans son accord.
        </p>
        <p>
          Pour faire découvrir une BD, partagez son lien de lecture. La publication sur Trame
          ne vous donne pas le droit de republier les planches d’un autre créateur.
        </p>
      </>
    ),
  },
  {
    id: "ia",
    title: "Outils d’IA",
    content: (
      <>
        <p>
          L’assistant de l’atelier est facultatif. Il utilise votre compte chez le fournisseur choisi.
          Les dictées, les conversations et les illustrations peuvent entraîner des frais distincts selon les tarifs
          de ce fournisseur. Une génération peut continuer après la fermeture de l’onglet.
        </p>
        <p>
          Vérifiez les fichiers transmis et le nombre d’images demandé avant de confirmer.
          Vous restez responsable des textes et des images que vous choisissez de publier.
        </p>
      </>
    ),
  },
  {
    id: "fermeture",
    title: "Fermeture du compte",
    content: (
      <p>
        Avant de fermer votre compte, exportez les planches à conserver et rendez privés les chapitres
        que vous souhaitez retirer. La suppression depuis les <Link to="/settings">paramètres du compte</Link>{" "}
        est définitive et vous fait perdre l’accès à vos projets en ligne.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact et signalements",
    content: (
      <p>
        Pour toute question ou pour signaler un contenu, contactez TOMAlab à l’adresse <ContactLink />.
        En cas de signalement, indiquez le lien du chapitre ou du profil concerné et précisez
        le problème pour nous permettre de l’examiner.
      </p>
    ),
  },
];
