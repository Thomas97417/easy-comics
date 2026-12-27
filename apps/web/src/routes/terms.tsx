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
      title={title} updated="2026-12-20" sections={sections}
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
          L’assistant est facultatif. Avec une connexion personnelle, le fournisseur choisi facture
          les dictées, les conversations et les illustrations selon ses tarifs. Avec un modèle Trame, chaque appel
          passe par OpenRouter et utilise la capacité incluse dans l’abonnement. Vous pouvez choisir
          séparément les modèles de conversation et d’illustration.
        </p>
        <p>
          Vérifiez le fournisseur, les fichiers transmis et le nombre d’images avant de confirmer.
          Une génération peut continuer après la fermeture de l’onglet.
          Vous restez responsable des textes et des images que vous choisissez de publier.
        </p>
      </>
    ),
  },
  {
    id: "abonnement",
    title: "Abonnement Trame",
    content: (
      <>
        <p>
          Polar encaisse les paiements et revend l’abonnement. Le prix est indiqué avant confirmation.
          L’abonnement se renouvelle chaque mois jusqu’à résiliation. Vous pouvez le gérer ou le résilier
          depuis <Link to="/settings" search={{ section: "subscription" }}>Paramètres → Abonnement</Link>.
          La date de fin d’accès s’affiche après la résiliation.
        </p>
        <p>
          L’assistant et les illustrations partagent un quota mensuel pour tous vos projets.
          Il revient à 100 % à chaque renouvellement de l’abonnement, sans report du solde précédent.
          Si vous changez d’offre en cours de période, votre consommation reste déduite du nouveau quota.
          Elle varie selon les modèles et les demandes. Si le coût d’un appel reste inconnu, Trame conserve son estimation.
          Quand le solde est insuffisant, vous pouvez attendre le renouvellement ou choisir votre
          propre fournisseur. Trame ne facture aucun dépassement.
        </p>
        <p>
          Pro et Studio permettent d’acheter des recharges ponctuelles, sans renouvellement automatique.
          Chaque recharge est utilisable avec un abonnement actif pendant 90 jours à compter du paiement,
          y compris après un renouvellement ou un changement d’offre. Une interruption de l’abonnement
          ne prolonge pas ce délai. Trame consomme en priorité le solde qui expire le plus tôt.
          Un remboursement réduit la capacité de la recharge à proportion du montant remboursé.
        </p>
        <p>
          L’utilisation des modèles via Trame implique de respecter les{" "}
          <a href="https://openrouter.ai/terms">conditions d’OpenRouter</a> et celles du modèle choisi.
          Pour toute question de paiement ou de remboursement, consultez les{" "}
          <a href="https://polar.sh/legal/checkout-buyer-terms">conditions d’achat de Polar</a>
          {" "}ou contactez-nous.
        </p>
      </>
    ),
  },
  {
    id: "fermeture",
    title: "Fermeture du compte",
    content: (
      <p>
        Exportez en .comic les projets que vous voulez continuer à modifier. Lors de la fermeture, vous
        pouvez retirer vos projets, vos séries et publications ou vos commentaires liés au compte.
        Les publications en ligne conservées restent publiques. Résiliez votre abonnement dans le portail Polar
        pour arrêter les renouvellements.
        La suppression depuis les <Link to="/settings">paramètres du compte</Link>{" "}
        est définitive et vous fait perdre l’accès à vos projets en ligne.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact et signalements",
    content: (
      <p>
        Pour signaler un commentaire, connectez-vous et choisissez « Signaler » dans son menu.
        Pour toute question ou pour signaler un autre contenu, contactez TOMAlab à l’adresse <ContactLink />.
        Par e-mail, indiquez le lien du chapitre ou du profil concerné et précisez
        le problème pour nous permettre de l’examiner.
      </p>
    ),
  },
];
