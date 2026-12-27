import { createFileRoute, Link } from "@tanstack/react-router";
import { followedSeriesLink } from "@/lib/comic/notifications";
import { publicHead } from "@/lib/seo/head";
import { ContactLink, LegalPage } from "@/components/legal/legal-page";

const title = "Politique de confidentialité";

export const Route = createFileRoute("/policy")({
  head: ({ match }) => publicHead(match, {
    path: "/policy",
    title: `${title} — Trame`,
    description: "Comment Trame utilise vos données, de la création d’un brouillon à la publication d’une BD, et comment exercer vos droits.",
  }),
  component: PolicyPage,
});

function PolicyPage() {
  return (
    <LegalPage
      title={title} updated="2026-12-26" sections={sections}
      related={{ to: "/terms", label: "Conditions d’utilisation" }}
    />
  );
}

const sections = [
  {
    id: "compte",
    title: "Compte et profil",
    content: (
      <>
        <p>
          Vous pouvez lire des BD, créer des planches et les exporter sans compte.
          Si vous vous inscrivez, TOMAlab, l’éditeur de Trame, utilise votre adresse e-mail
          pour vérifier votre compte et vous permettre d’en récupérer l’accès.
        </p>
        <p>
          Votre nom accompagne vos commentaires et vos publications. Si vous ajoutez une photo
          ou une biographie à votre profil de créateur, les lecteurs peuvent aussi les voir.
        </p>
      </>
    ),
  },
  {
    id: "projets",
    title: "Brouillons et projets",
    content: (
      <>
        <p>
          L’atelier conserve vos brouillons dans votre navigateur. Effacer les données du site peut
          donc supprimer votre seule copie. Exportez votre projet en .comic pour garder une copie modifiable avant de changer d’appareil.
        </p>
        <p>
          Quand vous enregistrez un projet en ligne, Trame associe les images, les textes et la mise
          en page à votre compte. Le projet reste privé tant que vous ne le publiez pas.
        </p>
      </>
    ),
  },
  {
    id: "publications",
    title: "Publications et échanges",
    content: (
      <>
        <p>
          Un chapitre publié est accessible à tous, y compris aux visiteurs sans compte. Vous pouvez
          le rendre privé dans « Mes créations » pour le retirer du catalogue et désactiver son lien de lecture.
        </p>
        <p>
          Les commentaires sont publics. Trame associe les nouveaux messages à l’identifiant du compte
          pour permettre à leur auteur de les modifier ou de les supprimer. Les blocages sont enregistrés
          pour masquer les commentaires du membre bloqué et l’empêcher de commenter vos chapitres.
        </p>
        <p>
          Un signalement conserve le texte signalé, le motif et l’identifiant du compte qui le transmet.
          Le créateur du chapitre et les modérateurs peuvent consulter le texte et le motif sans voir
          l’identité du demandeur. Classer le signalement ou supprimer le commentaire efface le signalement.
        </p>
        <p>
          Trame enregistre vos mentions « J’aime » pour calculer les
          compteurs et vos abonnements pour vous signaler les nouveautés des séries et des créateurs que vous suivez.
        </p>
        <p>
          Si vous activez la cloche d’une série suivie, Trame enregistre ce choix et vous signale
          les nouveaux chapitres par e-mail. Vous pouvez gérer chaque série ou suspendre tous les envois
          dans l’onglet <Link {...followedSeriesLink}>Séries suivies</Link> de la page Notifications.
          Chaque e-mail contient aussi un lien de désabonnement pour la série concernée.
        </p>
      </>
    ),
  },
  {
    id: "navigateur",
    title: "Lecture, cookies et statistiques",
    content: (
      <>
        <p>
          Quand vous êtes connecté, Trame enregistre dans votre compte votre mode de lecture et votre
          dernière position dans chaque série ou chapitre indépendant. Vous pouvez ainsi reprendre
          sur un autre appareil. Sans connexion à un compte, ces données restent dans votre navigateur.
        </p>
        <p>
          Votre <Link to="/bibliotheque">bibliothèque</Link> est privée. Trame y conserve la date de
          votre dernière lecture de chaque chapitre, vos séries à lire plus tard, vos favoris et vos
          collections. Ces informations permettent aussi de repérer les nouveaux chapitres que vous
          n’avez pas encore ouverts.
        </p>
        <p>
          Des cookies maintiennent votre session ouverte. Votre navigateur conserve le thème choisi et,
          dès la première lecture, un identifiant aléatoire. Vous pouvez les effacer avec les données du site.
        </p>
        <p>
          Le navigateur utilise cet identifiant pour calculer une clé différente par chapitre.
          Trame s’en sert pour compter une seule vue par navigateur et par chapitre sur 24 heures.
          Pour chaque vue, Trame relève la page la plus avancée affichée, la fin de lecture
          et l’ouverture éventuelle du chapitre suivant, avec ou sans compte. Une lecture inachevée
          après 24 heures est comptée comme un arrêt. Chaque heure, Trame efface les clés et
          les indications de lecture associées qui ont plus de 24 heures.
        </p>
        <p>
          Les créateurs voient des statistiques regroupées, sans identifiant de lecteur.
          Trame conserve les compteurs quotidiens pendant 90 jours et les totaux de vues
          pendant la durée de vie des publications.
        </p>
      </>
    ),
  },
  {
    id: "prestataires",
    title: "Prestataires techniques",
    content: (
      <p>
        Trame utilise Convex pour les données du compte et les projets, Cloudflare R2 pour le stockage
        de fichiers et Resend pour les e-mails de vérification, de réinitialisation du mot de passe
        et d’alerte de nouveaux chapitres.
        Si vous vous connectez avec Google ou GitHub, le service choisi transmet à Trame des informations
        de profil comme votre nom, votre adresse e-mail et votre photo.
      </p>
    ),
  },
  {
    id: "ia",
    title: "Outils d’IA",
    content: (
      <>
        <p>
          Si vous utilisez l’assistant de l’atelier, Trame transmet votre demande au fournisseur choisi
          (Google Gemini, OpenAI ou OpenRouter). Les modèles inclus dans l’abonnement passent par OpenRouter.
          Le contexte peut inclure vos échanges récents, vos calques,
          vos annotations, les images jointes aux suggestions et aux annotations, les aperçus de la mémoire narrative,
          les fiches de personnages et les autres pièces jointes, même pour un projet privé.
        </p>
        <p>
          Trame fournit au fournisseur choisi des liens privés valables cinq minutes vers les images de référence.
          Pour générer ou retoucher une illustration avec votre clé Gemini ou OpenAI, le service de Trame
          hébergé chez Cloudflare reçoit vos consignes, ces liens et votre clé. Il utilise la clé en mémoire
          pour appeler le fournisseur et enregistre l’illustration dans le stockage privé de Trame sur Cloudflare R2.
        </p>
        <p>
          Quand vous utilisez OpenRouter, celui-ci conserve une copie temporaire de chaque illustration
          générée et fournit un lien valable 24 heures. Trame utilise ce lien pour enregistrer
          l’illustration dans son stockage privé sur Cloudflare R2.
        </p>
        <p>
          Si vous dictez via un fournisseur IA, Trame lui transmet l’enregistrement pour obtenir le texte et ne
          conserve pas le fichier audio. Si vous choisissez Web Speech API ou si aucun fournisseur n’est connecté,
          le navigateur traite la dictée et peut envoyer votre voix à son propre service de reconnaissance vocale.
        </p>
        <p>
          Trame conserve vos conversations avec le projet et chiffre vos clés d’API sur le serveur.
          Déconnecter un fournisseur dans la rubrique « Sécurité » des paramètres supprime sa clé de Trame.
        </p>
      </>
    ),
  },
  {
    id: "abonnement",
    title: "Paiement et abonnement",
    content: (
      <p>
        Pour ouvrir un abonnement, Trame utilise votre adresse e-mail et votre identifiant de compte
        pour vous associer à un client Polar. Vous saisissez vos informations de paiement chez Polar.
        Le composant Polar de Convex synchronise les informations de facturation et d’abonnement.
        Trame enregistre la consommation mensuelle de l’assistant et des illustrations pour
        appliquer le quota commun de votre offre. Pour les recharges, Trame conserve les identifiants
        de paiement et de produit, les dates, les montants, les remboursements et la consommation
        pour calculer le solde et afficher votre historique. Consultez la{" "}
        <a href="https://polar.sh/legal/privacy-policy">politique de confidentialité de Polar</a>
        {" "}pour connaître le traitement de vos données de paiement.
      </p>
    ),
  },
  {
    id: "droits",
    title: "Vos droits",
    content: (
      <>
        <p>
          Dans les <Link to="/settings">paramètres du compte</Link>, vous pouvez modifier votre profil
          ou supprimer votre compte. Sa fermeture déclenche la suppression de vos clés d’API,
          de vos conversations avec l’assistant, de vos notifications, de votre bibliothèque, de vos
          suivis et mentions « J’aime » sur les séries, de votre progression et de votre mode de lecture.
          Vous pouvez demander séparément la suppression de vos projets et de leurs versions,
          de vos séries et publications avec leurs discussions, et de vos commentaires liés au compte.
          Les contenus non cochés restent conservés. Les publications en ligne conservées restent publiques.
          Les brouillons créés uniquement sur cet appareil restent dans votre navigateur.
        </p>
        <p>
          Pour demander l’accès à vos données, leur rectification ou leur effacement, contactez TOMAlab
          à l’adresse <ContactLink />. Selon votre situation, vous pouvez également demander leur portabilité,
          limiter leur utilisation ou vous y opposer.
        </p>
        <p>
          Retrouvez le détail de vos droits sur le site de la{" "}
          <a href="https://www.cnil.fr/fr/mes-demarches/les-droits-pour-maitriser-vos-donnees-personnelles">CNIL</a>,
          auprès de laquelle vous pouvez déposer une réclamation.
        </p>
      </>
    ),
  },
];
